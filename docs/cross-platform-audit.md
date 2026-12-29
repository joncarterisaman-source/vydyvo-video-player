# Технічний аудит кросплатформеності відеоплеєра «Видиво»

**Дата аудиту:** 2026-12-29  
**Аудитор:** Перевіряльник кросплатформеності (Principal Cross-Platform Compatibility Auditor)  
**Обсяг перевірки:** iPhone 11 / iOS, iPad / iPadOS, Android, Windows, Linux, Web/PWA та CI/CD (`.github/workflows/`)

---

## 1. Зведена матриця кросплатформеної сумісності

| Функція / Критерій | Web / PWA | iPhone 11 (iOS) | iPad (iPadOS) | Android (APK) | Windows (Go / Electron) | Linux (Go / Electron) |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| Вбудоване відтворення + Range 206 | ✅ | ⚠️ (serial I/O + RST) | ⚠️ (serial I/O + RST) | ✅ | ✅ (Go) / ⚠️ (Electron без H.264) | ✅ (Go) / ⚠️ (Electron без H.264) |
| Збереження налаштувань/закладок після перезапуску | ✅ | ❌ (порт `.any`) | ❌ (порт `.any`) | ❌ (порт `0`) | ❌ (порт `0`) | ❌ (порт `0`) |
| Відкриття зовнішніх відеофайлів (ОС / CLI / Share) | ✅ (picker/DnD) | ❌ (race на cold-start + хак `#url-form`) | ❌ (race + хак `#url-form`) | ❌ (немає `ACTION_VIEW`) | ❌ Go / ⚠️ Electron (CWD + хак) | ❌ Go / ❌ Electron (`file://` URI) |
| Media Session API (екран блокування / AirPods / SMTC / MPRIS) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Мобільні тач-жести (подвійний тап ±10 с) | ❌ | ❌ | ❌ | ❌ | N/A | N/A |
| Автозбереження позиції (Resume Playback) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Керування гучністю (або приховування read-only) | ⚠️ (Safari iOS) | ❌ (фейковий слайдер) | ❌ (фейковий слайдер) | ✅ | ✅ | ✅ |
| Повноекранний режим + субтитри | ✅ | ⚠️ (аудіосесія `-50`) | ⚠️ (`isElementFullscreen` вимк.) | ⚠️ (примусовий landscape) | ✅ | ✅ |
| Picture-in-Picture (PiP) | ✅ | ⚠️ (аудіосесія `-50`) | ⚠️ (аудіосесія `-50`) | ⚠️ (в PiP вся сторінка) | ✅ | ✅ |
| Збереження знімку кадру (PNG) | ✅ | ❌ (`WKWebView` блокує `<a download>`) | ❌ (`WKWebView` блокує `<a download>`) | ❌ (немає `DownloadListener`) | ✅ | ✅ |
| Safe-Area / Cutout / Адаптивність | ✅ | ⚠️ (landscape + 40px HUD) | ⚠️ (Slide Over 320px + 1024px) | ⚠️ (немає `displayCutout`) | ✅ | ⚠️ (Wayland scaling / `StartupWMClass`) |
| CI/CD стабільність збірки | ✅ | ❌ (ризик timeout `macos-latest`) | ❌ (ризик timeout `macos-latest`) | ⚠️ (`assembleDebug`) | ⚠️ (`npm install`) | ⚠️ (`npm install` + AppArmor) |

**Загальна кількість знахідок:** **15 `[КРИТИЧНЕ]`**, **16 `[СУТТЄВЕ]`**, **6 `[ПОРАДА]`**.

---

## 2. Спільні кросплатформенні архітектурні та UX-розриви (усі 5 платформ)

### [КРИТИЧНЕ] CP-01. Повна втрата `localStorage` (тема, налаштування, закладки, прогрес) при кожному перезапуску на ВСІХ нативних платформах через ефемерний порт (`0` / `.any`)
- **Файли:**
  - `platforms/ios/Vydyvo/LocalHTTPServer.swift:65` (`port: .any`)
  - `platforms/android/app/src/main/java/ua/vydyvo/player/LocalMediaServer.kt:48` (`ServerSocket(0, 50, loopback)`)
  - `platforms/desktop-electron/main.js:199` (`server.listen(0, HOST)`)
  - `platforms/desktop-go/main.go:280,288` (`port := flag.Int("port", 0, ...)`)
  - `src/utils/storage.js:10-60`
- **Причина:** Браузерний `localStorage` ізольований за **Origin** (`scheme + host + port`). Оскільки всі 4 нативні обгортки щоразу запускають локальний сервер на випадковому порту (`http://127.0.0.1:51234` → `http://127.0.0.1:58901`), кожен запуск додатку бачить **порожній `localStorage`**.
- **Вплив:**
  1. Тема оформлення, гучність, швидкість, розмір/фон субтитрів, усі збережені закладки (`vydyvo-bookmarks`) і позиція перегляду **безслідно зникають** після закриття додатку на iOS, iPadOS, Android, Windows і Linux.
  2. У Electron та desktop-go додатково `src/main.js:122-129` реєструє Service Worker на кожному новому порту, засмічуючи профіль користувача десятками мертвих `CacheStorage` і `Local Storage` баз.
- **План виправлення:**
  1. У всіх 4 локальних серверах спробувати прив’язатися до **фіксованого детермінованого порту** (наприклад, `41739` — або послідовно перевірити `41739`, `41740`, і лише у винятковому конфлікті падати на `0`).
  2. У `src/main.js:120-135` **не реєструвати Service Worker**, якщо додаток запущено у нативній обгортці або на `127.0.0.1` з маркером обгортки (нативні асети вже локальні, а `sw.js` там зайвий).
  3. (Додатковий захист) Передбачити опційний серверний `/__api/storage` або нативний міст для критичних даних, якщо порт `41739` раптом зайнятий іншою програмою.

