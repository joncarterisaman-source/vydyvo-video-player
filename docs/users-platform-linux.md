# Відгуки реальних українських користувачів — платформа Linux

> **Середовище перевірки:** живий плеєр «Видиво» (`http://127.0.0.1:4173`) у Google Chrome Linux (`1920×1080` та `1366×768`), автономний Go-бінарник `dist/vydyvo-linux-amd64`, інсталятор `platforms/desktop-go/install-linux.sh`, зібрані пакети `platforms/desktop-electron/dist/Vydyvo-1.0.0-linux-amd64.deb` і `.AppImage`, а також вихідний код `platforms/desktop-go/main.go`, `platforms/desktop-electron/main.js`, `preload.js`, `package.json` і `src/player/controller.js`.

---

## Користувач #1 — Тарас (30 років, Харків)

- **Пристрій та ОС:** десктоп/ноутбук `1920×1080`, **Ubuntu 24.04 LTS (GNOME 46, Wayland)**
- **Збірка:** Electron `.deb` (`Vydyvo-1.0.0-linux-amd64.deb`, 86 МБ / ~286 МБ після встановлення) та `.AppImage` (`119 МБ`)
- **Сценарій використання:** встановив `.deb` і періодично запускає відео прямо з термінала (`vydyvo movie.mp4`) або подвійним кліком із файлового менеджера Nautilus; очікує повноцінну інтеграцію з **MPRIS** у GNOME Wayland (медіаклавіші на клавіатурі/навушниках, віджет у шторці сповіщень та на екрані блокування), чистий інтерфейс на Full HD-моніторі та стабільну роботу MP4/WebM із субтитрами.

### Оцінка: **6,5 / 10**

---

### Що працює чудово саме на Linux (Ubuntu Wayland, `1920×1080`)

1. **Чистий, зібраний інтерфейс на `1920×1080` без жодного візуального сміття.**
   Робоча область центрується в `1560 px`, плеєр займає `1112×626` (16:9) із бічною панеллю `380 px`, горизонтального переповнення немає (`scrollWidth = 1920`). У режимі театру (`T`) відео розгортається на `1920×842` (`max-height: 78dvh`). Після кліку на Play фокус коректно знімається з кнопки, і HUD автоматично ховається через ~3 с — у кадрі нічого не заважає.
2. **MP4, WebM та українські субтитри (WebVTT + SRT) працюють чітко.**
   У тестовій сесії обидва формати (`video/mp4; codecs="avc1.42E01E"` і `video/webm; codecs="vp9, opus"`) відтворюються плавно (`readyState: 4`, 1280×720), `kyiv-evening.webm` відкрився без жодних консольних помилок (`console.error = 0`). Окремий плюс за `resolvePlayableSource()` у `src/player/controller.js` та наявність `.webm`-дублікатів у `platforms/desktop-electron/web/media/` — вбудовані ролики гарантовано програються навіть у відкритих збірках Electron без пропрієтарних кодеків. Імпорт зовнішнього `.srt` миттєво парсить кирилицю UTF-8.
3. **Гарячі клавіші на фізичному `event.code` (ЙЦУКЕН + QWERTY).**
   На Ubuntu я постійно перемикаюся між українською та англійською розкладками (`Super+Space`) — те, що `Space`, `K`, `J`, `L`, `M`, `T`, `F`, `C`, `,`/`.` працюють незалежно від розкладки, реально економить нерви.
