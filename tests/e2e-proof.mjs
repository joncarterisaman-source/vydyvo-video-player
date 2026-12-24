import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PROOF_DIR = path.join(ROOT_DIR, 'proof');
const SRT_PATH = path.join(ROOT_DIR, 'media', 'sample-subtitles.srt');
const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:4173';
const CHROME_PATH = process.env.CHROME_PATH || '/usr/bin/google-chrome';

const metrics = {
  passedChecks: 0,
  consoleErrors: [],
  pageErrors: [],
  httpErrors: [],
  videos: {},
  playback: {},
  abLoop: {},
  accessibility: {},
  mobile: {},
  screenshots: [],
};

function logPass(name, detail = '') {
  metrics.passedChecks += 1;
  const suffix = detail ? ` — ${detail}` : '';
  console.log(`  [PASS #${String(metrics.passedChecks).padStart(2, '0')}] ${name}${suffix}`);
}

function attachErrorListeners(page, label) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      metrics.consoleErrors.push(`[${label}] ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => {
    metrics.pageErrors.push(`[${label}] ${err.message}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      metrics.httpErrors.push(`[${label}] ${res.status()} ${res.url()}`);
    }
  });
}

async function waitForVideoReady(page, minDuration = 10) {
  await page.waitForFunction(
    (minDur) => {
      const v = document.getElementById('video-el');
      return (
        v &&
        v.readyState >= 2 &&
        v.videoWidth > 0 &&
        v.videoHeight > 0 &&
        Number.isFinite(v.duration) &&
        v.duration >= minDur
      );
    },
    minDuration,
    { timeout: 15000 },
  );
  return page.evaluate(() => {
    const v = document.getElementById('video-el');
    return {
      readyState: v.readyState,
      videoWidth: v.videoWidth,
      videoHeight: v.videoHeight,
      duration: Number(v.duration.toFixed(3)),
      currentTime: Number(v.currentTime.toFixed(3)),
      paused: v.paused,
      src: v.currentSrc || v.src,
    };
  });
}

async function waitForSubtitleText(page, predicateText = '') {
  await page.waitForFunction(
    (expected) => {
      const layer = document.getElementById('subtitle-layer');
      if (!layer || layer.hidden) return false;
      const text = (layer.textContent || '').trim();
      if (!text) return false;
      if (expected) return text.includes(expected);
      return /[А-Яа-яІіЇїЄєҐґ]/.test(text);
    },
    predicateText,
    { timeout: 10000 },
  );
  return page.locator('#subtitle-layer').innerText();
}

