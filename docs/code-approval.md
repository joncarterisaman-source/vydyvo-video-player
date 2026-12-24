# Офіційний висновок затвердження кодової бази «Видиво» (`ukr-video-player`)

**Затверджувач:** Principal Engineer / Code Approver  
**Дата:** 2026-12-23  
**Підстава:** Фінальна повторна верифікація всіх виправлень за звітом критика коду (`docs/code-review.md`) та правкою `M-11`  
**Вердикт:** **ЗАТВЕРДЖЕНО**

---

## 1. Результати автоматичних перевірок

| Перевірка | Команда | Результат |
|---|---|---|
| Синтаксис усіх JS-модулів (`src/**`) | `npm run check` (`node --check src/main.js src/utils/time.js src/utils/subtitles.js src/utils/url-validator.js src/utils/storage.js src/state/store.js src/player/controller.js src/ui/renderer.js`) | **PASS** (код виходу `0`) |
| Синтаксис тестів | `node --check tests/unit.test.mjs` | **PASS** (код виходу `0`) |
| Модульні тести | `npm test` (`node --test tests/unit.test.mjs`) | **PASS** (9 / 9 тестів пройдено, 0 помилок) |
| XSS-інваріант (`innerHTML`/`eval`) | Пошук у `src/` та `index.html` | **PASS** (0 використань у виконуваному коді; лише згадки в коментарях) |

---

## 2. Таблиця верифікації `[БЛОКЕР]` (`B-1` – `B-8`)

| ID | Зауваження з `docs/code-review.md` | Перевірені файли та рядки | Статус | Коментар верифікації |
|---|---|---|---|---|
| **B-1** | Режим театру ламає бокову панель на екранах ≥ 1440px | `styles/base.css:211-241` | **ВИПРАВЛЕНО** | Впроваджено 4-колонкову сітку `minmax(var(--space-6), 1fr) minmax(0, 800px) 380px minmax(var(--space-6), 1fr)`, прибрано `margin` на основі `100vw`. На 1100px / 1440px / 1920px `.side-panel` стабільно має ширину `380px`, `.video-meta` — до `800px` без переповнення. |
| **B-2** | Гарячі клавіші ламаються після кліку на `<input type="range">`; `Escape` не закриває фолбек-поповер | `src/player/controller.js:19-123, 1669-1699`; `tests/unit.test.mjs:334-403` | **ВИПРАВЛЕНО** | Винесено чисту функцію `classifyShortcutEvent()`. Перевірка `isSettingsPopoverOpen` (`!supportsNativePopover && Escape`) виконується **до** перевірки `input` і викликає `closeSettingsPopover({ restoreFocus: true })`. Для `<input type="range">` пропускаються лише `RANGE_NATIVE_KEYS`, а `Space`/`K`/`F`/`M`/`C`/`0–9` працюють. Покрито юніт-тестами. |
| **B-3** | Витік `ObjectURL` у вікні Undo + «вічний» Toast після `focusout` | `src/state/store.js:266, 446, 466-470, 487, 750-758`; `src/ui/renderer.js:271-279, 309-320`; `tests/unit.test.mjs:299-306` | **ВИПРАВЛЕНО** | Додано `pendingRemovalVideos = new Set()` із коректним життєвим циклом у `removeVideo` / `restoreVideo` / `finalizeRemovedVideo` / `cleanupAllObjectUrls()`. У `renderer.js` `focusout` перевіряє `!toast.contains(event.relatedTarget)`, `mouseleave` перевіряє `!toast.contains(document.activeElement)`, а `startTimer()` очищає попередній таймер перед запуском нового. Покрито тестом. |
| **B-4** | Race condition і витік `ObjectURL` при асинхронному імпорті субтитрів | `src/player/controller.js:785-852` | **ВИПРАВЛЕНО** | Фіксується `targetVideoId` до `await file.text()`, перевіряється результат `store.addSubtitleTrack(...)` з негайним `URL.revokeObjectURL(blobUrl)` при `!added` (та в `catch`), перебудова `<track>` і оновлення HUD виконуються лише при `currentVideo.id === targetVideoId`. |
| **B-5** | Аварійне падіння плеєра при пошкоджених закладках у `localStorage` | `src/state/store.js:18, 136-176, 255-256, 573-580`; `tests/unit.test.mjs:195-241` | **ВИПРАВЛЕНО** | Додано `sanitizeBookmarksMap()` на `Object.create(null)` із фільтрацією `FORBIDDEN_KEYS` (`__proto__`, `constructor`, `prototype`), невалідних записів (`null`, примітивів, `NaN`, `< 0`) та дедуплікацією `id`. Покрито тестом. |
| **B-6** | Розсинхронізація плейлиста та гонка видалення під час автопереходу (`autonext`) | `src/player/controller.js:461-501, 993-1006` | **ВИПРАВЛЕНО** | У `startAutonext()` додано `refreshPlaylistUI()` після `store.selectNext()`, збережено `autonextTargetId`, на кожному тіку та в `handleDeleteVideo()` перевіряється актуальність запланованого відео з негайним `cancelAutonext()`. |
| **B-7** | Помилки меж і конфлікти A–B циклу (`B > duration`, `video.loop`, порожній стан, скрабінг) | `src/state/store.js:647-695`; `src/player/controller.js:242-245, 572-580, 1047-1077, 1485-1492, 1526-1531`; `tests/unit.test.mjs:314-325` | **ВИПРАВЛЕНО** | `setPointA`/`setPointB` приймають `maxDuration` і тримають межі в `[0, maxDuration]`; `handleSetPointA`/`B` блокуються при `!video || duration <= 0`; при активному A–B `videoEl.loop` тимчасово вимикається зі збереженням `settings.loop`; `timeupdate` перекидає на `a` лише при `!isScrubbing && !videoEl.paused`. Покрито тестом. |
| **B-8** | Race conditions при швидкому перемиканні відео та помилковий екран помилки на порожньому плейлисті | `src/player/controller.js:149-150, 238-240, 402-458, 504-570, 1367-1445, 1543-1578` | **ВИПРАВЛЕНО** | Введено `videoEl.dataset.loadGen` і `isActiveGeneration(gen)` у `loadedmetadata`, `loadeddata`, `canplay`, `waiting`, `error`, `track load`/`cuechange` і `safePlay`. В `error` додано ранній вихід при `!current || !videoEl.getAttribute('src')`; при CORS-ретраї зберігається `lastLoadAutoplay`. |

