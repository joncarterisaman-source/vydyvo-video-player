# Готові анонси для спільнот та соцмереж — «Видиво» (v1.0.0)

Нижче зібрано тексти для різних майданчиків, адаптовані під культуру та правила кожної платформи.

> **Правила чесного поширення:**
> - Публікуйте лише там, де це дозволено правилами спільноти (перевіряйте правила самопромоції на Reddit і форумах).
> - Не використовуйте ботів, накруток чи масового кроспостингу в десятки чатів за годину.
> - Завжди залишайтеся в коментарях, щоб відповідати на технічні запитання й чесно фіксувати баги або побажання у GitHub Issues.

---

## 1. Telegram (для власного каналу або тематичних українських ІТ/open-source спільнот)

```text
Вийшов реліз «Видиво» v1.0.0 — українського open-source відеоплеєра без реклами й трекерів 🇺🇦

Працює одразу в браузері (PWA, зокрема встановлюється на iPhone 11 та iPad через Safari) і має готові збірки під Android (.apk), Windows (.exe) та Linux (.AppImage, .deb, автономний Go-бінарник).

Що всередині:
• Гарячі клавіші працюють однаково в українській (ЙЦУКЕН) та англійській (QWERTY) розкладках
• Локальні відео (.mp4, .webm, .mov, .mkv, .ogg) через кнопку або Drag & Drop + прямі http(s):// посилання
• Субтитри .vtt та .srt із миттєвою конвертацією UTF-8 кирилиці прямо у браузері
• Точний A–B повтор фрагмента, покадрове зміщення (, / .), швидкість 0,25×–2×, закладки з нотатками й Undo, знімок кадру PNG
• Темна, світла й системна теми, доступність WCAG 2.1 AA (контраст субтитрів до 19.34:1)
• 0 сторонніх runtime-бібліотек у веб-ядрі, 10 unit + 25 E2E-тестів

Спробувати прямо зараз у браузері (з 3 вбудованими демо-відео):
https://joncarterisaman-source.github.io/vydyvo-video-player/

Сайт проєкту:
https://joncarterisaman-source.github.io/vydyvo-video-player/website/

Вихідний код і збірки v1.0.0:
https://github.com/joncarterisaman-source/vydyvo-video-player
https://github.com/joncarterisaman-source/vydyvo-video-player/releases

Буду вдячний за чесний фідбек, баг-репорти та ідеї для v1.1 у GitHub Issues!
```

---

## 2. X / Twitter (короткий тред українською та англійською)

### Український тред (3 пости)

**Пост 1/3:**
```text
Зарелізив «Видиво» v1.0.0 — український open-source відеоплеєр для Web/PWA, iPhone 11, iPad, Android, Windows і Linux 🎬

Працює без реклами, без акаунтів і без сторонніх JS-фреймворків. Спробувати можна за 5 секунд у браузері:
https://joncarterisaman-source.github.io/vydyvo-video-player/
```

**Пост 2/3:**
```text
Головна дрібниця, заради якої все задумувалось: гарячі клавіші плеєра прив’язані до фізичного event.code, тому вони НЕ ламаються, коли увімкнена українська розкладка ЙЦУКЕН.

Плюс: миттєві субтитри .srt/.vtt (UTF-8), точний A–B цикл на rAF, закладки з Undo, покадровий крок і WCAG 2.1 AA.
```

**Пост 3/3:**
```text
Під капотом: чистий ES-JavaScript + легкі локальні HTTP 206 сервери на Go (~15 МБ бінарники для Windows/Linux), Kotlin (APK ~12 МБ), SwiftUI (iOS) та Electron (.AppImage/.deb/.exe).

Сайт: https://joncarterisaman-source.github.io/vydyvo-video-player/website/
Код і релізи: https://github.com/joncarterisaman-source/vydyvo-video-player
```

### Англійський пост (1 компактний пост)

```text
Released Vydyvo v1.0.0 — a Ukrainian-first, open-source cross-platform video player (Web/PWA, Android, Windows, Linux, iOS/iPadOS).

• Zero-dependency ES JS core + Go / Kotlin / SwiftUI / Electron wrappers
• Physical `event.code` hotkeys (works in Cyrillic ЙЦУКЕН & QWERTY)
• Client-side SRT→WebVTT, rAF A–B loop, WCAG 2.1 AA

Try live: https://joncarterisaman-source.github.io/vydyvo-video-player/
Code: https://github.com/joncarterisaman-source/vydyvo-video-player
```

