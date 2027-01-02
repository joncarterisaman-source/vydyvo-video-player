import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  clamp,
  formatSpeedUk,
  formatTime,
  formatTimeRangeLabel,
  parseTimecode,
} from '../src/utils/time.js';
import {
  convertAssToVtt,
  convertLrcToVtt,
  convertMicroDvdToVtt,
  convertSbvToVtt,
  convertSrtToVtt,
  convertTtmlToVtt,
  decodeSubtitleBytes,
  getOffsetActiveCues,
  normalizeVtt,
  parseSubtitleFileContent,
  sanitizeCueText,
  stripBom,
} from '../src/utils/subtitles.js';
import { parseM3uPlaylist, parseXspfPlaylist } from '../src/utils/playlists.js';
import { deriveTitleFromUrl, validateVideoUrl } from '../src/utils/url-validator.js';
import { createStorage } from '../src/utils/storage.js';
import {
  BUILTIN_VIDEOS,
  DEFAULT_SETTINGS,
  MAX_PROGRESS_ENTRIES,
  STORAGE_KEYS,
  createStore,
  detectMediaFormat,
  getActiveChapterIndex,
  getStableVideoKey,
} from '../src/state/store.js';
import {
  classifyShortcutEvent,
  isDashSource,
  isFlvSource,
  isHlsSource,
  isMpegTsSource,
  resolvePlayableSource,
} from '../src/player/controller.js';

// === time.js ===
test('time.js: clamp, formatTime та крайові значення (NaN, Infinity, -Infinity)', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-3, 0, 10), 0);
  assert.equal(clamp(42, 0, 10), 10);
  assert.equal(clamp(Number.NaN, 2, 10), 2);
  assert.equal(clamp(Number.POSITIVE_INFINITY, 2, 10), 2);
  assert.equal(clamp(Number.NEGATIVE_INFINITY, 2, 10), 2);

  assert.equal(formatTime(0), '00:00');
  assert.equal(formatTime(18.9), '00:18');
  assert.equal(formatTime(75), '01:15');
  assert.equal(formatTime(3661), '1:01:01');
  assert.equal(formatTime(-5), '00:00');
  assert.equal(formatTime(Number.POSITIVE_INFINITY), '00:00');
  assert.equal(formatTime(Number.NEGATIVE_INFINITY, { allowPlaceholder: true }), '--:--');
  assert.equal(formatTime(Number.NaN, { allowPlaceholder: true }), '--:--');
});

test('time.js: formatSpeedUk та parseTimecode', () => {
  assert.equal(formatSpeedUk(1), '1×');
  assert.equal(formatSpeedUk(1.5), '1,5×');
  assert.equal(formatSpeedUk(0.25), '0,25×');
  assert.equal(formatSpeedUk(2), '2×');
  assert.equal(formatSpeedUk(Number.POSITIVE_INFINITY), '1×');

  assert.equal(parseTimecode('00:00:05,500'), 5.5);
  assert.equal(parseTimecode('01:02:03.250'), 3723.25);
  assert.equal(parseTimecode('04:30'), 270);
  assert.equal(parseTimecode('12.5'), 12.5);
  assert.equal(parseTimecode('00:99:00'), null);
  assert.equal(parseTimecode('invalid'), null);
  assert.equal(formatTimeRangeLabel(12, 18), '00:12 з 00:18');
});

// === subtitles.js ===
test('subtitles.js: конвертація SRT → WebVTT, перевірка end > start та екранування -->', () => {
  assert.equal(stripBom('\uFEFFПривіт'), 'Привіт');

  const rawSrt = [
    '\uFEFF1',
    '00:00:01,200 --> 00:00:04,800 X1:0',
    'Перший рядок',
    'Стрілка --> всередині тексту',
    '',
    '2',
    '00:00:09,000 --> 00:00:05,000',
    'Перевернутий таймкод має бути відкинутий',
    '',
    '3',
    '00:00:05,050 --> 00:00:09,5',
    'Слава Україні!',
  ].join('\r\n');

  const vtt = convertSrtToVtt(rawSrt);
  assert.ok(vtt.startsWith('WEBVTT\n\n'));
  assert.ok(vtt.includes('00:00:01.200 --> 00:00:04.800\nПерший рядок\nСтрілка --&gt; всередині тексту'));
  assert.ok(!vtt.includes('Перевернутий таймкод'), 'Репліки з end <= start мають ігноруватися');
  assert.ok(vtt.includes('00:00:05.050 --> 00:00:09.500\nСлава Україні!'));

  // Реальний media/sample-subtitles.srt
  const samplePath = resolve(process.cwd(), 'media/sample-subtitles.srt');
  const sampleText = readFileSync(samplePath, 'utf8');
  const parsed = parseSubtitleFileContent(sampleText, 'sample-subtitles.srt');
  assert.equal(parsed.format, 'srt');
  assert.ok(parsed.vttContent.startsWith('WEBVTT\n\n'));
  assert.ok(parsed.vttContent.includes('Український відеоплеєр «Видиво»'));

  assert.throws(() => convertSrtToVtt('Просто текст без таймкодів'));
  assert.throws(() => convertSrtToVtt('1\n00:00:05,000 --> 00:00:05,000\nНульова тривалість'));
});