### [КРИТИЧНЕ] CP-02. Повна відсутність Media Session API (`navigator.mediaSession`)
- **Файли:** `src/player/controller.js` (жодної згадки `mediaSession` у проєкті)
- **Вплив на всі 5 платформ:**
  - **iPhone 11 / iPad:** На екрані блокування та у Control Center відображається `127.0.0.1` без постера, не працюють кнопки «Наступне/Попереднє» та перемотування з AirPods / Bluetooth-навушників / Magic Keyboard.
  - **Android:** Немає системного медіа-сповіщення на екрані блокування та керування Bluetooth-гарнітурою.
  - **Windows:** Windows System Media Transport Controls (SMTC overlay) не показує назву відео/постер і не перемикає треки плейлиста.
  - **Linux:** Відсутня інтеграція з **MPRIS** (GNOME Quick Settings, KDE Plasma Media Controller, `playerctl`, апаратні медіа-клавіші).
- **План виправлення:**
  1. Створити `src/player/media-session.js` (або інтегрувати у `src/player/controller.js`) з ініціалізацією `if ('mediaSession' in navigator)`.
  2. Оновлювати `navigator.mediaSession.metadata = new MediaMetadata({ title, artist: 'Видиво', album: chapterTitle || 'Плейлист', artwork })` при `loadCurrentVideo()` та зміні розділу (використовувати `video.poster` або fallback `icons/icon-512.png`, конвертуючи у абсолютний URL через `new URL(src, window.location.href).href`).
  3. Зареєструвати обробники (кожен в окремому `try/catch` для сумісності з iOS Safari 15 та Android WebView): `play`, `pause`, `previoustrack`, `nexttrack`, `seekbackward` (−10 с), `seekforward` (+10 с), `seekto` (`fastSeek` або `seekTo`), `stop`.
  4. Оновлювати `navigator.mediaSession.playbackState` (`'playing'` / `'paused'` / `'none'`) і `navigator.mediaSession.setPositionState({ duration, playbackRate, position })` при `loadedmetadata`, `play`, `pause`, `seeked`, `ratechange` (з перевіркою `Number.isFinite(duration) && duration > 0 && position <= duration`).

### [КРИТИЧНЕ] CP-03. Відсутність мобільних тач-жестів (подвійний тап ліворуч/праворуч ±10 с) та конфлікт одинарного тапу/зуму
- **Файли:** `src/player/controller.js:1819-1868`, `styles/player.css:38-46`
- **Причина:**
  1. Обробник `videoEl` слухає лише `click` (пауза/відтворення із затримкою 180 мс) і `dblclick` (`toggleFullscreen()`). На мобільних (iPhone 11, iPad, Android) подвійний тап ліворуч/праворуч для перемотування `−10 с / +10 с` (стандарт YouTube/VLC) **повністю відсутній**.
  2. На `videoEl` / `.player-stage` відсутній `touch-action: manipulation;`, тому в iOS Safari швидкий подвійний тап викликає системний double-tap-to-zoom.
  3. При видимих контролах одинарний тап по відео на смартфоні ставить відео на паузу замість приховати HUD (приховати HUD на touch взагалі неможливо без очікування 3 с, а через баг CP-04 він не ховається взагалі!).
- **План виправлення:**
  1. Додати `touch-action: manipulation;` на `.player-stage` і `.video-el` у `styles/player.css`.
  2. Розділити в `controller.js` логіку для `pointerType === 'touch'` та `mouse`:
     - Для `mouse`: зберегти поточну поведінку (`click` → `togglePlay()`, `dblclick` → `toggleFullscreen()`).
     - Для `touch`: реалізувати власний розпізнавач подвійного тапу (вікно 280–300 мс):
       - Ліва зона (`x < rect.width * 0.35`): `seekBy(-10)` із накопичуваним OSD (`−10 с`, `−20 с`, `−30 с` при швидкій серії тапів).
       - Права зона (`x > rect.width * 0.65`): `seekBy(+10)` із накопичуваним OSD (`+10 с`, `+20 с`, ...).
       - Центральна зона (`0.35..0.65`): одинарний тап перемикає видимість HUD (якщо відео грає), подвійний — `togglePlay()` або `toggleFullscreen()`.
  3. Додати коротку підказку про жести у `#shortcuts-dialog` або адаптивну секцію «Жести на сенсорних екранах».

### [КРИТИЧНЕ] CP-04. «Прилиплий» `:hover` (sticky hover) на сенсорних пристроях блокує автоприховування HUD
- **Файли:** `src/player/controller.js:380-392`, `styles/player.css:150-154`
- **Причина:** У `shouldKeepControlsVisible()` безумовно перевіряється `dom.hudTop.matches(':hover') || dom.hudBottom.matches(':hover')`, а в CSS `.player-stage[data-controls-hidden="true"]:not(:has(.hud-top:hover, .hud-bottom:hover, ...))`. На iPhone, iPad та Android тап по кнопці Play/Mute у нижньому HUD назавжди залишає `:hover` на `.hud-bottom`, через що **контроли плеєра ніколи не ховаються під час перегляду** і перекривають нижню третину відео!
- **План виправлення:**
  1. У `controller.js` додати `const canHover = () => window.matchMedia?.('(hover: hover) and (pointer: fine)').matches && lastPointerType !== 'touch';` і перевіряти `hudTop/hudBottom.matches(':hover')` лише коли `canHover()` є `true`.
  2. У `styles/player.css:150-154` розділити `:focus-visible` (завжди) і `:hover` (тільки всередині `@media (hover: hover) and (pointer: fine)`).

### [СУТТЄВЕ] CP-05. Відсутність автоматичного збереження позиції перегляду (Resume Playback)
- **Файли:** `src/state/store.js:10-14`, `src/player/controller.js:1525-1562, 1637-1700, 2622-2628`
- **Причина:** `STORAGE_KEYS` містить лише `THEME`, `SETTINGS`, `BOOKMARKS`. При закритті браузера/додатку або вивантаженні WebView з пам’яті на iPhone 11 / Android прогрес перегляду втрачається, і відео завжди стартує з `00:00`.
- **План виправлення:**
  1. Додати `STORAGE_KEYS.PROGRESS = 'vydyvo-progress'` у `src/state/store.js` (максимум 100 записів LRU: `{ [key]: { time, duration, updatedAt } }`).
  2. Ввести стабільний `progressKey` для відео: вбудовані → `video.id`; URL → нормалізований URL; локальні файли → `local:${file.name}:${file.size}` (передавати `fileSize` у `addLocalVideos`).
  3. Зберігати позицію throttled кожні 5 с у `timeupdate`, а також негайно при `pause`, `visibilitychange` (`document.hidden`), `pagehide` і перед перемиканням відео.
  4. При `ended` — очищати збережену позицію (щоб повтор починався з `00:00`).
  5. У `loadedmetadata` відновлювати позицію, якщо `saved.time >= 3` і `duration - saved.time >= 5`, показуючи Toast «Продовжено з MM:SS» з кнопкою «З початку» (`undoLabel`).

