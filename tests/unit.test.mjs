import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  clamp,
  formatSpeedUk,
  formatTime,
  formatTimeRangeLabel,
  parseTimecode,
} from '../src/utils/time.js';
import {
  ALL_SUPPORTED_EXTENSIONS,
  AUDIO_EXTENSIONS,
  PLAYLIST_EXTENSIONS,
  SUBTITLE_EXTENSIONS,
  TRANSCODE_RECOMMENDED_EXTS,
  VIDEO_EXTENSIONS,
  isAudioExtension,
  isCueExtension,
  isMediaExtension,
  isPlaylistImportExtension,
  isSubtitleExtension,
  isTranscodeRecommended,
  stripMediaExtension,
} from '../src/utils/formats.js';
import {
  convertAqtToVtt,
  convertAssToVtt,
  convertJacoSubToVtt,
  convertLrcToVtt,
  convertMicroDvdToVtt,
  convertMpl2ToVtt,
  convertPjsToVtt,
  convertRealTextToVtt,
  convertSamiToVtt,
  convertSbvToVtt,
  convertSccToVtt,
  convertSpruceStlToVtt,
  convertSrtToVtt,
  convertSubViewer2ToVtt,
  convertTtmlToVtt,
  convertUsfToVtt,
  convertVplayerToVtt,
  decodeSubtitleBytes,
  getOffsetActiveCues,
  normalizeVtt,
  parseSubtitleFileContent,
  sanitizeCueText,
  stripBom,
} from '../src/utils/subtitles.js';
import {
  parseAsxWplPlaylist,
  parseB4sPlaylist,
  parseCueSheet,
  parseM3uPlaylist,
  parsePlsPlaylist,
  parseSmilPlaylist,
  parseXspfPlaylist,
} from '../src/utils/playlists.js';
import {
  decodeRetroAudioToWav,
  encodePcmToWav,
  isBrowserRetroAudio,
} from '../src/utils/retro-audio.js';
import { decodeFlic, isBrowserRetroVideo } from '../src/utils/retro-video.js';
import { deriveTitleFromUrl, validateVideoUrl } from '../src/utils/url-validator.js';
import {
  DEFAULT_GAMEPAD_DEBOUNCE_MS,
  GAMEPAD_BUTTON_ACTIONS,
  collectTriggeredGamepadActions,
} from '../src/utils/gamepad.js';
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
  assert.equal(detectMediaFormat({ fileName: 'sample-ambient.mp3', src: 'blob:http://localhost/2' }), 'MP3');
  assert.equal(detectMediaFormat({ isAudio: true, src: 'blob:http://localhost/unknown' }), 'Аудіо');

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

