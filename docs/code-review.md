# Технічний аудит кодової бази «Видиво» (`ukr-video-player`)

**Аудитор:** Staff Security & Frontend Code Reviewer  
**Дата:** 2026-12-23  
**Охоплені файли:** `index.html`, `styles/tokens.css`, `styles/base.css`, `styles/player.css`, `styles/panels.css`, `src/utils/time.js`, `src/utils/subtitles.js`, `src/utils/url-validator.js`, `src/utils/storage.js`, `src/state/store.js`, `src/ui/renderer.js`, `src/player/controller.js`, `src/main.js`, `tests/unit.test.mjs`  
**Статус тестів (`npm test`):** 7 / 7 проходять, але покриття критичних крайових випадків недостатнє.

---

## Загальний вердикт

Кодова база має добротний фундамент: повна відсутність `innerHTML`/`eval` (рендеринг виключно через `textContent`/`createElement`/`createElementNS`), коректна білоспискова перевірка протоколів `http:`/`https:`, роздільні правила `::-webkit-slider-*` і `::-moz-range-*`, нативні `<dialog>` без зайвого `role="dialog"` та коректне розділення рендерингу субтитрів (`.subtitle-layer` поза PiP, нативний `showing` у PiP).

Водночас аудит виявив **8 `[БЛОКЕР]`**, **12 `[СУТТЄВЕ]`** та **8 `[НЕЗНАЧНЕ]`** дефектів, серед яких: руйнування верстки режиму театру на Full HD екранах, блокування гарячих клавіш після кліку на слайдер прогресу/гучності, витоки `ObjectURL` при Undo та гонці імпорту субтитрів, падіння додатку при пошкодженому JSON закладок у `localStorage`, розсинхронізація плейлиста при автопереході та дефекти меж A–B циклу.

**Рекомендація:** виправити всі `[БЛОКЕР]` та ключові `[СУТТЄВЕ]` знахідки перед релізом.

---

## `[БЛОКЕР]` — Критичні дефекти

### B-1. Режим театру ламає бокову панель на екранах ≥ 1440px (до 20px ширини на 1920px)
- **Файл і рядки:** `styles/base.css:211-243` (зокрема рядки 214, 238–242)
- **Суть проблеми:** У режимі театру `.workspace[data-theater="true"]` має `grid-template-columns: minmax(0, 1fr) 380px;`, а `.side-panel` розміщується у 2-й колонці фіксованої ширини `380px`, але отримує `margin-right: max(var(--space-6), calc((100vw - 1200px) / 2))`.
  - На екрані **1920px** правий відступ становить `(1920 - 1200) / 2 = 360px` всередині колонки `380px` → ширина `.side-panel` стискається до **20px** (на ≥ 1960px — до 0px).
  - На екрані **1440px** відступ становить `120px` → панель стискається до `260px`, ламаючи сітку вкладок.
- **Як виправити:** Побудувати 4-колонкову сітку з гнучкими полями (`grid-template-columns: minmax(var(--space-6), 1fr) minmax(0, 820px) 380px minmax(var(--space-6), 1fr);`), де `.player-stage` займає `1 / -1`, `.video-meta` — колонку `2`, `.side-panel` — колонку `3`, і прибрати `margin-left`/`margin-right` через `100vw`.

### B-2. Гарячі клавіші ламаються після кліку на шкалу прогресу/гучності; `Escape` не закриває фолбек-поповер
- **Файл і рядки:** `src/player/controller.js:1279-1305`
- **Суть проблеми:**
  1. Рядок 1280 (`if (target && target.closest('input, textarea, select, [contenteditable="true"]')) return;`) блокує **всі** `<input>`, включно з `<input type="range">` (`#seekbar-input`, `#volume-range`) і `<input type="checkbox">` (`#chk-autonext`). Щойно користувач клікає або перетягує шкалу прогресу чи гучності, фокус лишається на `<input type="range">`, і клавіші `Space`, `K`, `F`, `M`, `C`, `J`, `L`, `0–9` повністю перестають працювати до кліку в інше місце.
  2. Через те, що перевірка `input` (рядок 1280) стоїть **перед** перевіркою відкритого поповера (рядки 1299–1305), у браузерах без нативного `popover` (`!supportsNativePopover`) при відкритті меню налаштувань з клавіатури фокус потрапляє на перший `<input type="radio">` (рядок 81–82), після чого натискання `Escape` обривається на рядку 1280 і **не закриває `#settings-popover`**.