### [СУТТЄВЕ] CP-06. Крихкий хак через `#url-form` для відкриття локальних файлів із нативних обгорток + race condition на старті
- **Файли:** `platforms/ios/Vydyvo/PlayerWebView.swift:114-125`, `platforms/desktop-electron/preload.js:19-33`, `src/player/controller.js:2110-2134`
- **Причина:** Обидві обгортки (iOS та Electron) вставляють локальний стрім `http://127.0.0.1:<port>/__external/...` в `#input-video-url` і диспатчать `submit` на `#url-form`:
  1. Локальний файл позначається в інтерфейсі як **«Посилання»** (`sourceType: 'url'`) замість **«Локальний файл»** (`sourceType: 'local'`), а при помилці кодека не спрацьовує локальна діагностика (`controller.js:1739`).
  2. У `preload.js:11-17` слухач `DOMContentLoaded` може спрацювати **раніше**, ніж виконається `<script type="module" src="src/main.js">`, через що `submit` виконається до прив’язки `controller.js` і спричинить перезавантаження сторінки!
  3. При відкритті кількох файлів одразу кожен файл окремо тригерить `loadCurrentVideo({ autoplay: true })`.
- **План виправлення:**
  1. Експонувати у `src/main.js` безпечний глобальний API `window.__vydyvoBridge = { openExternalVideos(items), openExternalSubtitles(items), setNativeTheme(...) }` плюс буферну чергу `window.__vydyvoPendingExternal = []` (для викликів, які надійшли до завершення `bootstrap()`).
  2. Додати в `store.js` підтримку `addLocalVideos([{ title, src, isObjectUrl: false, fileSize }])` — і використовувати її в iOS, Android, Electron і Go.

---

## 3. Аудит iPhone 11 & iOS (`platforms/ios/`, `index.html`, `styles/`, `sw.js`)

### [КРИТИЧНЕ] IOS-01. Помилка `AVAudioSession` (`OSStatus -50`) — звук вимикається апаратним перемикачем Silent Mode і не працює фонове відтворення/PiP
- **Файл:** `platforms/ios/Vydyvo/VydyvoApp.swift:63-71`
- **Код:**
  ```swift
  try session.setCategory(.playback, mode: .moviePlayback, options: [.allowAirPlay])
  ```
- **Причина:** Згідно з документацією Apple (`AVAudioSession.CategoryOptions.allowAirPlay`), опція `.allowAirPlay` **дозволена виключно для категорії `.playAndRecord`**. Передача `[.allowAirPlay]` разом із `.playback` завжди кидає `NSOSStatusErrorDomain Code=-50 (paramErr)`, який мовчки поглинається порожнім `catch {}` на рядку 68! Через це категорія `.playback` **взагалі не встановлюється**, додаток лишається в дефолтній `.soloAmbient`: звук зникає при перемикачі «Без звуку» на iPhone 11, а фоновий звук та системний PiP не працюють! (Для `.playback` AirPlay увімкнений автоматично без опцій).
- **План виправлення:** Замінити на:
  ```swift
  try session.setCategory(.playback, mode: .moviePlayback, options: [])
  try session.setActive(true)
  ```

### [КРИТИЧНЕ] IOS-02. Втрата відкритого відеофайлу при холодному запуску через `onOpenURL` («Файли» → «Відкрити у Видиво»)
- **Файли:** `platforms/ios/Vydyvo/VydyvoApp.swift:54-59, 73-76`, `platforms/ios/Vydyvo/LocalHTTPServer.swift:117-139`
- **Причина:** При холодному запуску додатку через «Поділитися / Відкрити у Видиво» SwiftUI викликає `.onOpenURL` раніше, ніж асинхронний `NWListener` перейде в `.ready` і встановить `server.baseURL`. У `registerExternalFile(_:)` перевірка `guard let baseURL else { return nil }` повертає `nil`, і файл **мовчки губиться**. Крім того, `startAccessingSecurityScopedResource()` повертає `Bool`, який ігнорується, а `stop()` безумовно викликає `stopAccessingSecurityScopedResource()` для всіх URL.
- **План виправлення:**
  1. Зберігати `pendingOpenedURLs: [URL]` у `VydyvoApp` і викликати `handleOpenedDocument` у `.onChange(of: server.baseURL)` одразу після старту сервера.
  2. Зберігати структуру `ExternalFileEntry(url: URL, securityScoped: Bool)` у `LocalHTTPServer` і викликати `stopAccessingSecurityScopedResource()` тільки якщо `securityScoped == true`.

### [КРИТИЧНЕ] IOS-03. `video.volume` є read-only на iOS/iPadOS — непрацюючий повзунок гучності у HUD та налаштуваннях
- **Файли:** `index.html:283-296, 584-597`, `src/player/controller.js:670, 765-782`, `styles/player.css:1271-1284`
- **Причина:** На iPhone/iPad (Safari та `WKWebView`) `HTMLMediaElement.volume` завжди `1.0` (read-only за політикою Apple), працює лише `muted`. Повзунки `#volume-range` (видимий в ландшафті iPhone 11 та на iPad) і `#volume-range-mobile` (у `#settings-popover`) вводять користувача в оману, показуючи «Гучність 20%» без реальної зміни звуку.
- **План виправлення:** При ініціалізації перевіряти `isVolumeReadOnly` (детекція iOS/iPadOS або тест зміни `audio.volume = 0.5; audio.volume === 1`). При `true` встановлювати `document.documentElement.dataset.volumeReadonly = 'true'`, приховувати `.volume-wrap` і `.mobile-volume-row` через CSS, залишаючи кнопку `#btn-mute` (працює через `videoEl.muted`) та текстову підказку «Гучність регулюється кнопками пристрою».