// === v1.4.0: «Усі існуючі формати» — formats.js, 14 форматів субтитрів + 7 кодувань, PLS/ASX/WPL/CUE ===
test('formats.js (v1.4.0): єдиний реєстр (40+ відео, 25+ аудіо, 14 субтитрів, 5 плейлистів + CUE) та detectMediaFormat', () => {
  assert.ok(VIDEO_EXTENSIONS.length >= 40, `Очікувалось >= 40 відеоформатів, є ${VIDEO_EXTENSIONS.length}`);
  assert.ok(AUDIO_EXTENSIONS.length >= 25, `Очікувалось >= 25 аудіоформатів, є ${AUDIO_EXTENSIONS.length}`);
  assert.ok(SUBTITLE_EXTENSIONS.length >= 16, `Очікувалось >= 16 розширень субтитрів, є ${SUBTITLE_EXTENSIONS.length}`);
  assert.ok(PLAYLIST_EXTENSIONS.length >= 7, `Очікувалось >= 7 розширень плейлистів/CUE, є ${PLAYLIST_EXTENSIONS.length}`);
  assert.ok(TRANSCODE_RECOMMENDED_EXTS.includes('.avi'));
  assert.ok(TRANSCODE_RECOMMENDED_EXTS.includes('.wmv'));
  assert.ok(TRANSCODE_RECOMMENDED_EXTS.includes('.dts'));

  const expectedBadges = [
    ['clip.mp4', 'MP4'],
    ['clip.webm', 'WebM'],
    ['clip.mkv', 'MKV'],
    ['clip.mov', 'MOV'],
    ['live.m3u8', 'HLS'],
    ['live.mpd', 'DASH'],
    ['clip.flv', 'FLV'],
    ['clip.f4v', 'FLV'],
    ['clip.m2ts', 'TS'],
    ['clip.mts', 'TS'],
    ['movie.avi', 'AVI'],
    ['movie.divx', 'AVI'],
    ['movie.wmv', 'WMV'],
    ['dvd.vob', 'VOB'],
    ['old.mpeg', 'MPG'],
    ['phone.3gp', '3GP'],
    ['broadcast.mxf', 'MXF'],
    ['real.rmvb', 'RMVB'],
    ['track.mp3', 'MP3'],
    ['lossless.flac', 'FLAC'],
    ['studio.wav', 'WAV'],
    ['music.aac', 'AAC'],
    ['voice.opus', 'Opus'],
    ['legacy.wma', 'WMA'],
    ['mac.aiff', 'AIFF'],
    ['cinema.ac3', 'AC3'],
    ['surround.dts', 'DTS'],
    ['monkey.ape', 'APE'],
  ];
  for (const [fileName, badge] of expectedBadges) {
    assert.equal(detectMediaFormat({ fileName }), badge, `${fileName} → ${badge}`);
  }
  assert.equal(detectMediaFormat({ isAudio: true, src: 'blob:http://localhost/stream' }), 'Аудіо');

  assert.equal(isAudioExtension('album/song.flac'), true);
  assert.equal(isAudioExtension('album/song.dts'), true);
  assert.equal(isMediaExtension('movie.rmvb'), true);
  assert.equal(isSubtitleExtension('captions.smi'), true);
  assert.equal(isSubtitleExtension('captions.scc'), true);
  assert.equal(isPlaylistImportExtension('radio.pls'), true);
  assert.equal(isPlaylistImportExtension('list.asx'), true);
  assert.equal(isPlaylistImportExtension('list.wpl'), true);
  assert.equal(isPlaylistImportExtension('live.m3u8'), false);
  assert.equal(isCueExtension('album.cue'), true);
  assert.equal(isTranscodeRecommended('film.avi'), true);
  assert.equal(isTranscodeRecommended('film.mp4'), false);
  assert.equal(stripMediaExtension('Карпати_4K.mxf'), 'Карпати_4K');
});

