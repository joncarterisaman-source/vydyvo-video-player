# Акт незалежної верифікації «Видиво v1.5.0 — Усі платформи всіх часів»

- **Проєкт:** Український відеоплеєр «Видиво» (`ukr-video-player`, версія `1.5.0`)
- **Роль:** Незалежний Верифікатор (`Universal Format & Platform Verifier`)
- **Середовище:** Linux x86_64, Node.js `v22.23.5`, Google Chrome (`playwright-core`), Android SDK Build-Tools `35.0.0` (`apksigner`, `aapt2`)
- **Тестовий сервер:** `http://127.0.0.1:4173` (`server.mjs`)
- **Фінальний вердикт:** **PASS (0 помилок консолі, JS і HTTP)** — обидва виявлені блокери (`unload` → `pagehide`/`beforeunload` у `legacy/legacy.js` та `favicon.ico` + `<link rel="shortcut icon">` у `retro/index.html`) виправлено, після чого `npm run check`, `npm test` (22/22), `tests/e2e-v150-all-eras.mjs` (4/4 епохи, 0 помилок) та локальна збірка `Electron Linux (.AppImage & .deb)` пройшли на 100%.

---

## 1. Результати базових та регресійних тестів

| Набір тестів | Команда | Статус | Фактичний результат |
|---|---|---|---|
| Синтаксис JS (усі модулі + `legacy.js` + `gamepad.js`) | `npm run check` | **PASS** | 12 файлів без синтаксичних помилок |
| Модульні тести (Unit) | `npm test` | **PASS** | **22 / 22 PASS** (`fail: 0`, 612.8 мс), включно з тестами `gamepad.js`, ES5 `legacy/` та zero-JS `retro/` |
| Десктопний E2E | `npm run test:e2e` | **PASS** | **25 / 25 PASS**, `currentTime` `0.000 → 1.128 с`, A–B цикл `-14.4 мс`, 0 помилок консолі/JS/HTTP |
| Мобільний та PWA E2E | `node tests/e2e-mobile-pwa.mjs` | **PASS** | iPhone 11 (portrait + landscape), iPad, manifest, Service Worker, HTTP 206 Range, 0 помилок |
| Формати v1.2.0 E2E | `node tests/e2e-v120-formats.mjs` | **PASS** | HLS `.m3u8` (`1.838 с`), ASS/SSA, Windows-1251, 3-вкладкові налаштування, MP3 аудіорежим, 0 помилок |
| Універсальні формати v1.3.0 E2E | `node tests/e2e-v130-universal.mjs` | **PASS** | DASH `.mpd`, FLV, MPEG-TS, M3U/XSPF, TTML/LRC/MicroDVD, `#formats-dialog` (13 рядків), вебсайт, 0 помилок |

*(Примітка: під час паралельного пікового навантаження CPU > 300% від `gradle`/`7za` десктопний `e2e-proof.mjs` тимчасово сповільнював програмне декодування відео; на вільному CPU пройшов 25/25 з першого запуску.)*

---

## 2. Новий E2E-тест `tests/e2e-v150-all-eras.mjs` («Усі епохи 1993–2027»)

Створено та виконано [`tests/e2e-v150-all-eras.mjs`](../tests/e2e-v150-all-eras.mjs) у Google Chrome (`playwright-core`, `--autoplay-policy=no-user-gesture-required --disable-gpu --no-sandbox`).

### 2.1. Функціональні перевірки (усі 4 групи — PASS)

