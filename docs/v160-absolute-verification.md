# Акт фінальної верифікації «Видиво v1.6.0 — Усі платформи й усі формати всіх часів (1983–2027)»

- **Проєкт:** Український відеоплеєр «Видиво» (`ukr-video-player`, версія `1.6.0`)
- **Роль:** Незалежний Верифікатор (`Universal Format & Platform Verifier`)
- **Середовище:** Linux x86_64, Node.js `v22.23.5`, Google Chrome (`playwright-core`), FFmpeg (живий `/__transcode/`), Android SDK Build-Tools `35.0.0` (`apksigner`, `aapt2`)
- **Тестовий сервер:** `http://127.0.0.1:4173` (`server.mjs` v1.6.0 — HTTP `206 Range`, `/favicon.ico` → `200`, `/retro/compat.txt` → `200`, `/__transcode/` → `video/mp4`)
- **Фінальний вердикт:** **100% PASS — ГОТОВО ДО РЕЛІЗУ (0 `console.error`, 0 `pageerror`, 0 `HTTP >= 400`, усі 8 тестових пакетів і всі нативні артефакти пройшли перевірку)**

---

## 1. Регресійні тести (7 / 7 PASS)

| Набір тестів | Команда | Статус | Фактичні результати |
|---|---|---|---|
| Синтаксис JS | `npm run check` | **PASS** | Усі модулі (`src/*.js`, `retro-audio.js`, `retro-video.js`, `gamepad.js`, `legacy/legacy.js`) без помилок |
| Модульні тести (Unit) | `npm test` | **PASS** | **25 / 25 PASS** (`fail: 0`, 341.6 мс) — включно з тестами AIFF, Sun AU, Sound Blaster VOC, MIDI/KAR, Autodesk FLI/FLC, 150+ форматів, USF/PJS/AQT/VPlayer, B4S/SMIL та `ColorF3Blue` toggle |
| Десктопний E2E | `npm run test:e2e` | **PASS** | **25 / 25 PASS** (`currentTime: 0.000 → 1.128 с`, A–B цикл `-7.3 мс`, 0 помилок) |
| Мобільний + PWA E2E | `node tests/e2e-mobile-pwa.mjs` | **PASS** | iPhone 11 (portrait + landscape), iPad, PWA manifest, SW, HTTP 206 Range, 0 помилок |
| Формати v1.2.0 E2E | `node tests/e2e-v120-formats.mjs` | **PASS** | HLS `.m3u8` (`1.838 с`), ASS/SSA, Windows-1251, 3-вкладкові налаштування, MP3 аудіорежим, 0 помилок |
| Універсальні формати v1.3.0 E2E | `node tests/e2e-v130-universal.mjs` | **PASS** | DASH `.mpd`, FLV, MPEG-TS, M3U/XSPF, TTML/LRC/MicroDVD, `#formats-dialog` (**17 рядків**), вебсайт, 0 помилок |
| Усі епохи v1.5.0 E2E | `node tests/e2e-v150-all-eras.mjs` | **PASS** | `/legacy/` (`1280×720`, `1.5×`, 0 `unload` помилок), `/retro/` (`0` JS / `0` CSS, 19/19 посилань HTTP 200, `/favicon.ico` HTTP 200), Modern Web Smart TV/Gamepad, `/website/` (центр `0 px`, UA ↔ EN), **0 помилок** |

---

## 2. Новий наскрізний тест `tests/e2e-v160-all-formats-all-eras.mjs` (1983–2027)

Створено та прогнано відтворюваний тест [`tests/e2e-v160-all-formats-all-eras.mjs`](../tests/e2e-v160-all-formats-all-eras.mjs) у Google Chrome (`playwright-core`, `--autoplay-policy=no-user-gesture-required --disable-gpu --no-sandbox`).

| № | Сценарій перевірки | Статус | Фактичні виміряні дані |
|---|---|---|---|
| 1 | **1983 Standard MIDI / Karaoke** (`media/sample-melody.kar`) | **PASS** | Декодування у браузері: `duration = 10.629 с`, бейдж `MIDI/KAR 1983`, у `#subtitle-layer` відображено український караоке-текст: `«Ой у лузі червона калина похилилася,»` |
| 2 | **1988 Apple/Amiga AIFF** (`media/sample-classic.aiff`) | **PASS** | Декодування у браузері: `duration = 1.5 с`, бейдж `AIFF 1988` |
| 3 | **1989 Sun/NeXT μ-law AU** (`media/sample-sun.au`) | **PASS** | Декодування у браузері: `duration = 1.5 с`, бейдж `Sun AU 1989` |
| 4 | **1989 Creative Sound Blaster VOC** (`media/sample-dos.voc`) | **PASS** | Декодування у браузері: `duration = 1.505 с`, бейдж `Sound Blaster VOC 1989` |
| 5 | **1989 Autodesk Animator FLI** (`media/sample-retro.fli`) | **PASS** | `#retro-canvas-wrap` видимий (`hidden === false`), `#retro-canvas` має `width = 160`, `height = 100`, бейдж `Autodesk FLI/FLC 1989`; при перемиканні назад на MP4 (`carpathians-dawn.mp4`) `#retro-canvas-wrap` чисто ховається (`hidden === true`) |
| 6 | **1992 Microsoft AVI** (`media/sample-classic.avi`) через живий `/__transcode/` | **PASS** | `GET /__transcode/media/sample-classic.avi` → `HTTP 200`, `Content-Type: video/mp4`, валідний MP4 заголовок `ftyp` (`150 215` байт); відкриття через `__vydyvoOpenExternal` із `transcodeUrl` автоматично перемикається на `/__transcode/` та реально декодується у `<video>` (`readyState = 4`, `320×180`) |
| 7 | **`ColorF3Blue` toggle + `#formats-dialog`** | **PASS** | Перше натискання `ColorF3Blue` відкриває `#formats-dialog` (`open === true`, **17 рядків** діагностики `>= 17`); повторне натискання `ColorF3Blue` **закриває** діалог (`open === false`) |
| 8 | **`/retro/compat.txt` та вебсайт (`/website/`)** | **PASS** | `GET /retro/compat.txt` → `HTTP 200` (`3 533` символи, `ВИДИВО v1.6.0`, `1983–2027`); `/website/` → `HTTP 200`, кнопка `#btn-hero-download` рівно по центру (`deltaViewportPx = 0 px`, `deltaContainerPx = 0 px`), присутні згадки `v1.6` та `150+` форматів |
| 9 | **Нуль помилок браузера й HTTP** | **PASS** | **`console.error = 0`**, **`pageerror = 0`**, **`HTTP >= 400 = 0`** |