test('subtitles.js: normalizeVtt (NOTE-блоки, невалідний час) та sanitizeCueText (збереження x < 5 і y > 10)', () => {
  // WebVTT з коментарем NOTE, що містить фальшивий таймкод, але без реальних реплік
  const onlyNoteVtt = 'WEBVTT\n\nNOTE 00:00:01.000 --> 00:00:02.000\nКоментар\n';
  assert.throws(() => normalizeVtt(onlyNoteVtt));

  // Невалідний час 99:99:99.999
  const badTimeVtt = 'WEBVTT\n\n99:99:99.999 --> 99:99:99.999\nНевалідний час\n';
  assert.throws(() => normalizeVtt(badTimeVtt));

  // Валідний WebVTT з 3-значними годинами, без пробілів навколо --> та із заголовком WEBVTT -
  const validCompactVtt = '\uFEFFWEBVTT - Київ\r\n\r\n100:00:01.000-->100:00:04.500\r\nПрацює!\r\n';
  const autoParsed = parseSubtitleFileContent(validCompactVtt, 'unknown.txt');
  assert.equal(autoParsed.format, 'vtt');
  assert.ok(autoParsed.vttContent.includes('100:00:01.000-->100:00:04.500'));

  // XSS + збереження математичних порівнянь x < 5 і y > 10 (M-8)
  const dirty =
    '<v Оповідач><c.yellow>{\\an8}Привіт</c> &amp; <i>добрий</i> день!<00:01.500>\n' +
    'Формула: x < 5 і y > 10\n' +
    '<script>alert(1)</script><img src=x onerror=alert(2)>Текст &lt;3&gt; --&gt; кінець';
  const clean = sanitizeCueText(dirty);
  assert.equal(
    clean,
    'Привіт & добрий день!\nФормула: x < 5 і y > 10\nalert(1)Текст <3> --> кінець',
  );
  assert.ok(!clean.includes('<script'));
  assert.ok(!clean.includes('<img'));
  assert.ok(!clean.includes('<v'));
});

// === url-validator.js ===
test('url-validator.js: валідація http/https, обфусковані схеми, відносні URL і битий percent-encoding', () => {
  assert.equal(validateVideoUrl('https://example.com/videos/karpaty.mp4').valid, true);
  assert.equal(validateVideoUrl('http://localhost:8080/test.webm').valid, true);

  assert.equal(validateVideoUrl('').errorCode, 'empty');
  assert.equal(validateVideoUrl('   ').errorCode, 'empty');
  assert.equal(validateVideoUrl('/media/local.mp4').errorCode, 'invalid');
  assert.equal(validateVideoUrl('http://').errorCode, 'invalid');
  assert.equal(validateVideoUrl('not-a-url').errorCode, 'invalid');

  for (const unsafe of [
    'javascript:alert(1)',
    '  JaVaScRiPt:alert(1)',
    'ja\tva\nscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'blob:https://example.com/123',
  ]) {
    const res = validateVideoUrl(unsafe);
    assert.equal(res.valid, false, `Має блокувати ${unsafe}`);
    assert.equal(res.errorCode, 'unsafe_protocol');
  }

  assert.equal(deriveTitleFromUrl('https://example.com/media/Kyiv_Evening-2026.mp4'), 'Kyiv Evening 2026');
  // Битий percent-encoding не має падати
  assert.equal(deriveTitleFromUrl('https://example.com/media/%E0%A4%A.mp4'), 'Відео за посиланням');
});

// === storage.js ===
test('storage.js: безпечна робота при винятках localStorage і некоректному JSON', () => {
  const brokenBackend = {
    getItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
    removeItem() {
      throw new Error('SecurityError');
    },
  };

  const storage = createStorage(brokenBackend);
  assert.equal(storage.setItem('k1', 'v1'), false);
  assert.equal(storage.getItem('k1'), 'v1');
  storage.removeItem('k1');
  assert.equal(storage.getItem('k1'), null);

  const memMap = new Map([['bad-json', '{broken']]);
  const workingStorage = createStorage({
    getItem: (k) => (memMap.has(k) ? memMap.get(k) : null),
    setItem: (k, v) => memMap.set(k, v),
    removeItem: (k) => memMap.delete(k),
  });
  assert.deepEqual(workingStorage.getJson('bad-json', { ok: true }), { ok: true });
  workingStorage.setJson('good', { a: 1 });
  assert.deepEqual(workingStorage.getJson('good', null), { a: 1 });
});

// === store.js ===
test('store.js: стійкість до пошкоджених даних у localStorage (B-5, M-2)', () => {
  const corruptedMap = new Map([
    [
      STORAGE_KEYS.SETTINGS,
      JSON.stringify({
        volume: 'corrupted',
        muted: 'yes',
        playbackRate: 99,
        subtitleSize: 'giant',
        subtitleBg: '999',
      }),
    ],
    [
      STORAGE_KEYS.BOOKMARKS,
      JSON.stringify({
        'builtin-carpathians': [
          null,
          'garbage',
          { id: 'bad-time', time: 'NaN', note: 'x' },
          { id: 'neg-time', time: -10, note: 'y' },
          { id: 'valid-1', time: 5.9, note: '  Світанок  ' },
        ],
        __proto__: [{ id: 'polluted', time: 1, note: 'bad' }],
      }),
    ],
  ]);

  const storage = createStorage({
    getItem: (k) => (corruptedMap.has(k) ? corruptedMap.get(k) : null),
    setItem: (k, v) => corruptedMap.set(k, v),
    removeItem: (k) => corruptedMap.delete(k),
  });

  const store = createStore({ storage });
  const { settings } = store.getState();

  assert.equal(settings.volume, DEFAULT_SETTINGS.volume, 'Пошкоджений volume має відновлюватись до 0.85, а не 0');
  assert.equal(settings.muted, false);
  assert.equal(settings.playbackRate, 1);
  assert.equal(settings.subtitleSize, 'medium');
  assert.equal(settings.subtitleBg, '85');

  const bookmarks = store.getBookmarks('builtin-carpathians');
  assert.equal(bookmarks.length, 1);
  assert.deepEqual(bookmarks[0], { id: 'valid-1', time: 5, note: 'Світанок' });
  assert.deepEqual(store.getBookmarks('__proto__'), []);
});