---

## 3. Reddit (з повагою до правил кожного сабреддіту)

### 3.1. `r/opensource`
**Title:** `Vydyvo v1.0 — Open-source, zero-dependency cross-platform video player (Web/PWA, Android APK, Go binaries, AppImage/deb, Windows)`

**Body:**
```text
Hi everyone,

I just published v1.0.0 of **Vydyvo («Видиво»)** — an open-source, Ukrainian-first video player designed to work cleanly offline across browsers and native desktop/mobile platforms without telemetry or ads.

- **GitHub:** https://github.com/joncarterisaman-source/vydyvo-video-player
- **Live Web / PWA Demo:** https://joncarterisaman-source.github.io/vydyvo-video-player/
- **Website:** https://joncarterisaman-source.github.io/vydyvo-video-player/website/
- **Releases (APK, Windows .exe, Linux Go/AppImage/deb):** https://github.com/joncarterisaman-source/vydyvo-video-player/releases

**Key technical details:**
- **Zero runtime dependencies** in the web core (vanilla ES Modules, HTML5, CSS3, no `innerHTML`/`eval`).
- **Offline byte-range seeking** via lightweight embedded `HTTP 206 Partial Content` servers in Go 1.22 (`embed.FS`), Kotlin (Android 7.0+), and SwiftUI (iOS 15+).
- **Layout-independent hotkeys (`event.code`):** shortcuts work identically on Ukrainian (ЙЦУКЕН) and English (QWERTY) keyboard layouts.
- **Features:** local files & Drag-and-Drop, client-side `.srt` → WebVTT conversion (UTF-8 Cyrillic), high-precision A–B loop (`requestAnimationFrame`), frame stepping (`,` / `.`), chapters, timecode bookmarks with notes & Undo, PNG frame snapshots, PiP, and dark/light/system themes (WCAG 2.1 AA).
- **Verified with tests:** 10 unit tests (Node Test Runner) + 25 Playwright E2E tests.

Feedback, bug reports, and PRs are very welcome — especially around packaging and codec/subtitle edge cases!
```

### 3.2. `r/linux`
> Перевірте правила `r/linux` (у будні проєкти часто краще публікувати у тредах або з чітким акцентом на Linux-архітектуру та пакування).

**Title:** `Vydyvo v1.0: Open-source video player shipping as a standalone 15 MB Go binary, AppImage, and .deb (x86_64 & arm64)`

**Body:**
```text
I built **Vydyvo**, an open-source cross-platform video player, and wanted to share the Linux packaging approach with the community.

On Linux, you can run it two ways (both built for `x86_64` and `arm64`):
1. **Standalone Go binary (~15 MB, zero external dependencies):** embeds the web core via Go 1.22 `embed.FS`, spins up a local `HTTP 206 Partial Content` server for smooth offline seeking, and opens cleanly without console clutter (includes `platforms/desktop-go/install-linux.sh` for `.desktop` menu integration).
2. **Electron `.AppImage` and `.deb` packages:** includes desktop entry and video MIME type associations (`mp4`, `webm`, `ogg`, `mkv`, `mov`).

Core features: zero-dependency vanilla JS core, client-side SRT→WebVTT conversion, physical `event.code` hotkeys (no broken shortcuts on non-Latin keyboard layouts like Ukrainian ЙЦУКЕН), `requestAnimationFrame` A–B loop, frame stepping, bookmarks with Undo, PNG snapshots, and WCAG 2.1 AA accessibility.

- **Source:** https://github.com/joncarterisaman-source/vydyvo-video-player
- **Releases:** https://github.com/joncarterisaman-source/vydyvo-video-player/releases
- **Live browser demo:** https://joncarterisaman-source.github.io/vydyvo-video-player/

Would appreciate any feedback on the `.deb` / `AppImage` packaging or Wayland/X11 behavior on your distro!
```

### 3.3. `r/selfhosted`
**Title:** `Vydyvo — Static, zero-dependency HTML5/PWA video player you can self-host anywhere (or run via a 15 MB Go binary)`

**Body:**
```text
If you want a lightweight, static, no-tracker video player for local files or direct `http(s)://` streams from your home server, I recently released **Vydyvo v1.0.0** (Ukrainian-first UI, open source).

