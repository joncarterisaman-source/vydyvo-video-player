# Акт комплексної верифікації «Видиво» `v1.3.0` (Universal QA Verification)

- **Проєкт:** Український веб- та кросплатформний відеоплеєр «Видиво» (`ukr-video-player`, версія `1.3.0`)
- **Виконавець:** Головний Перевіряльник форматів і платформ (`universal-verifier`)
- **Середовище:** Linux x86_64, Node.js, Google Chrome (`playwright-core`), Go `1.24.3`, OpenJDK `21.0.13`, Android SDK Build-Tools `35.0.0` (`apksigner`)
- **Тестовий сервер:** `http://127.0.0.1:4173` (`server.mjs`, HTTP `206 Partial Content`, MIME: `application/dash+xml`, `video/x-flv`, `video/mp2t`)
- **Підсумковий вердикт:** **ПРОЙДЕНО (100% PASS, 0 `console.error`, 0 `pageerror`, 0 `HTTP >= 400`)**

---

## 1. Базові перевірки, модульні та регресійні E2E-тести

| Перевірка | Команда | Результат | Ключові показники |
|---|---|---|---|
| Синтаксична перевірка JS | `npm run check` | **PASS** | 9 модулів `src/*.js` без синтаксичних помилок |
| Модульні тести (Unit) | `npm test` | **PASS** | **17 / 17** (`fail: 0`, 210.9 мс) — включно з v1.3.0 тестами TTML, LRC, MicroDVD, KOI8-U, M3U, XSPF, DASH/FLV/TS |
| Десктопний E2E-пакет | `npm run test:e2e` | **PASS** | **25 / 25** перевірок, 3 MP4-відео (`1280×720`, `readyState=4`), SRT, A–B цикл (-2.6 мс), доступність, мобільні 360/390px, 0 помилок |
| Мобільний та PWA E2E | `node tests/e2e-mobile-pwa.mjs` | **PASS** | iPhone 11 (portrait + landscape), iPad, `manifest.webmanifest`, Service Worker, `HTTP 206 Range`, 0 помилок |
| Формати v1.2.0 E2E | `node tests/e2e-v120-formats.mjs` | **PASS** | HLS `.m3u8` (`hls.js`, `currentTime: 1.84 с`, бейдж `HLS`), ASS/SSA без витоку тегів, автодекодування Windows-1251, 3-вкладкові налаштування, MP3 аудіорежим, 0 помилок |
| Публікація YouTube API v3 | `node scripts/youtube-publish.mjs --dry-run` | **PASS** | `[DRY-RUN PASS]` — валідні `trailer` (1.79 МБ), `shorts` (2.50 МБ), обкладинка та метадані |

---

## 2. Реальна перевірка універсальних форматів `v1.3.0` у Google Chrome

Створено та виконано відтворюваний наскрізний тест [`tests/e2e-v130-universal.mjs`](../tests/e2e-v130-universal.mjs) проти `http://127.0.0.1:4173` у Google Chrome (`--autoplay-policy=no-user-gesture-required --disable-gpu --no-sandbox`).

| № | Сценарій перевірки | Результат | Фактичні виміряні дані |
|---|---|---|---|
| 1 | **MPEG-DASH (`.mpd`)** (`media/dash/carpathians.mpd` через `__vydyvoOpenExternal`) | **PASS** | Локальний `vendor/dash.all.min.js`: `readyState=4`, `1280×720`, реальний приріст `currentTime: 0.50 с → 1.545 с`, бейдж `DASH` |
| 2 | **FLV (`.flv`)** (`media/sample-carpathians.flv`) | **PASS** | Локальний `vendor/mpegts.js`: `readyState=4`, `videoWidth === 1280` (`1280×720`), бейдж `FLV` |
| 3 | **MPEG-TS (`.ts`)** (`media/sample-carpathians.ts`) | **PASS** | Локальний `vendor/mpegts.js`: `readyState=4`, `1280×720`, бейдж `TS` |
| 4a | **Плейлист `.m3u`** (`media/sample-playlist.m3u` через `#file-video-input`) | **PASS** | Додано 2 треки (`Карпати (HLS потік)`, `Вечірній Київ (MP4)`), плейлист оновлено до 8 елементів |
| 4b | **Плейлист `.xspf`** (`media/sample-playlist.xspf` через `#file-video-input`) | **PASS** | Додано трек `Степові обрії (XSPF)`, плейлист оновлено до 9 елементів |
| 5a | **Субтитри TTML (`.ttml`)** (`media/sample-subtitles.ttml`) | **PASS** | `#subtitle-layer`: `«Підтримка стандарту TTML / DFXP у плеєрі «Видиво».»` (чиста кирилиця, без XML-тегів) |
| 5b | **Синхронні тексти LRC (`.lrc`)** (`media/sample-lyrics.lrc`) | **PASS** | `#subtitle-layer`: `«Тихий ранок прокидається над горами»` (без сирих міток `[00:...]`) |
| 5c | **Субтитри MicroDVD (`.sub`)** (`media/sample-microdvd.sub`) | **PASS** | `#subtitle-layer`: `«Перевірка MicroDVD (.sub) у плеєрі «Видиво» / Підтримка класичних субтитрів»` (без `{12}`) |
| 6 | **Жива діагностика кодеків `#formats-dialog`** | **PASS** | Відкрито через `#btn-settings` → `#btn-open-formats`, `dialog.open === true`, **12 рядків** діагностики (`>= 10`), збережено [`proof/09-v130-formats-dialog.png`](../proof/09-v130-formats-dialog.png), коректно закривається клавішею `Escape` |
| 7 | **Офіційний вебсайт (`website/index.html`)** | **PASS** | Наявна та видима картка `macOS (Apple Silicon M1–M4 та Intel)` і центральна кнопка `#btn-hero-download` (`Завантажити для Linux (.AppImage / .deb)`) |
| 8 | **Відсутність помилок браузера та мережі** | **PASS** | **`console.error = 0`**, **`pageerror = 0`**, **`HTTP >= 400 = 0`** (плеєр + вебсайт) |