test('store.js: плейлист, defense-in-depth addUrlVideo, Undo dedup, очищення pending ObjectURL і A–B межі (B-3, B-7, M-10)', () => {
  const memMap = new Map();
  const mockStorage = createStorage({
    getItem: (k) => (memMap.has(k) ? memMap.get(k) : null),
    setItem: (k, v) => memMap.set(k, v),
    removeItem: (k) => memMap.delete(k),
  });
  const revokedUrls = [];
  const store = createStore({
    storage: mockStorage,
    revokeObjectURL: (url) => revokedUrls.push(url),
  });

  // 1. Вбудовані відео та активні українські субтитри
  assert.equal(store.getState().playlist.length, BUILTIN_VIDEOS.length);
  const first = store.getCurrentVideo();
  assert.equal(first.activeSubtitleId, 'sub-carpathians-uk');
  assert.equal(getActiveChapterIndex(first, 6.2), 1);
  assert.equal(store.removeVideo(first.id), null);

  // 2. Defense-in-depth у addUrlVideo (M-10)
  assert.equal(store.addUrlVideo({ url: 'javascript:alert(1)', title: 'XSS' }), null);
  const urlItem = store.addUrlVideo({ url: 'https://example.com/film.mp4', title: 'Фільм' });
  assert.ok(urlItem);
  store.finalizeRemovedVideo(store.removeVideo(urlItem.id).removed);

  // 3. Локальне відео + субтитри + закладка + Undo dedup + очищення закладок при finalize (M-10)
  const [localVideo] = store.addLocalVideos([
    { title: 'Мій ролик', src: 'blob:http://localhost/video-1', isObjectUrl: true },
  ]);
  localVideo.poster = 'blob:http://localhost/poster-1';
  store.addSubtitleTrack(localVideo.id, {
    label: 'Мої субтитри',
    src: 'blob:http://localhost/sub-1',
    isObjectUrl: true,
  });
  const bmLocal = store.addBookmark(localVideo.id, 3, 'Тест');
  assert.equal(bmLocal.status, 'added');

  const removedSnap = store.removeVideo(localVideo.id);
  assert.equal(revokedUrls.length, 0);

  // Відновлення (Undo) + повторний виклик не створює дублікат (M-10)
  assert.equal(store.restoreVideo(removedSnap), true);
  assert.equal(store.restoreVideo(removedSnap), false);

  // Видалення та фіналізація звільняє відео, постер, субтитри та закладки
  const removedAgain = store.removeVideo(localVideo.id);
  store.finalizeRemovedVideo(removedAgain.removed);
  assert.deepEqual(revokedUrls, [
    'blob:http://localhost/video-1',
    'blob:http://localhost/poster-1',
    'blob:http://localhost/sub-1',
  ]);
  assert.deepEqual(store.getBookmarks(localVideo.id), []);

  // 4. B-3: cleanupAllObjectUrls звільняє також відео у вікні Undo (pendingRemovalVideos)
  const [pendingVideo] = store.addLocalVideos([
    { title: 'У вікні Undo', src: 'blob:http://localhost/pending-video', isObjectUrl: true },
  ]);
  store.removeVideo(pendingVideo.id);
  store.cleanupAllObjectUrls();
  assert.ok(revokedUrls.includes('blob:http://localhost/pending-video'));

  // 5. Закладки: дедуплікація та повторний restoreBookmark (M-10)
  const bm1 = store.addBookmark(first.id, 12.7, '');
  assert.equal(store.addBookmark(first.id, 12.1, '').status, 'duplicate');
  const removedBm = store.removeBookmark(first.id, bm1.bookmark.id);
  assert.equal(store.restoreBookmark(first.id, removedBm), true);
  assert.equal(store.restoreBookmark(first.id, removedBm), false);

  // 6. B-7: A–B цикл обмежений maxDuration, ігнорує NaN, скидається при зміні відео
  store.selectVideo(first.id);
  store.setPointA(17.9, 18);
  store.setPointB(17.95, 18);
  assert.deepEqual(store.getState().abLoop, { a: 17.5, b: 18 });

  store.setPointA(Number.NaN, 18);
  assert.deepEqual(store.getState().abLoop, { a: 17.5, b: 18 });

  store.selectNext();
  assert.deepEqual(store.getState().abLoop, { a: null, b: null });

  // 7. Тема
  store.setTheme('dark');
  assert.equal(mockStorage.getItem(STORAGE_KEYS.THEME), 'dark');
  store.setTheme('system');
  assert.equal(mockStorage.getItem(STORAGE_KEYS.THEME), null);
});