### [КРИТИЧНЕ] IOS-04. `LocalHTTPServer.swift`: серійна черга блокує паралельні HTTP 206 Range-запити + `connection.cancel()` надсилає TCP RST + немає відновлення після фону
- **Файл:** `platforms/ios/Vydyvo/LocalHTTPServer.swift:12, 144, 339-396`, `platforms/ios/Vydyvo/VydyvoApp.swift:54-60`
- **Причина:**
  1. `DispatchQueue(label: "ua.vydyvo.ios.local-http-server", qos: .userInitiated)` без `.concurrent` виконує **синхронні** `handle.read(upToCount: 256*1024)` і всі `NWConnection` колбеки послідовно в одному потоці. При швидкому перемотуванні або паралельному завантаженні MP4 + VTT на iPhone 11 запити стають у чергу.
  2. `connection.cancel()` одразу після `connection.send(...)` надсилає TCP `RST`, що періодично викликає `NSURLErrorNetworkConnectionLost (-1005)` у `AVFoundation`/`WKWebView`.
  3. При поверненні додатку з фонового режиму (`scenePhase == .active`) `NWListener` після призупинення ОС може опинитися у стані `.failed`/`.cancelled` і ніколи не перезапускається.
- **План виправлення:**
  1. Використовувати окрему `ioQueue = DispatchQueue(..., attributes: .concurrent)` для читання файлів і per-connection чергу для стрімінгу.
  2. Завершувати HTTP-відповіді через `connection.send(content: nil, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in connection.cancel() })`.
  3. У `VydyvoApp` додати `@Environment(\.scenePhase)` і при переході в `.active` перевіряти здоров’я `server` та перезапускати на тому самому порту (`41739`).

### [КРИТИЧНЕ] IOS-05. Ландшафт iPhone 11 (896×414): HUD не вміщається на екрані без скролу, `#settings-popover` без safe-area, а в портреті кнопки HUD мають ширину 40px (< 44pt HIG)
- **Файли:** `styles/player.css:917-935, 1331-1334, 1377-1395, 1411-1416`, `styles/base.css:250-261`
- **Причина:**
  1. На iPhone 11 у ландшафті (`896 × 414 px`): `.app-header` (56px) + `.workspace` top padding (16px) + `.player-stage` (`max-height: calc(100dvh - 16px)` = 398px) = **470px > 414px**, тож нижня панель керування йде за нижній край екрана.
  2. `#settings-popover` при `896px` не потрапляє під `@media (max-width: 639px)` і позиціонується з `right: 16px` без урахування `env(safe-area-inset-right)` (44px виріз notch у ландшафті!).
  3. У портреті iPhone 11 (`414 × 896 px`) `.ctrl-btn` має `width: 40px`, оскільки `@media (pointer: coarse) and (min-width: 420px)` (`player.css:1411`) відсікає ширину 414px (порушення Apple HIG 44×44pt).
- **План виправлення:**
  1. У `@media (max-height: 500px) and (orientation: landscape)` зменшити `.app-header` до `min-height: 44px`, прибрати верхній padding `.workspace` (`padding-top: 0`), обмежити `.player-stage { max-height: calc(100dvh - 48px); }` і додати safe-area для `#settings-popover`.
  2. Змінити поріг `@media (pointer: coarse) and (min-width: 420px)` → `(min-width: 390px)`, щоб на iPhone 11 усі 5 кнопок HUD були ≥ 44×44px.

### [СУТТЄВЕ] IOS-06. Знімок кадру PNG (`<a download>`) не працює в `WKWebView`, а `blob:` навігація не перехоплюється
- **Файли:** `platforms/ios/Vydyvo/PlayerWebView.swift:78-100`, `src/player/controller.js:1209-1217`
- **Причина:** `WKWebView` не підтримує автоматичне завантаження `<a href="blob:..." download>` без `WKDownloadDelegate` або `WKScriptMessageHandler`. Крім того, `decidePolicyFor` дозволяє перехід на `blob:` URL (рядок 99), що може відкрити картинку поверх усього плеєра без можливості повернутися!
- **План виправлення:** Додати `WKScriptMessageHandler` (`vydyvoIosSnapshot`) — у `controller.js` при наявності `window.webkit?.messageHandlers?.vydyvoIosSnapshot` передавати `canvas.toDataURL('image/png')` у Swift і відкривати нативний `UIActivityViewController` («Зберегти зображення» / «Поділитися»).

### [СУТТЄВЕ] IOS-07. `Info.plist`, світла тема статус-бару, білий спалах LaunchScreen та вибір `.srt` на iOS Safari
- **Файли:** `platforms/ios/Vydyvo/Info.plist:58-65`, `index.html:9, 117`, `sw.js:71, 75-95`
- **Причина:**
  1. `UILaunchScreen` має порожній `<key>UIColorName</key><string></string>`, що спричиняє білий спалах при запуску додатку на iPhone 11.
  2. `UIStatusBarStyleLightContent` і `apple-mobile-web-app-status-bar-style="black-translucent"` роблять текст статус-бару (годинник/батарея) невидимим у світлій темі (`#FFFFFF`).
  3. `<input id="file-subtitle-input" accept=".vtt,.srt,text/vtt">` робить файли `.srt` неактивними (сірими) у діалозі «Файли» iOS (iOS не знає UTI для `.srt`).
  4. У `sw.js:71` пропущено розширення `.m4v` у bypass-правилі Range/відео, а фонове оновлення кешу виконується без `event.waitUntil(networkFetch)`.
- **План виправлення:**
  1. Додати Color Set `LaunchBackground` (`#111315`) у `Assets.xcassets` і вказати його в `Info.plist`.
  2. У `file-subtitle-input` додати `,text/plain` (а на iOS навіть прибирати суворий `accept`, покладаючись на JS-валідацію `controller.js:977`).
  3. У `sw.js` додати `m4v` до регекспу та обгорнути фоновий `networkFetch` у `event.waitUntil(...)`.

---

## 4. Аудит iPad & iPadOS (`768px–1366px`, Split View, Slide Over, Magic Keyboard)

### [СУТТЄВЕ] IPAD-01. iPad Slide Over (320px width): переповнення нижнього рядка контролів HUD
- **Файли:** `styles/player.css:1331-1338, 1436-1440`
- **Причина:** У iPadOS Slide Over вікно має ширину **320px**. При `5 × 40px` кнопок + відступи (24px) + `00:00 / 00:18` (~95px) = **329px > 320px** — кнопка Fullscreen або таймкод обрізається, бо `.time-total` ховається лише при `[data-long="true"]` (відео > 1 години).
- **План виправлення:** Додати `@media (max-width: 359px)` у `styles/player.css`: завжди приховувати `.time-total`, зменшувати `.hud-bottom` inline-padding до `8px` і ширину `.ctrl-btn` до `36px`.