4. **Грамотна архітектура локального HTTP 206 стрімінгу та безпеки в Electron.**
   У `platforms/desktop-electron/main.js` піднято локальний сервер на `127.0.0.1` з підтримкою `Range` (`206 Partial Content`) і токенізованим маршрутом `/__external/<token>/...`, увімкнено `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, а зовнішні посилання відкриваються через `shell.openExternal`. Також додано `requestSingleInstanceLock()` і повністю українізоване нативне меню (`Файл`, `Вигляд`, `Довідка`, `Ctrl+O`, `Ctrl+U`, `F11`).

---

### Конкретні проблеми, незручності та відсутні Linux-функції

1. **Повна відсутність Media Session API → зламана інтеграція з MPRIS у GNOME / KDE.**
   У коді `src/` немає жодного виклику `navigator.mediaSession`. Під час живого відтворення у Chrome на `1920×1080` перевірено:
   - `navigator.mediaSession.metadata === null`
   - `navigator.mediaSession.playbackState === "none"`
   Через це у шторці сповіщень GNOME 46, на екрані блокування та в `playerctl` замість назви відео, поточного розділу й обкладинки показується лише загальний заголовок вкладки/вікна, прогрес-бар MPRIS не синхронізується (`setPositionState` не викликається), а апаратні медіаклавіші **Next / Previous / Seek** на клавіатурі та Bluetooth-навушниках взагалі не перемикають плейлист «Видиво».
2. **Команда `vydyvo movie.mp4` у терміналі не працює після встановлення `.deb`.**
   У `platforms/desktop-electron/package.json` вказано `"name": "vydyvo-desktop"`, `"productName": "Видиво"` і не задано `linux.executableName: "vydyvo"`. Як наслідок, `postinst` у `.deb` розпаковує програму в кириличний шлях `/opt/Видиво/vydyvo-desktop` і створює симлінк `/usr/bin/vydyvo-desktop`, а не `/usr/bin/vydyvo`. Спроба запустити `vydyvo movie.mp4` закінчується `Command 'vydyvo' not found`.
3. **Баг із відносними шляхами в `second-instance` та `file://` URI із Nautilus (`main.js`).**
   - У `platforms/desktop-electron/main.js` (рядки 437–446) обробник `app.on('second-instance', (_event, commandLine) => ...)` ігнорує третій аргумент `workingDirectory`, а `extractVideoFilesFromArgv()` робить `path.resolve(arg)` відносно CWD **першого** екземпляра. Якщо «Видиво» вже запущено з меню GNOME (де CWD — `~`), а я в терміналі з `~/Videos` викликаю `vydyvo-desktop movie.mp4`, плеєр шукає `~/movie.mp4`, не знаходить файл і мовчки нічого не робить.
   - У `.desktop`-файлі всередині `.deb` прописано `Exec="/opt/Видиво/vydyvo-desktop" %U`, тобто Nautilus передає URI вигляду `file:///home/taras/Videos/movie.mp4`. Але `extractVideoFilesFromArgv()` не декодує `file://` через `url.fileURLToPath()`, тому відкриття через «Відкрити за допомогою → Видиво» у файловому менеджері може мовчки не спрацювати.
4. **Відсутня нативна підтримка Wayland в Electron + конфлікт `StartupWMClass` та нюанси AppImage на Ubuntu 24.04.**
   - У `platforms/desktop-electron/main.js` немає `app.commandLine.appendSwitch('ozone-platform-hint', 'auto')` (і в `package.json` не увімкнено Wayland-прапорці). На Ubuntu 24.04 Wayland Electron стартує під XWayland — при дробовому масштабуванні (125% / 150%) шрифти виглядають розмитими.
   - У `.desktop` задано `StartupWMClass=vydyvo`, тоді як бінарник називається `vydyvo-desktop` — у доці GNOME вікно може з’являтися як окрема сіра іконка-шестерня замість прив’язки до іконки «Видиво».
   - `.AppImage` (119 МБ) на чистій Ubuntu 24.04 не запускається без ручного встановлення `libfuse2t64` і натикається на обмеження AppArmor для unprivileged user namespaces у Electron sandbox.
5. **Неузгодженість `preload.js` і веб-ядра + прокрутка поповера налаштувань.**
   - `preload.js` експонує `window.vydyvoDesktop.openFileDialog()`, але `src/player/controller.js` його ніде не викликає: кнопка «Відкрити файл» у шапці відкриває звичайний браузерний `<input type="file">`, а `Ctrl+O` із меню — нативний Electron-діалог. При цьому `preload.js` передає CLI-файли через приховане заповнення `#url-form`, через що локальний файл додається як `sourceType: 'url'` з озвучкою «Відкрито відео за посиланням».
   - Навіть на `1920×1080` поповер `#settings-popover` має висоту `460 px` при `scrollHeight: 833 px` — майже половина налаштувань (повтор, A–B цикл, тема) схована за внутрішнім скролом.
   - Для власних локальних файлів користувача в контейнерах `.mkv` (HEVC/AC-3/DTS) або пропрієтарних H.264-кодеків у стандартних збірках Electron можливості все одно обмежені рушієм Chromium без системного FFmpeg/VA-API.

---

### Топ-2 пріоритетні побажання (Тарас)