// === controller.js: маршрутизація гарячих клавіш (B-2, L-3, L-8) ===
test('controller.js: classifyShortcutEvent на <input type="range">, текстових полях і фолбек-поповері', () => {
  // На <input type="range"> хоткеї плеєра працюють, а стрілки/Home/End лишаються слайдеру
  assert.equal(
    classifyShortcutEvent({ code: 'Space', key: ' ' }, { targetTag: 'INPUT', targetInputType: 'range' }),
    'handle',
  );
  assert.equal(
    classifyShortcutEvent({ code: 'KeyF', key: 'а' }, { targetTag: 'INPUT', targetInputType: 'range' }),
    'handle',
  );
  assert.equal(
    classifyShortcutEvent({ code: 'ArrowRight', key: 'ArrowRight' }, { targetTag: 'INPUT', targetInputType: 'range' }),
    'ignore',
  );
  assert.equal(
    classifyShortcutEvent({ code: 'Home', key: 'Home' }, { targetTag: 'INPUT', targetInputType: 'range' }),
    'ignore',
  );

  // Текстові інпути, textarea, select, contenteditable блокують усе
  assert.equal(
    classifyShortcutEvent({ code: 'KeyK', key: 'k' }, { targetTag: 'INPUT', targetInputType: 'text' }),
    'ignore',
  );
  assert.equal(
    classifyShortcutEvent({ code: 'Space', key: ' ' }, { targetTag: 'DIV', targetIsContentEditable: true }),
    'ignore',
  );

  // Чекбокс залишає Space нативному перемикачу, але пропускає F
  assert.equal(
    classifyShortcutEvent({ code: 'Space', key: ' ' }, { targetTag: 'INPUT', targetInputType: 'checkbox' }),
    'ignore',
  );
  assert.equal(
    classifyShortcutEvent({ code: 'KeyF', key: 'f' }, { targetTag: 'INPUT', targetInputType: 'checkbox' }),
    'handle',
  );

  // Фолбек-поповер: Escape закриває поповер навіть коли фокус на <input type="radio">
  assert.equal(
    classifyShortcutEvent(
      { code: 'Escape', key: 'Escape' },
      {
        targetTag: 'INPUT',
        targetInputType: 'radio',
        isSettingsPopoverOpen: true,
        supportsNativePopover: false,
      },
    ),
    'close-popover-fallback',
  );

  // Відкритий #shortcuts-dialog закривається по '?' (і EN, і UA)
  assert.equal(
    classifyShortcutEvent(
      { code: 'Digit7', key: '?', shiftKey: true },
      { hasOpenDialog: true, isShortcutsDialogOpen: true },
    ),
    'close-shortcuts',
  );
  // Shift+7 на англійській розкладці ('&') НЕ закриває довідку (L-8)
  assert.equal(
    classifyShortcutEvent(
      { code: 'Digit7', key: '&', shiftKey: true },
      { hasOpenDialog: true, isShortcutsDialogOpen: true },
    ),
    'ignore',
  );
});

test('controller.js + store.js: резервні WebM-потоки (fallbackSrc) і вибір кодека resolvePlayableSource', () => {
  // Усі 3 вбудовані відео мають .webm резерв
  for (const video of BUILTIN_VIDEOS) {
    assert.ok(video.src.endsWith('.mp4'), `${video.id} має основне .mp4 джерело`);
    assert.ok(video.fallbackSrc && video.fallbackSrc.endsWith('.webm'), `${video.id} має резервне .webm джерело`);
  }

  const sample = BUILTIN_VIDEOS[0];

  // Браузер із підтримкою H.264 (iPhone 11, iPad, Android, Chrome, Safari, Edge) обирає MP4
  assert.equal(
    resolvePlayableSource(sample, () => 'probably'),
    'media/carpathians-dawn.mp4',
  );
  assert.equal(
    resolvePlayableSource(sample, () => 'maybe'),
    'media/carpathians-dawn.mp4',
  );

  // Збірка без H.264 (наприклад, відкритий Electron) автоматично перемикається на WebM
  assert.equal(
    resolvePlayableSource(sample, () => ''),
    'media/carpathians-dawn.webm',
  );

  // Відео без fallbackSrc завжди повертає video.src
  assert.equal(
    resolvePlayableSource({ src: 'blob:http://localhost/local.mp4' }, () => ''),
    'blob:http://localhost/local.mp4',
  );

  // Порожнє/некоректне відео повертає порожній рядок без винятків
  assert.equal(resolvePlayableSource(null, () => ''), '');
  assert.equal(resolvePlayableSource({}, () => ''), '');
});

test('controller.js: фікс Shift+Slash на українській Windows-розкладці (кома НЕ відкриває/закриває довідку)', () => {
  // Українська Windows-розкладка: Shift + Slash дає кому ',' — НЕ має вважатися '?'
  assert.equal(
    classifyShortcutEvent(
      { code: 'Slash', key: ',', shiftKey: true },
      { hasOpenDialog: true, isShortcutsDialogOpen: true },
    ),
    'ignore',
  );

  // Англійська розкладка: Shift + Slash дає '?' — закриває довідку
  assert.equal(
    classifyShortcutEvent(
      { code: 'Slash', key: '?', shiftKey: true },
      { hasOpenDialog: true, isShortcutsDialogOpen: true },
    ),
    'close-shortcuts',
  );

  // Українська розкладка: Shift + Digit7 дає '?' — закриває довідку
  assert.equal(
    classifyShortcutEvent(
      { code: 'Digit7', key: '?', shiftKey: true },
      { hasOpenDialog: true, isShortcutsDialogOpen: true },
    ),
    'close-shortcuts',
  );
});