### [СУТТЄВЕ] IPAD-02. iPad Landscape (1024×768 / 1080×810): бокова панель падає під відео замість 2-колонкової розкладки
- **Файли:** `styles/base.css:194-261`, `styles/player.css:1287-1291`
- **Причина:** Брейкпоїнт 2-колонкової сітки — `min-width: 1100px`. На iPad 9/10/Air у ландшафті (`1024×768`, `1080×810`) відео 16:9 займає `1024 × 576 px`, витісняючи плейлист, розділи та закладки повністю за межі екрана.
- **План виправлення:** Знизити брейкпоїнт 2-колонкової сітки до `@media (min-width: 1024px)` із шириною бокової панелі `320px` на діапазоні `1024px–1199px`.

### [СУТТЄВЕ] IPAD-03. iPadOS `WKWebView` Fullscreen (`isElementFullscreenEnabled`) та Magic Keyboard `ArrowUp`/`ArrowDown`
- **Файли:** `platforms/ios/Vydyvo/PlayerWebView.swift:19-25`, `src/player/controller.js:1945-1958`
- **Причина:**
  1. У `PlayerWebView.swift` не увімкнено `config.preferences.isElementFullscreenEnabled = true` (iOS/iPadOS 15.4+), через що на iPad у нативному додатку не працює кастомний HTML Fullscreen (`playerStage.requestFullscreen()`) із нашим українським HUD і закладками/A–B циклом.
  2. На iPad із підключеною Magic Keyboard клавіші `↑`/`↓` викликають `setVolumePct`, що на iPadOS не змінює гучність (read-only), але показує фейковий OSD.
- **План виправлення:** Увімкнути `isElementFullscreenEnabled = true` під `#available(iOS 15.4, *)`, а в `controller.js` при `isVolumeReadOnly` не показувати фейкові відсотки на `ArrowUp`/`ArrowDown` (показувати короткий OSD «Керуйте гучністю кнопками пристрою» або ігнорувати).

---

## 5. Аудит Android (`platforms/android/`)

### [КРИТИЧНЕ] AND-01. Відсутня підтримка відкриття зовнішніх відеофайлів через `ACTION_VIEW` («Відкрити за допомогою → Видиво»)
- **Файли:** `platforms/android/app/src/main/AndroidManifest.xml:16-27`, `platforms/android/app/src/main/java/ua/vydyvo/player/MainActivity.kt`, `platforms/android/app/src/main/java/ua/vydyvo/player/LocalMediaServer.kt`
- **Причина:** У маніфесті немає `<intent-filter>` для `ACTION_VIEW` (`video/*`), у `MainActivity.kt` не перевизначено `onNewIntent()` (хоча стоїть `launchMode="singleTask"`!), а `LocalMediaServer.kt` вміє віддавати тільки вбудовані `AssetManager` файли і не має стрімінгу `content://` URI через `ContentResolver`.
- **План виправлення:**
  1. Додати в `AndroidManifest.xml` `<intent-filter>` для `ACTION_VIEW` із `CATEGORY_DEFAULT`, `CATEGORY_BROWSABLE`, `scheme="content"` / `scheme="file"`, `mimeType="video/*"`.
  2. У `LocalMediaServer.kt` додати `registerContentUri(contentResolver, uri)` та маршрут `/__external/<token>/<name>` із підтримкою HTTP 206 Range через `contentResolver.openAssetFileDescriptor(uri, "r")` (з fallback на `openInputStream`), а також додати MIME-типи для `.mov` і `.mkv`.
  3. У `MainActivity.kt` обробляти `intent` в `onCreate` і `onNewIntent`, передаючи URL у веб-ядро через `window.__vydyvoBridge.openExternalVideos(...)`.

### [КРИТИЧНЕ] AND-02. Знімок кадру PNG (`<a download>`) мовчки НЕ зберігається в Android WebView
- **Файли:** `platforms/android/app/src/main/java/ua/vydyvo/player/MainActivity.kt:115-198`, `src/player/controller.js:1209-1217`
- **Причина:** У `MainActivity.kt` не налаштовано `DownloadListener` і немає JS-мосту для збереження зображень. Клік по `blob:` посиланню з атрибутом `download` у Android `WebView` ігнорується, хоча користувач бачить OSD «Знімок кадру збережено».
- **План виправлення:** Додати метод `@JavascriptInterface fun saveSnapshot(base64Png: String, filename: String)` у `PlaybackBridge`, який зберігає PNG через `MediaStore.Images.Media.EXTERNAL_CONTENT_URI` (API 29+, без дозволів!) або `Environment.DIRECTORY_PICTURES` (API 24–28) і показує системний `Toast` або повертає результат у JS.

### [СУТТЄВЕ] AND-03. Picture-in-Picture (PiP) у неповноекранному режимі показує всю веб-сторінку замість самого відео + відсутня кнопка PiP і API 31 `setAutoEnterEnabled`
- **Файл:** `platforms/android/app/src/main/java/ua/vydyvo/player/MainActivity.kt:288-326`
- **Причина:**
  1. Якщо відео грає inline (не в `customView` fullscreen) і користувач згортає додаток, `enterPictureInPictureMode` стискає **весь `WebView` разом із шапкою, заголовком і плейлистом** у маленьке PiP-віконце.
  2. На Android 12–15 (API 31+) не використовується `setAutoEnterEnabled(true)` через `setPictureInPictureParams`, що погіршує плавність переходу при жестовій навігації.
  3. У Android `WebView` `document.pictureInPictureEnabled` зазвичай `false`, тому кнопка `#btn-pip` прихована, хоча нативний PiP доступний.
- **План виправлення:**
  1. У `onPictureInPictureModeChanged(inPip)` передавати в JS подію `vydyvo:android-pip` (`document.documentElement.dataset.androidPip = String(inPip)`), яка в CSS розтягує `.player-stage` на `position: fixed; inset: 0; z-index: 9999;` і ховає HUD.
  2. На API 31+ оновлювати `setPictureInPictureParams` із `setAutoEnterEnabled(isVideoPlaying)` при зміні стану відтворення.
  3. Додати `@JavascriptInterface fun enterPiP()` і підтримати його в `controller.js` (`supportsAndroidPiP`).