async function run() {
  console.log(`\n=== Наскрізна E2E-перевірка плеєра «Видиво» (${BASE_URL}) ===\n`);
  await fs.mkdir(PROOF_DIR, { recursive: true });

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    // =========================================================================
    // 1. Десктопний контекст (1440×900, темна системна тема)
    // =========================================================================
    const desktopCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'uk-UA',
      colorScheme: 'dark',
    });
    const page = await desktopCtx.newPage();
    attachErrorListeners(page, 'desktop');

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });

    // --- 1.1 Декодування 1-го відео («Карпати на світанку») ---
    const title1 = (await page.locator('#video-title').textContent())?.trim();
    assert.equal(title1, 'Карпати на світанку', 'Заголовок 1-го відео має бути «Карпати на світанку»');
    const v1 = await waitForVideoReady(page, 17);
    assert.ok(v1.readyState >= 2, `Очікувалось readyState >= 2, отримано ${v1.readyState}`);
    assert.equal(v1.videoWidth, 1280, `Очікувалось videoWidth === 1280, отримано ${v1.videoWidth}`);
    assert.equal(v1.videoHeight, 720, `Очікувалось videoHeight === 720, отримано ${v1.videoHeight}`);
    assert.ok(v1.duration >= 17, `Очікувалось duration >= 17, отримано ${v1.duration}`);
    metrics.videos.carpathians = v1;
    logPass(
      'Декодування 1-го відео («Карпати на світанку»)',
      `readyState=${v1.readyState}, ${v1.videoWidth}×${v1.videoHeight}, duration=${v1.duration} с`,
    );

    // --- 1.2 Реальне відтворення й приріст currentTime ---
    const timeBeforePlay = await page.evaluate(() => document.getElementById('video-el').currentTime);
    await page.locator('#btn-play').click();
    await page.waitForTimeout(1250);
    const afterPlayState = await page.evaluate(() => {
      const v = document.getElementById('video-el');
      return { currentTime: v.currentTime, paused: v.paused };
    });
    const deltaTime = afterPlayState.currentTime - timeBeforePlay;
    assert.equal(afterPlayState.paused, false, 'Відео має відтворюватися після кліку по #btn-play');
    assert.ok(
      deltaTime >= 0.8,
      `Реальний приріст currentTime має бути >= 0.8 с за 1.25 с, отримано ${deltaTime.toFixed(3)} с`,
    );
    metrics.playback = {
      timeBefore: Number(timeBeforePlay.toFixed(3)),
      timeAfter: Number(afterPlayState.currentTime.toFixed(3)),
      delta: Number(deltaTime.toFixed(3)),
    };
    logPass(
      'Реальне відтворення та приріст currentTime',
      `${timeBeforePlay.toFixed(3)} с → ${afterPlayState.currentTime.toFixed(3)} с (Δ = +${deltaTime.toFixed(3)} с)`,
    );

    // --- 1.3 Відображення українських субтитрів у .subtitle-layer ---
    const ukSubText = (await waitForSubtitleText(page)).trim();
    assert.ok(
      /[А-Яа-яІіЇїЄєҐґ]{4,}/.test(ukSubText),
      `Субтитри мають містити непорожній український текст, отримано: "${ukSubText}"`,
    );
    logPass('Відображення вбудованих українських субтитрів', `"${ukSubText.replace(/\n/g, ' / ')}"`);

    // Перевірка вимкнення та повторного увімкнення субтитрів кнопкою #btn-cc
    await page.locator('#btn-cc').click();
    assert.equal(await page.locator('#btn-cc').getAttribute('aria-pressed'), 'false', '#btn-cc має бути false після вимкнення');
    assert.equal((await page.locator('#subtitle-layer').textContent()).trim(), '', 'Субтитри мають зникнути після вимкнення');
    await page.locator('#btn-cc').click();
    assert.equal(await page.locator('#btn-cc').getAttribute('aria-pressed'), 'true', '#btn-cc має повернутись у true');
    await waitForSubtitleText(page);
    logPass('Перемикання субтитрів (#btn-cc)', 'вимкнення очистило .subtitle-layer, увімкнення відновило');

    // --- 1.4 Скріншот #1: 01-desktop-dark-playing.png (1440×900, темна тема, ~3 с, субтитри + HUD) ---
    await page.waitForFunction(() => document.getElementById('stage-osd')?.hidden === true, null, {
      timeout: 2000,
    });
    await page.evaluate(() => {
      const v = document.getElementById('video-el');
      v.currentTime = 3.0;
    });
    await page.waitForTimeout(250);
    await waitForSubtitleText(page, 'Карпат');
    // Переміщуємо курсор на відеосцену, щоб HUD гарантовано був видимий
    const stageBox = await page.locator('#player-stage').boundingBox();
    await page.mouse.move(stageBox.x + stageBox.width / 2, stageBox.y + stageBox.height / 2);
    await page.waitForTimeout(150);
    assert.equal(
      await page.locator('#player-stage').getAttribute('data-controls-hidden'),
      'false',
      'HUD має бути видимим для скріншота #1',
    );
    const shot1 = path.join(PROOF_DIR, '01-desktop-dark-playing.png');
    await page.screenshot({ path: shot1 });
    metrics.screenshots.push('proof/01-desktop-dark-playing.png');
    logPass('Скріншот #1 збережено', 'proof/01-desktop-dark-playing.png');

    // --- 1.5 Точний формат таймкоду з пробілом (00:xx / 00:18) та плавний скрабінг (step === 'any') ---
    const timeInfo = await page.evaluate(() => {
      const display = document.getElementById('time-display');
      const curRect = document.getElementById('time-current').getBoundingClientRect();
      const sepRect = document.querySelector('#time-total .time-sep').getBoundingClientRect();
      const durRect = document.getElementById('time-duration').getBoundingClientRect();
      const normalized = (display.textContent || '').replace(/\s+/g, ' ').trim();
      const seekbar = document.getElementById('seekbar-input');
      return {
        normalized,
        gapBeforeSlash: Number((sepRect.left - curRect.right).toFixed(2)),
        gapAfterSlash: Number((durRect.left - sepRect.right).toFixed(2)),
        step: seekbar.step,
      };
    });
    assert.match(
      timeInfo.normalized,
      /^00:\d{2} \/ 00:18$/,
      `Таймкод має мати формат "00:xx / 00:18", отримано "${timeInfo.normalized}"`,
    );
    assert.ok(
      timeInfo.gapBeforeSlash >= 2 && timeInfo.gapAfterSlash >= 2,
      `Очікувались візуальні пробіли навколо "/": до=${timeInfo.gapBeforeSlash}px, після=${timeInfo.gapAfterSlash}px`,
    );
    assert.equal(timeInfo.step, 'any', `seekbar-input.step має бути 'any', отримано '${timeInfo.step}'`);

    // Перевірка плавного скрабінгу без прилипання до цілих секунд
    await page.locator('#btn-play').click(); // ставимо на паузу
    const seekBox = await page.locator('#seekbar-input').boundingBox();
    // Клікаємо приблизно на 37% шкали (~6.66 с)
    const scrubX = seekBox.x + seekBox.width * 0.37;
    const scrubY = seekBox.y + seekBox.height / 2;
    await page.mouse.move(scrubX, scrubY);
    await page.mouse.down();
    await page.mouse.move(scrubX + 3, scrubY);
    await page.mouse.up();
    await page.waitForTimeout(150);
    const scrubbedTime = await page.evaluate(() => document.getElementById('video-el').currentTime);
    const fractionalPart = Math.abs(scrubbedTime - Math.round(scrubbedTime));
    assert.ok(
      scrubbedTime > 5.0 && scrubbedTime < 8.5,
      `Скрабінг на ~37% має перевести відео у діапазон 5..8.5 с, отримано ${scrubbedTime.toFixed(3)} с`,
    );
    assert.ok(
      fractionalPart > 0.02,
      `Плавний скрабінг не має квантуватись до цілих секунд (отримано ${scrubbedTime.toFixed(3)} с)`,
    );
    logPass(
      'Формат таймкоду та плавний скрабінг',
      `таймкод="${timeInfo.normalized}" (пробіли ${timeInfo.gapBeforeSlash}px / ${timeInfo.gapAfterSlash}px), step="${timeInfo.step}", скраб=${scrubbedTime.toFixed(3)} с`,
    );

    // --- 1.6 Робота Space після кліку мишею по #seekbar-input та #btn-mute ---
    // Зараз на паузі після скрабінгу мишею по #seekbar-input → Space має запустити відео
    await page.keyboard.press('Space');
    await page.waitForTimeout(200);
    assert.equal(
      await page.evaluate(() => document.getElementById('video-el').paused),
      false,
      'Space після кліку/скрабінгу по #seekbar-input має запустити відео',
    );

    // Клік мишею по #btn-mute → перевірка mute → Space має поставити відео на паузу (а НЕ увімкнути звук назад!)
    await page.locator('#btn-mute').click();
    await page.waitForTimeout(100);
    assert.equal(
      await page.evaluate(() => document.getElementById('video-el').muted),
      true,
      'Клік по #btn-mute має вимкнути звук',
    );
    await page.keyboard.press('Space');
    await page.waitForTimeout(200);
    const afterMuteSpace = await page.evaluate(() => {
      const v = document.getElementById('video-el');
      return { paused: v.paused, muted: v.muted };
    });
    assert.equal(afterMuteSpace.paused, true, 'Space після кліку мишею по #btn-mute має поставити відео на паузу');
    assert.equal(afterMuteSpace.muted, true, 'Space після кліку мишею по #btn-mute НЕ має повторно натискати #btn-mute');

    // Повертаємо звук і перевіряємо зміну гучності
    await page.locator('#btn-mute').click();
    await page.locator('#volume-range').evaluate((el) => {
      el.value = '60';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const volAfter = await page.evaluate(() => document.getElementById('video-el').volume);
    assert.ok(Math.abs(volAfter - 0.6) < 0.02, `Очікувалась гучність 0.6, отримано ${volAfter}`);
    logPass('Space після кліку по #seekbar-input і #btn-mute + гучність', `muted=false, volume=${volAfter}`);

    // --- 1.7 HUD auto-hide після кліку мишею по #btn-play ---
    await page.locator('#btn-play').click();
    await page.waitForTimeout(150);
    assert.equal(
      await page.evaluate(() => document.getElementById('video-el').paused),
      false,
      'Відео має грати після кліку по #btn-play',
    );
    // Прибираємо курсор миші за межі відеосцени та HUD
    await page.mouse.move(10, 10);
    await page.waitForFunction(
      () => document.getElementById('player-stage')?.dataset.controlsHidden === 'true',
      null,
      { timeout: 4500 },
    );
    logPass('HUD auto-hide після кліку мишею по #btn-play', 'data-controls-hidden="true" спрацювало штатно');

    // Ставимо на паузу для наступних перевірок
    await page.keyboard.press('Space');
    await page.waitForTimeout(150);

    // --- 1.8 Імпорт зовнішнього .srt (media/sample-subtitles.srt) і кириличні субтитри ---
    await page.locator('#file-subtitle-input').setInputFiles(SRT_PATH);
    await page.evaluate(() => {
      document.getElementById('video-el').currentTime = 2.0;
    });
    const srtCueText = (await waitForSubtitleText(page, 'Перевірка зовнішніх субтитрів')).trim();
    assert.ok(
      srtCueText.includes('Перевірка зовнішніх субтитрів у форматі SRT') &&
        srtCueText.includes('кирилицю UTF-8'),
      `Очікувався текст із sample-subtitles.srt, отримано: "${srtCueText}"`,
    );
    logPass('Імпорт зовнішнього .srt та кирилиця UTF-8', `"${srtCueText.replace(/\n/g, ' / ')}"`);

    // --- 1.9 A–B цикл (висока точність через rAF) ---
    await page.evaluate(() => {
      const v = document.getElementById('video-el');
      v.pause();
      v.currentTime = 2.0;
    });
    await page.waitForTimeout(150);
    await page.keyboard.press('BracketLeft'); // Точка A на 2.0 с
    await page.waitForTimeout(100);
    await page.evaluate(() => {
      document.getElementById('video-el').currentTime = 3.2;
    });
    await page.waitForTimeout(150);
    await page.keyboard.press('BracketRight'); // Точка B на 3.2 с
    await page.waitForTimeout(100);

    const abBadgeText = (await page.locator('#hud-ab-text').textContent())?.trim();
    assert.match(abBadgeText, /A–B:\s*00:02\s*–\s*00:03/, `Некоректний текст A–B бейджа: "${abBadgeText}"`);

    // Запускаємо відео на 2.6 с і в реальному часі (rAF) фіксуємо пікове значення та повернення на A
    const abMeasurement = await page.evaluate(async () => {
      const v = document.getElementById('video-el');
      v.currentTime = 2.6;
      await v.play();
      return new Promise((resolve) => {
        let maxBeforeWrap = 0;
        let prev = v.currentTime;
        let wrapped = false;
        let timeAfterWrap = null;
        const start = performance.now();

        const sample = () => {
          const cur = v.currentTime;
          if (!wrapped) {
            if (cur > maxBeforeWrap) maxBeforeWrap = cur;
            if (prev >= 3.0 && cur < 2.4) {
              wrapped = true;
              timeAfterWrap = cur;
              v.pause();
              resolve({
                wrapped: true,
                maxBeforeWrap: Number(maxBeforeWrap.toFixed(4)),
                timeAfterWrap: Number(timeAfterWrap.toFixed(4)),
                overshootMs: Number(((maxBeforeWrap - 3.2) * 1000).toFixed(1)),
              });
              return;
            }
          }
          prev = cur;
          if (performance.now() - start > 3000) {
            v.pause();
            resolve({
              wrapped: false,
              maxBeforeWrap: Number(maxBeforeWrap.toFixed(4)),
              timeAfterWrap: null,
              overshootMs: null,
            });
            return;
          }
          requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
    });

    assert.equal(abMeasurement.wrapped, true, 'A–B цикл має фактично повернути відтворення на точку A');
    assert.ok(
      abMeasurement.timeAfterWrap >= 1.95 && abMeasurement.timeAfterWrap <= 2.35,
      `Після повернення currentTime має бути біля точки A (~2.0 с), отримано ${abMeasurement.timeAfterWrap} с`,
    );
    assert.ok(
      abMeasurement.overshootMs <= 120,
      `Переліт за точку B має бути мінімальним (<= 120 мс), отримано ${abMeasurement.overshootMs} мс`,
    );
    metrics.abLoop = abMeasurement;
    // Скидаємо A–B цикл кнопкою в HUD
    await page.locator('#btn-hud-ab-clear').click();
    assert.equal(await page.locator('#hud-ab-badge').isHidden(), true, 'Бейдж A–B має сховатись після скидання');
    logPass(
      'A–B цикл із точним поверненням на точку A',
      `пік=${abMeasurement.maxBeforeWrap} с (переліт ${abMeasurement.overshootMs} мс) → повернення на ${abMeasurement.timeAfterWrap} с`,
    );

    // --- 1.10 Швидкість відтворення (1,5×) і збереження після перезавантаження ---
    await page.locator('#btn-settings').click();
    await page.locator('input[name="playback-rate"][value="1.5"]').check({ force: true });
    await page.waitForTimeout(100);
    assert.equal(
      await page.evaluate(() => document.getElementById('video-el').playbackRate),
      1.5,
      'video.playbackRate має дорівнювати 1.5',
    );
    assert.equal(
      (await page.locator('#hud-speed-badge').textContent())?.trim(),
      '1,5×',
      'Бейдж швидкості має показувати "1,5×"',
    );
    // Закриваємо поповер кнопкою ✕ (#btn-close-settings)
    await page.locator('#btn-close-settings').click();
    await page.waitForTimeout(150);
    const popoverOpenAfterClose = await page.evaluate(() => {
      const pop = document.getElementById('settings-popover');
      try {
        return pop.matches(':popover-open');
      } catch {
        return pop.classList.contains('is-open-fallback');
      }
    });
    assert.equal(popoverOpenAfterClose, false, 'Кнопка ✕ (#btn-close-settings) має закривати #settings-popover');

    // Перезавантаження сторінки та перевірка збереження швидкості 1,5×
    await page.reload({ waitUntil: 'networkidle' });
    await waitForVideoReady(page, 17);
    assert.equal(
      await page.evaluate(() => document.getElementById('video-el').playbackRate),
      1.5,
      'Швидкість 1.5 має зберігатися після reload()',
    );
    assert.equal(
      (await page.locator('#hud-speed-badge').textContent())?.trim(),
      '1,5×',
      'Бейдж "1,5×" має відображатись після reload()',
    );
    // Скидаємо швидкість до 1× кліком по бейджу
    await page.locator('#hud-speed-badge').click();
    assert.equal(
      await page.evaluate(() => document.getElementById('video-el').playbackRate),
      1,
      'Клік по бейджу швидкості має скидати швидкість на 1×',
    );
    logPass('Швидкість 1,5×, закриття поповера ✕ та збереження після reload()', '1,5× збережено і скинуто до 1×');

    // --- 1.11 Розділи (таймкоди) ---
    await page.locator('#tab-chapters').click();
    const chapterCount = await page.locator('#chapters-list .chapter-btn').count();
    assert.ok(chapterCount >= 3, `Очікувалось >= 3 розділів, знайдено ${chapterCount}`);
    const secondChapterTitle = (await page.locator('#chapters-list .chapter-btn .chapter-title').nth(1).textContent())?.trim();
    await page.locator('#chapters-list .chapter-btn').nth(1).click();
    await page.waitForTimeout(200);
    const timeAfterChapter = await page.evaluate(() => document.getElementById('video-el').currentTime);
    assert.ok(
      Math.abs(timeAfterChapter - 6) < 0.5,
      `Клік по 2-му розділу має перейти на ~6 с, отримано ${timeAfterChapter.toFixed(2)} с`,
    );
    assert.equal(
      await page.locator('#chapters-list .chapter-btn').nth(1).getAttribute('aria-current'),
      'true',
      'Активний розділ має мати aria-current="true"',
    );
    assert.equal(
      (await page.locator('#hud-chapter-name').textContent())?.trim(),
      secondChapterTitle,
      'Назва розділу в HUD має збігатись із обраним розділом',
    );
    logPass('Розділи (таймкоди)', `клік по «${secondChapterTitle}» перевів на ${timeAfterChapter.toFixed(2)} с`);

    // --- 1.12 Закладки: додавання, збереження після reload, видалення та Undo ---
    await page.locator('#tab-bookmarks').click();
    const noteText = 'Світанок у Карпатах — важливий кадр';
    await page.locator('#bookmark-note-input').fill(noteText);
    await page.locator('#btn-save-bookmark').click();
    await page.waitForTimeout(150);
    assert.equal((await page.locator('#count-bookmarks').textContent())?.trim(), '1', 'Лічильник закладок має стати 1');
    assert.ok(
      (await page.locator('#bookmarks-list').textContent())?.includes(noteText),
      'Список закладок має містити додану нотатку',
    );

    // Перезавантаження та перевірка збереження закладки
    await page.reload({ waitUntil: 'networkidle' });
    await waitForVideoReady(page, 17);
    await page.locator('#tab-bookmarks').click();
    assert.equal((await page.locator('#count-bookmarks').textContent())?.trim(), '1', 'Закладка має зберегтися після reload()');
    assert.ok(
      (await page.locator('#bookmarks-list').textContent())?.includes(noteText),
      'Текст закладки має зберегтися після reload()',
    );

    // Видалення закладки та відновлення через Undo («Скасувати»)
    await page.locator('#bookmarks-list .item-delete-btn').first().click();
    await page.waitForTimeout(150);
    assert.equal((await page.locator('#count-bookmarks').textContent())?.trim(), '0', 'Після видалення лічильник закладок має бути 0');
    const undoBtn = page.locator('#toast-region .toast-undo-btn').last();
    await undoBtn.waitFor({ state: 'visible', timeout: 3000 });
    assert.equal((await undoBtn.textContent())?.trim(), 'Скасувати', 'Кнопка Undo має мати підпис «Скасувати»');
    await undoBtn.click();
    await page.waitForTimeout(150);
    assert.equal((await page.locator('#count-bookmarks').textContent())?.trim(), '1', 'Після Undo закладка має відновитись');
    assert.ok(
      (await page.locator('#bookmarks-list').textContent())?.includes(noteText),
      'Після Undo текст нотатки має повністю відновитись',
    );
    logPass('Закладки: створення, persistence, видалення й Undo', `«${noteText}» збережено й відновлено`);

    // --- 1.13 Перевірка діалогів <dialog>: «За посиланням» та «Гарячі клавіші» ---
    await page.locator('#btn-open-url').click();
    assert.equal(await page.evaluate(() => document.getElementById('url-dialog').open), true, '#url-dialog має відкритись');

    // Порожній ввід
    await page.locator('#btn-submit-url').click();
    assert.equal(
      await page.locator('#input-video-url').getAttribute('aria-invalid'),
      'true',
      'Порожній URL має ставити aria-invalid="true"',
    );
    assert.equal(
      await page.locator('#input-video-url').getAttribute('aria-describedby'),
      'url-form-error',
      'Порожній URL має ставити aria-describedby="url-form-error"',
    );
    const emptyErr = (await page.locator('#url-form-error').textContent())?.trim();
    assert.ok(emptyErr.length > 0 && !(await page.locator('#url-form-error').isHidden()), 'Помилка порожнього URL має бути видимою');

    // Небезпечний javascript: URL
    await page.locator('#input-video-url').fill('javascript:alert(1)');
    await page.locator('#btn-submit-url').click();
    assert.equal(
      await page.locator('#input-video-url').getAttribute('aria-invalid'),
      'true',
      'Небезпечний javascript: URL має ставити aria-invalid="true"',
    );
    const unsafeErr = (await page.locator('#url-form-error').textContent())?.trim();
    assert.ok(
      unsafeErr.includes('безпеки') || unsafeErr.includes('http://'),
      `Очікувалось українське попередження безпеки для javascript:, отримано "${unsafeErr}"`,
    );
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => document.getElementById('url-dialog').open), false, '#url-dialog має закриватись по Escape');
    logPass('Діалог «За посиланням» (валідація порожнього та javascript: URL)', `aria-invalid="true", "${unsafeErr}"`);

    // Діалог «Гарячі клавіші» через клавішу ?
    await page.keyboard.press('Shift+Slash');
    await page.waitForTimeout(200);
    assert.equal(
      await page.evaluate(() => document.getElementById('shortcuts-dialog').open),
      true,
      '#shortcuts-dialog має відкриватись клавішею ?',
    );
    // Скріншот #3: 03-desktop-shortcuts-dialog.png
    const shot3 = path.join(PROOF_DIR, '03-desktop-shortcuts-dialog.png');
    await page.screenshot({ path: shot3 });
    metrics.screenshots.push('proof/03-desktop-shortcuts-dialog.png');
    logPass('Скріншот #3 збережено', 'proof/03-desktop-shortcuts-dialog.png');

    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    assert.equal(
      await page.evaluate(() => document.getElementById('shortcuts-dialog').open),
      false,
      '#shortcuts-dialog має закриватись клавішею Escape',
    );
    logPass('Діалог «Гарячі клавіші» (? → open → Escape → close)', 'працює коректно');

    // --- 1.14 Доступність: lang="uk", рівно 1 <h1>, 0 <h3> до <h1>, висота кнопок >= 40px ---
    await page.locator('#tab-bookmarks').click(); // щоб #btn-save-bookmark був видимим для вимірювання
    await page.locator('#btn-settings').click(); // щоб кнопки налаштувань були видимими для вимірювання
    await page.waitForTimeout(150);

    const a11y = await page.evaluate(() => {
      const lang = document.documentElement.lang;
      const h1s = Array.from(document.querySelectorAll('h1'));
      const h1 = h1s[0];
      const h3s = Array.from(document.querySelectorAll('h3'));
      const h3BeforeH1 = h1
        ? h3s.filter((h3) => Boolean(h3.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING)).length
        : h3s.length;

      const selectors = [
        '#btn-open-file',
        '#btn-open-url',
        '#btn-add-subtitles',
        '#btn-shortcuts',
        '#btn-play',
        '#btn-prev',
        '#btn-next',
        '#btn-mute',
        '#btn-cc',
        '#btn-snapshot',
        '#btn-settings',
        '#btn-theater',
        '#btn-fullscreen',
        '#btn-quick-bookmark',
        '#btn-save-bookmark',
        '#btn-set-a',
        '#btn-set-b',
        '#btn-reset-ab',
        '#btn-settings-add-sub',
      ];
      const heights = {};
      const tooSmall = [];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        const h = Math.round(rect.height);
        heights[sel] = h;
        if (h < 40) tooSmall.push(`${sel}=${h}px`);
      }

      const radioPills = Array.from(document.querySelectorAll('#settings-popover .radio-pill'));
      const minPillHeight = Math.min(...radioPills.map((el) => Math.round(el.getBoundingClientRect().height)));
      if (minPillHeight < 40) tooSmall.push(`.radio-pill=${minPillHeight}px`);

      return { lang, h1Count: h1s.length, h3BeforeH1, heights, minPillHeight, tooSmall };
    });

    assert.equal(a11y.lang, 'uk', `Очікувалось lang="uk", отримано "${a11y.lang}"`);
    assert.equal(a11y.h1Count, 1, `На сторінці має бути рівно 1 <h1>, знайдено ${a11y.h1Count}`);
    assert.equal(a11y.h3BeforeH1, 0, `Не має бути <h3> перед <h1>, знайдено ${a11y.h3BeforeH1}`);
    assert.deepEqual(
      a11y.tooSmall,
      [],
      `Усі основні кнопки мають мати висоту >= 40px, знайдено менші: ${a11y.tooSmall.join(', ')}`,
    );
    metrics.accessibility = a11y;
    logPass(
      'Доступність (lang, заголовки, висота кнопок >= 40px)',
      `lang="${a11y.lang}", h1=${a11y.h1Count}, h3BeforeH1=${a11y.h3BeforeH1}, minBtn=${Math.min(...Object.values(a11y.heights), a11y.minPillHeight)}px`,
    );

    // Закриваємо поповер налаштувань перед перемиканням відео
    await page.locator('#btn-close-settings').click();
    await page.waitForTimeout(150);

    // --- 1.15 Перемикання на 2-ге відео («Вечірній Київ: вогні Дніпра») + світла тема + скріншот #2 ---
    await page.locator('#tab-playlist').click();
    await page.locator('#playlist-list .playlist-select-btn').nth(1).click();
    const title2 = (await page.locator('#video-title').textContent())?.trim();
    assert.equal(title2, 'Вечірній Київ: вогні Дніпра', `Очікувалось 2-ге відео «Вечірній Київ: вогні Дніпра», отримано «${title2}»`);
    const v2 = await waitForVideoReady(page, 14);
    assert.equal(v2.videoWidth, 1280, `2-ге відео має мати videoWidth === 1280, отримано ${v2.videoWidth}`);
    assert.equal(v2.videoHeight, 720, `2-ге відео має мати videoHeight === 720, отримано ${v2.videoHeight}`);
    assert.ok(v2.duration >= 14, `2-ге відео має мати duration >= 14, отримано ${v2.duration}`);
    metrics.videos.kyiv = v2;
    logPass(
      'Перемикання та декодування 2-го відео («Вечірній Київ: вогні Дніпра»)',
      `readyState=${v2.readyState}, ${v2.videoWidth}×${v2.videoHeight}, duration=${v2.duration} с`,
    );

    // Ставимо кадр на ~7 с (гарні вогні мостів і субтитри), перемикаємо тему на Світлу та робимо скріншот #2 з відкритим #settings-popover
    await page.evaluate(() => {
      const v = document.getElementById('video-el');
      v.pause();
      v.currentTime = 7.0;
    });
    await page.waitForTimeout(250);
    await waitForSubtitleText(page, 'мостів');

    const bgDark = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await page.locator('#btn-settings').click();
    await page.waitForTimeout(150);
    await page.locator('input[name="theme-mode"][value="light"]').check({ force: true });
    await page.waitForTimeout(200);
    const themeLightInfo = await page.evaluate(() => ({
      dataTheme: document.documentElement.dataset.theme,
      bg: getComputedStyle(document.body).backgroundColor,
    }));
    assert.equal(themeLightInfo.dataTheme, 'light', 'data-theme має змінитись на "light"');
    assert.notEqual(themeLightInfo.bg, bgDark, 'Фон сторінки має візуально змінитись при перемиканні теми');
    logPass('Перемикання теми (темна → світла)', `${bgDark} → ${themeLightInfo.bg}`);

    const shot2 = path.join(PROOF_DIR, '02-desktop-light-settings.png');
    await page.screenshot({ path: shot2 });
    metrics.screenshots.push('proof/02-desktop-light-settings.png');
    logPass('Скріншот #2 збережено', 'proof/02-desktop-light-settings.png');

    // Повертаємося на темну тему для перевірки зворотного перемикання
    await page.locator('input[name="theme-mode"][value="dark"]').check({ force: true });
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark', 'data-theme має повернутись на "dark"');
    await page.locator('#btn-close-settings').click();

    // --- 1.16 Перемикання на 3-тє відео («Степові обрії України») ---
    await page.locator('#playlist-list .playlist-select-btn').nth(2).click();
    const title3 = (await page.locator('#video-title').textContent())?.trim();
    assert.equal(title3, 'Степові обрії України', `Очікувалось 3-тє відео «Степові обрії України», отримано «${title3}»`);
    const v3 = await waitForVideoReady(page, 14);
    assert.equal(v3.videoWidth, 1280, `3-тє відео має мати videoWidth === 1280, отримано ${v3.videoWidth}`);
    assert.equal(v3.videoHeight, 720, `3-тє відео має мати videoHeight === 720, отримано ${v3.videoHeight}`);
    assert.ok(v3.duration >= 14, `3-тє відео має мати duration >= 14, отримано ${v3.duration}`);
    metrics.videos.steppe = v3;
    logPass(
      'Перемикання та декодування 3-го відео («Степові обрії України»)',
      `readyState=${v3.readyState}, ${v3.videoWidth}×${v3.videoHeight}, duration=${v3.duration} с`,
    );

    await desktopCtx.close();

    // =========================================================================
    // 2. Мобільна адаптивність: 360×780 та 390×844
    // =========================================================================
    for (const vp of [
      { name: '360x780', width: 360, height: 780 },
      { name: '390x844', width: 390, height: 844 },
    ]) {
      const mobileCtx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        locale: 'uk-UA',
        colorScheme: 'dark',
        hasTouch: true,
        isMobile: true,
      });
      const mPage = await mobileCtx.newPage();
      attachErrorListeners(mPage, `mobile-${vp.name}`);

      await mPage.goto(BASE_URL, { waitUntil: 'networkidle' });
      await waitForVideoReady(mPage, 17);

      const layout = await mPage.evaluate(() => {
        const doc = document.documentElement;
        const stageRect = document.getElementById('player-stage').getBoundingClientRect();
        const items = Array.from(
          document.querySelectorAll('.controls-row .ctrl-btn, .controls-row #time-display'),
        )
          .map((el) => {
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return {
              id: el.id,
              visible: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0,
              left: r.left,
              right: r.right,
              top: r.top,
              bottom: r.bottom,
              width: Math.round(r.width),
              height: Math.round(r.height),
            };
          })
          .filter((item) => item.visible);

        const overlaps = [];
        for (let i = 0; i < items.length; i += 1) {
          const a = items[i];
          if (a.left < stageRect.left - 1 || a.right > stageRect.right + 1) {
            overlaps.push(`${a.id} виходить за межі сцени`);
          }
          for (let j = i + 1; j < items.length; j += 1) {
            const b = items[j];
            const intersectX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const intersectY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (intersectX > 0.5 && intersectY > 0.5) {
              overlaps.push(`${a.id} перекривається з ${b.id}`);
            }
          }
        }

        return {
          scrollWidth: doc.scrollWidth,
          clientWidth: doc.clientWidth,
          visibleHudItems: items.map((i) => `${i.id}(${i.width}×${i.height})`),
          overlaps,
        };
      });

      assert.equal(
        layout.scrollWidth,
        layout.clientWidth,
        `На ${vp.name} не має бути горизонтального переповнення: scrollWidth=${layout.scrollWidth}, clientWidth=${layout.clientWidth}`,
      );
      assert.deepEqual(
        layout.overlaps,
        [],
        `На ${vp.name} виявлено перекриття/вихід за межі кнопок HUD: ${layout.overlaps.join('; ')}`,
      );
      metrics.mobile[vp.name] = layout;
      logPass(
        `Мобільна адаптивність ${vp.name}`,
        `scrollWidth=${layout.scrollWidth} === clientWidth=${layout.clientWidth}, 0 перекриттів HUD (${layout.visibleHudItems.length} елементів)`,
      );

      // Скріншот #4 на 390×844: «Степові обрії України» із субтитрами та панеллю під плеєром
      if (vp.name === '390x844') {
        await mPage.locator('#playlist-list .playlist-select-btn').nth(2).click();
        await waitForVideoReady(mPage, 14);
        await mPage.evaluate(async () => {
          const v = document.getElementById('video-el');
          await new Promise((resolve) => {
            const onSeeked = () => {
              v.removeEventListener('seeked', onSeeked);
              resolve();
            };
            v.addEventListener('seeked', onSeeked);
            v.currentTime = 6.5;
          });
          if (v.paused) {
            await v.play();
          }
        });
        await mPage.waitForFunction(
          () =>
            document.getElementById('stage-loader')?.hidden === true &&
            document.getElementById('video-el')?.seeking === false &&
            document.getElementById('time-current')?.textContent !== '00:00',
          null,
          { timeout: 5000 },
        );
        const steppeSub = (await waitForSubtitleText(mPage, 'пшениці')).trim();
        assert.ok(steppeSub.includes('пшениці'), `Очікувались субтитри Степів, отримано "${steppeSub}"`);

        const shot4 = path.join(PROOF_DIR, '04-mobile-390-steppe.png');
        await mPage.screenshot({ path: shot4 });
        metrics.screenshots.push('proof/04-mobile-390-steppe.png');
        logPass('Скріншот #4 збережено', 'proof/04-mobile-390-steppe.png');
      }

      await mobileCtx.close();
    }

    // =========================================================================
    // 3. Фінальна перевірка 0 помилок консолі / сторінки / HTTP
    // =========================================================================
    assert.deepEqual(
      metrics.consoleErrors,
      [],
      `Виявлено console.error: ${metrics.consoleErrors.join(' | ')}`,
    );
    assert.deepEqual(
      metrics.pageErrors,
      [],
      `Виявлено pageerror: ${metrics.pageErrors.join(' | ')}`,
    );
    assert.deepEqual(
      metrics.httpErrors,
      [],
      `Виявлено HTTP-помилки >= 400: ${metrics.httpErrors.join(' | ')}`,
    );
    logPass('Відсутність консольних, JS та HTTP-помилок', 'console.error=0, pageerror=0, HTTP>=400=0');

    console.log('\n=== ПІДСУМОК E2E-ДОКАЗІВ ===');
    console.log(JSON.stringify(metrics, null, 2));
    console.log(`\nУсі ${metrics.passedChecks} наскрізних перевірок успішно пройдено!\n`);
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('\n[E2E FAIL]', err);
  process.exitCode = 1;
});