test('store.js: Resume Playback (vydyvo-progress, LRU 50, санітизація) та стабільні ключі локальних файлів (name+size)', () => {
  const memMap = new Map([
    [
      STORAGE_KEYS.PROGRESS,
      JSON.stringify({
        'builtin-carpathians': { time: 7.456, duration: 18, updatedAt: 1000 },
        badNull: null,
        badNeg: { time: -5, duration: 10, updatedAt: 2000 },
        badNaN: { time: 'NaN', duration: 10, updatedAt: 3000 },
        __proto__: { time: 5, duration: 10, updatedAt: 4000 },
      }),
    ],
  ]);

  const storage = createStorage({
    getItem: (k) => (memMap.has(k) ? memMap.get(k) : null),
    setItem: (k, v) => memMap.set(k, v),
    removeItem: (k) => memMap.delete(k),
  });

  const store = createStore({ storage });

  // Санітизація завантаженого прогресу
  assert.deepEqual(store.getSavedProgress('builtin-carpathians'), {
    time: 7.46,
    duration: 18,
    updatedAt: 1000,
  });
  assert.equal(store.getSavedProgress('badNull'), null);
  assert.equal(store.getSavedProgress('badNeg'), null);
  assert.equal(store.getSavedProgress('badNaN'), null);
  assert.equal(store.getSavedProgress('__proto__'), null);

  // Стабільний ключ для локального файлу за name + size
  const [fileRun1] = store.addLocalVideos([
    {
      title: 'Лекція 1',
      src: 'blob:http://localhost/run-1',
      fileName: 'Lecture_01.mp4',
      fileSize: 1048576,
    },
  ]);
  const stableKey = getStableVideoKey(fileRun1);
  assert.equal(stableKey, 'local:Lecture_01.mp4:1048576');

  store.saveProgress(stableKey, 125.4, 600);
  store.addBookmark(stableKey, 60, 'Важлива формула');

  // При повторному відкритті того самого файлу ключ збігається — прогрес і закладки на місці!
  const [fileRun2] = store.addLocalVideos([
    {
      title: 'Лекція 1',
      src: 'blob:http://localhost/run-2',
      fileName: 'Lecture_01.mp4',
      fileSize: 1048576,
    },
  ]);
  assert.equal(getStableVideoKey(fileRun2), stableKey);
  assert.equal(store.getSavedProgress(getStableVideoKey(fileRun2)).time, 125.4);
  assert.equal(store.getBookmarks(getStableVideoKey(fileRun2)).length, 1);

  // Очищення прогресу (як при ended)
  assert.equal(store.clearProgress(stableKey), true);
  assert.equal(store.getSavedProgress(stableKey), null);

  // Обмеження LRU до MAX_PROGRESS_ENTRIES (50 записів)
  for (let i = 0; i < MAX_PROGRESS_ENTRIES + 12; i += 1) {
    store.saveProgress(`vid-${i}`, 10 + i, 100);
  }
  const savedKeys = Object.keys(store.getState().progressByVideo);
  assert.equal(savedKeys.length, MAX_PROGRESS_ENTRIES);
});

// === v1.2.0: ASS/SSA, SBV, CP1251/UTF-16 декодер, HLS, subtitleOffset, формати та редагування закладок ===
test('subtitles.js (v1.2.0): convertAssToVtt, convertSbvToVtt та decodeSubtitleBytes (реальний sample-cp1251.srt)', () => {
  // 1. Реальний ASS файл media/sample-subtitles.ass
  const assPath = resolve(process.cwd(), 'media/sample-subtitles.ass');
  const assText = readFileSync(assPath, 'utf8');
  const parsedAss = parseSubtitleFileContent(assText, 'sample-subtitles.ass');
  assert.equal(parsedAss.format, 'ass');
  assert.ok(parsedAss.vttContent.startsWith('WEBVTT\n\n'));
  assert.ok(parsedAss.vttContent.includes('00:00:00.500 --> 00:00:05.500'));
  assert.ok(parsedAss.vttContent.includes('Підтримка формату ASS/SSA у плеєрі «Видиво».\nЧиста українська кирилиця'));
  assert.ok(!parsedAss.vttContent.includes('{\\an8}'));
  assert.ok(!parsedAss.vttContent.includes('{\\i1}'));

  // Перевернутий ASS таймкод має ігноруватися, \h -> пробіл
  const assEdge = convertAssToVtt(
    '[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n' +
      'Dialogue: 0,0:00:05.00,0:00:02.00,Default,,0,0,0,,Поганий\n' +
      'Dialogue: 0,0:00:01.00,0:00:03.25,Default,,0,0,0,,Слово\\hодин\\nСлово два',
  );
  assert.ok(!assEdge.includes('Поганий'));
  assert.ok(assEdge.includes('00:00:01.000 --> 00:00:03.250\nСлово один\nСлово два'));

  // 2. YouTube SBV формат (.sbv)
  const sbvRaw = [
    '0:00:01.500,0:00:05.000',
    'Перша репліка YouTube SBV',
    'Другий рядок',
    '',
    '0:00:08.000,0:00:06.000',
    'Невалідний інтервал',
    '',
    '0:00:06.100,0:00:09.250',
    'Слава Україні!',
  ].join('\n');
  const sbvVtt = convertSbvToVtt(sbvRaw);
  assert.ok(sbvVtt.startsWith('WEBVTT\n\n'));
  assert.ok(sbvVtt.includes('00:00:01.500 --> 00:00:05.000\nПерша репліка YouTube SBV\nДругий рядок'));
  assert.ok(!sbvVtt.includes('Невалідний інтервал'));
  assert.ok(sbvVtt.includes('00:00:06.100 --> 00:00:09.250\nСлава Україні!'));

  // 3. Автодекодування Windows-1251 (реальний media/sample-cp1251.srt)
  const cp1251Path = resolve(process.cwd(), 'media/sample-cp1251.srt');
  const cp1251Bytes = readFileSync(cp1251Path);
  const decodedCp1251 = decodeSubtitleBytes(cp1251Bytes);
  assert.ok(/[А-Яа-яІіЇїЄєҐґ]{4,}/.test(decodedCp1251), 'Має коректно декодувати українську кирилицю Windows-1251');
  const cp1251Parsed = parseSubtitleFileContent(decodedCp1251, 'sample-cp1251.srt');
  assert.equal(cp1251Parsed.format, 'srt');
  assert.ok(cp1251Parsed.vttContent.startsWith('WEBVTT\n\n'));

  // UTF-16LE BOM декодування
  const utf16Bytes = new Uint8Array([0xff, 0xfe, 0x41, 0x00, 0x42, 0x00]);
  assert.equal(decodeSubtitleBytes(utf16Bytes), 'AB');
});