### [СУТТЄВЕ] AND-04. Android 15 (targetSdk 35) Edge-to-Edge: відсутній `displayCutout()` в insets, 404 на `sw.js`, і примусовий landscape для вертикальних відео
- **Файли:** `platforms/android/app/src/main/java/ua/vydyvo/player/MainActivity.kt:102-106, 173-196, 234`, `platforms/android/app/build.gradle.kts:57-59`
- **Причина:**
  1. `windowInsets.getInsets(WindowInsetsCompat.Type.systemBars())` не включає `WindowInsetsCompat.Type.displayCutout()`, тому в ландшафті на Android 15 виріз камери перекриває ліву частину шапки/HUD.
  2. `build.gradle.kts:58` не копіює `sw.js` в `assets/www/`, через що `src/main.js:129` при кожному старті робить запит `GET /sw.js` → HTTP 404.
  3. `enterFullscreen` примусово ставить `SCREEN_ORIENTATION_SENSOR_LANDSCAPE` навіть для вертикальних відео (9:16).
  4. `onShowFileChooser` завжди ставить `EXTRA_ALLOW_MULTIPLE = true` (навіть для одиничного вибору субтитрів) і не фільтрує `video/*` при виборі відео.
- **План виправлення:**
  1. Змінити insets на `WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()`.
  2. Вимкнути реєстрацію SW у нативних обгортках (див. CP-01).
  3. Враховувати `fileChooserParams?.mode == MODE_OPEN_MULTIPLE` і для `acceptTypes` із `video/*` передавати `EXTRA_MIME_TYPES = arrayOf("video/*")`, залишаючи `*/*` для субтитрів.
  4. Синхронізувати `isAppearanceLightStatusBars` зі світлою/темною темою плеєра через `PlaybackBridge`.

---

## 6. Аудит Windows (`platforms/desktop-go/`, `platforms/desktop-electron/`)

### [КРИТИЧНЕ] WIN-01. `desktop-go/main.go`: повне ігнорування CLI-аргументів / «Відкрити за допомогою» + процес-зомбі у фоні (`-H=windowsgui`)
- **Файл:** `platforms/desktop-go/main.go:242-358`
- **Причина:**
  1. Позиційні аргументи `flag.Args()` (наприклад `vydyvo-windows-amd64.exe movie.mp4` або перетягування файлу на `.exe`) повністю ігноруються; відсутній маршрут `/__external/` для стрімінгу локальних файлів.
  2. Збірка з `-H=windowsgui` правильно приховує консоль, **але** якщо вікно Edge/Chrome з тим самим `--user-data-dir` вже відкрито (або у користувача лише Firefox і спрацював `rundll32`), `cmd.Wait()` завершується < 2 с (`isAppWindow = false` або `time.Since(startedAt) < 2s`), `appClosedCh` **ніколи не закривається**, і невидимий `vydyvo.exe` залишається висіти в Task Manager до перезавантаження ПК!
- **План виправлення:**
  1. Додати обробку `flag.Args()` (відео + `.vtt`/`.srt`), реєстрацію локальних файлів із `http.ServeFile` (автоматичний HTTP 206 Range) та передачу початкового списку через `/__api/initial-files`.
  2. Додати single-instance перевірку (якщо на фіксованому порту `41739` вже відповідає інший «Видиво» — відправити йому `POST /__api/open` з новими файлами і завершити другий процес!).
  3. Для fallback-браузера (Firefox) додати легкий heartbeat/SSE `/__api/heartbeat`: якщо жодна вкладка не підключена понад 15 с після старту — коректно завершувати Go-процес.
  4. Для Windows додати `SysProcAttr{HideWindow: true}` (в окремому `exec_windows.go`) та вбудувати `.ico` + Windows manifest (DPI-awareness, FileVersion) через `go-winres`.

### [КРИТИЧНЕ] WIN-02. Electron (`desktop-electron/main.js`): ігнорування `workingDirectory` у `second-instance` та витік файлових дескрипторів (Windows file-lock) при перемотуванні
- **Файл:** `platforms/desktop-electron/main.js:132, 149, 210-229, 437-446`
- **Причина:**
  1. `app.on('second-instance', (_event, commandLine) => ...)` ігнорує 3-й аргумент `workingDirectory`. При запуску `vydyvo film.mp4` з іншої папки у PowerShell/CMD `path.resolve('film.mp4')` шукає файл у CWD першого процесу і **не знаходить його**.
  2. `fs.createReadStream(filePath, { start, end }).pipe(res)` не знищує потік при `res.on('close')` / `req.on('aborted')` і не обробляє `stream.on('error')`. На Windows це залишає відкриті file handles під час скрабінгу — **ОС блокує файл** (неможливо перейменувати/видалити відео, доки працює «Видиво»).
  3. Через `extractVideoFilesFromArgv` не підтримується передача `.srt`/`.vtt` субтитрів через CLI.
- **План виправлення:**
  1. Передавати `workingDirectory` у `extractMediaFilesFromArgv(commandLine, workingDirectory)` і резолвити відносні шляхи через `path.resolve(workingDirectory, arg)`.
  2. Обгорнути `createReadStream`:
     ```js
     const stream = fs.createReadStream(filePath, { start, end });
     res.on('close', () => stream.destroy());
     stream.on('error', () => { if (!res.headersSent) res.writeHead(500); res.end(); });
     stream.pipe(res);
     ```

### [СУТТЄВЕ] WIN-03. Відсутність H.264/AAC у стандартному Electron для локальних MP4-файлів користувача (Windows і Linux)
- **Файли:** `platforms/desktop-electron/package.json:17`, `src/player/controller.js:132-142, 1736-1745`
- **Причина:** Офіційні бінарники Electron збираються без пропрієтарних кодеків (`proprietary_codecs = false`). Вбудовані демо працюють завдяки `fallbackSrc: '*.webm'`, але **локальні `.mp4` (H.264/AAC) файли користувачів в Electron не відтворюються**, на відміну від Go-бінарника (який відкриває системний Edge/Chrome з апаратним H.264/HEVC).
- **План виправлення:**
  1. У `controller.js` при помилці кодека на `.mp4` всередині `window.vydyvoDesktop?.isDesktop` показувати чітке українське пояснення (що відкрита збірка Electron підтримує WebM/VP9/AV1, а для H.264 MP4 варто скористатися нативною Go-версією або PWA у Chrome/Edge).
  2. У релізних нотатках та README явно вказати рекомендацію: **Go-версія** (або WebView2/PWA) — для повної підтримки H.264 MP4, **Electron** — як повністю автономний офлайн-плеєр (WebM/VP9/AV1/OGG).