1. **Реалізувати повноцінний Media Session API (`navigator.mediaSession`) для MPRIS у GNOME/KDE:** передавати `MediaMetadata` (назва відео, активний розділ як `artist`/`album`, постер у `artwork`), оновлювати `playbackState` і `setPositionState()`, та прив’язати обробники `play`, `pause`, `previoustrack`, `nexttrack`, `seekbackward`, `seekforward`, `seekto`.
2. **Довести до ладу Linux CLI, `.deb` та Wayland в Electron:** задати `executableName: "vydyvo"` (щоб у PATH була команда `vydyvo`, без кирилиці у `/opt/`), виправити `extractVideoFilesFromArgv` з урахуванням `workingDirectory` і `file://` URI, а також додати `app.commandLine.appendSwitch('ozone-platform-hint', 'auto')` для чіткого нативного Wayland.

---

## Користувач #2 — Богдан (25 років, Чернівці)

- **Пристрій та ОС:** ноутбук/десктоп `1920×1080` (іноді ноутбук `1366×768`), **Fedora 41 Workstation / Arch Linux**, мінімаліст (Hyprland / GNOME Wayland, основний браузер — Firefox, резервний — Chromium)
- **Збірка:** автономний Go-бінарник `dist/vydyvo-linux-amd64` (15 МБ) + скрипт встановлення `platforms/desktop-go/install-linux.sh`
- **Сценарій використання:** не хоче ставити 286-мегабайтний Electron; ставить легкий статичний бінарник через `install-linux.sh`, міряє споживання RAM/CPU, запускає плеєр у Firefox або Chromium та очікує швидкого відкриття локальних відео через CLI (`vydyvo clip.mp4`) або з файлового менеджера.

### Оцінка: **7,0 / 10**

---

### Що працює чудово саме на Linux (Fedora / Arch, Go-бінарник)

1. **Справді статичний бінарник із мізерним споживанням ресурсів — мрія мінімаліста.**
   Перевірка `ldd dist/vydyvo-linux-amd64` показала `not a dynamic executable`: нуль зовнішніх залежностей, запускається однаково на Arch, Fedora і навіть на дистрибутивах із `musl`. Вага — лише **15 МБ** (включно з усім інтерфейсом і трьома HD-відео!), проти 86 МБ `.deb` / 119 МБ `.AppImage`. У роботі сервер споживає лише **~5,5 МБ RSS** (`5556 КБ`), а сам веб-плеєр у вкладці — **4,26 МБ JS Heap**.
2. **Миттєвий старт, коректний HTTP 206 і вбудована самодіагностика `--headless-check`.**
   Запуск `./vydyvo-linux-amd64 --headless-check` за частку секунди перевіряє `GET / -> 200` і `Range: bytes=0-1023 -> 206 Partial Content`. Сервер слухає строго `127.0.0.1`, коректно захищає шляхи від path traversal і акуратно завершується за `SIGINT`/`SIGTERM`.
3. **Акуратний інсталятор `install-linux.sh` без `sudo`.**
   Скрипт написаний чисто (`set -euo pipefail`), сам визначає архітектуру (`amd64` / `arm64`), ставить усе строго у користувацький простір (`~/.local/bin/vydyvo`, іконки PNG 512×512 та масштабовану SVG у `~/.local/share/icons/hicolor/`, ярлик у `~/.local/share/applications/vydyvo.desktop`) і оновлює кеші `update-desktop-database` / `gtk-update-icon-cache`.
4. **Адаптивний інтерфейс на `1920×1080` і `1366×768` та нуль зайвих фонових трекерів.**
   На `1366×768` нижній HUD повністю поміщається в екран без прокрутки (`stage 938×528`), жодних зовнішніх запитів, телеметрії чи CDN — усе локально й чесно.

---

### Конкретні проблеми, незручності та відсутні Linux-функції

1. **Позиційні CLI-аргументи повністю ігноруються (`vydyvo movie.mp4` не відкриває файл!).**
   У `platforms/desktop-go/main.go` (рядки 277–281) `flag.Parse()` розбирає лише `-headless-check`, `-no-open`, `-port`, а `flag.Args()` взагалі не читається. Перевірено на практиці: запуск `./dist/vydyvo-linux-amd64 -no-open media/carpathians-dawn.mp4` мовчки ігнорує переданий файл і відкриває стандартний плейлист.
   Ба більше, `install-linux.sh` прописує у `vydyvo.desktop` рядок `MimeType=video/mp4;video/webm;video/ogg;video/x-matroska;video/quicktime;`, але `Exec=${BIN_DIR}/vydyvo` **без `%F`/`%U`** і без серверного ендпоїнта на кшталт `/__external/` (як у Electron). Через це у файловому менеджері Fedora/Arch з’являється пункт «Відкрити у Видиво», який просто ігнорує вибраний файл.