test('subtitles.js (v1.4.0): 7 нових форматів (SAMI, MPL2, SubViewer 2.0, Spruce STL, RealText, JACOsub, SCC) + ISO-8859-5 та IBM866', () => {
  // 1. SAMI (.smi / .sami)
  const samiRaw = `
    <SAMI>
      <HEAD><STYLE TYPE="text/css"><!-- P { color: white; } --></STYLE></HEAD>
      <BODY>
        <SYNC Start=1000><P Class=UKCC><b>Привіт, Карпати!</b><br/>Другий рядок &amp; сонце</P></SYNC>
        <SYNC Start=4500><P Class=UKCC>&nbsp;</P></SYNC>
        <SYNC Start=6000><P Class=UKCC><script>alert(1)</script>Фінальна репліка</P></SYNC>
      </BODY>
    </SAMI>`;
  const samiParsed = parseSubtitleFileContent(samiRaw, 'movie.smi');
  assert.equal(samiParsed.format, 'sami');
  assert.ok(samiParsed.vttContent.startsWith('WEBVTT\n\n'));
  assert.ok(samiParsed.vttContent.includes('00:00:01.000 --> 00:00:04.500\nПривіт, Карпати!\nДругий рядок & сонце'));
  assert.ok(samiParsed.vttContent.includes('00:00:06.000 --> 00:00:10.000\nalert(1)Фінальна репліка'));
  assert.ok(!samiParsed.vttContent.includes('<script'));
  assert.throws(() => convertSamiToVtt('<SAMI><BODY></BODY></SAMI>'));

  // 2. MPL2 (.txt) — десяті частки секунди + збереження автодетекту не-MPL2 .txt
  const mpl2Raw = '[15][45]/Перший рядок MPL2|Другий рядок\n[50][85]Слава Україні!';
  const mpl2Parsed = parseSubtitleFileContent(mpl2Raw, 'film.txt');
  assert.equal(mpl2Parsed.format, 'mpl2');
  assert.ok(mpl2Parsed.vttContent.includes('00:00:01.500 --> 00:00:04.500\nПерший рядок MPL2\nДругий рядок'));
  assert.ok(mpl2Parsed.vttContent.includes('00:00:05.000 --> 00:00:08.500\nСлава Україні!'));
  assert.throws(() => convertMpl2ToVtt('[50][20]Інвертований'));

  // 3. SubViewer 2.0 (.sub) — авторозрізнення з MicroDVD (.sub)
  const subViewerRaw = [
    '[INFORMATION]',
    '[TITLE]Тест Видиво',
    '[SUBTITLE]',
    '00:00:01.00,00:00:05.00',
    'Перший рядок[br]Другий рядок',
    '',
    '00:00:06.50,00:00:09.25',
    'SubViewer 2.0 працює!',
  ].join('\n');
  const svParsed = parseSubtitleFileContent(subViewerRaw, 'movie.sub');
  assert.equal(svParsed.format, 'subviewer');
  assert.ok(svParsed.vttContent.includes('00:00:01.000 --> 00:00:05.000\nПерший рядок\nДругий рядок'));
  assert.ok(svParsed.vttContent.includes('00:00:06.500 --> 00:00:09.250\nSubViewer 2.0 працює!'));
  assert.throws(() => convertSubViewer2ToVtt('[INFORMATION]\nБез таймкодів'));

  // 4. Spruce STL (.stl)
  const stlRaw = [
    '// Коментар Spruce STL',
    '$FontName = Arial',
    '00:00:01:00 , 00:00:04:12 , ^IПерший рядок STL^I | Другий рядок',
    '00:00:05:00 , 00:00:08:00 , Титри українською',
  ].join('\n');
  const stlParsed = parseSubtitleFileContent(stlRaw, 'broadcast.stl');
  assert.equal(stlParsed.format, 'stl');
  assert.ok(stlParsed.vttContent.includes('00:00:01.000 --> 00:00:04.480\nПерший рядок STL\nДругий рядок'));
  assert.ok(stlParsed.vttContent.includes('00:00:05.000 --> 00:00:08.000\nТитри українською'));
  assert.throws(() => convertSpruceStlToVtt('$FontName = Arial'));

  // 5. RealText (.rt)
  const rtRaw =
    '<window><Time begin="0:00:01.0" end="0:00:04.5"/>Перша репліка<br/>RealText' +
    '<Time begin="0:00:05.0"/>Друга репліка без end</window>';
  const rtParsed = parseSubtitleFileContent(rtRaw, 'stream.rt');
  assert.equal(rtParsed.format, 'rt');
  assert.ok(rtParsed.vttContent.includes('00:00:01.000 --> 00:00:04.500\nПерша репліка\nRealText'));
  assert.ok(rtParsed.vttContent.includes('00:00:05.000 --> 00:00:09.000\nДруга репліка без end'));
  assert.throws(() => convertRealTextToVtt('<window></window>'));

  // 6. JACOsub (.jss)
  const jssRaw = [
    '# JACOsub коментар',
    '0:00:01.50 0:00:04.00 JLR Рядок один\\nРядок два',
    '0:00:05.00 0:00:08.25 {коментар}Чистий текст~JACOsub',
  ].join('\n');
  const jssParsed = parseSubtitleFileContent(jssRaw, 'anime.jss');
  assert.equal(jssParsed.format, 'jss');
  assert.ok(jssParsed.vttContent.includes('00:00:01.500 --> 00:00:04.000\nРядок один\nРядок два'));
  assert.ok(jssParsed.vttContent.includes('00:00:05.000 --> 00:00:08.250\nЧистий текст JACOsub'));
  assert.throws(() => convertJacoSubToVtt('# Лише коментар'));

  // 7. Scenarist SCC (.scc) — CEA-608 hex пари (0x4869='Hi', 0x2055=' U', 0x4121='A!')
  const sccRaw = [
    'Scenarist_SCC V1.0',
    '',
    '00:00:01;15\t9420 9420 4869 2055 4121 942f 942f',
    '',
    '00:00:05;00\t942c 942c',
  ].join('\n');
  const sccParsed = parseSubtitleFileContent(sccRaw, 'tv.scc');
  assert.equal(sccParsed.format, 'scc');
  assert.ok(sccParsed.vttContent.includes('00:00:01.500 --> 00:00:05.000\nHi UA!'));
  assert.throws(() => convertSccToVtt('Scenarist_SCC V1.0\n'));

  // 8. Автовизначення ISO-8859-5 («привіт український плеєр видиво»)
  // ISO-8859-5: п=DF р=E0 и=D8 в=D2 і=F6 т=E2 у=E3 к=DA а=D0 ї=F7 н=DD с=E1 ь=EC й=D9 л=DB е=D5 є=F4 д=D4 о=DE
  const iso88595Bytes = new Uint8Array([
    0xdf, 0xe0, 0xd8, 0xd2, 0xf6, 0xe2, 0x20,
    0xe3, 0xda, 0xe0, 0xd0, 0xf7, 0xdd, 0xe1, 0xec, 0xda, 0xd8, 0xd9, 0x20,
    0xdf, 0xdb, 0xd5, 0xf4, 0xe0, 0x20,
    0xd2, 0xd8, 0xd4, 0xd8, 0xd2, 0xde,
  ]);
  assert.equal(decodeSubtitleBytes(iso88595Bytes), 'привіт український плеєр видиво');

  // 9. Автовизначення IBM866 («привет видео плеер» у байтах CP866)
  // IBM866: п=AF р=E0 и=A8 в=A2 е=A5 т=E2 д=A4 о=AE л=AB
  const ibm866Bytes = new Uint8Array([
    0xaf, 0xe0, 0xa8, 0xa2, 0xa5, 0xe2, 0x20,
    0xa2, 0xa8, 0xa4, 0xa5, 0xae, 0x20,
    0xaf, 0xab, 0xa5, 0xa5, 0xe0,
  ]);
  assert.equal(decodeSubtitleBytes(ibm866Bytes), 'привет видео плеер');
});