---

## 3. Верифікація локальних артефактів `v1.6.0`

| Артефакт / Конфіг | Статус | Розмір / Перевірка / SHA-256 |
|---|---|---|
| `dist/vydyvo-linux-amd64` | **PASS** | **25 960 632 Б**; `--version` → `Видиво v1.6.0 (linux/amd64)`; `--headless-check` → **PASS** (`GET / -> 200`, `63 179` байт — актуальний `v1.6.0 index.html`, HTTP 206 MP4/WebM, `/__ping -> 204`); SHA-256: `f85635d3eaa1f502826a750195909785a54a230baa781a5d7ae69550e94cd5e1` |
| `dist/vydyvo-wasi.wasm` | **PASS** | **3 549 520 Б**; `file` → `WebAssembly (wasm) binary module version 0x1 (MVP)`; magic-байти `00 61 73 6d 01 00 00 00` (`\x00asm`); SHA-256: `a0304a4832c4ae64372c9da1fcfd40bfea36739fd6afa6f50a19c451975a8abb` |
| `dist/vydyvo-android.apk` | **PASS** | **19 834 935 Б**; `aapt2`: `package='ua.vydyvo.player'`, `versionCode='7'`, `versionName='1.6.0'`, `minSdkVersion='21'`, `targetSdkVersion='35'`; `apksigner verify`: **Verifies** (`v1: true`, `v2: true`, `Number of signers: 1`); містить `retro-audio.js`, `retro-video.js`, `sample-melody.kar`, `sample-retro.fli`; SHA-256: `c4a591cbd737bc3899eaaa2b32a3329d8030279948838de5834eee3a8837f9a8` |
| `dist/vydyvo-samsung-tizen.wgt` | **PASS** | **15 413 723 Б**; `unzip -tq` — 0 помилок; `config.xml` має `version="1.6.0"`; містить `retro-audio.js`, `retro-video.js`, `retro/compat.txt`, `sample-melody.kar`, `sample-retro.fli`; SHA-256: `870cb9a594b09d80a6f1fb5d4ece64933efa4d23b3d640b96862dddeaa8118c3` |
| `dist/vydyvo-lg-webos-package.zip` | **PASS** | **15 413 330 Б**; `unzip -tq` — 0 помилок; `appinfo.json` має `"version": "1.6.0"`; містить `retro-audio.js`, `retro-video.js`, `retro/compat.txt`, `sample-melody.kar`, `sample-retro.fli`; SHA-256: `4cda58dd02b244d29978f5d4b8af86a37944131ca5cc0129bb16c1715ee5f7a0` |
| `platforms/desktop-electron/package.json` | **PASS** | `"version": "1.6.0"`, усі 4 поля `artifactName` суто ASCII без кирилиці: `Vydyvo-${version}-linux-${arch}.${ext}`, `Vydyvo-${version}-macos-${arch}.${ext}`, `Vydyvo-Setup-${version}-${arch}.${ext}`, `Vydyvo-Portable-${version}-${arch}.exe` |

---

## 4. Висновок

Усі попередні зауваження `v1.5.0` (подія `unload` у `legacy.js`, `/favicon.ico` 404, повторне натискання `ColorF3Blue` для закриття `#formats-dialog`, кириличні `artifactName` в Electron) **повністю виправлено й підтверджено тестами**. Усі нові ретро-декодери 1983–1992 (`MIDI/KAR`, `AIFF`, `Sun AU`, `Sound Blaster VOC`, `Autodesk FLI`, живий FFmpeg `/__transcode/` для `AVI`), 25 модульних тестів, 6 наскрізних E2E-наборів та всі локальні артефакти `v1.6.0` (включно з `WASI WebAssembly`, `Go Linux`, `Android APK`, `Samsung Tizen`, `LG webOS`) пройшли верифікацію на **100% PASS із 0 помилок**.