test('controller.js + subtitles.js + store.js (v1.2.0): isHlsSource, subtitleOffset, detectMediaFormat та редагування закладок', () => {
  // isHlsSource
  assert.equal(isHlsSource('media/hls/carpathians.m3u8'), true);
  assert.equal(isHlsSource('https://cdn.example.com/live/stream.M3U8?token=abc#t=10'), true);
  assert.equal(isHlsSource('media/carpathians-dawn.mp4'), false);
  assert.equal(isHlsSource('https://example.com/video.mp4?next=stream.m3u8'), false);
  assert.equal(isHlsSource(''), false);
  assert.equal(isHlsSource(null), false);

  // Зсув синхронізації субтитрів (getOffsetActiveCues)
  const cues = [
    { startTime: 2.0, endTime: 4.0, text: 'Репліка 1' },
    { startTime: 5.0, endTime: 7.0, text: 'Репліка 2' },
  ];
  // Без зсуву о 3.0 с активна Репліка 1
  assert.deepEqual(getOffsetActiveCues(cues, 3.0, 0).map((c) => c.text), ['Репліка 1']);
  // Із затримкою +1.5 с о 3.0 с Репліка 1 ще не почалась (почнеться о 3.5 с)
  assert.deepEqual(getOffsetActiveCues(cues, 3.0, 1.5), []);
  assert.deepEqual(getOffsetActiveCues(cues, 4.5, 1.5).map((c) => c.text), ['Репліка 1']);
  // З випередженням -1.0 с о 1.5 с Репліка 1 уже активна (1.0..3.0 с)
  assert.deepEqual(getOffsetActiveCues(cues, 1.5, -1.0).map((c) => c.text), ['Репліка 1']);

  // detectMediaFormat
  assert.equal(detectMediaFormat({ src: 'media/hls/carpathians.m3u8' }), 'HLS');
  assert.equal(detectMediaFormat({ src: 'media/carpathians-dawn.mp4' }), 'MP4');
  assert.equal(detectMediaFormat({ src: 'media/carpathians-dawn.webm' }), 'WebM');
  assert.equal(detectMediaFormat({ fileName: 'movie.mkv', src: 'blob:http://localhost/1' }), 'MKV');
  assert.equal(detectMediaFormat({ fileName: 'sample-ambient.mp3', src: 'blob:http://localhost/2' }), 'Аудіо');

  // Збереження subtitleOffset, візуальних налаштувань і редагування нотатки закладки у store
  const memMap = new Map();
  const storage = createStorage({
    getItem: (k) => (memMap.has(k) ? memMap.get(k) : null),
    setItem: (k, v) => memMap.set(k, v),
    removeItem: (k) => memMap.delete(k),
  });
  const store = createStore({ storage });

  store.updateSettings({ subtitleOffset: 6.5, brightness: 115, contrast: 90, videoFit: 'cover' });
  assert.equal(store.getState().settings.subtitleOffset, 5);
  assert.equal(store.getState().settings.brightness, 115);
  assert.equal(store.getState().settings.contrast, 90);
  assert.equal(store.getState().settings.videoFit, 'cover');

  const addedBm = store.addBookmark('builtin-carpathians', 10, 'Стара нотатка');
  const updatedBm = store.updateBookmarkNote('builtin-carpathians', addedBm.bookmark.id, 'Оновлена нотатка');
  assert.equal(updatedBm.note, 'Оновлена нотатка');
  assert.equal(store.getBookmarks('builtin-carpathians')[0].note, 'Оновлена нотатка');
});