test('playlists.js + store.js (v1.4.0): parsePlsPlaylist, parseAsxWplPlaylist, parseCueSheet та setVideoChapters', () => {
  // 1. PLS (.pls)
  const plsRaw = [
    '[playlist]',
    'File2=https://example.com/track2.mp3',
    'Title2=Другий трек',
    'Length2=215',
    'File1=https://example.com/track1.flac',
    'Title1=<b>Перший трек</b>',
    'Length1=180',
    'File3=javascript:alert(1)',
    'Title3=Небезпечний',
    'NumberOfEntries=3',
  ].join('\n');
  const plsItems = parsePlsPlaylist(plsRaw);
  assert.equal(plsItems.length, 2);
  assert.deepEqual(plsItems[0], {
    title: 'Перший трек',
    url: 'https://example.com/track1.flac',
    duration: 180,
  });
  assert.deepEqual(plsItems[1], {
    title: 'Другий трек',
    url: 'https://example.com/track2.mp3',
    duration: 215,
  });

  // 2. ASX (.asx)
  const asxRaw = `
    <asx version="3.0">
      <entry>
        <title>Карпати &amp; Гори</title>
        <ref href="https://example.com/carpathians.mp4" />
      </entry>
      <entry>
        <title>XSS</title>
        <ref href="javascript:alert(1)" />
      </entry>
    </asx>`;
  const asxItems = parseAsxWplPlaylist(asxRaw);
  assert.equal(asxItems.length, 1);
  assert.deepEqual(asxItems[0], {
    title: 'Карпати & Гори',
    url: 'https://example.com/carpathians.mp4',
    duration: null,
  });

  // 3. WPL (.wpl)
  const wplRaw = `<?wpl version="1.0"?>
    <smil><body><seq>
      <media src="media/kyiv-evening.mp4" trackTitle="Вечірній Київ" />
      <media src="file:///etc/passwd" />
    </seq></body></smil>`;
  const wplItems = parseAsxWplPlaylist(wplRaw);
  assert.equal(wplItems.length, 1);
  assert.deepEqual(wplItems[0], {
    title: 'Вечірній Київ',
    url: 'media/kyiv-evening.mp4',
    duration: null,
  });

  // 4. CUE Sheet (.cue) -> chapters + store.setVideoChapters()
  const cueRaw = [
    'PERFORMER "Видиво"',
    'TITLE "Український альбом"',
    'FILE "album.flac" WAVE',
    '  TRACK 01 AUDIO',
    '    TITLE "Світанок у Карпатах"',
    '    PERFORMER "Видиво"',
    '    INDEX 01 00:00:00',
    '  TRACK 02 AUDIO',
    '    TITLE "Вогні Дніпра"',
    '    PERFORMER "Київський квартет"',
    '    INDEX 01 02:30:37',
    '  TRACK 03 AUDIO',
    '    TITLE "Степові обрії"',
    '    INDEX 01 05:00:00',
  ].join('\n');
  const cueChapters = parseCueSheet(cueRaw);
  assert.equal(cueChapters.length, 3);
  assert.deepEqual(cueChapters[0], { time: 0, title: 'Світанок у Карпатах' });
  assert.equal(cueChapters[1].title, 'Київський квартет — Вогні Дніпра');
  assert.ok(Math.abs(cueChapters[1].time - (150 + 37 / 75)) < 0.02);
  assert.deepEqual(cueChapters[2], { time: 300, title: 'Степові обрії' });

  const memMap = new Map();
  const storage = createStorage({
    getItem: (k) => (memMap.has(k) ? memMap.get(k) : null),
    setItem: (k, v) => memMap.set(k, v),
    removeItem: (k) => memMap.delete(k),
  });
  const store = createStore({ storage });
  const curId = store.getCurrentVideo().id;
  const applied = store.setVideoChapters(curId, cueChapters);
  assert.equal(applied.length, 3);
  assert.equal(store.getCurrentVideo().chapters.length, 3);
  assert.equal(store.getCurrentVideo().chapters[2].title, 'Степові обрії');
});