Why it fits self-hosting well:
- **100% static frontend:** zero runtime npm packages, no database, no backend required — just serve the repo folder (or run the included `node server.mjs` / single 15 MB Go binary with HTTP 206 byte-range support).
- **Offline PWA:** installs nicely on desktop, Android, iPhone (tested on iPhone 11), and iPad via Safari.
- **Handy tools built in:** direct URL playback with scheme validation, local file Drag & Drop, client-side `.srt` → WebVTT conversion, chapter markers, timecode bookmarks stored locally with Undo, A–B loop, and dark/light themes (WCAG 2.1 AA).

- **Live demo:** https://joncarterisaman-source.github.io/vydyvo-video-player/
- **GitHub:** https://github.com/joncarterisaman-source/vydyvo-video-player
- **Website:** https://joncarterisaman-source.github.io/vydyvo-video-player/website/

Curious what self-hosters would want next — e.g., WebDAV/M3U playlist support or English UI toggle?
```

### 3.4. `r/ukraine`
> **Важливо:** у `r/ukraine` діють суворі правила щодо офтопу та самопромоції. Публікуйте лише якщо це відповідає поточним правилам сабреддіту (наприклад, у відповідний тематичний день, або з дозволу модераторів) та фокусуйтеся на користі для української цифрової культури й доступності.

**Title:** `Made an open-source, Ukrainian-first video player "Vydyvo" («Видиво») with full Cyrillic hotkey support and WCAG 2.1 AA accessibility`

**Body:**
```text
Hi r/ukraine!

I wanted to share a free, open-source Ukrainian software project I recently released: **Vydyvo («Видиво») v1.0.0** — a lightweight, ad-free video player built with a full Ukrainian interface and accessible design.

One small but frustrating issue it solves: media keyboard shortcuts usually stop working whenever you switch to the Ukrainian (ЙЦУКЕН) keyboard layout. Vydyvo binds shortcuts to physical key codes (`event.code`), so playback controls work identically in both Ukrainian and English layouts.

It works directly in your browser (including as a Safari PWA on iPhone/iPad) and has ready-to-download builds for Android, Windows, and Linux — complete with 3 bundled Ukrainian HD demo clips (*Carpathians at Dawn*, *Evening Kyiv*, *Steppe Horizons*) with Ukrainian WebVTT subtitles.

- **Try in browser:** https://joncarterisaman-source.github.io/vydyvo-video-player/
- **Website:** https://joncarterisaman-source.github.io/vydyvo-video-player/website/
- **Open-source code & downloads:** https://github.com/joncarterisaman-source/vydyvo-video-player

Happy to hear any suggestions from the community!
```

---

## 4. LinkedIn (професійний інженерний пост українською)

```text
Ділюся завершеним open-source проєктом — кросплатформенним українським відеоплеєром «Видиво» (v1.0.0).

Хотілося перевірити на практиці, наскільки далеко можна зайти з чистим веб-ядром без runtime-фреймворків, якщо правильно поєднати стандарти браузера та легкі нативні обгортки.

Що вийшло реалізувати:
1. Єдине веб-ядро на модульному ES JavaScript / HTML5 / CSS3 (0 runtime-залежностей, 0 innerHTML/eval) з офлайн-режимом PWA.
2. Локальні HTTP 206 Partial Content сервери всередині платформних збірок: Go 1.22 (~15 МБ портативні бінарники для Windows/Linux), Kotlin (Android APK ~12 МБ), SwiftUI (iOS/iPadOS 15+) та Electron (.AppImage, .deb, NSIS .exe).
3. Український UX без компромісів: гарячі клавіші на базі event.code працюють однаково в ЙЦУКЕН і QWERTY; клієнтський конвертер .srt → WebVTT коректно обробляє UTF-8 кирилицю.
4. Інструменти для навчання й аналізу відео: точний A–B цикл через requestAnimationFrame, покадровий крок, закладки з нотатками й Undo, знімки кадру PNG.
5. Інженерна дисципліна: відповідність WCAG 2.1 AA (контраст субтитрів до 19.34:1, цілі ≥ 40 px), 10 модульних і 25 наскрізних E2E-тестів у Playwright/Chrome.

Спробувати плеєр у браузері (без реєстрації):
https://joncarterisaman-source.github.io/vydyvo-video-player/

Сайт проєкту:
https://joncarterisaman-source.github.io/vydyvo-video-player/website/

Репозиторій та релізи v1.0.0:
https://github.com/joncarterisaman-source/vydyvo-video-player
https://github.com/joncarterisaman-source/vydyvo-video-player/releases

Буду радий конструктивному код-рев’ю, відгукам щодо UX та ідеям для v1.1!