// === v1.3.0: TTML/DFXP, LRC, MicroDVD (.sub), KOI8-U, M3U, XSPF, DASH/FLV/MPEG-TS ===
test('subtitles.js (v1.3.0): convertTtmlToVtt, convertLrcToVtt, convertMicroDvdToVtt та KOI8-U декодер', () => {
  // 1. TTML / DFXP (реальний media/sample-subtitles.ttml + вкладені теги, <br/>, dur, offset-time)
  const ttmlPath = resolve(process.cwd(), 'media/sample-subtitles.ttml');
  const ttmlText = readFileSync(ttmlPath, 'utf8');
  const parsedTtml = parseSubtitleFileContent(ttmlText, 'sample-subtitles.ttml');
  assert.equal(parsedTtml.format, 'ttml');
  assert.ok(parsedTtml.vttContent.startsWith('WEBVTT\n\n'));
  assert.ok(parsedTtml.vttContent.includes('00:00:00.500 --> 00:00:05.500\nПідтримка стандарту TTML / DFXP у плеєрі «Видиво».'));
  assert.ok(parsedTtml.vttContent.includes('00:00:06.000 --> 00:00:12.000\nТелевізійні та стримінгові XML-субтитри українською.'));

  const ttmlEdge = convertTtmlToVtt(
    '<tt><body><div>' +
      '<p begin="1.5s" dur="2.5s"><span>Привіт</span><br/><b>Карпати &amp; Київ</b></p>' +
      '<p begin="00:00:10.000" end="00:00:05.000">Перевернутий інтервал</p>' +
      '</div></body></tt>',
  );
  assert.ok(ttmlEdge.includes('00:00:01.500 --> 00:00:04.000\nПривіт\nКарпати & Київ'));
  assert.ok(!ttmlEdge.includes('Перевернутий інтервал'));
  assert.ok(!ttmlEdge.includes('<span>'));
  assert.throws(() => convertTtmlToVtt('<tt><body></body></tt>'));

  // 2. LRC (реальний media/sample-lyrics.lrc + кілька таймкодів + останній рядок +4 с)
  const lrcPath = resolve(process.cwd(), 'media/sample-lyrics.lrc');
  const lrcText = readFileSync(lrcPath, 'utf8');
  const parsedLrc = parseSubtitleFileContent(lrcText, 'sample-lyrics.lrc');
  assert.equal(parsedLrc.format, 'lrc');
  assert.ok(parsedLrc.vttContent.startsWith('WEBVTT\n\n'));
  assert.ok(parsedLrc.vttContent.includes('00:00:00.500 --> 00:00:04.000\nТихий ранок прокидається над горами'));
  assert.ok(parsedLrc.vttContent.includes('00:00:04.000 --> 00:00:08.000\nСинхронний текст LRC у відеоплеєрі «Видиво»'));

  const lrcMulti = convertLrcToVtt('[00:01.00][00:10.00]Приспів!\n[00:04.50]Куплет\n[00:07.00]');
  assert.ok(lrcMulti.includes('00:00:01.000 --> 00:00:04.500\nПриспів!'));
  assert.ok(lrcMulti.includes('00:00:04.500 --> 00:00:07.000\nКуплет'));
  assert.ok(lrcMulti.includes('00:00:10.000 --> 00:00:14.000\nПриспів!'));
  assert.throws(() => convertLrcToVtt('[ti:Лише метадані]'));

  // 3. MicroDVD (.sub) — реальний media/sample-microdvd.sub + кастомний fps + заголовок {1}{1}25
  const subPath = resolve(process.cwd(), 'media/sample-microdvd.sub');
  const subText = readFileSync(subPath, 'utf8');
  const parsedSub = parseSubtitleFileContent(subText, 'sample-microdvd.sub');
  assert.equal(parsedSub.format, 'sub');
  assert.ok(parsedSub.vttContent.startsWith('WEBVTT\n\n'));
  assert.ok(parsedSub.vttContent.includes('00:00:00.480 --> 00:00:05.400\nПеревірка MicroDVD (.sub) у плеєрі «Видиво»\nПідтримка класичних субтитрів'));
  assert.ok(parsedSub.vttContent.includes('00:00:06.000 --> 00:00:12.000\nАвтоматичний перерахунок кадрів у таймкоди WebVTT'));

  const subEdge = convertMicroDvdToVtt('{1}{1}25\n{50}{25}Поганий\n{25}{75}{y:i}Рядок 1|Рядок 2', 30);
  assert.ok(!subEdge.includes('Поганий'));
  assert.ok(subEdge.includes('00:00:01.000 --> 00:00:03.000\nРядок 1\nРядок 2'));
  assert.throws(() => convertMicroDvdToVtt('Невалідний текст без кадрів'));

  // 4. Автовизначення KOI8-U (український рядок «привіт український плеєр видиво» у байтах KOI8-U)
  // У KOI8-U: п=0xD0 р=0xD2 и=0xC9 в=0xD7 і=0xA6 т=0xD4 у=0xD5 к=0xCB а=0xC1 ї=0xA7 н=0xCE с=0xD3 ь=0xD8 й=0xCA л=0xCC е=0xC5 є=0xA4 д=0xC4 о=0xCF
  const koi8uBytes = new Uint8Array([
    0xd0, 0xd2, 0xc9, 0xd7, 0xa6, 0xd4, 0x20, // привіт
    0xd5, 0xcb, 0xd2, 0xc1, 0xa7, 0xce, 0xd3, 0xd8, 0xcb, 0xc9, 0xca, 0x20, // український
    0xd0, 0xcc, 0xc5, 0xa4, 0xd2, 0x20, // плеєр
    0xd7, 0xc9, 0xc4, 0xc9, 0xd7, 0xcf, // видиво
  ]);
  const decodedKoi8u = decodeSubtitleBytes(koi8uBytes);
  assert.equal(decodedKoi8u, 'привіт український плеєр видиво');
});