// === v1.5.0: Gamepad API, Legacy ES5, Retro pure HTML + M3U/PLS ===
test('gamepad.js (v1.5.0): мапінг кнопок геймпада та debounce 220 мс', () => {
  assert.equal(DEFAULT_GAMEPAD_DEBOUNCE_MS, 220);
  assert.equal(GAMEPAD_BUTTON_ACTIONS[0], 'togglePlay');
  assert.equal(GAMEPAD_BUTTON_ACTIONS[2], 'toggleSubtitles');
  assert.equal(GAMEPAD_BUTTON_ACTIONS[3], 'toggleFullscreen');
  assert.equal(GAMEPAD_BUTTON_ACTIONS[4], 'prevVideo');
  assert.equal(GAMEPAD_BUTTON_ACTIONS[5], 'nextVideo');
  assert.equal(GAMEPAD_BUTTON_ACTIONS[9], 'toggleShortcuts');
  assert.equal(GAMEPAD_BUTTON_ACTIONS[12], 'volumeUp');
  assert.equal(GAMEPAD_BUTTON_ACTIONS[13], 'volumeDown');
  assert.equal(GAMEPAD_BUTTON_ACTIONS[14], 'seekBackward');
  assert.equal(GAMEPAD_BUTTON_ACTIONS[15], 'seekForward');

  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const timestamps = new Map();

  buttons[0].pressed = true;
  buttons[15].pressed = true;
  assert.deepEqual(
    collectTriggeredGamepadActions(buttons, timestamps, 1000),
    ['togglePlay', 'seekForward'],
  );

  // Повторне опитування через 100 мс має бути відфільтроване debounce
  assert.deepEqual(collectTriggeredGamepadActions(buttons, timestamps, 1100), []);

  // Через >= 220 мс кнопка спрацьовує повторно
  assert.deepEqual(
    collectTriggeredGamepadActions(buttons, timestamps, 1250),
    ['togglePlay', 'seekForward'],
  );
});