**Підсумок по `[БЛОКЕР]`:** **8 / 8 ВИПРАВЛЕНО**.

---

## 3. Таблиця верифікації `[СУТТЄВЕ]` (`M-1` – `M-12`)

| ID | Зауваження з `docs/code-review.md` | Перевірені файли та рядки | Статус | Коментар верифікації |
|---|---|---|---|---|
| **M-1** | Неочищені слухачі `load`/`cuechange` та активні режими старих `TextTrack` | `src/player/controller.js:148, 402-458, 2329` | **ВИПРАВЛЕНО** | Використовується `tracksAbortController`, при перебудові треків викликається `.abort()`, старі `el.track.mode` переводяться в `'disabled'` перед `el.remove()`, слухачі підключено з `{ signal }`. |
| **M-2** | Мертвий код валідації `volume` у `store.js` (обнулення до 0%) | `src/state/store.js:223-228`; `tests/unit.test.mjs:195-235` | **ВИПРАВЛЕНО** | Скінченність перевіряється до `clamp`, відсіюються `null`, `undefined`, `''`, `boolean`, некоректні рядки → повертається `DEFAULT_SETTINGS.volume` (`0.85`). Покрито тестом. |
| **M-3** | `ArrowDown` при `muted: true` раптово вмикає гучний звук | `src/player/controller.js:1741-1754` | **ВИПРАВЛЕНО** | Для `ArrowUp`/`ArrowDown` використовується ефективна гучність `const basePct = settings.muted ? 0 : Math.round(settings.volume * 100);`. |
| **M-4** | Завислий тултіп і крок `0.1` на `#seekbar-input` | `index.html:204`; `src/player/controller.js:1319-1328, 1384` | **ВИПРАВЛЕНО** | Додано обробник `blur` для приховування тултіпа; `step="1"` у розмітці та динамічно `duration >= 120 ? '5' : '1'` у `loadedmetadata`. |
| **M-5** | Мовчазне ігнорування відхилення `videoEl.play()` | `src/player/controller.js:248-268, 568, 597, 602, 1529, 1558` | **ВИПРАВЛЕНО** | Усі виклики уніфіковано через `safePlay(expectedGen)`: ігнорується лише `AbortError`, для інших помилок синхронізується стан Play/Pause та показується Toast. |
| **M-6** | Обрізання кнопок у `#url-dialog` на невисоких екранах | `styles/base.css:322-327` | **ВИПРАВЛЕНО** | Додано правило `dialog > form { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }`, завдяки чому `.dialog-body` коректно скролиться, а `.dialog-footer` не обрізається. |
| **M-7** | Позиціонування та фолбек `#settings-popover` | `styles/player.css:1312`; `src/player/controller.js:132-135, 184-228, 2067, 2112-2120` | **ВИПРАВЛЕНО** | Додано `positionSettingsPopoverFallback()` (позиціонування відносно `btnSettings.getBoundingClientRect()` на `≥ 640px` за відсутності CSS Anchor Positioning + перерахунок при `resize`), `closeSettingsPopover({ restoreFocus })` викликає `scheduleHideControls()` та повертає фокус, `position-anchor: none` замінено на `position-anchor: auto`. |
| **M-8** | Крайові випадки парсера/санітизатора субтитрів + ліміт розміру файлу | `src/utils/subtitles.js:6-8, 54-68, 120, 124, 150-185, 205, 239`; `src/player/controller.js:17, 795-801`; `tests/unit.test.mjs:67-131` | **ВИПРАВЛЕНО** | Перевірка `end.ms > start.ms`, екранування `-->` → `--&gt;`, ігнорування `NOTE`/`STYLE`/`REGION`, валідація `minutes/seconds <= 59`, підтримка 3-значних годин та відсутності пробілів навколо `-->`, єдиний `VTT_HEADER_PATTERN`, збереження `x < 5 і y > 10` у `sanitizeCueText`, ліміт `MAX_SUBTITLE_BYTES = 5 МБ` до `file.text()`. Покрито тестами. |
| **M-9** | Дефекти ARIA: суперечливі toggle-кнопки та спам скрінрідера в `autonext` | `index.html:143, 290-297, 318-325, 347-354, 380`; `src/ui/renderer.js:692-700, 970-972, 980-982` | **ВИПРАВЛЕНО** | Сталі `aria-label` для `#btn-cc` («Субтитри»), `#btn-pip` («Картинка в картинці»), `#btn-theater` («Режим театру») при наявному `aria-pressed`; прибрано `aria-live="polite"` з `#autonext-heading` і `role="status"` з `#stage-loader`. |
| **M-10** | Валідація URL у `store.addUrlVideo`, дублікати при Undo, сміття закладок | `src/state/store.js:405-409, 465-468, 489-492, 636-638`; `tests/unit.test.mjs:263-312` | **ВИПРАВЛЕНО** | `addUrlVideo` викликає `validateVideoUrl`; `restoreVideo` і `restoreBookmark` перевіряють унікальність `id`; `finalizeRemovedVideo` видаляє `bookmarksByVideo[video.id]` і викликає `persistBookmarks()`. Покрито тестами. |
| **M-11** | Конфлікт `click` і `dblclick` на `<video>` + мобільний UX (перший тап при прихованому HUD) | `src/player/controller.js:169, 1614-1665` | **ВИПРАВЛЕНО** | Повторно верифіковано після допрацювання: `suppressTouchPlayClick` фіксується у `pointerdown` на `videoEl` **до** спливання на `#player-stage`, скидається в `pointercancel` і `dblclick`, а в `click` при `suppressTouchPlayClick === true` лише показує HUD без перемикання Play/Pause. Десктопний `dblclick` скасовує відкладений `clickPlayTimer` (180 мс) перед `toggleFullscreen()`. |
| **M-12** | Повнота `tests/unit.test.mjs` | `tests/unit.test.mjs:1-404` | **ВИПРАВЛЕНО** | Тести розширено з 7 до 9 змістовних кейсів: покрито `Infinity`/`-Infinity`, пошкоджений `localStorage` (B-5, M-2), крайові випадки SRT/VTT та `sanitizeCueText` (M-8), обфусковані URL і битий `%E0%A4%A`, межі A–B, дедуплікацію Undo, `pendingRemovalVideos` і `classifyShortcutEvent` (B-2). |

**Підсумок по `[СУТТЄВЕ]`:** **12 / 12 ВИПРАВЛЕНО**.

*(Додатково підтверджено врахування всіх 8 дрібних зауважень `L-1` – `L-8`, а також додаткового полірування таймера Toast у `src/ui/renderer.js:271-279, 310-314`.)*

---

## 4. Фінальний вердикт

**СТАТУС: ЗАТВЕРДЖЕНО**

Усі критичні (`B-1` – `B-8`) та суттєві (`M-1` – `M-12`) зауваження зі звіту критика коду повністю й коректно усунено без регресій. Синтаксичні перевірки та модульні тести (`9 / 9`) проходять успішно. Кодова база готова до інтеграційного / E2E-тестування та релізу.