### [ПОРАДА] WIN-04. Темна/світла рамка заголовка Windows 11 (`nativeTheme.themeSource`) та `autoHideMenuBar`
- **Файл:** `platforms/desktop-electron/main.js:375-392`
- **Рекомендація:** Синхронізувати вибір теми плеєра з `nativeTheme.themeSource` (`'dark'` / `'light'` / `'system'`) через IPC, щоб верхня панель вікна Windows 11 завжди відповідала темі інтерфейсу, та додати опцію `autoHideMenuBar` для більшої площі відео на 13–14" ноутбуках із 150% DPI scaling.

---

## 7. Аудит Linux (`platforms/desktop-go/`, `platforms/desktop-electron/`)

### [КРИТИЧНЕ] LIN-01. Electron: `extractVideoFilesFromArgv()` падає на `file://` URI, які передають файлові менеджери Linux (`%U`)
- **Файли:** `platforms/desktop-electron/main.js:210-229`, `platforms/desktop-electron/package.json:50-62`
- **Причина:** `electron-builder` генерує в `.deb`/`.AppImage` файл `.desktop` із `Exec=... %U`. Файлові менеджери GNOME Nautilus / KDE Dolphin передають локальні файли як `file:///home/user/Мій%20фільм.mp4`. У `main.js:217` викликається `path.resolve(arg)` без перевірки `file://` — утворюється неіснуючий шлях `/cwd/file:/home/user/...`, і **відкриття відео з файлового менеджера Linux повністю не працює**!
- **План виправлення:** Перед `path.resolve` додати:
  ```js
  let candidate = arg;
  if (/^file:\/\//i.test(candidate)) {
    try { candidate = fileURLToPath(candidate); } catch { continue; }
  }
  const resolved = path.resolve(cwd, candidate);
  ```

### [КРИТИЧНЕ] LIN-02. `desktop-go/install-linux.sh`: `.desktop` не має `%F` у `Exec=` + невідповідність `StartupWMClass` в Electron і Wayland `app_id` у Go
- **Файли:** `platforms/desktop-go/install-linux.sh:58, 63, 65`, `platforms/desktop-electron/package.json:2, 22, 61`, `platforms/desktop-go/main.go:252-254`
- **Причина:**
  1. У `install-linux.sh:58` вказано `Exec=${BIN_DIR}/vydyvo` без `%F` — хоча в рядку 63 оголошено `MimeType=video/mp4;...`, система не передасть обраний файл у програму.
  2. У `desktop-electron/package.json:61` прописано `"StartupWMClass": "vydyvo"`, але Electron виставляє `WM_CLASS` за `package.json#name` (`"vydyvo-desktop"`) або `app.setName()`, тому в доці GNOME/KDE іконка вікна не збігається з ярликом `.desktop`.
- **План виправлення:**
  1. В `install-linux.sh:58` змінити на `Exec=${BIN_DIR}/vydyvo %F`.
  2. В `desktop-electron/package.json` вирівняти `StartupWMClass` (або викликати `app.setDesktopName('vydyvo.desktop')` у `main.js` і узгодити `executableName: "vydyvo"`).

### [СУТТЄВЕ] LIN-03. Wayland HiDPI/Fractional Scaling (`--ozone-platform-hint=auto`) та AppImage AppArmor на Ubuntu 24.04+
- **Файли:** `platforms/desktop-electron/main.js:1-10`, `platforms/desktop-go/main.go:252-254`
- **Причина:**
  1. Без `app.commandLine.appendSwitch('ozone-platform-hint', 'auto')` Electron на Wayland працює через XWayland (розмитий UI при 125%/150% масштабуванні і гірший VSync/відеодекодинг).
  2. На Ubuntu 24.04 LTS+ запуск `.AppImage` часто падає через AppArmor userns sandbox (`SUID sandbox helper binary...`).
- **План виправлення:**
  1. Додати в `desktop-electron/main.js` (до `app.whenReady()`):
     ```js
     if (process.platform === 'linux') {
       app.commandLine.appendSwitch('ozone-platform-hint', 'auto');
       app.commandLine.appendSwitch('enable-features', 'WaylandWindowDecorations');
     }
     ```
  2. У `desktop-go/main.go` для Linux додати перевірку `/snap/bin/chromium` та передачу `--ozone-platform-hint=auto`.
  3. У README/Release notes явно рекомендувати `.deb` для Ubuntu/Debian 24.04+ і вказати прапорець `--no-sandbox` для AppImage на Ubuntu 24.04+.

### [ПОРАДА] LIN-04. Автоматична підтримка MPRIS на Linux
- **Примітка:** Реалізація **CP-02 (Media Session API)** автоматично активує D-Bus MPRIS (`org.mpris.MediaPlayer2`) в Electron та Chromium/Firefox на Linux — додаткового нативного коду не потрібно!

---

## 8. Аудит CI/CD (`.github/workflows/release.yml` та `pages.yml`)

### [КРИТИЧНЕ] CI-01. `release.yml`: `build-ios-ipad` на `macos-latest` не має `timeout-minutes` / `continue-on-error` і не створює гарантований iOS source bundle
- **Файл:** `.github/workflows/release.yml:114-168`
- **Причина:**
  1. Job `build-ios-ipad` виконується на `macos-latest` без `timeout-minutes` (дефолт 6 годин!), без `continue-on-error: true`, а `brew install xcodegen` запускається без `HOMEBREW_NO_AUTO_UPDATE=1`, що регулярно призводить до 15–30-хвилинних затримок або таймаутів.
  2. Якщо `macos-latest` впаде чи зависне — реліз залишається взагалі без жодного iOS-артефакту, а весь workflow отримує статус `Failed`.