test('playlists.js (v1.3.0): parseM3uPlaylist та parseXspfPlaylist (реальні файли, XSS-захист, фільтрація небезпечних URL)', () => {
  // 1. Реальний media/sample-playlist.m3u
  const m3uPath = resolve(process.cwd(), 'media/sample-playlist.m3u');
  const m3uText = readFileSync(m3uPath, 'utf8');
  const m3uItems = parseM3uPlaylist(m3uText);
  assert.equal(m3uItems.length, 2);
  assert.deepEqual(m3uItems[0], {
    title: 'Карпати (HLS потік)',
    url: 'http://127.0.0.1:4173/media/hls/carpathians.m3u8',
    duration: 18,
  });
  assert.deepEqual(m3uItems[1], {
    title: 'Вечірній Київ (MP4)',
    url: 'http://127.0.0.1:4173/media/kyiv-evening.mp4',
    duration: 16,
  });

  // Фільтрація небезпечних схем + санітизація тегів + безпечні відносні шляхи
  const dirtyM3u = [
    '#EXTM3U',
    '#EXTINF:-1 tvg-logo="x",<script>alert(1)</script>Безпечний канал',
    'https://example.com/live/channel.m3u8',
    '#EXTINF:12,Атака JS',
    'javascript:alert(1)',
    '#EXTINF:12,Атака File',
    'file:///etc/passwd',
    '#EXTINF:12,Атака Data',
    'data:text/html,<script>alert(1)</script>',
    '#EXTINF:10,Відносний файл',
    'media/steppe-horizons.mp4',
  ].join('\n');
  const parsedDirtyM3u = parseM3uPlaylist(dirtyM3u);
  assert.equal(parsedDirtyM3u.length, 2);
  assert.equal(parsedDirtyM3u[0].title, 'alert(1)Безпечний канал');
  assert.ok(!parsedDirtyM3u[0].title.includes('<script'));
  assert.equal(parsedDirtyM3u[0].url, 'https://example.com/live/channel.m3u8');
  assert.equal(parsedDirtyM3u[0].duration, null);
  assert.equal(parsedDirtyM3u[1].url, 'media/steppe-horizons.mp4');

  // 2. Реальний media/sample-playlist.xspf
  const xspfPath = resolve(process.cwd(), 'media/sample-playlist.xspf');
  const xspfText = readFileSync(xspfPath, 'utf8');
  const xspfItems = parseXspfPlaylist(xspfText);
  assert.equal(xspfItems.length, 1);
  assert.deepEqual(xspfItems[0], {
    title: 'Степові обрії (XSPF)',
    url: 'http://127.0.0.1:4173/media/steppe-horizons.mp4',
    duration: null,
  });

  // XSPF із XSS, XML entities, CDATA, тривалістю та небезпечним location
  const dirtyXspf = `<?xml version="1.0" encoding="UTF-8"?>
  <playlist version="1" xmlns="http://xspf.org/ns/0/">
    <trackList>
      <track>
        <title><![CDATA[<b>Карпати &amp; Дніпро</b>]]></title>
        <location>https://example.com/dash/carpathians.mpd</location>
        <duration>18000</duration>
      </track>
      <track>
        <title>XSS</title>
        <location>javascript:alert(1)</location>
      </track>
      <track>
        <title>Локальний витік</title>
        <location>file:///etc/shadow</location>
      </track>
    </trackList>
  </playlist>`;
  const parsedDirtyXspf = parseXspfPlaylist(dirtyXspf);
  assert.equal(parsedDirtyXspf.length, 1);
  assert.equal(parsedDirtyXspf[0].title, 'Карпати & Дніпро');
  assert.equal(parsedDirtyXspf[0].url, 'https://example.com/dash/carpathians.mpd');
  assert.equal(parsedDirtyXspf[0].duration, 18);
});

test('controller.js + store.js (v1.3.0): isDashSource, isFlvSource, isMpegTsSource, detectMediaFormat та addImportedPlaylist', () => {
  // isDashSource
  assert.equal(isDashSource('media/dash/carpathians.mpd'), true);
  assert.equal(isDashSource('https://cdn.example.com/stream/manifest.MPD?token=1#t=5'), true);
  assert.equal(isDashSource('https://example.com/video.mp4?next=stream.mpd'), false);
  assert.equal(isDashSource(''), false);
  assert.equal(isDashSource(null), false);

  // isFlvSource
  assert.equal(isFlvSource('media/sample-carpathians.flv'), true);
  assert.equal(isFlvSource('https://cdn.example.com/live/video.FLV?k=v'), true);
  assert.equal(isFlvSource('media/carpathians-dawn.mp4'), false);
  assert.equal(isFlvSource(undefined), false);

  // isMpegTsSource
  assert.equal(isMpegTsSource('media/sample-carpathians.ts'), true);
  assert.equal(isMpegTsSource('https://cdn.example.com/broadcast/channel.M2TS?auth=1'), true);
  assert.equal(isMpegTsSource('media/carpathians-dawn.mp4'), false);
  assert.equal(isMpegTsSource('media/hls/carpathians.m3u8'), false);

  // detectMediaFormat для DASH, FLV, TS
  assert.equal(detectMediaFormat({ src: 'media/dash/carpathians.mpd' }), 'DASH');
  assert.equal(detectMediaFormat({ src: 'media/sample-carpathians.flv' }), 'FLV');
  assert.equal(detectMediaFormat({ src: 'media/sample-carpathians.ts' }), 'TS');
  assert.equal(detectMediaFormat({ fileName: 'movie.m2ts', src: 'blob:http://localhost/3' }), 'TS');

  // store.addImportedPlaylist
  const memMap = new Map();
  const storage = createStorage({
    getItem: (k) => (memMap.has(k) ? memMap.get(k) : null),
    setItem: (k, v) => memMap.set(k, v),
    removeItem: (k) => memMap.delete(k),
  });
  const store = createStore({ storage });
  const beforeLen = store.getState().playlist.length;
  const imported = store.addImportedPlaylist([
    { title: 'Канал 1', url: 'https://example.com/live.mpd', duration: 30 },
    { title: 'Небезпечний', url: 'javascript:alert(1)', duration: null },
    { title: 'Канал 2', url: 'media/sample-carpathians.flv', duration: 18 },
  ]);
  assert.equal(imported.length, 2);
  assert.equal(store.getState().playlist.length, beforeLen + 2);
  assert.equal(store.getCurrentVideo().id, imported[0].id);
  assert.equal(imported[0].sourceLabel, 'Плейлист');
  assert.equal(imported[0].sourceType, 'url');
  assert.equal(imported[1].sourceType, 'local');
});