#OpenSource #UkrainianTech #WebDevelopment #Accessibility #PWA #GoLang #Android #Linux
```

---

## 5. DOU Форум (розділ «Пет-проєкти» / «Show DOU»)

**Заголовок:** `«Видиво» v1.0 — відкритий український відеоплеєр на чистому JS + Go / Kotlin / SwiftUI / Electron`

**Текст:**
```markdown
Привіт, спільното!

Хочу показати свій open-source проєкт — кросплатформенний відеоплеєр **«Видиво» (`v1.0.0`)** із повністю українським інтерфейсом.

### Посилання
- Живе демо / PWA (відкривається одразу з 3 демо-відео): https://joncarterisaman-source.github.io/vydyvo-video-player/
- Офіційний сайт: https://joncarterisaman-source.github.io/vydyvo-video-player/website/
- Вихідний код на GitHub: https://github.com/joncarterisaman-source/vydyvo-video-player
- Готові збірки (Android APK, Windows .exe, Linux AppImage/deb/Go): https://github.com/joncarterisaman-source/vydyvo-video-player/releases

### Чому вирішив зробити
1. У більшості плеєрів гарячі клавіші перестають працювати при перемиканні на українську розкладку (ЙЦУКЕН). Тут усі скорочення прив’язані до фізичного `event.code`.
2. Хотілося мати один легкий плеєр із хорошими інструментами для конспектування й навчання (A–B цикл, закладки з нотатками й Undo, покадровий крок, миттєвий імпорт `.srt`/`.vtt`), який однаково працює на iPhone 11, iPad, Android, Windows і Linux.

### Технічні деталі
- **Веб-ядро:** ванільний HTML5 / CSS3 / ES Modules JS, 0 runtime-залежностей, 0 `innerHTML`/`eval`, валідація URL-схем.
- **Офлайн-збірки:**
  - Windows / Linux: портативний Go 1.22 лаунчер (`embed.FS` + локальний HTTP 206 сервер, ~15 МБ) та Electron 35 (`.exe`, `.AppImage`, `.deb`).
  - Android: Kotlin (`LocalMediaServer.kt` із HTTP 206, ~12 МБ `.apk`, API 24–35).
  - iPhone / iPad: Safari PWA (перевірено на iPhone 11 з урахуванням notch/Home Indicator) + нативний SwiftUI-проєкт (`platforms/ios/`).
- **Тести та доступність:** WCAG 2.1 AA, 10 unit-тестів (`node --test`) і 25 E2E-тестів у Playwright/Chrome (0 консольних і мережевих помилок).

### Про що хотів би почути фідбек
- Як поводиться інтерфейс і скрабінг на ваших пристроях/браузерах?
- Чи потрібна в `v1.1` окрема кнопка експорту закладок у Markdown-конспект і перемикач англійської мови інтерфейсу?
- Зауваження по коду або збірках вітаються в коментарях і GitHub Issues!
```

---

## 6. Facebook / Threads (живий, людяний пост для української аудиторії)

```text
Випустив у відкритий доступ український відеоплеєр «Видиво» (версія 1.0) 🎬🇺🇦

Без реклами, без підписок і без нав’язливих трекерів — просто зручний плеєр із повністю українським інтерфейсом.

Що особливо тішить:
— Гарячі клавіші працюють, навіть коли увімкнена українська розкладка клавіатури (не треба постійно перемикати мову, щоб поставити паузу чи перемотати).
— Субтитри .srt та .vtt із кирилицею підхоплюються миттєво, а їхній розмір і контраст можна налаштувати під себе.
— Є закладки з нотатками, повтор обраного фрагмента (A–B цикл — зручно для вивчення мов чи лекцій), покадровий перегляд і знімки кадру.
— Працює прямо в браузері (на iPhone та iPad додається на екран «Додому» як звичайний додаток), а також є готові файли для Android, Windows і Linux.

Можна відкрити і спробувати за 10 секунд (всередині вже є 3 короткі українські відео для тесту):
👉 Плеєр онлайн: https://joncarterisaman-source.github.io/vydyvo-video-player/
👉 Сайт проєкту: https://joncarterisaman-source.github.io/vydyvo-video-player/website/
👉 Завантажити на Android / Windows / Linux (GitHub): https://github.com/joncarterisaman-source/vydyvo-video-player/releases

Якщо спробуєте — напишіть, як враження і чого бракує для щоденного користування!
```