- **Як виправити:**
  - Перенести обробку `Escape` для відкритого поповера (`!supportsNativePopover`) **вище** за перевірку `input`.
  - Розділити поля: для текстових інпутів (`text`, `url`, `search`, `email`, `password`, `number`, `tel`), `textarea`, `select` і `target.isContentEditable` блокувати всі гарячі клавіші; для `<input type="range">` пропускати лише нативні клавіші слайдера (`ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `Home`, `End`, `PageUp`, `PageDown`); для `checkbox`/`radio` пропускати `Space` (і стрілки для `radio`).

### B-3. Витік `ObjectURL` для видалених відео у вікні Undo + «вічний» Toast після втрати фокусу
- **Файли і рядки:** `src/player/controller.js:769-798, 1753-1755`; `src/state/store.js:368-408, 639-643`; `src/ui/renderer.js:308-312`
- **Суть проблеми:**
  1. `store.removeVideo(id)` видаляє локальне відео зі `state.playlist`, відкладаючи `URL.revokeObjectURL` до `onDismiss` 5-секундного Toast (`store.finalizeRemovedVideo`). Якщо користувач закриває вкладку або перезавантажує сторінку під час вікна Undo, `pagehide` викликає `store.cleanupAllObjectUrls()`, який обходить **лише `state.playlist`** — `blob:` URL видаленого відео та його субтитрів ніколи не відкликаються.
  2. У `src/ui/renderer.js:308-312` обробник `focusout` перевіряє `!toast.contains(document.activeElement)`. За специфікацією DOM `focusout` спрацьовує **до** переміщення фокусу, тому `document.activeElement` ще знаходиться всередині `toast`! Після переходу `Tab` із кнопки «Скасувати» / «×» таймер тосту **ніколи не перезапускається**, сповіщення висить на екрані вічно, а `onDismiss` → `finalizeRemovedVideo` ніколи не викликається.
- **Як виправити:**
  - У `store.js` завести `pendingRemovalVideos = new Set()`: додавати об’єкт при `removeVideo`, прибирати при `restoreVideo` і `finalizeRemovedVideo`, а в `cleanupAllObjectUrls()` очищати обидві колекції (`state.playlist` і `pendingRemovalVideos`).
  - У `renderer.js:308-312` перевіряти `event.relatedTarget`: `if (!toast.matches(':hover') && !toast.contains(event.relatedTarget)) startTimer();`.

### B-4. Race condition і витік `ObjectURL` при асинхронному імпорті субтитрів
- **Файл і рядки:** `src/player/controller.js:582-628`
- **Суть проблеми:** Функція `importSubtitleFile` зчитує `const video = store.getCurrentVideo()` до `await file.text()` (рядок 593), а після `await` створює `blobUrl = URL.createObjectURL(blob)` (рядок 596) і викликає `store.addSubtitleTrack(video.id, ...)` без перевірки результату:
  1. Якщо під час читання файлу відео було видалено з плейлиста, `addSubtitleTrack` повертає `null`, а `blobUrl` залишається у пам’яті назавжди (витік).
  2. Якщо користувач перемкнувся на інше відео під час `await file.text()`, субтитри додаються до старого відео, після чого `const updatedVideo = store.getCurrentVideo()` (рядок 606) перезбирає треки та метадані зовсім іншого (нового) відео і помилково повідомляє, що субтитри увімкнено.
- **Як виправити:** Перевіряти `const added = store.addSubtitleTrack(video.id, ...)`; якщо `!added`, негайно викликати `URL.revokeObjectURL(blobUrl)` і вийти. Перезбирати `<track>` і оновлювати HUD-контроли лише якщо `store.getCurrentVideo()?.id === video.id`.

### B-5. Аварійне падіння плеєра при пошкоджених закладках у `localStorage`
- **Файл і рядки:** `src/state/store.js:192-196, 488-492`
- **Суть проблеми:** `savedBookmarksRaw` завантажується з `localStorage['vydyvo-bookmarks']` без валідації вмісту значень. Якщо для будь-якого `videoId` у масиві виявиться `null`, примітив або об’єкт без числового `time` (наприклад, `{"builtin-carpathians":[null]}`), виклик `store.getBookmarks()` у `loadCurrentVideo()` (`[...list].sort((a, b) => a.time - b.time)`) кидає неперехоплений `TypeError` і повністю зриває ініціалізацію плеєра. Також відсутній захист від ключів на кшталт `"__proto__"`/`"constructor"`.
- **Як виправити:** Санітизувати `bookmarksByVideo` під час ініціалізації в `createStore` у чистий словник (`Object.create(null)` або з перевіркою `Object.hasOwn`), відфільтровуючи лише валідні об’єкти `{ id: string, time: finite >= 0, note: string }`.

### B-6. Розсинхронізація плейлиста та гонка видалення під час автопереходу (`autonext`)
- **Файл і рядки:** `src/player/controller.js:273-294, 769-777`
- **Суть проблеми:**
  1. У `startAutonext()` при досягненні `autonextSecondsLeft <= 0` (рядки 287–289) викликаються `store.selectNext()` та `loadCurrentVideo({ autoplay: true })`, але **не викликається `refreshPlaylistUI()`** (на відміну від `btnNext` і `btnAutonextNow`). У результаті плейлист підсвічує старе відео як активне (`aria-current="true"`), а кнопки `Попереднє`/`Наступне` мають застарілий стан `disabled` (особливо критично, якщо наступне відео видасть помилку завантаження і `loadedmetadata` не прийде).
  2. Якщо користувач видаляє заплановане `nextVideo` з плейлиста під час 5-секундного відліку, `handleDeleteVideo` не скасовує автоперехід при `!snapshot.wasCurrent`, і картка продовжує показувати заголовок і прев’ю вже видаленого відео.
- **Як виправити:** Додати `refreshPlaylistUI()` перед `loadCurrentVideo({ autoplay: true })` у рядку 288; на кожному тіку або в `handleDeleteVideo` перевіряти, чи `nextVideo` ще є наступним у плейлисті, інакше викликати `cancelAutonext()`.

### B-7. Помилки меж і конфлікти A–B циклу (`B > duration`, `video.loop`, порожній стан, скрабінг)
- **Файли і рядки:** `src/state/store.js:555-587`; `src/player/controller.js:818-835, 1162-1201`
- **Суть проблеми:**
  1. `store.setPointB(timeSeconds)` не знає про `duration`: коли `Math.abs(nextB - nextA) < 0.2`, виконується `nextB = nextA + 0.5` (рядок 581), що легко перевищує `duration` відео (наприклад, на 18-секундному відео виходить `B = 18.4`).
  2. Якщо одночасно увімкнено «Повтор відео» (`videoEl.loop = true`) і `B >= duration` (або `B` близько до кінця, куди `timeupdate` не встигає потрапити до завершення), нативний цикл `<video loop>` перекидає відтворення на `00:00` без генерації `ended` — A–B цикл перестає працювати.
  3. `handleSetPointA()` і `handleSetPointB()` не перевіряють `store.getCurrentVideo()` і `getDuration() > 0` — дозволяють задати A–B цикл на порожньому плейлисті чи під час завантаження (`00:00 – 00:00`).
  4. У `timeupdate` (рядки 1168–1173) `if (current >= b) videoEl.currentTime = a;` спрацьовує навіть під час скрабінгу (`isScrubbing === true`) або коли відео на паузі, відкидаючи повзунок користувача назад на точку A.
- **Як виправити:** Передавати `maxDuration` у `setPointA`/`setPointB` та обмежувати `a` і `b` у `[0, maxDuration]` (якщо `nextA + 0.5 > maxDuration`, зсувати `nextA = Math.max(0, maxDuration - 0.5)`, `nextB = maxDuration`); блокувати `handleSetPointA`/`handleSetPointB`, коли `!video || duration <= 0`; у `timeupdate` виконувати перехід до `a` лише коли `!isScrubbing && !videoEl.paused`; при активному A–B циклі керувати циклом через JS або тимчасово вимикати `videoEl.loop` (зберігаючи `settings.loop`), щоб `ended` гарантовано повертав на `a`.

### B-8. Race conditions при швидкому перемиканні відео та помилковий екран помилки на порожньому плейлисті
- **Файл і рядки:** `src/player/controller.js:245-256, 297-369, 1089-1237`
- **Суть проблеми:**
  1. Лічильник `loadGeneration` збільшується в `loadCurrentVideo()`, але перевіряється **лише** в `playPromise.catch` (рядок 363). Застарілі асинхронні події `loadedmetadata`, `error`, `track load` попереднього завантаження можуть відпрацювати вже після вибору нового відео, записавши `duration` старого відео в нове (`store.updateVideoDuration(current.id, videoEl.duration)`, рядок 1096) або показавши помилку на новому треку.
  2. У порожньому плейлисті (рядки 311–313) виконується `videoEl.removeAttribute('src'); videoEl.load();`. Якщо браузер згенерує подію `error` на порожньому джерелі, обробник `error` (рядок 1210) не перевіряє `if (!current) return;` і відкриє `#stage-error` поверх порожнього стану.
  3. При ретраї без CORS (`controller.js:1213-1219`) втрачається намір `autoplay` (відео перезавантажується, але не стартує).
- **Як виправити:** Зберігати `activeLoadSrc`/`loadGeneration` на рівні завантаження (або порівнювати `videoEl.currentSrc`/атрибут `data-load-gen`), повертатися рано в `error`, якщо `!store.getCurrentVideo()` або `!videoEl.getAttribute('src')`, а також перевіряти актуальність `gen === loadGeneration` у `trackEl` `load` та `waitingTimer`.

---

## `[СУТТЄВЕ]` — Важливі функціональні, безпекові, CSS та A11y недоліки

### M-1. Неочищені слухачі `load` / `cuechange` та активні режими старих `TextTrack` при перебудові доріжок
- **Файл і рядки:** `src/player/controller.js:227-261`
- **Суть проблеми:** `rebuildVideoTracks()` видаляє старі `<track>` через `el.remove()`, але не переводить `el.track.mode = 'disabled'` і не знімає слухачі `load` і `cuechange` (немає `AbortController`). При додаванні субтитрів або багаторазовому швидкому перемиканні відео можливі виклики застарілих колбеків і зайве утримання замикань.
- **Як виправити:** Тримати `let tracksAbortController = null;`, викликати `tracksAbortController?.abort()` і `el.track.mode = 'disabled'` на початку `rebuildVideoTracks()`, та передавати `{ signal: tracksAbortController.signal }` у `trackEl.addEventListener('load', ...)` і `trackEl.track.addEventListener('cuechange', ...)`.

### M-2. Мертвий код валідації `volume` у `store.js`: пошкоджене значення обнуляє звук до 0%
- **Файл і рядки:** `src/state/store.js:176-177`
- **Суть проблеми:** `clamp(Number("corrupted"), 0, 1)` повертає `0` (а не `NaN`), бо `clamp` при `!Number.isFinite(value)` повертає `min`. Через це рядок 177 (`if (!Number.isFinite(settings.volume)) settings.volume = DEFAULT_SETTINGS.volume;`) є мертвим кодом, а пошкоджений або `null` параметр гучності в `localStorage` беззвучно скидає гучність до `0%` замість `85%`.
- **Як виправити:** Перевіряти скінченність до `clamp`:
  ```js
  const parsedVol = typeof settings.volume === 'number' ? settings.volume : Number(settings.volume);
  settings.volume = settings.volume !== null && settings.volume !== '' && Number.isFinite(parsedVol)
    ? clamp(parsedVol, 0, 1)
    : DEFAULT_SETTINGS.volume;
  ```

### M-3. Натискання `ArrowDown` при вимкненому звуці (`muted: true`) раптово вмикає гучний звук
- **Файл і рядки:** `src/player/controller.js:1355-1362`
- **Суть проблеми:** Коли звук вимкнено (`muted: true`, збережене `volume: 0.85`), натискання `ArrowDown` викликає `setVolumePct(85 - 5 = 80)`, що знімає `muted` і раптово запускає аудіо на `80%` гучності.
- **Як виправити:** Використовувати ефективну поточну гучність `const basePct = settings.muted ? 0 : Math.round(settings.volume * 100);` для `ArrowUp`/`ArrowDown`.

### M-4. Клавіатурна взаємодія з `#seekbar-input`: завислий тултіп і крок 0,1 секунди
- **Файли і рядки:** `src/player/controller.js:1044-1085`; `index.html:204`
- **Суть проблеми:**
  1. Подія `input` на `#seekbar-input` викликає `updateSeekTooltip(...)` і показує `#seekbar-tooltip`. Якщо користувач перемотував з клавіатури (без `pointerdown`/`pointerleave`), тултіп не приховується при `blur` і лишається на екрані назавжди.
  2. Атрибут `step="0.1"` змушує стрілки `←`/`→` на сфокусованому `#seekbar-input` змінювати час лише на 0,1 с за натискання (50 натискань для 5 секунд).
- **Як виправити:** Додати обробник `blur` на `dom.seekbarInput`, який приховує тултіп; на `#seekbar-input` встановити адекватний крок (наприклад, `step="1"` або динамічно `Math.max(0.5, Math.round(duration / 100))` / обробляти стрілки по ±5 с), зберігаючи `step="any"` лише якщо клавіатурні стрілки перехоплюються контрольовано.

### M-5. Мовчазне ігнорування відхилення `videoEl.play()` у `togglePlay` та `ended`
- **Файл і рядки:** `src/player/controller.js:394, 399, 1198`
- **Суть проблеми:** `.catch(() => {})` проковтує будь-які помилки відтворення (`NotSupportedError`, `NotAllowedError`), не оновлюючи стан кнопок Play/Pause і не повідомляючи користувача.
- **Як виправити:** Ігнорувати лише `err?.name === 'AbortError'`, а для інших помилок синхронізувати `renderer.renderPlayState({ paused: videoEl.paused, ended: videoEl.ended })` і показувати інформативний Toast (для `NotAllowedError` — підказку натиснути Play).

### M-6. Обрізання кнопок у `#url-dialog` на невисоких екранах через відсутність flex-правил на `#url-form`
- **Файли і рядки:** `styles/base.css:306-385`; `index.html:692-742`
- **Суть проблеми:** `dialog[open]` — це flex-колонка з `max-height: min(86dvh, 720px); overflow: hidden;`, але її дитина `#url-form` є звичайним `display: block` елементом. Через це `.dialog-body` всередині форми не може скролитися, і при відкритій екранній клавіатурі на мобільному `.dialog-footer` із кнопкою «Відкрити відео» обрізається.
- **Як виправити:** Додати правило:
  ```css
  dialog > form {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
  }
  ```

### M-7. Недоліки позиціонування та фолбеку `#settings-popover`
- **Файли і рядки:** `styles/player.css:913-946, 1302-1311`; `src/player/controller.js:63-71`
- **Суть проблеми:**
  1. У браузерах без підтримки CSS Anchor Positioning (Firefox, Safari < 26) на десктопі `#settings-popover` позиціонується в нижньому правому куті вікна (`right: 16px; bottom: 76px`), далеко від кнопки `#btn-settings`.
  2. У фолбек-режимі (`!supportsNativePopover`) `closeSettingsPopover()` не викликає `scheduleHideControls()` і не повертає фокус на `dom.btnSettings` при закритті клавішею `Escape`.
  3. У `styles/player.css:1304` використано `position-anchor: none;`, тоді як ширше підтримуваним початковим значенням є `position-anchor: auto;`.
- **Як виправити:** У JS-обробнику відкриття поповера, якщо `!CSS.supports('position-area', 'block-start')` і `window.innerWidth >= 640`, обчислювати `right`/`bottom` від `dom.btnSettings.getBoundingClientRect()`; у `closeSettingsPopover()` додати `scheduleHideControls()` та параметр `{ restoreFocus = false }`; замінити `position-anchor: none` на `position-anchor: auto`.

### M-8. Крайові випадки парсера та санітизатора субтитрів + відсутність ліміту розміру файлу
- **Файли і рядки:** `src/utils/subtitles.js:85-98, 122, 148, 180`; `src/player/controller.js:593`
- **Суть проблеми:**
  1. `convertSrtToVtt` не перевіряє `end > start` (пропускає перевернуті таймкоди на кшталт `00:00:05,000 --> 00:00:02,000`) і не екранує `-->` всередині тексту репліки (що за специфікацією WebVTT ламає репліку).
  2. `sanitizeCueText` (рядок 180) видаляє все за `/<[^>]*>/g`, через що фраза `"x < 5 і y > 10"` перетворюється на `"x 10"`.
  3. `normalizeVtt` (рядок 122) пропускає невалідні часи (`99:99:99.999`) або таймкод усередині коментаря `NOTE`, натомість відхиляє валідний WebVTT без пробілів навколо `-->` чи з 3-значними годинами; у `parseSubtitleFileContent` (рядок 148) регекс `WEBVTT` вужчий, ніж у `normalizeVtt` (рядок 118 — без `[-–—]`).
  4. `importSubtitleFile` (рядок 593) читає файл будь-якого розміру через `await file.text()`, що створює ризик зависання вкладки (client-side DoS) на великих файлах.
- **Як виправити:** Перевіряти `endMs > startMs` у `convertSrtToVtt` та екранувати `-->` у тексті репліки; у `sanitizeCueText` видаляти лише теги, що починаються з літери, `/` або цифри (`/<\/?[a-z0-9][^>]*>/gi`); перевіряти `file.size <= 5 * 1024 * 1024` перед `file.text()`; узгодити регекс заголовка `WEBVTT`.

### M-9. Дефекти доступності (ARIA): суперечливі toggle-кнопки та спам скрінрідера в `autonext`
- **Файли і рядки:** `index.html:143, 290-296, 318-325, 347-354, 380`; `src/ui/renderer.js:684-696, 966-982`
- **Суть проблеми:**
  1. Кнопки `#btn-cc`, `#btn-pip`, `#btn-theater` змінюють **і** `aria-pressed`, **і** `aria-label` на дію-антонім → скрінрідер оголошує суперечливе «Вимкнути субтитри, натиснуто» / «Вимкнути режим театру, натиснуто».
  2. `#autonext-heading` має `aria-live="polite"` (рядок 380) при одночасному оголошенні через `#sr-announcer` — це спричиняє подвійне оголошення на 5-й секунді й щосекундне перебивання скрінрідера під час спроби сфокусувати «Скасувати».
  3. `#stage-loader` (рядок 143) має `role="status"` без текстового вмісту та перемикається через `hidden` (скрінрідери часто ігнорують live-регіон, який був `display: none`).
- **Як виправити:** Для toggle-кнопок з `aria-pressed` тримати сталий `aria-label` («Субтитри», «Режим театру», «Картинка в картинці») або прибрати `aria-pressed` для динамічних міток; прибрати `aria-live="polite"` з `#autonext-heading`; прибрати `role="status"` з `#stage-loader` (достатньо `aria-busy` на `#player-stage` і, за потреби, оголошення в `#sr-announcer`).

### M-10. Відсутність валідації URL у `store.addUrlVideo`, дублікати при Undo та сміття закладок у `localStorage`
- **Файл і рядки:** `src/state/store.js:339-360, 390-408, 542-552`
- **Суть проблеми:**
  1. `store.addUrlVideo()` не викликає `validateVideoUrl()` — захист від `javascript:` існує лише в UI-обробнику форми, але не на рівні сховища (порушення defense-in-depth).
  2. `restoreVideo()` і `restoreBookmark()` не перевіряють, чи об’єкт із таким `id` уже присутній (повторний виклик створює дублікати).
  3. `finalizeRemovedVideo()` не очищає `state.bookmarksByVideo[video.id]`, тому закладки видалених локальних/URL відео назавжди залишаються у `localStorage`.
- **Як виправити:** Викликати `validateVideoUrl(url)` усередині `addUrlVideo()` (повертати `null` або кидати помилку при невалідному URL); додати перевірку унікальності `id` у `restoreVideo`/`restoreBookmark`; видаляти `delete state.bookmarksByVideo[video.id]` і викликати `persistBookmarks()` у `finalizeRemovedVideo()`.

### M-11. Конфлікт `click` і `dblclick` на `<video>` (подвійне перемикання Play/Pause + мобільний UX)
- **Файл і рядки:** `src/player/controller.js:1261-1268`
- **Суть проблеми:** Подвійний клік по відео для повноекранного режиму послідовно запускає `togglePlay()` двічі перед `toggleFullscreen()`, створюючи ривок звуку та миготіння HUD/іконки. На сенсорних пристроях перший тап по відео при прихованому HUD одразу ставить паузу замість показати елементи керування.
- **Як виправити:** На `pointerType === 'touch'`, якщо `dom.playerStage.dataset.controlsHidden === 'true'`, першим тапом лише показувати HUD (`showControls()`); для десктопного `click`/`dblclick` розводити дію невеликою затримкою або скасовувати відкладений `togglePlay` при `dblclick`.

### M-12. Недостатня повнота `tests/unit.test.mjs`
- **Файл і рядки:** `tests/unit.test.mjs:1-249`
- **Суть проблеми:** Тести перевіряють переважно щасливі шляхи утиліт і базовий CRUD у `store.js`, але не покривають:
  - `Infinity`/`-Infinity` у `time.js`;
  - пошкоджені значення `localStorage` (`volume: "bad"`, `bookmarks: [null]`) у `store.js` (що одразу виявило б B-5 і M-2);
  - `end <= start`, `-->` у тексті реплік, `<` у звичайному тексті та невалідний `WEBVTT` із `NOTE` у `subtitles.js`;
  - обфусковані небезпечні схеми (`ja\tva\nscript:alert(1)`), відносні URL, порожній хост (`http://`) і битий `%E0%A4%A` у `url-validator.js`;
  - межі A–B циклу (`B > duration`, `NaN`, скидання при зміні відео), повторний `restoreVideo`/`restoreBookmark`, `cleanupAllObjectUrls()` з pending-Undo відео;
  - відсутні тести логіки клавіатурної маршрутизації та DOM-рендерингу (`renderer.js`, `controller.js`).
- **Як виправити:** Розширити `tests/unit.test.mjs` тестами на всі перелічені крайові випадки та винести чисту логіку (клавіатурна фільтрація, обчислення A–B, перевірка автопереходу) у тестовані хелпери.

---

## `[НЕЗНАЧНЕ]` — Дрібні зауваження та полірування

1. **L-1 (`src/player/controller.js:1698-1699`):** `focusout` на `#hud-top`/`#hud-bottom` викликає `scheduleHideControls()` синхронно, коли `:focus-within` ще `true`, тож після `Tab`-виходу з HUD автоприховування не запускається до руху миші. Варто перевіряти `event.relatedTarget` або викликати `scheduleHideControls()` у `queueMicrotask`/`requestAnimationFrame`.
2. **L-2 (`src/player/controller.js:1593-1597, 1609`):** Прапорець `settingsKeyboardTrigger` скидається лише при відкритті поповера; якщо закрити його через `Enter`/`Space` на `#btn-settings`, наступний клік мишею помилково спрацює як клавіатурне відкриття. Слід скидати прапорець у обох гілках `toggle`.
3. **L-3 (`src/player/controller.js:1280`):** Селектор `[contenteditable="true"]` не покриває `<div contenteditable>` без значення, `plaintext-only` і вкладені вузли. Використовуйте `target.isContentEditable`.
4. **L-4 (`src/player/controller.js:191-198`):** Сторонні вбудовані `TextTrack` поза PiP переводяться у `'hidden'` замість `'disabled'`, що продовжує фоновий розбір їхніх реплік.
5. **L-5 (`styles/tokens.css:225`; `styles/player.css:18`):** Відсутній стиль `:focus-visible` для `#player-stage[tabindex="-1"]` при переході через skip-link; у `.player-stage:fullscreen` варто додати окреме правило `.player-stage:-webkit-full-screen` для старіших версій Safari.
6. **L-6 (`src/player/controller.js:356, 1759-1784`):** Відсутній метод `destroy()` для відписки глобальних слухачів `window`/`document`/`mediaDarkQuery`; варто також задавати `videoEl.defaultPlaybackRate = settings.playbackRate` перед `videoEl.load()`.
7. **L-7 (`src/state/store.js:241-253`; `index.html:9-24`):** `revokeVideoResources` не викликає `safeRevoke(video.poster)` (на випадок додавання `blob:` постерів у майбутньому); інлайн-скрипт теми в `index.html` потребує SHA-256 hash або nonce при впровадженні суворого CSP.
8. **L-8 (`src/player/controller.js:1286`):** `Shift+Digit7` у `isHelpCombo` спрацьовує як `&` на англійській розкладці, хоча `event.key === '?'` уже коректно покриває `?` на українській та англійській розкладках.

---

## Перевірені пункти, що пройшли аудит без зауважень

- **XSS-захист DOM:** жодного `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` чи `eval` у кодовій базі; всі назви файлів, URL, закладки, розділи та репліки субтитрів рендеряться через `textContent` / `createTextNode`.
- **Валідація протоколів URL:** `validateVideoUrl` коректно використовує білий список `http:`/`https:` та відсікає `javascript:`, `data:`, `vbscript:`, `file:`, `blob:` (включно з контрольними символами).
- **Слайдери (`<input type="range">`):** усі псевдоелементи `::-webkit-slider-*` та `::-moz-range-*` описані роздільними правилами без об’єднання через кому.
- **Нативні `<dialog>`:** використовуються без надлишкових `role="dialog"` / `aria-modal="true"`, з `showModal()` і `closedby="any"` + фолбек для Safari.
- **Подвійний рендеринг субтитрів:** відсутній — поза PiP усі активні доріжки примусово у `hidden` (рендерить лише `.subtitle-layer`), у PiP `.subtitle-layer` ховається, а активна доріжка переходить у `showing`.
- **Контрастність та `prefers-reduced-motion` / `forced-colors`:** токени світлої й темної тем відповідають WCAG 2.1 AA, підтримується `light-dark()` із `@supports`-фолбеком.