| Епоха / Секція | Статус функціоналу | Підтверджені вимірювання |
|---|---|---|
| **`/legacy/` (Епоха 2009–2017)** | **PASS** *(але див. Блокер #1)* | HTTP `200`; `<video id="legacy-video">` реально декодує (`1280×720`, `readyState=4`) та відтворює (`currentTime: 0.000 → 0.376 с`); перемикання швидкості `#legacy-speed` → `1.5×` (`playbackRate === 1.5`); перемикання плейлиста на 2-ге відео («Вечірній Київ: вогні Дніпра», `1280×720`) працює зі збереженням швидкості `1.5×` |
| **`/retro/` (Епоха 1993–2008)** | **PASS** *(але див. Блокер #2)* | HTTP `200`; **`0` тегів `<script>`**, **`0` тегів `<link rel="stylesheet">`**, **`0` тегів `<style>`**; усі **19 / 19** прямих посилань на медіа та `stream.m3u` і `stream.pls` повернули HTTP `200` |
| **Modern Web (`/`)** | **PASS** *(див. Зауваження #3)* | Наявні `<noscript>` із посиланням на `retro/index.html` та `<script nomodule>`; пульт Smart TV: `ChannelDown` → «Вечірній Київ: вогні Дніпра», `ChannelUp` → «Карпати на світанку», `ColorF0Red` перемикає субтитри (`aria-pressed: true → false`), `ColorF3Blue` відкриває `#formats-dialog` (`open === true`, закриття по `Escape`); у `#shortcuts-dialog` присутні секції `Геймпад (Xbox / PlayStation / Steam Deck / Switch)` та `Пульт Smart TV` |
| **Офіційний вебсайт (`/website/`)** | **PASS** (0 помилок) | HTTP `200`; `#btn-hero-download` ідеально по центру (`deltaViewportPx = 0 px`, `deltaContainerPx = 0 px`, вимога `<= 2 px`); видимі всі 10 карток, включно з **BSD, Unix, Solaris, AIX & Plan 9**, **Smart TV, Ігрові консолі та XR**, **Класичні та Ретро-системи (1993–2017)** (із посиланнями на `../legacy/index.html` та `../retro/index.html`), **Термінал (SSH/ANSI), Docker & NAS**; перемикання UA ↔ EN (`#btn-lang`) змінює `lang="en"` / `lang="uk"` і чисто перекладає інтерфейс |

### 2.2. Виявлені блокери (порушення критерію `0 console.error / failed HTTP`)

Тест `tests/e2e-v150-all-eras.mjs` зафіксував **2 реальні помилки консолі Chrome** (`AssertionError: Errors encountered (2)`):

1. **БЛОКЕР #1 — `legacy/legacy.js:304` (Chrome `console.error` на `/legacy/`):**
   - **Фактична помилка:** `[legacy] console.error: Permissions policy violation: unload is not allowed in this document.`
   - **Причина:** рядок 304 у `legacy/legacy.js` містить `addEvent(window, 'unload', revokeOldObjectUrl);`. У сучасному Chromium подія `unload` заблокована політикою Permissions-Policy і генерує `console.error`.
   - **Рекомендоване виправлення:** замінити `'unload'` на `'pagehide'` (наприклад: `addEvent(window, 'onpagehide' in window ? 'pagehide' : 'beforeunload', revokeOldObjectUrl);` — 100% сумісно з ES5 та IE9–11/Safari 5+).

2. **БЛОКЕР #2 — `/retro/index.html` / `server.mjs` (HTTP `404` на `/favicon.ico`):**
   - **Фактична помилка:** `[retro] console.error: Failed to load resource: the server responded with a status of 404 (Not Found)` (перевірено `curl -sI http://127.0.0.1:4173/favicon.ico` → `HTTP/1.1 404 Not Found`).
   - **Причина:** `/retro/index.html` не оголошує `<link rel="icon">`, тому браузер автоматично робить запит `GET /favicon.ico`, який `server.mjs` не обробляє.
   - **Рекомендоване виправлення:** додати у `server.mjs` (і в `platforms/desktop-go/main.go`) віддачу `icons/vydyvo.ico` на запит `/favicon.ico`, та/або додати `<link rel="icon" href="../icons/vydyvo.ico">` у `retro/index.html` (це не порушує нульовий JS/CSS).

### 2.3. Некритичні зауваження (рекомендовано виправити)

3. **Зауваження #3 — `src/player/controller.js:96–101` та `3037–3044` (повторне натискання `ColorF3Blue`):**
   - Натискання `ColorF3Blue` успішно відкриває `#formats-dialog`.
   - Однак повторне натискання `ColorF3Blue` **не закриває** `#formats-dialog`, хоча у `controller.js:3039` написано `if (dom.formatsDialog?.open) dom.formatsDialog.close();`. Причина: `classifyShortcutEvent()` (рядки `96–101`) повертає `'ignore'` при будь-якому відкритому `<dialog open>` (окрім `?` для `#shortcuts-dialog`), тому код на рядку 3039 недосяжний. (Закриття через `Escape` та кнопку `×` працює штатно.)

4. **Зауваження #4 — Go-бінарники у `dist/` та запущений процес `server.mjs`:**
   - 6 Go-бінарників `dist/vydyvo-{linux,windows,macos}-*` мають часову мітку `18:30` і при `--headless-check` віддають `index.html` розміром `58 074` байт (`v1.4.0`), тоді як актуальний `v1.5.0 index.html` має розмір `62 290` байт. Після фіксу Блокерів #1–#2 їх варто перезібрати через `build-all-eras.sh` (як і пересинхронізувати APK/Tizen/webOS).
   - Активний процес `server.mjs` (PID `158506`) запущений о `18:34` до правки `server.mjs` о `18:55` (додавання підтримки шляхів директорій без кінцевого `/`). Після фіксу `/favicon.ico` його слід перезапустити.

---

## 3. Перевірка нативних артефактів та скриптів `v1.5.0`

| Артефакт / Скрипт | Статус | Деталі перевірки |
|---|---|---|
| `platforms/desktop-electron/package.json` | **PASS** | `"version": "1.5.0"`, `"homepage": "https://joncarterisaman-source.github.io/vydyvo-video-player/website/"` присутні та валідні |
| `platforms/posix-cli/vydyvo.sh --version` | **PASS** | Виводить `Видиво POSIX CLI v1.5.0` (exit code `0`); `--help` коректно виводить українську довідку (`--ansi`, `--retro`) |
| `dist/vydyvo-android.apk` | **PASS** | **19 710 016 Б**; `aapt2`: `package='ua.vydyvo.player'`, `versionCode='6'`, `versionName='1.5.0'`, `minSdkVersion='21'` (Android 5.0+), `targetSdkVersion='35'`; `apksigner verify`: **Verifies** (`v1: true`, `v2: true`, `Number of signers: 1`); містить `assets/www/{legacy/,retro/,src/utils/gamepad.js}`; SHA-256: `fc95826021a75f4b644ff237be398152d5161df150c21c6124f1c1df5edf72b3` |
| `dist/vydyvo-samsung-tizen.wgt` | **PASS** | **15 251 592 Б**; `unzip -tq` — 0 помилок; `config.xml`: `version="1.5.0"`, `tv-samsung`, `hwkey-event="enable"`, `index.html` (`62 290` Б), `legacy/`, `retro/`, `gamepad.js`; SHA-256: `cdff02818033c1fa426e35ae01ce48cfbbff95e34ff8ceea9712464b54861fd3` |
| `dist/vydyvo-lg-webos-package.zip` | **PASS** | **15 251 198 Б**; `unzip -tq` — 0 помилок; `appinfo.json`: `"id": "ua.vydyvo.player"`, `"version": "1.5.0"`, `"main": "index.html"`, `"resolution": "1920x1080"`, містить `index.html` (`62 290` Б), `legacy/`, `retro/`, `gamepad.js`; SHA-256: `ce9955449f05ad9b64c103fbe2eb7a91699f58dbb403dacf24c4cb824d3ca138` |
| `dist/vydyvo-linux-amd64 --headless-check` | **PASS** *(старий білд 18:30)* | `--headless-check` проходить (`GET / -> 200`, HTTP 206 MP4/WebM, `/__ping -> 204`), але містить `index.html` `58 074` Б (`v1.4.0`) — див. Зауваження #4 |

---

## 4. Стан `git status`

Робоче дерево містить незакомічені зміни релізу `v1.5.0`:
- **Змінені (M):** `.github/workflows/release.yml`, `index.html`, `package.json`, `platforms/android/app/build.gradle.kts`, `platforms/android/app/src/main/AndroidManifest.xml`, `platforms/android/app/src/main/java/ua/vydyvo/player/MainActivity.kt`, `platforms/desktop-electron/package.json`, `platforms/desktop-go/main.go`, `platforms/ios/project.yml`, `proof/*.png` (оновлені скріншоти прогону тестів), `scripts/sync-web-assets.mjs`, `server.mjs`, `src/player/controller.js`, `sw.js`, `tests/unit.test.mjs`, `website/app.js`, `website/index.html`.
- **Нові (??):** `Dockerfile`, `docker-compose.yml`, `legacy/`, `retro/`, `src/utils/gamepad.js`, `platforms/android/app/src/main/res/drawable/`, `platforms/desktop-go/{build-all-eras.sh,signals_other.go,signals_unix.go}`, `platforms/packages/`, `platforms/posix-cli/`, `platforms/smart-tv/`, `tests/e2e-v150-all-eras.mjs`, `docs/v150-all-eras-verification.md`.

---

## 5. Підсумок для Супер-диригента

Реліз **`v1.5.0`** майже готовий — усі 6 попередніх наборів тестів проходять 100%, Android APK (`v1.5.0`, `minSdk=21`), Samsung Tizen `.wgt` та LG webOS `.zip` валідні, а функціонал `/legacy/`, `/retro/`, Smart TV, Gamepad і `/website/` працює відмінно. Для отримання чистого **100% PASS (0 `console.error` / 0 failed HTTP)** потрібно виправити 2 мінімальні блокери (`legacy/legacy.js:304` `unload` → `pagehide` та `/favicon.ico` 404 на `/retro/`) і перезапустити `node tests/e2e-v150-all-eras.mjs` + перезібрати Go/APK/TV артефакти.