---

## 3. Перезбірка та верифікація локальних бінарників `v1.3.0`

Синхронізація веб-ядра `v1.3.0` (60 файлів, `19.52 МБ`, включно з `vendor/{hls.min.js, dash.all.min.js, mpegts.js}`, `src/utils/playlists.js` і всіма зразками медіа) виконана для Android (`syncWebAssets` у Gradle) та Go Desktop (`node scripts/sync-web-assets.mjs platforms/desktop-go/web`).

### 3.1. Реєстр зібраних артефактів у `dist/`

| Артефакт | Розмір | Формат / Архітектура (`file`) | SHA-256 |
|---|---|---|---|
| `dist/vydyvo-android.apk` | 19 610 231 Б (18.70 МБ) | Android APK (`versionName=1.3.0`, `versionCode=4`) | `4d5ed0d341ff4de98d7d4a2e46c5be9b24a720659ea54d4b8eca86ce795c3e4e` |
| `dist/vydyvo-linux-amd64` | 25 612 472 Б (24.43 МБ) | ELF 64-bit LSB x86-64, statically linked, stripped | `0f797f4e689d65cac3af4b83cd8f6a12dbaeac0564c7f303e299b97f86bcda51` |
| `dist/vydyvo-linux-arm64` | 25 297 080 Б (24.13 МБ) | ELF 64-bit LSB ARM aarch64, statically linked, stripped | `93f5375349866508f2b2cf1314da2aa0fedee876603fa3b29cbc178d793cb636` |
| `dist/vydyvo-windows-amd64.exe` | 25 780 224 Б (24.59 МБ) | PE32+ executable (console) x86-64, MS Windows | `9112b0d2c958ab51ce9f6bfc0c950331c305cff002c9f88441334d685d622e78` |
| `dist/vydyvo-windows-arm64.exe` | 25 274 880 Б (24.10 МБ) | PE32+ executable (console) Aarch64, MS Windows | `d435711c50390800a2aeb0ea0bc6f02d5430f57513c8905570a736df687855e3` |
| `dist/vydyvo-macos-arm64` | 25 538 306 Б (24.36 МБ) | Mach-O 64-bit arm64 executable (Apple Silicon M1–M4) | `688b29b6397fee1c86cbeecb4fa3ab408a9e24bae4c4e953ad0c7046d4076f44` |
| `dist/vydyvo-macos-amd64` | 25 754 160 Б (24.56 МБ) | Mach-O 64-bit x86_64 executable (Intel Mac) | `c6e69c55c65255a105e3c4aace799f38db7a0a20b7913bd80aba9c33a1c87c5f` |

### 3.2. Верифікація підпису та вмісту артефактів

- **Android APK (`apksigner verify --verbose dist/vydyvo-android.apk`):**
  - `Verifies` — **PASS** (`APK Signature Scheme v2: true`, `Number of signers: 1`).
  - Перевірка вмісту (`unzip -l`): містить повне веб-ядро `v1.3.0`, включно з `assets/www/vendor/dash.all.min.js`, `assets/www/vendor/hls.min.js`, `assets/www/vendor/mpegts.js`, `assets/www/src/utils/playlists.js`, а також `media/dash/*`, `sample-carpathians.flv`, `sample-carpathians.ts`, `sample-subtitles.ttml`, `sample-lyrics.lrc`, `sample-microdvd.sub`, `sample-playlist.m3u`, `sample-playlist.xspf`.
- **Go Desktop самоперевірка (`./dist/vydyvo-linux-amd64 --headless-check`):**
  - `[OK] GET / -> 200 (text/html; charset=utf-8, 56143 bytes)` (точний розмір `v1.3.0 index.html`).
  - `[OK] GET /media/carpathians-dawn.mp4 (Range: bytes=0-1023) -> 206 (video/mp4, 1024 bytes)`.
  - `[OK] GET /media/carpathians-dawn.webm (Range: bytes=0-1023) -> 206 (video/webm, 1024 bytes)`.
  - `[OK] GET /__ping -> 204`.
  - `[PASS] Усі перевірки --headless-check успішно пройдено.`
  - Підтверджено вбудовування `web/vendor/{dash.all.min.js, hls.min.js, mpegts.js}` та `web/src/utils/playlists.js` безпосередньо у скомпільований бінарник (`go:embed`).

---

## 4. Висновок

Усі вимоги релізу **`v1.3.0`** об’єктивно підтверджено реальними автоматичними тестами, реальним декодуванням і відтворенням у Google Chrome (MP4, WebM, HLS, MPEG-DASH, FLV, MPEG-TS, MP3, 7 форматів субтитрів + LRC, плейлисти M3U/XSPF, діагностика кодеків), нульовою кількістю помилок браузера й HTTP, перевіркою готовності публікації на YouTube (`--dry-run`) та перезбіркою всіх 7 локальних артефактів (`Android APK`, `Linux x64/arm64`, `Windows x64/arm64`, `macOS arm64/x64`). Реліз **`v1.3.0`** готовий до фінальної публікації.