- **План виправлення:**
  1. Додати швидку (15 с) job **`package-ios-source`** на **`ubuntu-latest`**, яка запускає `node scripts/sync-web-assets.mjs platforms/ios/Vydyvo/www --no-webm` і пакує готовий проєкт `platforms/ios/` у **`vydyvo-ios-ipad-source.zip`** (із уже синхронізованими веб-асетами!).
  2. У `build-ios-ipad` (`runs-on: macos-latest`) додати:
     ```yaml
     timeout-minutes: 25
     continue-on-error: true
     ```
     і перед `brew install xcodegen` задати:
     ```yaml
     env:
       HOMEBREW_NO_AUTO_UPDATE: "1"
       HOMEBREW_NO_INSTALL_CLEANUP: "1"
     ```
  3. Додати `package-ios-source` у `needs` джоби `publish-release` та перевіряти `success` для ключових Linux/Windows/Android/iOS-source джоб.

### [СУТТЄВЕ] CI-02. Android у `release.yml` публікує `assembleDebug`, а Electron використовує `npm install` замість `npm ci`
- **Файл:** `.github/workflows/release.yml:65, 86, 107-108`
- **Причина:**
  1. `./gradlew assembleDebug` створює немініфікований `debuggable=true` APK замість оптимізованого release-білду (`isMinifyEnabled = true` у `build.gradle.kts:20` ніколи не тестується в CI!).
  2. `npm install` у Electron-джобах може відхилятися від `package-lock.json`.
- **План виправлення:**
  1. Замінити `npm install` → `npm ci` у `build-electron-linux` і `build-electron-windows`.
  2. У `build-android` підтримати підписаний `assembleRelease` при наявності GitHub Secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) із безпечним fallback на `assembleDebug` (і перевіркою `assembleRelease` хоча б на компіляцію/R8-правила!).

### [ПОРАДА] CI-03. `pages.yml` деплоїть PWA без запуску `npm run check && npm test`
- **Файл:** `.github/workflows/pages.yml:24-33`
- **Рекомендація:** Додати крок `actions/setup-node@v4` + `npm run check && npm test` перед `upload-pages-artifact`.

### [ПОРАДА] UX-01. Підтримка кодування `Windows-1251` для українських `.srt` субтитрів
- **Файли:** `src/player/controller.js:906`, `src/utils/subtitles.js`
- **Рекомендація:** Багато українських `.srt` файлів на Windows збережені у `windows-1251`. Замість `await file.text()` читати `const buf = await file.arrayBuffer()`, спробувати `new TextDecoder('utf-8', { fatal: true }).decode(buf)`, а у `catch` автоматично декодувати через `new TextDecoder('windows-1251').decode(buf)`.

---

## 9. Пріоритезований план дій для команди розробки

### P0 — Негайні критичні виправлення (блокери релізу)
1. **Фіксований локальний порт `41739` (з fallback на `0`)** у всіх 4 нативних серверах (`LocalHTTPServer.swift`, `LocalMediaServer.kt`, `desktop-electron/main.js`, `desktop-go/main.go`) + вимкнення `sw.js` у нативних обгортках (**CP-01**).
2. **Media Session API** (`navigator.mediaSession`) для екрану блокування iPhone/Android, AirPods/Bluetooth, Windows SMTC та Linux MPRIS (**CP-02**).
3. **Мобільні тач-жести ±10 с (double-tap ліворуч/праворуч)** + `touch-action: manipulation` + виправлення **sticky `:hover`** на сенсорних екранах (**CP-03, CP-04**).
4. **iOS критичні баги:** прибрати `[.allowAirPlay]` із `.playback` в `VydyvoApp.swift` (**IOS-01**), черга `pendingOpenedURLs` для `onOpenURL` (**IOS-02**), приховати непрацюючий `volume` слайдер на iOS/iPadOS (**IOS-03**), concurrent I/O + TCP FIN + `scenePhase` рестарт у `LocalHTTPServer.swift` (**IOS-04**), фікс iPhone 11 landscape + 44px кнопки HUD (**IOS-05**).
5. **Android `ACTION_VIEW` + `content://` Range streaming** у `AndroidManifest.xml`, `MainActivity.kt`, `LocalMediaServer.kt` (**AND-01**) + збереження PNG-знімку (**AND-02**).
6. **Desktop CLI/файли:** `fileURLToPath` для `file://` URI (**LIN-01**), `workingDirectory` у `second-instance` та `stream.destroy()` на Windows (**WIN-02**), підтримка CLI-файлів + фікс процесу-зомбі в `desktop-go/main.go` (**WIN-01**), `Exec=... %F` у `install-linux.sh` (**LIN-02**).
7. **CI/CD:** додати `package-ios-source` на `ubuntu-latest` (`vydyvo-ios-ipad-source.zip`) і `timeout-minutes: 25` + `continue-on-error: true` + `HOMEBREW_NO_AUTO_UPDATE=1` на `macos-latest` (**CI-01**).

### P1 — Суттєві покращення UX та стабільності
8. **Resume Playback** (`vydyvo-progress` у `store.js` + Toast «Продовжено з MM:SS» / «З початку») (**CP-05**).
9. **Уніфікований міст `window.__vydyvoBridge`** замість хаку `#url-form` (**CP-06**).
10. **iPadOS:** Slide Over 320px HUD (**IPAD-01**), 2-колонковий ландшафт від 1024px (**IPAD-02**), `isElementFullscreenEnabled = true` (**IPAD-03**).
11. **iOS / Android полірування:** PNG-знімок через `UIActivityViewController` (**IOS-06**), `LaunchBackground` + `.srt` picker (**IOS-07**), Android PiP лише для відео + `setAutoEnterEnabled` (**AND-03**) + `displayCutout()` insets (**AND-04**).
12. **Linux Wayland:** `--ozone-platform-hint=auto` (**LIN-03**), узгодження `StartupWMClass` (**LIN-02**), чітке повідомлення про H.264 в Electron (**WIN-03**), `npm ci` в CI (**CI-02**).

### P2 — Додаткові полірування
13. Декодування українських `.srt` у `Windows-1251` (**UX-01**), синхронізація `nativeTheme.themeSource` на Windows 11 (**WIN-04**), тест-гейт у `pages.yml` (**CI-03**).