test('legacy/ та retro/ (v1.5.0): суворий ES5 без innerHTML у legacy.js та чистий HTML без JS/CSS у retro/', () => {
  const legacyJs = readFileSync(resolve(process.cwd(), 'legacy/legacy.js'), 'utf8');
  const legacyNoComments = legacyJs.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const forbidden of [
    /\bconst\b/,
    /\blet\b/,
    /=>/,
    /`/,
    /\bclass\b/,
    /\basync\b/,
    /\bawait\b/,
    /\bPromise\b/,
    /\bfetch\b/,
    /\bURLSearchParams\b/,
    /\bimport\b/,
    /\bexport\b/,
    /\binnerHTML\b/,
  ]) {
    assert.equal(forbidden.test(legacyNoComments), false, `legacy/legacy.js не повинен містити ${forbidden}`);
  }

  const retroHtml = readFileSync(resolve(process.cwd(), 'retro/index.html'), 'utf8');
  assert.equal(/<script\b/i.test(retroHtml), false, 'retro/index.html не повинен містити <script>');
  assert.equal(/<style\b/i.test(retroHtml), false, 'retro/index.html не повинен містити <style>');
  assert.equal(/rel=["']stylesheet["']/i.test(retroHtml), false, 'retro/index.html не повинен підключати CSS');

  // Перевіряємо існування всіх локальних медіапосилань із retro/index.html, stream.m3u та stream.pls
  const retroDir = resolve(process.cwd(), 'retro');
  for (const m of retroHtml.matchAll(/href="([^"]+)"/g)) {
    const href = m[1];
    if (href.startsWith('http') || href.endsWith('/')) continue;
    assert.equal(existsSync(resolve(retroDir, href)), true, `У retro/index.html відсутній файл: ${href}`);
  }

  const m3u = readFileSync(resolve(retroDir, 'stream.m3u'), 'utf8');
  const m3uItems = parseM3uPlaylist(m3u);
  assert.equal(m3uItems.length, 4);

  const pls = readFileSync(resolve(retroDir, 'stream.pls'), 'utf8');
  const plsItems = parsePlsPlaylist(pls);
  assert.equal(plsItems.length, 4);
});

// === v1.6.0: «Усі формати всіх часів 1983–2027» — AIFF, Sun AU, VOC, MIDI/KAR, Autodesk FLI, 18 субтитрів, 7 плейлистів, 150+ розширень ===
test('retro-audio.js (v1.6.0): декодування AIFF (1988), Sun AU μ-law (1989), Sound Blaster VOC (1989) та MIDI/KAR (1983) із караоке', async () => {
  assert.equal(isBrowserRetroAudio('media/sample-classic.aiff'), true);
  assert.equal(isBrowserRetroAudio('media/sample-sun.au?v=1'), true);
  assert.equal(isBrowserRetroAudio('media/sample-dos.voc'), true);
  assert.equal(isBrowserRetroAudio('media/sample-melody.kar'), true);
  assert.equal(isBrowserRetroAudio('media/carpathians-dawn.mp4'), false);

  const checkValidWav = async (blob) => {
    assert.ok(blob instanceof Blob);
    assert.equal(blob.type, 'audio/wav');
    const ab = await blob.arrayBuffer();
    const u8 = new Uint8Array(ab);
    assert.equal(String.fromCharCode(u8[0], u8[1], u8[2], u8[3]), 'RIFF');
    assert.equal(String.fromCharCode(u8[8], u8[9], u8[10], u8[11]), 'WAVE');
    assert.ok(ab.byteLength > 44);
  };

  // encodePcmToWav sanity
  const directWav = encodePcmToWav([new Float32Array([0, 0.5, -0.5, 1])], 16000);
  await checkValidWav(directWav);

  // 1. Apple/Amiga AIFF (1988)
  const aiffBytes = readFileSync(resolve(process.cwd(), 'media/sample-classic.aiff'));
  const aiffDec = decodeRetroAudioToWav(aiffBytes, 'sample-classic.aiff');
  assert.equal(aiffDec.formatLabel, 'AIFF 1988');
  assert.equal(aiffDec.sampleRate, 16000);
  assert.equal(aiffDec.channels, 1);
  assert.ok(aiffDec.duration >= 1.4 && aiffDec.duration <= 1.6);
  await checkValidWav(aiffDec.wavBlob);

  // 2. Sun/NeXT AU μ-law (1989)
  const auBytes = readFileSync(resolve(process.cwd(), 'media/sample-sun.au'));
  const auDec = decodeRetroAudioToWav(auBytes, 'sample-sun.au');
  assert.equal(auDec.formatLabel, 'Sun AU 1989');
  assert.equal(auDec.sampleRate, 8000);
  assert.equal(auDec.channels, 1);
  assert.ok(auDec.duration >= 1.4 && auDec.duration <= 1.6);
  await checkValidWav(auDec.wavBlob);

  // 3. Creative Sound Blaster VOC (1989, MS-DOS)
  const vocBytes = readFileSync(resolve(process.cwd(), 'media/sample-dos.voc'));
  const vocDec = decodeRetroAudioToWav(vocBytes, 'sample-dos.voc');
  assert.equal(vocDec.formatLabel, 'Sound Blaster VOC 1989');
  assert.ok(vocDec.sampleRate >= 10900 && vocDec.sampleRate <= 11100);
  assert.ok(vocDec.duration >= 1.4 && vocDec.duration <= 1.6);
  await checkValidWav(vocDec.wavBlob);

  // 4. Standard MIDI / KAR (1983) + українське караоке «Ой у лузі червона калина»
  const karBytes = readFileSync(resolve(process.cwd(), 'media/sample-melody.kar'));
  const karDec = decodeRetroAudioToWav(karBytes, 'sample-melody.kar');
  assert.equal(karDec.formatLabel, 'MIDI/KAR 1983');
  assert.equal(karDec.channels, 2);
  assert.ok(karDec.duration >= 4.0);
  assert.ok(karDec.vttLyrics && karDec.vttLyrics.startsWith('WEBVTT\n\n'));
  assert.ok(karDec.vttLyrics.includes('Ой у лузі червона калина'));
  assert.ok(karDec.vttLyrics.includes('Україна'));
  await checkValidWav(karDec.wavBlob);
});

test('retro-video.js (v1.6.0): бінарний декодер Autodesk Animator FLI/FLC (1989)', () => {
  assert.equal(isBrowserRetroVideo('media/sample-retro.fli'), true);
  assert.equal(isBrowserRetroVideo('anim/logo.FLC?t=1'), true);
  assert.equal(isBrowserRetroVideo('media/carpathians-dawn.mp4'), false);

  const fliBytes = readFileSync(resolve(process.cwd(), 'media/sample-retro.fli'));
  const flic = decodeFlic(fliBytes);
  assert.equal(flic.width, 160);
  assert.equal(flic.height, 100);
  assert.equal(flic.frames.length, 12);
  assert.equal(flic.formatLabel, 'Autodesk FLI/FLC 1989');
  assert.ok(flic.frameDelayMs >= 50 && flic.frameDelayMs <= 120);

  // Кожен кадр є Uint8ClampedArray (RGBA) із синьо-жовтими пікселями прапора
  const frame0 = flic.frames[0];
  assert.ok(frame0 instanceof Uint8ClampedArray);
  assert.equal(frame0.length, 160 * 100 * 4);
  let hasBlue = false;
  let hasYellow = false;
  for (let i = 0; i < frame0.length; i += 4) {
    const r = frame0[i];
    const g = frame0[i + 1];
    const b = frame0[i + 2];
    if (b > 150 && r < 80) hasBlue = true;
    if (r > 200 && g > 170 && b < 110) hasYellow = true;
  }
  assert.equal(hasBlue, true, 'Кадр FLI має містити сині пікселі прапора');
  assert.equal(hasYellow, true, 'Кадр FLI має містити жовті пікселі прапора');

  // Перевіряємо, що кадри анімації змінюються
  let diffs = 0;
  for (let i = 0; i < frame0.length; i += 4) {
    if (frame0[i] !== flic.frames[3][i] || frame0[i + 2] !== flic.frames[3][i + 2]) diffs += 1;
  }
  assert.ok(diffs > 50, 'Анімація хвилі FLI має змінювати пікселі між кадрами');

  assert.throws(() => decodeFlic(new Uint8Array(64)));
});

test('formats.js + subtitles.js + playlists.js + controller.js (v1.6.0): 150+ форматів, USF/PJS/AQT/VPlayer, B4S/SMIL та ColorF3Blue toggle', () => {
  // 1. 150+ форматів (75+ відео, 55+ аудіо/MIDI/трекери, 18 субтитрів, 7 плейлистів + CUE)
  assert.ok(VIDEO_EXTENSIONS.length >= 75, `Очікувалось >= 75 відео, є ${VIDEO_EXTENSIONS.length}`);
  assert.ok(AUDIO_EXTENSIONS.length >= 55, `Очікувалось >= 55 аудіо, є ${AUDIO_EXTENSIONS.length}`);
  assert.ok(SUBTITLE_EXTENSIONS.length >= 21, `Очікувалось >= 21 розширень субтитрів, є ${SUBTITLE_EXTENSIONS.length}`);
  assert.ok(PLAYLIST_EXTENSIONS.length >= 9, `Очікувалось >= 9 розширень плейлистів, є ${PLAYLIST_EXTENSIONS.length}`);
  assert.ok(ALL_SUPPORTED_EXTENSIONS.length >= 150, `Очікувалось >= 150 розширень, є ${ALL_SUPPORTED_EXTENSIONS.length}`);
  assert.equal(detectMediaFormat({ fileName: 'retro.fli' }), 'FLI 1989');
  assert.equal(detectMediaFormat({ fileName: 'retro.flc' }), 'FLC 1991');
  assert.equal(detectMediaFormat({ fileName: 'song.kar' }), 'MIDI/KAR');
  assert.equal(detectMediaFormat({ fileName: 'tracker.mod' }), 'MOD 1987');
  assert.equal(detectMediaFormat({ fileName: 'game.bik' }), 'Bink');
  assert.equal(existsSync(resolve(process.cwd(), 'media/sample-classic.avi')), true);

  // 2. 4 нові парсери субтитрів (усього 18 форматів)
  const usfRaw =
    '<USFSubtitles><subtitles><subtitle start="00:00:01.000" stop="00:00:04.500">' +
    '<text>Привіт із <b>USF</b><br/>XML &amp; субтитри</text></subtitle></subtitles></USFSubtitles>';
  const usfParsed = parseSubtitleFileContent(usfRaw, 'film.usf');
  assert.equal(usfParsed.format, 'usf');
  assert.ok(usfParsed.vttContent.includes('00:00:01.000 --> 00:00:04.500\nПривіт із USF\nXML & субтитри'));
  assert.throws(() => convertUsfToVtt('<USFSubtitles></USFSubtitles>'));

  const pjsRaw = '15, 45, "Перший рядок PJS|Другий рядок"\n50, 80, "Слава Україні!"';
  const pjsParsed = parseSubtitleFileContent(pjsRaw, 'anime.pjs');
  assert.equal(pjsParsed.format, 'pjs');
  assert.ok(pjsParsed.vttContent.includes('00:00:01.500 --> 00:00:04.500\nПерший рядок PJS\nДругий рядок'));
  assert.throws(() => convertPjsToVtt('invalid'));

  const aqtRaw = '-->> 25\nПерший рядок AQT\nДругий рядок\n-->> 100\n\n-->> 125\nФінальна репліка';
  const aqtParsed = parseSubtitleFileContent(aqtRaw, 'movie.aqt');
  assert.equal(aqtParsed.format, 'aqt');
  assert.ok(aqtParsed.vttContent.includes('00:00:01.000 --> 00:00:04.000\nПерший рядок AQT\nДругий рядок'));
  assert.ok(aqtParsed.vttContent.includes('00:00:05.000 --> 00:00:09.000\nФінальна репліка'));
  assert.throws(() => convertAqtToVtt('no cues'));

  const vplayerRaw = '00:00:01:Перший рядок VPlayer|Рядок два\n00:00:05:\n00:00:06:Третій рядок';
  const vpParsed = parseSubtitleFileContent(vplayerRaw, 'movie.vplayer');
  assert.equal(vpParsed.format, 'vplayer');
  assert.ok(vpParsed.vttContent.includes('00:00:01.000 --> 00:00:05.000\nПерший рядок VPlayer\nРядок два'));
  assert.ok(vpParsed.vttContent.includes('00:00:06.000 --> 00:00:10.000\nТретій рядок'));
  assert.throws(() => convertVplayerToVtt('invalid'));

  // 3. 2 нові парсери плейлистів (B4S Winamp + SMIL RealPlayer/QuickTime)
  const b4sRaw = `<?xml version="1.0" encoding="UTF-8"?>
    <WinampXML><playlist num_entries="2">
      <entry Playstring="https://example.com/karpaty.mp3"><Name>&lt;b&gt;Карпати&lt;/b&gt;</Name><Length>185000</Length></entry>
      <entry Playstring="javascript:alert(1)"><Name>XSS</Name></entry>
    </playlist></WinampXML>`;
  const b4sItems = parseB4sPlaylist(b4sRaw);
  assert.equal(b4sItems.length, 1);
  assert.deepEqual(b4sItems[0], {
    title: 'Карпати',
    url: 'https://example.com/karpaty.mp3',
    duration: 185,
  });

  const smilRaw = `
    <smil><body><seq>
      <video src="https://example.com/film.mp4" title="Український фільм" dur="18s" />
      <audio src="media/sample-classic.aiff" title="Класика AIFF" dur="1500ms" />
      <ref src="file:///etc/passwd" title="Небезпечний" />
    </seq></body></smil>`;
  const smilItems = parseSmilPlaylist(smilRaw);
  assert.equal(smilItems.length, 2);
  assert.deepEqual(smilItems[0], {
    title: 'Український фільм',
    url: 'https://example.com/film.mp4',
    duration: 18,
  });
  assert.deepEqual(smilItems[1], {
    title: 'Класика AIFF',
    url: 'media/sample-classic.aiff',
    duration: 1.5,
  });

  // 4. Фікс ColorF3Blue: повторне натискання закриває відкритий #formats-dialog
  assert.equal(
    classifyShortcutEvent(
      { key: 'ColorF3Blue', code: 'ColorF3Blue' },
      { hasOpenDialog: true, isFormatsDialogOpen: true },
    ),
    'close-formats',
  );
  assert.equal(
    classifyShortcutEvent(
      { key: 'ColorF3Blue', code: 'ColorF3Blue' },
      { hasOpenDialog: true, isFormatsDialogOpen: false },
    ),
    'ignore',
  );
});