2. **Випадковий порт (`-port 0`) при кожному запуску стирає всі налаштування й закладки.**
   За замовчуванням `main.go` щоразу обирає новий ефемерний порт (`http://127.0.0.1:42761`, наступного разу `http://127.0.0.1:36387`). Оскільки `localStorage` і Service Worker у Firefox/Chromium прив’язані до `origin` (разом із портом), **при кожному перезапуску губляться тема, гучність, швидкість, стиль субтитрів і всі збережені закладки**, а в профілі браузера накопичуються «мертві» кеші Service Worker на одноразових портах.
3. **У Firefox (типовому браузері Fedora та багатьох користувачів Arch) процес Go «зависає» у фоні назавжди.**
   `findChromiumAppBrowser()` у `main.go` шукає лише Chromium-браузери (`google-chrome`, `chromium`, `brave-browser`, `microsoft-edge`). Якщо на системі стоїть тільки **Firefox**, спрацьовує fallback `xdg-open` з `isAppWindow = false`. Але в рядках 339–345 завершення сервера (`close(appClosedCh)`) прив’язане **тільки** до `isAppWindow == true`. Після закриття вкладки Firefox процес `vydyvo` ніколи не завершується сам і висить у пам’яті, доки його не вбити вручну через `pkill`/`Ctrl+C`.
4. **Відсутність `.webm`-фолбеку у Go-бінарнику (`--no-webm`) — пастка для чистої Fedora та Arch.**
   Перевірено на живому `vydyvo-linux-amd64`: запит `GET /media/carpathians-dawn.webm` повертає **`HTTP 404 Not Found`**, бо Go-збірка зроблена з прапорцем `--no-webm` (див. `install-linux.sh:28`). На «чистій» Fedora без підключеного RPM Fusion або на Arch із `ungoogled-chromium` (без пропрієтарного H.264) `controller.js` спробує перемкнутися на `fallbackSrc: 'media/*.webm'` і впреться в 404.
5. **Дрібні шорсткості профілю Chromium і `install-linux.sh`.**
   - `appProfileDir()` створює окремий профіль у `~/.cache/vydyvo-desktop-profile` (`os.UserCacheDir()`): системне очищення `~/.cache` зітре дані плеєра, а окремий `--user-data-dir` не підхоплює користувацькі прапорці апаратного декодування VA-API та Wayland (`~/.config/chromium-flags.conf`, `--ozone-platform-hint=auto`).
   - У `main.go` словник `mimeTypes` не містить `.mkv` та `.mov` (на відміну від Electron-версії).
   - `install-linux.sh` не попереджає, якщо `~/.local/bin` відсутній у `$PATH` (типово для мінімального Arch), не має прапорця `--uninstall` і жорстко вимагає структури репозиторію `../../dist/vydyvo-linux-${GO_ARCH}` (якщо скачати окремий бінарник із GitHub Releases без клонування репо — скрипт не спрацює).

---

### Топ-2 пріоритетні побажання (Богдан)

1. **Додати в `desktop-go/main.go` підтримку CLI-файлів (`vydyvo file.mp4 [sub.srt]`) і фіксований локальний порт за замовчуванням:** підняти захищений `/__external/` стрімінг із HTTP 206 (включно з `.mkv`/`.mov` та передачею початкового файлу у веб-ядро через query/API), оновити `Exec=${BIN_DIR}/vydyvo %F` у `install-linux.sh`, і використовувати сталий дефолтний порт (наприклад, `41730` з fallback на вільний порт + single-instance ping), щоб у Firefox і Chromium не зникали `localStorage`-налаштування та закладки.
2. **Вирішити роботу з Firefox і відкритими кодеками на Fedora/Arch:** додати коректний idle/heartbeat-таймаут завершення Go-процесу після закриття вкладки в Firefox (через `visibilitychange`/WebSocket або `beforeunload` beacon), перенести профіль із `~/.cache` у `~/.local/share/vydyvo`, додати `--ozone-platform-hint=auto` для Wayland у Chromium, і не вирізати `.webm` у Linux Go-збірці (або надати окрему збірку з WebM).
