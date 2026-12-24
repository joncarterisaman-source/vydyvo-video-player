# Затверджена дизайн-специфікація (Design Blueprint): Український відеоплеєр «Видиво»

**Версія:** 2.0 (Фінальна затверджена специфікація для розробки)  
**Статус:** **ЗАТВЕРДЖЕНО ІЗ ПРАВКАМИ**  
**Затверджувач:** Head of Design / Design Approver  
**Базові документи:** `docs/specification.md`, `docs/design-proposal.md` (v1.0), `docs/design-critique.md`  
**Стандарти:** WCAG 2.1 AA, WAI-ARIA APG 1.2, Modern Web Guidance (`<dialog>`, `popover`, `<input type="range">`, `<meta name="color-scheme">`, `light-dark()`)

---

## 1. Офіційний вердикт та матриця вирішення зауважень

### 1.1. Офіційний вердикт

> **ВЕРДИКТ: ЗАТВЕРДЖЕНО ІЗ ПРАВКАМИ.**  
> Візуальна концепція «Видиво» (*«Кінозал у світлі дня і ночі»*), кобальтово-бурштинова палітра без декоративних кліше та загальна композиція схвалені. Усі зауваження незалежного аудитора — **7 позицій критичної матриці (8 деталізованих підрозділів `[КРИТИЧНЕ]`)**, **11 суттєвих зауважень `[СУТТЄВЕ]`** та **5 рекомендацій `[ПОРАДА]`** — опрацьовані й інтегровані в цей документ. Ця специфікація є **єдиним джерелом правди (Single Source of Truth)** для інженера-розробника; попередні версії в `design-proposal.md` вважаються застарілими в усіх пунктах, де є розбіжності.

### 1.2. Таблиця вирішення критичних зауважень (`[КРИТИЧНЕ]`)

*(Примітка: у зведеній матриці критика пункти `5.2` і `7.1` були об’єднані в один рядок, тому в таблиці нижче зафіксовано рішення для всіх 8 деталізованих критичних пунктів аудиту.)*

| ID | Зауваження критика | Остаточне затверджене рішення |
|---|---|---|
| **C-1 (1.1)** | Провал контрастності HUD-елементів поверх світлих і білих кадрів відео | Посилено градієнтні плато `.hud-bottom` (`alpha: 0.94 → 0.86` до 62% висоти, `padding-top: 36px` на десктопі) та `.hud-top` (`height: 72px`, `alpha: 0.90 → 0.74` + `text-shadow`). Бейджі A–B і швидкості переведено на щільний темний фон `rgb(17 19 21 / 0.92)` (`14.04:1`). Для субтитрів `50%` піднято альфу до `0.65` (`6.13:1` на білому кадрі) + обов’язковий `text-shadow`. |
| **C-2 (2.1)** | Неповний контракт `TextTrack`: подвійні субтитри, зникнення у PiP, сирі WebVTT-теги | Закріплено жорсткий життєвий цикл: активна доріжка завжди `mode = 'hidden'`, решта `'disabled'`; слухач `video.textTracks.addEventListener('change', ...)` блокує стороннє перемикання в `'showing'` (окрім PiP). Рендер `.subtitle-layer` виконується за подією `cuechange` з безпечним санітайзером WebVTT-тегів (`textContent` + `<br>`, жодного `innerHTML`). У PiP (`enterpictureinpicture` / `leavepictureinpicture`) активна доріжка автоматично перемикається на `'showing'` і повертається в `'hidden'`. |
| **C-3 (3.1)** | Конфлікт шарів і похибка геометрії `thumb` (`±7px`) на шкалі прогресу | Трек нативного `<input type="range">` зроблено повністю прозорим (видимим залишається лише бігунок `14×14px`). Усі візуальні шари поміщено у `.seekbar-visual` (`inset-inline: 7px; pointer-events: none;`) із суворим порядком `z-index: 1..5`, а `<input type="range">` лежить поверх на `z-index: 6`. Усі відсоткові координати (`0%–100%`) збігаються з центром бігунка з точністю до `1px`. |
| **C-4 (3.2)** | Відсутність сенсорної механіки (touch scrubbing) і невидимий тултіп під пальцем | Задано `touch-action: none` на `.seekbar-wrap` і `.seekbar-input`, `padding-inline: 12px` на мобільному `.hud-bottom`. Зафіксовано стан `isScrubbing` (`pointerdown` → `input` → `pointerup`/`pointercancel`), який призупиняє перезапис `input.value` від `timeupdate` і показує `.seekbar-tooltip` піднятим на `+28px` вище треку на `@media (pointer: coarse)`. |
| **C-5 (4.1)** | Світлий `#settings-popover` поверх відео та баги Anchor Positioning на мобільному й у Fullscreen | `#settings-popover` завжди рендериться в темній HUD-палітрі (`rgb(20 23 28 / 0.96)`) в обох темах і розташований усередині `.player-stage`. Задано `margin: 0;`, `max-height: min(420px, calc(100dvh - 110px))`, вимкнено `flip-block` у `:fullscreen`, а в `@media (max-width: 639px)` додано обов’язкове скидання `position-anchor: none; position-area: none;`. |
| **C-6 (5.1)** | Три елементи `<h1>` на одній сторінці | На сторінці залишається **єдиний `<h1>`** — назва поточного відео в `.video-meta`. Заголовки модальних `<dialog>` (`#url-dialog`, `#shortcuts-dialog`) змінено на **`<h2>`**. Логотип у шапці — `<span>`, заголовки секцій налаштувань — `<h3>` / `<legend>`. |
| **C-7 (5.2)** | Неповний WAI-ARIA Tabs Pattern і конфлікт стрілок із перемотуванням | Затверджено повний WAI-ARIA Tabs Pattern (`role="tablist"`, `role="tab"`, `role="tabpanel"`, `aria-selected`, `aria-controls`, `aria-labelledby`, `hidden`, roving `tabindex="0"/-1`). Стрілки `ArrowLeft`/`ArrowRight`/`Home`/`End` усередині `tablist` перемикають вкладки з `preventDefault()` та `stopPropagation()`. |
| **C-8 (7.1)** | Непрацездатність гарячих клавіш на українській розкладці клавіатури | Усі літерні й пунктуаційні гарячі клавіші прив’язуються за фізичним **`event.code`** (`KeyK`, `KeyJ`, `KeyL`, `KeyM`, `KeyC`, `KeyF`, `KeyT`, `KeyP`, `KeyS`, `KeyA`, `KeyB`, `KeyD`, `Comma`, `Period`, `BracketLeft`, `BracketRight`, `Backslash`, `Digit0`–`Digit9`), а довідка `?` підтримує `event.key === '?'`, `Shift+Slash` і українську `Shift+Digit7`. |

### 1.3. Таблиця вирішення суттєвих зауважень (`[СУТТЄВЕ]`)

| ID | Зауваження критика | Остаточне затверджене рішення |
|---|---|---|
| **M-1 (1.2)** | Нульовий яскравісний контраст між прогресом і буфером (`1.01:1`) | Розведено 3 рівні яскравості на темному HUD-плато: трек `#3B4250` (із тонким зовнішнім контуром), буфер `#6D7788` (`2.23:1` до треку, `3.18:1` до плато), прогрес `#8BC1FF` (`2.40:1` до буфера, `7.65:1` до плато) + білий бігунок `#FFFFFF` із темним обідком `2px`. |
| **M-2 (1.3)** | Відсутній fallback для `light-dark()` і два локальні провали контрасту | Додано `data-theme="light" \| "dark"` на `<html>` та повний `@supports not (color: light-dark(white, black))` fallback. Виправлено токени: `--border-strong` (темна) `#636C7A` → **`#717B8B`** (`3.60:1` на `#21252B`), `--text-muted` (світла) `#5B6370` → **`#525A66`** (`5.13:1` на `#E0DDD4`). Доповнено таблицю WCAG усіма семантичними токенами. |
| **M-3 (2.2)** | Перекриття субтитрів із HUD і `.big-play-btn` на `360px` | На `<640px` оптимізовано вертикальну висоту HUD (`.hud-top: 38px`, `.hud-bottom: 84px`: `padding: 8px 12px 4px`, `.seekbar-wrap: 32px`, `.controls-row: 40px`), встановлено `--subtitle-offset-hud: 86px`, адаптивний розмір шрифту субтитрів на `<480px` (`max 2 рядки`), `.big-play-btn: 48×48px` і приховування `.big-play-btn` під час `isScrubbing`. |
| **M-4 (3.3)** | Переповнення нижньої панелі на `360px` для відео ≥ 1 год, суперечність `--hit-mobile` та 7 брейкпоїнтів | Брейкпоїнти уніфіковано до 3 основних (`<640px`, `640px–1099px`, `≥1100px` + `768px` для підписів у шапці). На `<420px` при тривалості `≥ 3600 с` приховується `/ HH:MM:SS` візуально (повний час зберігається в `aria-label`). Кнопки у мобільному рядку плеєра: `40×44px`; усі інші контрольні елементи на мобільному: `min-height: 44px`. «Попереднє/Наступне» додано в секцію «Швидкі дії» на `<640px`. |
| **M-5 (4.2)** | `<select>` усередині `popover="auto"` і відсутність контракту фокусу | `<select>` доріжок субтитрів замінено на нативну радіо-групу (`<fieldset><legend>Доріжка субтитрів</legend>`). На події `toggle` реалізовано перенесення фокусу всередину при відкритті з клавіатури й повернення фокусу на кнопку налаштувань при закритті. Глобальні хоткеї блокуються всередині відкритого `[popover]` і `<dialog>`. |
| **M-6 (5.3)** | Прокрутка `#shortcuts-dialog` з клавіатури та єдиний стиль `:focus-visible` | Додано `tabindex="0"` та `aria-label="Перелік гарячих клавіш"` на прокручуваний контейнер `.shortcuts-body`. Уніфіковано висококонтрастний `:focus-visible` для всіх контролів, включно зі слайдерами й чекбоксами (`--focus-ring` зовні, `#F0B94D` усередині `.player-stage` та `#settings-popover`). |
| **M-7 (5.4)** | Агресивний `prefers-reduced-motion` і невимкнені `transform` | Додано `html { scroll-behavior: auto !important; }`, вимкнено `scale()` на `.big-play-btn:hover` і `rotate()` на кнопці налаштувань у режимі зменшеного руху; явно заборонено прив’язувати критичну логіку HUD до `transitionend`. |
| **M-8 (6.1)** | Суперечності української термінології та технічний жаргон | Проведено повну уніфікацію термінів (розд. 5): «Додати субтитри (.vtt, .srt)», «За посиланням» / мітка «Посилання», «Локальний файл», «Автоперехід», «Зберегти», «Повтор фрагмента (A–B)», «Закрити «Картинку в картинці»», «Наступний/Попередній кадр», «Швидкість 1,5×», прибрано жаргон `CORS` із підказки форми. |
| **M-9 (7.2)** | Відсутній сценарій автопереходу та стану завершення відео | Додано оверлей-картку автопереходу `.autonext-card` (*«Наступне відео через 5 с»*, мініатюра, назва, кнопки «Дивитися зараз» і «Скасувати», `aria-live="polite"`). Якщо автоперехід вимкнено або відео останнє — `.big-play-btn` відображає іконку «Повторити» (`aria-label="Переглянути знову"`). |
| **M-10 (7.3)** | Нечіткість 1-клік закладки, дублікатів та відсутність Undo | Кнопка «+ Закладка» у `.video-meta` миттєво створює закладку на поточну секунду (якщо на цю секунду вже є порожня закладка — підсвічує її без дубліката). Видалення закладки або доданого відео показує Toast на `5000 мс` із кнопкою **«Скасувати»** (Undo). |
| **M-11 (7.4)** | «Мертва» кнопка `CC` без субтитрів, надто короткий показ помилок (`750 мс`) та початковий стан URL | Кнопка `CC` за відсутності доріжок відкриває вибір файлу `.vtt`/`.srt` (`title="Додати субтитри (.vtt, .srt)"`). Створено окремий компонент Toast (`5000 мс`, пауза при hover/focus, кнопка `×`, `role="alert"` / `role="status"`). До `loadedmetadata` показується `.stage-loader` (`aria-busy="true"`) і `--:-- / --:--`. |

### 1.4. Прийняті рекомендації (`[ПОРАДА]`)

| ID | Рекомендація | Затверджене рішення |
|---|---|---|
| **A-1 (8.1)** | Офлайн-стійкість шрифтів (0 мережевих/консольних помилок) | **ПРИЙНЯТО ОБОВ’ЯЗКОВО:** Виключено зовнішні `<link>` на Google Fonts. Використовується преміальний системний кириличний шрифтовий стек (0 мережевих запитів, миттєвий рендер, `CLS = 0`). |
| **A-2 (8.2)** | Усунути дублювання бейджа A–B циклу | **ПРИЙНЯТО:** Активний бейдж A–B циклу відображається **лише** в `.hud-top` (не дублюється в `.video-meta`). |
| **A-3 (8.3)** | Додаткові гарячі клавіші | **ПРИЙНЯТО:** Додано `Shift + P` / `Shift + N` (попереднє/наступне відео), `\` або `Shift + A` (скинути A–B цикл), `D` (швидка закладка на поточний час). |
| **A-4 (8.4)** | Мітки закладок на шкалі прогресу | **ПРИЙНЯТО:** Збережені закладки поточного відео відображаються бурштиновими точками `6×6px` на шарі `.seekbar-bookmarks` (поруч із білими рисками розділів). |
| **A-5 (8.5)** | Семантичні landmarks і Skip-link | **ПРИЙНЯТО:** Закріплено `<a class="skip-link" href="#player-stage">Перейти до відеоплеєра</a>`, `<header>`, `<main>`, `<aside>`. |

---

## 2. Затверджена дизайн-система: теми, палітра, CSS-токени та типографіка

### 2.1. Ініціалізація тем без FOUC та fallback-механізм

Скрипт розміщується в `<head>` **ДО** підключення CSS-файлу:

```html
<meta name="color-scheme" content="light dark">
<script>
  (function () {
    try {
      const saved = localStorage.getItem('vydyvo-theme');
      if (saved === 'light' || saved === 'dark') {
        const meta = document.querySelector('meta[name="color-scheme"]');
        if (meta) meta.content = saved;
        document.documentElement.dataset.theme = saved;
      } else {
        delete document.documentElement.dataset.theme;
      }
    } catch (_) {
      /* Безпечний фолбек при недоступному localStorage */
    }
  })();
</script>
```

- Ключ сховища: `vydyvo-theme` (`'light' | 'dark'`, видаляється при виборі «Системна»).
- Обов’язкова синхронізація між вкладками через `window.addEventListener('storage', ...)`.

### 2.2. Затверджені CSS-токени (`light-dark()` + повний fallback)

```css
/* === Базове визначення схеми кольорів === */
:root {
  color-scheme: light dark;
}
:root[data-theme="light"] {
  color-scheme: light;
}
:root[data-theme="dark"] {
  color-scheme: dark;
}

/* === Сучасна палітра через light-dark() === */
:root {
  /* Поверхні (Світла: Теплий алебастр / Темна: Теплий антрацит-графіт) */
  --bg-canvas:        light-dark(#F6F4EF, #111315);
  --bg-surface:       light-dark(#FFFFFF, #181B1F);
  --bg-surface-2:     light-dark(#ECEAE3, #21252B);
  --bg-surface-3:     light-dark(#E0DDD4, #2A3038);

  /* Межі та роздільники */
  --border-subtle:    light-dark(#DDD9CE, #2E343D);
  --border-strong:    light-dark(#707782, #717B8B);

  /* Типографіка */
  --text-primary:     light-dark(#16191D, #F3F2EE);
  --text-secondary:   light-dark(#4A515C, #B4B9C2);
  --text-muted:       light-dark(#525A66, #929AA6);

  /* Основний акцент — Кобальт */
  --accent-primary:     light-dark(#1B52BD, #69A3FF);
  --accent-fill:        light-dark(#1B52BD, #1E54C7);
  --accent-fill-hover:  light-dark(#15439E, #2563EB);
  --accent-on-fill:     #FFFFFF;
  --accent-tint:        light-dark(#EBF2FC, #192436);

  /* Додатковий акцент — Бурштин */
  --amber-text:       light-dark(#945600, #EAB348);
  --amber-fill:       light-dark(#945600, #EAB348);
  --amber-on-fill:    light-dark(#FFFFFF, #111315);
  --amber-tint:       light-dark(#FDF3E1, #2D2414);

  /* Семантичні стани */
  --danger-text:      light-dark(#B91C1C, #F87171);
  --danger-tint:      light-dark(#FEECEC, #331B1D);
  --danger-on-tint:   light-dark(#991B1B, #FCA5A5);
  --success-text:     light-dark(#156D3B, #4ADE80);
  --success-tint:     light-dark(#E9F8EF, #142B1E);

  /* Фокус-кільця */
  --focus-ring:       light-dark(#1B52BD, #69A3FF);
  --focus-ring-hud:   #F0B94D;
  --focus-width:      2px;
  --focus-offset:     2px;

  /* === Відеосцена, HUD і #settings-popover (ЗАВЖДИ ТЕМНІ В ОБОХ ТЕМАХ) === */
  --stage-bg:             #0B0D10;
  --hud-surface:          rgb(20 23 28 / 0.96);
  --hud-surface-2:        rgb(32 37 45 / 0.96);
  --hud-surface-hover:    rgb(255 255 255 / 0.14);
  --hud-surface-active:   rgb(255 255 255 / 0.22);
  --hud-border:           rgb(255 255 255 / 0.18);
  --hud-badge-bg:         rgb(17 19 21 / 0.92);
  --hud-text:             #F7F6F2;
  --hud-text-muted:       #D2D7E0;
  --hud-accent-progress:  #8BC1FF;
  --hud-accent-amber:     #F0B94D;
  --hud-track-bg:         #3B4250;
  --hud-track-buffered:   #6D7788;
  --hud-grad-top:         linear-gradient(
                            to bottom,
                            rgb(11 13 16 / 0.90) 0%,
                            rgb(11 13 16 / 0.74) 55%,
                            transparent 100%
                          );
  --hud-grad-bottom:      linear-gradient(
                            to top,
                            rgb(11 13 16 / 0.94) 0%,
                            rgb(11 13 16 / 0.88) 62%,
                            rgb(11 13 16 / 0.48) 84%,
                            transparent 100%
                          );

  /* === Системний шрифтовий стек (0 зовнішніх запитів, бездоганна кирилиця) === */
  --font-sans: system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', Ubuntu, Cantarell, 'Helvetica Neue', Arial, sans-serif;
  --font-mono: ui-monospace, 'SFMono-Regular', 'Cascadia Mono', 'Segoe UI Mono', Menlo, Consolas, 'Liberation Mono', monospace;

  --text-xs:   0.75rem;    /* 12px */
  --text-sm:   0.875rem;   /* 14px */
  --text-base: 1rem;       /* 16px */
  --text-lg:   1.125rem;   /* 18px */
  --text-xl:   1.25rem;    /* 20px */

  /* === Інтервали та геометрія === */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;

  --radius-sm:   6px;
  --radius-md:   10px;
  --radius-lg:   14px;
  --radius-pill: 999px;

  --hit-desktop: 40px;
  --hit-mobile:  44px;

  /* === Позиція субтитрів === */
  --subtitle-offset-hud:  108px;
  --subtitle-offset-idle: 24px;

  /* === Шари z-index === */
  --z-video:        1;
  --z-subtitles:    10;
  --z-stage-center: 15;
  --z-hud:          20;
  --z-autonext:     25;
  --z-drop-overlay: 30;
  --z-stage-error:  35;
  --z-toast:        50;

  /* === Тіні === */
  --shadow-popover: 0 14px 36px rgb(0 0 0 / 0.44), 0 2px 8px rgb(0 0 0 / 0.24);
  --shadow-dialog:  0 24px 56px rgb(0 0 0 / 0.36);
  --shadow-toast:   0 10px 28px rgb(0 0 0 / 0.32);

  /* === Анімація === */
  --ease-out:   cubic-bezier(0.22, 1, 0.36, 1);
  --dur-fast:   140ms;
  --dur-normal: 220ms;
}

/* === Фолбек для браузерів без підтримки light-dark() === */
@supports not (color: light-dark(white, black)) {
  :root {
    --bg-canvas:        #F6F4EF;
    --bg-surface:       #FFFFFF;
    --bg-surface-2:     #ECEAE3;
    --bg-surface-3:     #E0DDD4;
    --border-subtle:    #DDD9CE;
    --border-strong:    #707782;
    --text-primary:     #16191D;
    --text-secondary:   #4A515C;
    --text-muted:       #525A66;
    --accent-primary:   #1B52BD;
    --accent-fill:      #1B52BD;
    --accent-fill-hover:#15439E;
    --accent-tint:      #EBF2FC;
    --amber-text:       #945600;
    --amber-fill:       #945600;
    --amber-on-fill:    #FFFFFF;
    --amber-tint:       #FDF3E1;
    --danger-text:      #B91C1C;
    --danger-tint:      #FEECEC;
    --danger-on-tint:   #991B1B;
    --success-text:     #156D3B;
    --success-tint:     #E9F8EF;
    --focus-ring:       #1B52BD;
  }

  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
      --bg-canvas:        #111315;
      --bg-surface:       #181B1F;
      --bg-surface-2:     #21252B;
      --bg-surface-3:     #2A3038;
      --border-subtle:    #2E343D;
      --border-strong:    #717B8B;
      --text-primary:     #F3F2EE;
      --text-secondary:   #B4B9C2;
      --text-muted:       #929AA6;
      --accent-primary:   #69A3FF;
      --accent-fill:      #1E54C7;
      --accent-fill-hover:#2563EB;
      --accent-tint:      #192436;
      --amber-text:       #EAB348;
      --amber-fill:       #EAB348;
      --amber-on-fill:    #111315;
      --amber-tint:       #2D2414;
      --danger-text:      #F87171;
      --danger-tint:      #331B1D;
      --danger-on-tint:   #FCA5A5;
      --success-text:     #4ADE80;
      --success-tint:     #142B1E;
      --focus-ring:       #69A3FF;
    }
  }

  :root[data-theme="dark"] {
    --bg-canvas:        #111315;
    --bg-surface:       #181B1F;
    --bg-surface-2:     #21252B;
    --bg-surface-3:     #2A3038;
    --border-subtle:    #2E343D;
    --border-strong:    #717B8B;
    --text-primary:     #F3F2EE;
    --text-secondary:   #B4B9C2;
    --text-muted:       #929AA6;
    --accent-primary:   #69A3FF;
    --accent-fill:      #1E54C7;
    --accent-fill-hover:#2563EB;
    --accent-tint:      #192436;
    --amber-text:       #EAB348;
    --amber-fill:       #EAB348;
    --amber-on-fill:    #111315;
    --amber-tint:       #2D2414;
    --danger-text:      #F87171;
    --danger-tint:      #331B1D;
    --danger-on-tint:   #FCA5A5;
    --success-text:     #4ADE80;
    --success-tint:     #142B1E;
    --focus-ring:       #69A3FF;
  }
}
```

### 2.3. Математично перевірена таблиця контрастності (WCAG 2.1 AA)

| Контекст / Пара | Колір елемента | Колір фону (або ефект. фон) | Коефіцієнт | Статус |
|---|---|---|---|---|
| **Темна:** основний текст на полотні | `#F3F2EE` | `#111315` | **16.62 : 1** | AAA ✓ |
| **Темна:** основний текст на поверхні | `#F3F2EE` | `#181B1F` | **15.42 : 1** | AAA ✓ |
| **Темна:** вторинний текст | `#B4B9C2` | `#181B1F` | **8.77 : 1** | AAA ✓ |
| **Темна:** приглушений текст | `#929AA6` | `#21252B` | **5.42 : 1** | AA ✓ |
| **Темна:** акцентний текст (Кобальт) на поверхні / tint | `#69A3FF` | `#21252B` / `#192436` | **6.07 / 6.15 : 1** | AA ✓ |
| **Темна:** основна кнопка | `#FFFFFF` | `#1E54C7` | **6.67 : 1** | AA ✓ |
| **Темна:** бурштиновий текст / текст на бурштині | `#EAB348` / `#111315` | `#181B1F` / `#EAB348` | **9.08 / 9.79 : 1** | AAA ✓ |
| **Темна:** межа контролів (`border-strong`, виправлено) | `#717B8B` | `#21252B` | **3.60 : 1** | UI ≥ 3:1 ✓ |
| **Темна:** помилка (`danger-text` / `danger-on-tint`) | `#F87171` / `#FCA5A5` | `#181B1F` / `#331B1D` | **6.25 / 8.41 : 1** | AA / AAA ✓ |
| **Темна:** успіх (`success-text`) | `#4ADE80` | `#181B1F` | **9.92 : 1** | AAA ✓ |
| **Світла:** основний текст на алебастрі / картці | `#16191D` | `#F6F4EF` / `#FFFFFF` | **16.04 / 17.63 : 1** | AAA ✓ |
| **Світла:** вторинний текст | `#4A515C` | `#F6F4EF` | **7.28 : 1** | AAA ✓ |
| **Світла:** приглушений текст (`text-muted`, виправлено) | `#525A66` | `#E0DDD4` | **5.13 : 1** | AA ✓ |
| **Світла:** акцентний текст (Кобальт) на поверхні / tint | `#1B52BD` | `#ECEAE3` / `#EBF2FC` | **5.84 / 6.24 : 1** | AA ✓ |
| **Світла:** основна кнопка | `#FFFFFF` | `#1B52BD` | **7.03 : 1** | AAA ✓ |
| **Світла:** акцентний текст (Бурштин) | `#945600` | `#ECEAE3` | **4.86 : 1** | AA ✓ |
| **Світла:** межа полів (`border-strong`) | `#707782` | `#F6F4EF` | **4.11 : 1** | UI ≥ 3:1 ✓ |
| **Світла:** помилка (`danger-text` / `danger-on-tint`) | `#B91C1C` / `#991B1B` | `#FFFFFF` / `#FEECEC` | **6.47 / 7.29 : 1** | AA / AAA ✓ |
| **Світла:** успіх (`success-text`) | `#156D3B` | `#FFFFFF` | **6.40 : 1** | AA ✓ |
| **HUD поверх білого кадру `#FFFFFF`:** текст у `.hud-bottom` | `#F7F6F2` | `rgb(40, 42, 45)` (α 0.88) | **13.31 : 1** | AAA ✓ |
| **HUD поверх `#FFFFFF`:** заголовок у `.hud-top` | `#F7F6F2` | `rgb(55, 57, 59)` (α 0.82) | **10.72 : 1** | AAA ✓ |
| **HUD поверх `#FFFFFF`:** назва розділу у `.hud-top` | `#D2D7E0` | `rgb(55, 57, 59)` (α 0.82) | **8.03 : 1** | AAA ✓ |
| **HUD поверх `#FFFFFF`:** бейджі A–B і швидкості | `#F7F6F2` | `rgb(36, 38, 40)` (α 0.92) | **14.04 : 1** | AAA ✓ |
| **HUD поверх `#FFFFFF`:** прогрес шкали | `#8BC1FF` | `rgb(40, 42, 45)` (α 0.88) | **7.65 : 1** | AAA ✓ |
| **HUD поверх `#FFFFFF`:** фокус / A–B (Бурштин) | `#F0B94D` | `rgb(40, 42, 45)` (α 0.88) | **8.05 : 1** | AAA ✓ |
| **HUD поверх `#FFFFFF`:** буфер шкали | `#6D7788` | `rgb(40, 42, 45)` (α 0.88) | **3.18 : 1** | UI ≥ 3:1 ✓ |
| **Шкала прогресу:** розділення прогрес ↔ буфер ↔ трек | `#8BC1FF` ↔ `#6D7788` ↔ `#3B4250` | Яскравісний крок + `#FFFFFF` бігунок | **2.40 : 1** / **2.23 : 1** | Чітка диференціація ✓ |
| **Субтитри `50%` поверх `#FFFFFF`:** | `#FFFFFF` | `rgb(11 13 16 / 0.65)` + `text-shadow` | **6.13 : 1** | AA+ ✓ |
| **Субтитри `85%` поверх `#FFFFFF`:** | `#FFFFFF` | `rgb(11 13 16 / 0.85)` + `text-shadow` | **13.01 : 1** | AAA ✓ |

### 2.4. Фокус, Reduced Motion та Forced Colors

```css
/* Єдине фокус-кільце поза відеосценою */
:where(a, button, input, [tabindex="0"]):focus-visible {
  outline: var(--focus-width) solid var(--focus-ring);
  outline-offset: var(--focus-offset);
}

/* Висококонтрастне бурштинове фокус-кільце на темній сцені та в #settings-popover */
.player-stage :where(button, input, [tabindex="0"]):focus-visible,
#settings-popover :where(button, input, [tabindex="0"]):focus-visible {
  outline: 2px solid var(--focus-ring-hud);
  outline-offset: 2px;
}

/* Зменшений рух (без поломки scroll та без різких transform-стрибків) */
@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto !important;
  }
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
  .big-play-btn:hover,
  .btn-settings[aria-expanded="true"] svg {
    transform: none !important;
  }
}

/* Висока контрастність ОС (Forced Colors Mode) */
@media (forced-colors: active) {
  :where(a, button, input, [tabindex="0"]):focus-visible {
    outline: 2px solid Highlight;
    outline-offset: 2px;
  }
  .seekbar-track-bg,
  .side-panel,
  #settings-popover,
  dialog,
  .toast {
    border: 1px solid CanvasText;
  }
}
```

> **Правило для розробника:** заборонено прив’язувати критичну логіку приховування/показу HUD, OSD або Toast до події `transitionend`. Усі переходи станів керуються таймерами та атрибутами (`data-*`, `hidden`).

---

## 3. Затверджена DOM-архітектура та адаптивний макет

### 3.1. Семантична структура сторінки (Landmarks та ієрархія заголовків)

```html
<body>
  <a class="skip-link" href="#player-stage">Перейти до відеоплеєра</a>

  <!-- Єдиний регіон живих оголошень для скрінрідерів -->
  <div id="sr-announcer" class="sr-only" aria-live="polite" aria-atomic="true"></div>

  <header class="app-header">
    <div class="brand">
      <!-- Inline SVG логотип 28×28px (aria-hidden="true") -->
      <span class="brand-name">Видиво</span>
    </div>
    <div class="header-actions">
      <button id="btn-open-file" type="button">Відкрити файл</button>
      <button id="btn-open-url" type="button">За посиланням</button>
      <button id="btn-add-subtitles" type="button">Субтитри</button>
      <button id="btn-shortcuts" type="button" aria-label="Гарячі клавіші">?</button>
    </div>
    <!-- Приховані файлові інпути -->
    <input id="file-video-input" type="file" accept="video/*,.mp4,.webm,.ogg,.mov,.mkv" multiple hidden>
    <input id="file-subtitle-input" type="file" accept=".vtt,.srt,text/vtt" hidden>
  </header>

  <main class="workspace" id="workspace" data-theater="false">
    <section class="stage-column" aria-label="Відеоплеєр">
      <div id="player-stage" class="player-stage" tabindex="-1" data-controls-hidden="false" data-paused="true" data-ended="false">
        <video id="video-el" playsinline preload="metadata" crossorigin="anonymous"></video>
        <div id="subtitle-layer" class="subtitle-layer" aria-hidden="true"></div>
        <div class="stage-center">
          <button id="big-play-btn" class="big-play-btn" type="button" aria-label="Відтворити"></button>
          <div id="stage-osd" class="stage-osd" hidden aria-hidden="true"></div>
          <div id="stage-loader" class="stage-loader" hidden role="status" aria-label="Завантаження відео"></div>
        </div>
        <div id="hud-top" class="hud-top">...</div>
        <div id="hud-bottom" class="hud-bottom">...</div>
        <div id="autonext-card" class="autonext-card" hidden>...</div>
        <div id="drop-overlay" class="drop-overlay" hidden>...</div>
        <div id="stage-error" class="stage-error" hidden role="alert">...</div>
        <div id="settings-popover" class="settings-popover" popover="auto" aria-label="Налаштування плеєра">...</div>
        <div id="toast-region-fullscreen" class="toast-region" aria-live="polite"></div>
      </div>

      <div class="video-meta">
        <div class="video-meta-head">
          <h1 id="video-title" class="video-title">...</h1>
          <button id="btn-quick-bookmark" class="btn-secondary btn-compact" type="button">+ Закладка</button>
        </div>
        <div id="video-stats" class="video-stats">...</div>
        <p id="video-description" class="video-description">...</p>
      </div>
    </section>

    <aside class="side-panel" aria-label="Плейлист, розділи та закладки">
      <!-- Повний WAI-ARIA Tabs Pattern -->
      <div class="tabs-bar" role="tablist" aria-label="Плейлист, розділи та закладки">...</div>
      <div id="panel-playlist" class="tab-panel" role="tabpanel" aria-labelledby="tab-playlist">...</div>
      <div id="panel-chapters" class="tab-panel" role="tabpanel" aria-labelledby="tab-chapters" hidden>...</div>
      <div id="panel-bookmarks" class="tab-panel" role="tabpanel" aria-labelledby="tab-bookmarks" hidden>...</div>
    </aside>
  </main>

  <!-- Глобальний контейнер Toast (поза плеєром у звичайному режимі) -->
  <div id="toast-region" class="toast-region"></div>

  <!-- Нативні модальні вікна (заголовки строго <h2>!) -->
  <dialog id="url-dialog" closedby="any" aria-labelledby="url-dialog-title">...</dialog>
  <dialog id="shortcuts-dialog" closedby="any" aria-labelledby="shortcuts-dialog-title">...</dialog>
</body>
```

**Суворе правило ієрархії заголовків:**
- `<h1>` — **єдиний на всій сторінці**: `#video-title` у `.video-meta`.
- `<h2>` — заголовки модальних вікон `#url-dialog-title` та `#shortcuts-dialog-title`.
- `<h3>` / `<legend>` — підзаголовки секцій всередині `#settings-popover` та `#shortcuts-dialog`.
- Логотип у `<header>` — `<span>`, не заголовок.

### 3.2. Уніфіковані брейкпоїнти та адаптивні правила

Замість 7 розрізнених точок затверджено **3 основні брейкпоїнти** (+ `768px` для підписів у шапці):

| Діапазон | Макет | Шапка (`.app-header`) | Панель плеєра (`.hud-bottom`) |
|---|---|---|---|
| **Десктоп (`≥ 1100px`)** | 2 колонки: `minmax(0, 1fr) 360px` (`380px` на `≥1440px`), `max-width: 1560px`, `gap: 20px`, `padding: 16px 24px 24px`. Бокова панель `max-height: min(680px, calc(100dvh - 104px))`. | Висота `56px`. Усі 4 кнопки з іконкою + текстом (`?` — іконка `40×40px`). | Повний набір з 12 елементів, `padding: 36px 14px 10px`, `--subtitle-offset-hud: 108px`. |
| **Режим театру (`≥ 1100px`, `data-theater="true"`)** | 1 колонка: `.player-stage` на всю ширину (`max-height: 78dvh; border-radius: 0`), відео `object-fit: contain`. `.video-meta` + `.side-panel` знизу в контейнері `max-width: 1200px` у 2 колонки. | Без змін. | Без змін. |
| **Планшет (`640px – 1099px`)** | 1 колонка (`padding: 12px 16px`, `gap: 16px`), `.side-panel` без жорсткого обмеження висоти. | На `≥768px` текст + іконки; на `640–767px` компактні кнопки `44×44px` (кнопка «Субтитри» лишається доступною). | Усі контролі, крім кнопки «Режим театру» (прихована). |
| **Мобільний (`360px – 639px`)** | 1 колонка, `.player-stage` від краю до краю (`padding: 0; border-radius: 0`), під плеєром `.video-meta` і `.side-panel` із `padding-inline: 12px`. | Висота `52px`. Логотип + 3 кнопки `44×44px` («Відкрити файл», «За посиланням», «?»). «Субтитри» — через кнопку `CC` та налаштування. | Компактний HUD: `.hud-top: 38px`, `.hud-bottom: 84px` (`padding: 8px 12px 4px`, `.seekbar-wrap: 32px`, `.controls-row: 40px`), `--subtitle-offset-hud: 86px`, `--subtitle-offset-idle: 14px`. |

**Бюджет ширини на `360px` (0 горизонтального переповнення):**
- У нижньому рядку видимі 5 кнопок (`40×44px` кожна = `200px`): `Відтворити/Пауза`, `Звук`, `Субтитри`, `Налаштування`, `На весь екран` + `Таймкод` (`font-size: 12px; white-space: nowrap; flex-shrink: 0;`).
- Сумарні поля та проміжки: `padding-inline: 12px × 2 = 24px`, `gap: 2px × 5 = 10px` → залишок на таймкод `126px`.
- Для відео `< 1 год` (`00:00 / 00:18` ≈ `88px`): запас `38px`.
- Для відео `≥ 1 год` на ширині `< 420px`: частина `/ 2:05:30` приховується класом `.time-total` (`display: none`), показується поточний час `1:24:15` (`~54px`), а повна фраза (`1:24:15 з 2:05:30`) зберігається в `aria-label` контейнера таймкоду.
- Вторинні дії на `< 640px` (`Попереднє`, `Наступне`, слайдер гучності, `Знімок кадру`, `Картинка в картинці`, `Додати субтитри`) доступні в секції «Швидкі дії» меню налаштувань.

---

## 4. Точна специфікація компонентів для розробника

### 4.1. Сцена відеоплеєра та HUD (`.player-stage`)

1. **Повноекранний режим:** `requestFullscreen()` завжди викликається на `#player-stage` (НІКОЛИ на `<video>`), щоб кастомний HUD, субтитри, `#settings-popover` та `.toast-region` працювали коректно у Fullscreen. У `:fullscreen` задається `border-radius: 0; max-height: none; width: 100%; height: 100%;`.
2. **Auto-Hide (`data-controls-hidden="true"`):**
   - HUD **завжди видимий**, коли: відео на паузі (`data-paused="true"`), відео завершене (`data-ended="true"`), відкрито `#settings-popover` (`:popover-open`), відкрито `.autonext-card`, іде перетягування шкали (`isScrubbing`), або фокус клавіатури всередині `.hud-top`/`.hud-bottom` (`:focus-within`).
   - Під час відтворення через `3000 мс` бездіяльності встановлюється `data-controls-hidden="true"`: `.hud-top` і `.hud-bottom` отримують `opacity: 0; pointer-events: none;`, сцена отримує `cursor: none`, а `.subtitle-layer` плавно опускається до `bottom: var(--subtitle-offset-idle)`.
3. **Верхня смуга (`.hud-top`):**
   - Десктоп: `height: 72px; padding: 12px 16px 28px; background: var(--hud-grad-top);`
   - Мобільний (`<640px`): `height: 38px; padding: 8px 12px 14px;`
   - Текст: `text-shadow: 0 1px 2px rgb(0 0 0 / 0.75);`
   - Ліворуч: назва відео (`14px`, `600`, `--hud-text`, `ellipsis`) + активний розділ через `·` (`--hud-text-muted`, приховується на `<640px`).
   - Праворуч: активні бейджі (лише коли нестандартні, НЕ дублюються в `.video-meta`):
     - **A–B бейдж:** `background: var(--hud-badge-bg); border: 1px solid var(--hud-accent-amber); color: var(--hud-text); border-radius: var(--radius-pill);` Текст `Точка A: 00:05` або `A–B: 00:05 – 00:14` + кнопка `×` (`aria-label="Скинути повтор фрагмента A–B"`).
     - **Бейдж швидкості** (якщо `playbackRate !== 1`): `background: var(--hud-badge-bg); border: 1px solid var(--hud-border);` текст `1,5×` (`tabular-nums`), клік повертає швидкість на `1×`.
4. **Центральний шар (`.stage-center`):**
   - **Велика кнопка Play / Повторити (`.big-play-btn`):** `68×68px` (на `<640px`: `48×48px`), `background: rgb(17 19 21 / 0.78); border: 1.5px solid rgb(247 246 242 / 0.36); backdrop-filter: blur(6px);`. При `data-paused="false"` або `isScrubbing` ховається (`opacity: 0; pointer-events: none;`). При `data-ended="true"` (коли немає активного автопереходу) відображає іконку **Повторити** з `aria-label="Переглянути знову"`.
   - **OSD (`.stage-osd`):** короткий індикатор (`750 мс`, `pointer-events: none`, `tabular-nums`) виключно для миттєвих дій (`−5 с`, `+5 с`, `−10 с`, `+10 с`, `−1 кадр`, `+1 кадр`, `Гучність 80%`, `Звук вимкнено`, `1,5×`, `Знімок кадру збережено`). Позиція: ліворуч (`left: 16%`) для перемотування назад, праворуч (`right: 16%`) для перемотування вперед, зверху по центру (`top: 20%`) для решти.
   - **Завантажувач (`.stage-loader`):** кільце `42×42px` (`border-top-color: #8BC1FF`), при `prefers-reduced-motion: reduce` — статична пігулка «Завантаження…». Показується: (а) при `waiting` із затримкою `200 мс`; (б) при початковому завантаженні нового URL до події `loadedmetadata` — одночасно на `.player-stage` встановлюється `aria-busy="true"`, шкала прогресу блокується (`disabled`), а таймкод показує `--:-- / --:--`.
   - **Картка автопереходу (`.autonext-card`):** з’являється при завершенні відео (`ended`), якщо увімкнено «Автоперехід» і в плейлисті є наступне відео. Позиція: `right: 16px; bottom: calc(var(--subtitle-offset-hud) + 4px);` (`width: min(300px, calc(100% - 24px))`, на `<640px` по центру над HUD). Темна поверхня `--hud-surface`, рамка `1px solid var(--hud-border)`, `border-radius: var(--radius-md)`. Містить: заголовок **«Наступне відео через 5 с»** (зворотний відлік `5 → 1`), мініатюру (`64×36px`) і назву наступного відео, дві кнопки — **«Дивитися зараз»** (`--accent-fill`) та **«Скасувати»** (вторинна). Пауза/скасування: клік по «Скасувати» або взаємодія з плеєром зупиняє таймер і переводить кнопку в стан «Повторити».
   - **Зона Drag & Drop (`.drop-overlay`):** на `dragenter`/`dragover` файлу покриває сцену (`rgb(11 13 16 / 0.88)`, пунктирна рамка `#8BC1FF`), заголовок **«Відпустіть файл для відкриття»**, підпис **«Відео (.mp4, .webm, .ogg, .mov, .mkv) або субтитри (.vtt, .srt)»**.
   - **Екран помилки відтворення (`.stage-error`):** центрована темна картка (`max-width: 420px`, `border: 1px solid #F87171`), іконка, заголовок **«Не вдалося відтворити відео»**, конкретне пояснення українською (розд. 5.4), кнопки **«Спробувати ще раз»** та **«Відкрити інший файл»**.

---

### 4.2. Шкала прогресу (`.seekbar-wrap`) — точна модель шарів

```html
<div class="seekbar-wrap" id="seekbar-wrap">
  <div class="seekbar-visual" aria-hidden="true">
    <div class="seekbar-track-bg"></div>
    <div class="seekbar-buffer" id="seekbar-buffer"></div>
    <div class="seekbar-progress" id="seekbar-progress"></div>
    <div class="seekbar-ab-range" id="seekbar-ab-range" hidden>
      <span class="seekbar-ab-pin seekbar-ab-pin--a"></span>
      <span class="seekbar-ab-pin seekbar-ab-pin--b"></span>
    </div>
    <div class="seekbar-chapters" id="seekbar-chapters"></div>
    <div class="seekbar-bookmarks" id="seekbar-bookmarks"></div>
  </div>
  <input
    id="seekbar-input"
    class="seekbar-input"
    type="range"
    min="0"
    max="100"
    step="0.1"
    value="0"
    aria-label="Шкала відтворення"
    aria-valuetext="00:00 з 00:00"
  >
  <div class="seekbar-tooltip" id="seekbar-tooltip" hidden aria-hidden="true">
    <span class="seekbar-tooltip-time">00:00</span>
    <span class="seekbar-tooltip-chapter"></span>
  </div>
</div>
```

**Точні геометричні правила (усуває похибку `±7px` і перекриття шарів):**
- `.seekbar-wrap`: `position: relative; height: 40px;` (`32px` на `<640px`), `display: flex; align-items: center; touch-action: none;`.
- `.seekbar-visual`: `position: absolute; inset-inline: 7px; top: 50%; transform: translateY(-50%); height: 5px; border-radius: 999px; pointer-events: none;` (при `:hover` або `:focus-within` на `.seekbar-wrap` висота плавно збільшується до `7px`).
- Порядок шарів (`z-index`) всередині `.seekbar-wrap`:
  1. `.seekbar-track-bg` (`z-index: 1`): `inset: 0; background: var(--hud-track-bg); border-radius: inherit; box-shadow: 0 0 0 1px rgb(255 255 255 / 0.14);`
  2. `.seekbar-buffer` (`z-index: 2`): сегменти `video.buffered` у `%` (`background: var(--hud-track-buffered); border-radius: inherit;`).
  3. `.seekbar-progress` (`z-index: 3`): `width: var(--progress-pct, 0%); background: var(--hud-accent-progress); border-radius: inherit;`.
  4. `.seekbar-ab-range` (`z-index: 4`): `left: var(--ab-start); width: var(--ab-width); background: rgb(240 185 77 / 0.72);` + вертикальні мітки `A` і `B` (`width: 2px; height: 14px; background: #F0B94D;`).
  5. `.seekbar-chapters` (`z-index: 5`): білі риски `width: 2px; height: 9px; background: #F7F6F2; transform: translate(-50%, -50%);` на `%` початку кожного розділу (крім `0%`).
     `.seekbar-bookmarks` (`z-index: 5`): бурштинові точки закладок `width: 6px; height: 6px; border-radius: 50%; background: #F0B94D; border: 1px solid #0B0D10; top: calc(100% + 4px); transform: translateX(-50%);`.
  6. `.seekbar-input` (`z-index: 6`): `position: relative; width: 100%; height: 100%; margin: 0; appearance: none; background: transparent; cursor: pointer; touch-action: none;`.
     - **Трек інпута обов’язково прозорий** (окремі правила для `::-webkit-slider-runnable-track` та `::-moz-range-track` — не об’єднувати через кому!).
     - **Бігунок (`thumb`):** `width: 14px; height: 14px; border-radius: 50%; background: #FFFFFF; border: none; box-shadow: 0 0 0 2px rgb(11 13 16 / 0.85), 0 1px 4px rgb(0 0 0 / 0.5);` (на hover/active `16×16px` або легке підсвічування).
  7. `.seekbar-tooltip` (`z-index: 7`): `position: absolute; bottom: calc(100% + 4px);` (на `@media (pointer: coarse)` — `bottom: calc(100% + 28px);` щоб не перекриватися пальцем!), `pointer-events: none; background: rgb(17 19 21 / 0.96); border: 1px solid var(--hud-border); border-radius: 6px; padding: 4px 8px;`. Координата `left` обмежується `clamp(halfWidth, x, wrapWidth - halfWidth)`.
- **Механіка `isScrubbing`:**
  - `pointerdown` → `isScrubbing = true`, показати тултіп, сховати `.big-play-btn`.
  - `input` → оновити `--progress-pct`, `aria-valuetext`, позицію/текст тултіпа та виконати перемотування `video.currentTime`.
  - Під час `isScrubbing === true` подія `timeupdate` НЕ перезаписує `seekbarInput.value` та `--progress-pct`.
  - `pointerup` / `pointercancel` → `isScrubbing = false`, сховати тултіп (якщо курсор не над шкалою).

---

### 4.3. Нижній рядок керування (`.controls-row`)

`display: flex; align-items: center; justify-content: space-between; gap: 4px; min-height: 44px;` (на `<640px`: `min-height: 40px; gap: 2px;`).

| № | ID / Контрол | Група | Ціль (десктоп / моб.) | Видимість | Індикатор стану (не лише колір) |
|---|---|---|---|---|---|
| 1 | `#btn-play` Відтворити / Пауза | Ліва | `40×40` / `40×44` | Завжди | Зміна іконки Play ↔ Pause / Повторити |
| 2 | `#btn-prev` Попереднє відео | Ліва | `40×40` | `≥640px` (на `<640px` у Швидких діях) | `disabled` (`opacity: 0.4`), якщо 1 відео |
| 3 | `#btn-next` Наступне відео | Ліва | `40×40` | `≥640px` (на `<640px` у Швидких діях) | `disabled`, якщо 1 відео |
| 4 | `#btn-mute` Звук (кнопка) | Ліва | `40×40` / `40×44` | Завжди | 3 стани іконки: вимкнено / тихо / голосно |
| 5 | `#volume-range` Гучність `<input type="range">` | Ліва | `80×40` | `≥640px` (на `<640px` у Швидких діях) | Заповнення треку + `aria-valuetext="80%"` |
| 6 | `#time-display` Таймкод | Ліва | `auto × 40` | Завжди (на `<420px` для `≥1 год` ховає `/ total`) | `var(--font-mono)`, `tabular-nums` |
| 7 | `#btn-cc` Субтитри (CC) | Права | `40×40` / `40×44` | Завжди | `aria-pressed="true"` + нижня бурштинова риска `2px`. Якщо доріжок немає — клік відкриває вибір `.vtt`/`.srt`! |
| 8 | `#btn-snapshot` Знімок кадру | Права | `40×40` | `≥640px` (на `<640px` у Швидких діях) | Підтвердження в OSD |
| 9 | `#btn-pip` Картинка в картинці | Права | `40×40` | `≥640px` і лише при підтримці API (на `<640px` у Швидких діях) | `aria-pressed="true"` + нижня риска |
| 10 | `#btn-settings` Налаштування | Права | `40×40` / `40×44` | Завжди | `popovertarget="settings-popover"`, `aria-expanded`, поворот шестерні `30deg` (вимкнено при `reduced-motion`) |
| 11 | `#btn-theater` Режим театру | Права | `40×40` | Лише `≥1100px` | Зміна іконки + `aria-pressed="true"` |
| 12 | `#btn-fullscreen` На весь екран | Права | `40×40` / `40×44` | Завжди | Зміна іконки Розгорнути ↔ Згорнути |

---

### 4.4. Субтитри (`.subtitle-layer` + контракт `TextTrack`)

1. **Керування доріжками (`TextTrack`):**
   - У звичайному та повноекранному режимах для активної доріжки **завжди** встановлюється `track.mode = 'hidden'`, для всіх неактивних — `track.mode = 'disabled'`.
   - Слухач `video.textTracks.addEventListener('change', ...)` перевіряє: якщо плеєр НЕ в PiP і будь-яка доріжка отримала `mode === 'showing'`, примусово переводить її в `'hidden'` (захист від подвійного рендера!).
   - При вході в PiP (`video.addEventListener('enterpictureinpicture', ...)`): активна доріжка перемикається на `track.mode = 'showing'`, `.subtitle-layer` отримує `hidden`.
   - При виході з PiP (`video.addEventListener('leavepictureinpicture', ...)`): активна доріжка повертається в `track.mode = 'hidden'`, `.subtitle-layer` знову відображається і синхронізується.
2. **Рендер і безпека (0 `innerHTML`):**
   - Оновлення `.subtitle-layer` викликається за подією `cuechange` активної доріжки (а також вручну при зміні доріжки, виході з PiP або завантаженні нового відео).
   - Читаються всі активні репліки `Array.from(track.activeCues || [])`.
   - Кожен `cue.text` проходить через чисту функцію санітизації (`sanitizeCueText`): видаляються WebVTT-теги (`<c...>`, `<v ...>`, `<i>`, `<b>`, `<u>`, тайм-теги `<00:01.000>` та будь-які HTML-теги `<[^>]+>`), декодуються базові сутності (`&amp;`, `&lt;`, `&gt;`, `&nbsp;`), текст розбивається за `\r?\n` і рендериться виключно через `document.createTextNode()` + `document.createElement('br')` усередині `<span class="subtitle-cue">`.
3. **Динамічне позиціонування (захист від перекриття HUD):**
   - Базово (HUD видимий): `bottom: var(--subtitle-offset-hud)` (`108px` на `≥640px`, `86px` на `<640px`).
   - При `[data-controls-hidden="true"]`: `bottom: var(--subtitle-offset-idle)` (`24px` на `≥640px`, `14px` на `<640px`).
   - `position: absolute; inset-inline: 5%; display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center; pointer-events: none; z-index: var(--z-subtitles); transition: bottom var(--dur-normal) var(--ease-out);`
4. **Налаштування субтитрів (зберігаються в `localStorage`):**
   - **Розмір шрифту (`data-sub-size="small" | "medium" | "large"`):**
     - `small` (**Малий**): `clamp(13px, 1.4vw, 16px)` (у Fullscreen: `clamp(16px, 1.6vw, 22px)`, на `<480px`: `12px`)
     - `medium` (**Середній**, за замовчуванням): `clamp(15px, 1.9vw, 21px)` (у Fullscreen: `clamp(20px, 2.2vw, 30px)`, на `<480px`: `clamp(12px, 3.6vw, 15px)`)
     - `large` (**Великий**): `clamp(18px, 2.5vw, 27px)` (у Fullscreen: `clamp(24px, 2.9vw, 38px)`, на `<480px`: `clamp(14px, 4.2vw, 17px)`)
   - **Фон субтитрів (`data-sub-bg="0" | "50" | "85"` — 3 затверджені рівні, усі з `text-shadow`):**
     - `0` (**0% — Без фону**): `background: transparent; text-shadow: 0 1px 3px #000, 0 0 8px rgb(0 0 0 / 0.95), 0 0 2px #000;`
     - `50` (**50% — Напівпрозорий**): `background: rgb(11 13 16 / 0.65); text-shadow: 0 1px 2px rgb(0 0 0 / 0.9);` *(контраст 6.13:1 навіть на чистому білому кадрі)*
     - `85` (**85% — Щільний**, за замовчуванням): `background: rgb(11 13 16 / 0.85); text-shadow: 0 1px 2px rgb(0 0 0 / 0.75);` *(контраст 13.01:1)*
   - Стиль `.subtitle-cue`: `color: #FFFFFF; font-weight: 500; line-height: 1.4; padding: 3px 10px; border-radius: 6px; max-width: 82ch; box-decoration-break: clone;` (на `<480px` поза Fullscreen: `-webkit-line-clamp: 2; overflow: hidden;`).

---

### 4.5. Меню налаштувань (`#settings-popover`)

- **Розташування:** всередині `#player-stage` (гарантує роботу у `:fullscreen` Top Layer).
- **Атрибути:** `<div id="settings-popover" class="settings-popover" popover="auto" aria-label="Налаштування плеєра">` (без `role="menu"` та без `aria-haspopup`).
- **Поверхня (завжди темна в обох темах):**
  ```css
  #settings-popover {
    margin: 0;
    padding: 12px;
    width: 316px;
    max-height: min(420px, calc(100dvh - 110px));
    overflow-y: auto;
    background: var(--hud-surface);
    color: var(--hud-text);
    border: 1px solid var(--hud-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-popover);
    position: fixed;
    right: 16px;
    bottom: 76px;
    inset-block-start: auto;
    inset-inline-start: auto;
  }

  @supports (position-area: block-start) {
    #btn-settings {
      anchor-name: --settings-trigger;
    }
    #settings-popover {
      position-anchor: --settings-trigger;
      position-area: block-start span-inline-start;
      position-try-fallbacks: flip-inline, flip-block;
      right: auto;
      bottom: auto;
      margin-bottom: 10px;
    }
    .player-stage:fullscreen #settings-popover {
      position-try-fallbacks: flip-inline;
    }
  }

  @media (max-width: 639px) {
    #settings-popover {
      position: fixed;
      position-anchor: none;
      position-area: none;
      inset: auto 8px 8px 8px;
      width: auto;
      max-height: 74dvh;
      margin: 0;
      border-radius: var(--radius-lg);
    }
  }
  ```
- **Управління фокусом (`toggle`):**
  - При `event.newState === 'open'`: оновити `btnSettings.setAttribute('aria-expanded', 'true')`; якщо відкрито з клавіатури (або `matches(':focus-visible')`), перемістити фокус на перший інтерактивний елемент усередині `#settings-popover`.
  - При `event.newState === 'closed'`: встановити `btnSettings.setAttribute('aria-expanded', 'false')`; якщо фокус опинився на `document.body` або всередині закритого поповера — повернути фокус на `#btn-settings`.
- **Секції меню (усі на радіо-групах `<fieldset>` / чекбоксах / кнопках — ЖОДНОГО `<select>`!):**
  1. **Швидкість відтворення** (`<fieldset>`): 8 радіокнопок-пігулок (`0,25×`, `0,5×`, `0,75×`, `1×`, `1,25×`, `1,5×`, `1,75×`, `2×`) у сітці `4 × 2` (`min-height: 36px`, `var(--font-mono)`).
  2. **Субтитри:**
     - `<fieldset>` **«Доріжка субтитрів»**: радіо-список (`Вимкнено`, `Українська (вбудовані)`, завантажені користувачем файли) + кнопка **«Додати субтитри (.vtt, .srt)»**.
     - `<fieldset>` **«Розмір шрифту»**: 3 радіокнопки — `Малий` | `Середній` | `Великий`.
     - `<fieldset>` **«Фон субтитрів»**: 3 радіокнопки — `0%` | `50%` | `85%`.
  3. **Повтор та A–B цикл:**
     - Чекбокс-перемикач **«Повтор відео»** (мінімальна висота рядка `40px`).
     - Рядок **«Повтор фрагмента (A–B)»**: кнопки `Точка A` (`A · 00:05`), `Точка B` (`B · 00:14`), `Скинути` (`disabled`, якщо точки не задано).
  4. **Тема оформлення (`<fieldset>`):**
     - 3 радіокнопки: `Системна` | `Темна` | `Світла` + динамічний підпис при «Системна» (*«Системна зараз: темна»* або *«світла»*).
  5. **Швидкі дії (лише `@media (max-width: 639px)`):**
     - Кнопки «Попереднє відео» та «Наступне відео» в один ряд (`44px`).
     - Слайдер гучності `<input type="range">` (`min-height: 44px`).
     - Кнопки «Знімок кадру (PNG)» та «Картинка в картинці» (при підтримці API).

---

### 4.6. Бокова панель із повним WAI-ARIA Tabs Pattern

```html
<div class="tabs-bar" role="tablist" aria-label="Плейлист, розділи та закладки">
  <button type="button" class="tab-btn" role="tab" id="tab-playlist" aria-selected="true" aria-controls="panel-playlist" tabindex="0">
    Плейлист <span class="tab-count" id="count-playlist">3</span>
  </button>
  <button type="button" class="tab-btn" role="tab" id="tab-chapters" aria-selected="false" aria-controls="panel-chapters" tabindex="-1">
    Розділи <span class="tab-count" id="count-chapters">3</span>
  </button>
  <button type="button" class="tab-btn" role="tab" id="tab-bookmarks" aria-selected="false" aria-controls="panel-bookmarks" tabindex="-1">
    Закладки <span class="tab-count" id="count-bookmarks">0</span>
  </button>
</div>
```

- **Клавіатурна модель `tablist`:**
  - `ArrowRight` / `ArrowLeft` — циклічно перемикають активну вкладку, переводять фокус, оновлюють `aria-selected`, `tabindex` (`0` / `-1`), атрибут `hidden` на відповідних `tabpanel`, та обов’язково викликають `event.preventDefault(); event.stopPropagation();` (щоб не спрацьовувало перемотування відео `±5 с`).
  - `Home` / `End` — перехід на першу / останню вкладку з `preventDefault()` та `stopPropagation()`.
- **Вкладка «Плейлист»:**
  - Верхня смуга (`min-height: 44px`): нативний чекбокс **«Автоперехід»** (`aria-label="Автоперехід до наступного відео"`).
  - Картка відео: кнопка вибору з постером `80×45px` (`object-fit: cover`), назвою (через `textContent`), тривалістю (`tabular-nums`), міткою джерела (`Демо`, `Локальний файл`, `Посилання`), та окремою кнопкою видалення (`40×40px`, на мобільному `44×44px`) лише для доданих користувачем відео. Активний елемент має `aria-current="true"`, ліву кобальтову риску `3px`, фон `--accent-tint` та іконку відтворення.
  - При видаленні доданого файлу обов’язково викликається `URL.revokeObjectURL()` (після завершення вікна Undo або при очищенні).
- **Вкладка «Розділи»:**
  - Список кнопок (`min-height: 44px`): зліва бейдж часу (`var(--font-mono)`), справа назва розділу. Активний розділ має `aria-current="true"`, фон `--accent-tint` та візуальну стрілку.
- **Вкладка «Закладки» та 1-клік додавання:**
  - У `.video-meta` кнопка **«+ Закладка»** (і гаряча клавіша `D`): миттєво додає закладку на поточну цілу секунду (`Math.floor(video.currentTime)`). Якщо на цю ж секунду вже існує закладка без нотатки — не створює дублікат, а підсвічує наявну й повідомляє `Закладка на {час} уже існує`.
  - У вкладці «Закладки»: зверху форма (поточний час `00:12`, поле `<input type="text" maxlength="120" placeholder="Нотатка до цього моменту (необов’язково)">`, кнопка **«Зберегти»** з `aria-label="Зберегти закладку"`). Нижче — відсортований за часом список закладок із кнопкою переходу та кнопкою видалення (`40×40px` / `44×44px`).
  - Видалення закладки показує Toast на `5000 мс`: *«Закладку на {час} видалено»* + кнопка **«Скасувати»** (відновлює закладку на своє місце).

---

### 4.7. Нативні модальні вікна (`<dialog>`)

- Спільні правила: `<dialog closedby="any" aria-labelledby="...">`, без `role="dialog"`, без `aria-modal`, без ручного focus-trap, `display: flex` лише всередині `dialog[open]`, `dialog:modal { overscroll-behavior: contain; }`, `dialog::backdrop { background: rgb(11 13 16 / 0.66); backdrop-filter: blur(4px); overscroll-behavior: contain; }`.
- Фолбек `closedby="any"` для браузерів без `('closedBy' in HTMLDialogElement.prototype)`: закриття при кліку по backdrop за `getBoundingClientRect()` (перевіряючи, що і `pointerdown`, і `pointerup` відбулися поза прямокутником діалогу).
- **`#url-dialog` («Відкрити відео за посиланням»):**
  - Заголовок **`<h2 id="url-dialog-title">Відкрити відео за посиланням</h2>`** + кнопка `×` (`40×40px`, `aria-label="Закрити вікно"`).
  - Поле URL (`<input type="url" required autofocus placeholder="https://example.com/film.mp4">`, `height: 44px`), поле назви (`maxlength="120"`, `height: 44px`), підказка: *«Потрібне пряме посилання на відеофайл (.mp4, .webm, .ogg), відкрите для відтворення у браузері.»*, блок помилки `role="alert"`.
  - Кнопки: «Скасувати», «Відкрити відео».
- **`#shortcuts-dialog` («Гарячі клавіші»):**
  - Заголовок **`<h2 id="shortcuts-dialog-title">Гарячі клавіші</h2>`** + кнопка `×` (`autofocus`).
  - Прокручуване тіло `.shortcuts-body` має **`tabindex="0"`** та `aria-label="Перелік гарячих клавіш"` для клавіатурної прокрутки стрілками на низьких екранах.
  - Футер: *«Гарячі клавіші працюють на українській та англійській розкладках і автоматично вимикаються під час введення тексту.»* + кнопка **«Зрозуміло»**.

---

### 4.8. Система сповіщень: OSD vs Toast

| Характеристика | OSD (`.stage-osd`) | Toast (`.toast`) |
|---|---|---|
| Призначення | Миттєві дії керування (`±5 с`, `±10 с`, `±1 кадр`, гучність, швидкість, знімок кадру, точки A/B) | Помилки (формат, субтитри, CORS, PiP, Fullscreen) та підтвердження з Undo («Скасувати» при видаленні закладки чи відео) |
| Тривалість | `750 мс` | **`5000 мс`** (таймер призупиняється при `:hover` або `:focus-within`!) |
| Інтерактивність | `pointer-events: none` | Містить кнопку закриття `×` (`36×36px`, `aria-label="Закрити сповіщення"`) та опційну кнопку **«Скасувати»** |
| ARIA | `aria-hidden="true"` (дублюється у `#sr-announcer`) | `role="alert"` для помилок; `role="status"` для підтверджень/Undo |
| Позиція | Всередині `.player-stage` | Унизу праворуч сторінки (`position: fixed; right: 16px; bottom: 16px; z-index: var(--z-toast);`, на `<640px` по центру знизу); у `:fullscreen` — рендериться в `#toast-region-fullscreen` у верхньому правому куті плеєра |

---

### 4.9. Контракт гарячих клавіш (`event.code` — EN + UA ЙЦУКЕН)

**Правила блокування (обов’язкова перевірка на початку обробника `keydown`):**
1. Ігнорувати, якщо `event.ctrlKey || event.metaKey || event.altKey`.
2. Ігнорувати, якщо `event.target.closest('input, textarea, select, [contenteditable="true"]')`.
3. Ігнорувати, якщо відкритий будь-який `dialog[open]` (окрім `?` для закриття `#shortcuts-dialog` та нативного `Escape`).
4. Ігнорувати, якщо відкритий `#settings-popover:popover-open` (нативний `Escape` закриває поповер).
5. Для `Space` / `Enter`: якщо фокус перебуває на `<button>`, `<a>`, `[role="tab"]` — не перехоплювати, дозволити нативну активацію елемента.

| Дія | Фізичний код (`event.code`) | Модифікатор | Відображення у довідці |
|---|---|---|---|
| Відтворити / пауза | `Space` або `KeyK` | без `Shift` | `Пробіл` / `K` |
| Назад / вперед на 5 с | `ArrowLeft` / `ArrowRight` | без `Shift` | `←` / `→` |
| Назад / вперед на 10 с | `KeyJ` / `KeyL` | без `Shift` | `J` / `L` |
| Попередній / наступний кадр (на паузі) | `Comma` / `Period` | без `Shift` | `,` / `.` |
| Перейти до 0%–90% відео | `Digit0` – `Digit9` | без `Shift` | `0` – `9` |
| Гучність +5% / −5% | `ArrowUp` / `ArrowDown` | без `Shift` | `↑` / `↓` |
| Вимкнути / увімкнути звук | `KeyM` | без `Shift` | `M` |
| Повільніше / швидше | `Comma` / `Period` | `Shift` | `Shift + ,` / `Shift + .` |
| Увімкнути / вимкнути субтитри | `KeyC` | без `Shift` | `C` |
| Повноекранний режим | `KeyF` | без `Shift` | `F` |
| Режим театру | `KeyT` | без `Shift` | `T` |
| Картинка в картинці | `KeyP` | без `Shift` | `P` |
| Попереднє / наступне відео | `KeyP` / `KeyN` | `Shift` | `Shift + P` / `Shift + N` |
| Встановити точку A / B циклу | `BracketLeft` / `BracketRight` або `KeyA` / `KeyB` | без `Shift` | `[` / `]` або `A` / `B` |
| Скинути повтор фрагмента (A–B) | `Backslash` або `Shift + KeyA` | — / `Shift` | `\` або `Shift + A` |
| Швидка закладка на поточний час | `KeyD` | без `Shift` | `D` |
| Зробити знімок кадру (PNG) | `KeyS` | без `Shift` | `S` |
| Відкрити / закрити довідку клавіш | `event.key === '?'` або `Shift + Slash` або `Shift + Digit7` | `Shift` | `?` |

---

## 5. Затверджений фінальний український глосарій інтерфейсу

### 5.1. Затверджені канонічні терміни (єдині для всього UI)

| Не використовувати | Затверджений термін у «Видиві» |
|---|---|
| За URL / URL | **За посиланням** (мітка в плейлисті: **Посилання**) |
| Завантажити субтитри / Завантажити `.vtt` | **Додати субтитри (.vtt, .srt)** |
| Локальний | **Локальний файл** |
| A–B повтор фрагмента | **Повтор фрагмента (A–B)** |
| Вийти з «Картинки в картинці» | **Закрити «Картинку в картинці»** |
| Скріншот / М’ют / Луп / Сікбар | **Знімок кадру** / **Вимкнути звук** / **Повтор відео** / **Шкала відтворення** |
| Зсув на один кадр уперед | **Наступний кадр** / **Попередній кадр** |
| CORS (у підказці форми) | **відкрите для відтворення у браузері** |

### 5.2. Кнопки шапки, плеєра та підказки (`aria-label` / `title`)

| Елемент | Видимий текст / `aria-label` | Підказка (`title`) |
|---|---|---|
| Skip-link | `Перейти до відеоплеєра` | — |
| Відкрити локальне відео | `Відкрити файл` | `Відкрити локальний відеофайл із пристрою` |
| Відкрити за посиланням | `За посиланням` | `Відкрити відео за прямим посиланням` |
| Додати субтитри (шапка) | `Субтитри` (`aria-label="Додати субтитри (.vtt, .srt)"`) | `Додати субтитри (.vtt, .srt)` |
| Гарячі клавіші | `Гарячі клавіші` | `Гарячі клавіші (?)` |
| Відтворити / Пауза / Повторити | `Відтворити` / `Пауза` / `Переглянути знову` | `Відтворити (Пробіл)` / `Пауза (Пробіл)` / `Переглянути знову` |
| Попереднє / Наступне відео | `Попереднє відео` / `Наступне відео` | `Попереднє відео (Shift+P)` / `Наступне відео (Shift+N)` |
| Звук | `Вимкнути звук` / `Увімкнути звук` | `Вимкнути звук (M)` / `Увімкнути звук (M)` |
| Слайдер гучності | `Гучність` (`aria-valuetext="{N}%"`) | `Рівень гучності` |
| Шкала відтворення | `Шкала відтворення` (`aria-valuetext="{пот} з {заг}"`) | — |
| Субтитри (коли є доріжки) | `Увімкнути субтитри` / `Вимкнути субтитри` | `Субтитри (C)` |
| Субтитри (коли доріжок немає) | `Додати субтитри (.vtt, .srt)` | `Додати субтитри (.vtt, .srt)` |
| Знімок кадру | `Знімок кадру` | `Зберегти знімок кадру у PNG (S)` |
| Картинка в картинці | `Картинка в картинці` / `Закрити «Картинку в картинці»` | `Картинка в картинці (P)` |
| Налаштування | `Налаштування плеєра` | `Налаштування` |
| Режим театру | `Увімкнути режим театру` / `Вимкнути режим театру` | `Режим театру (T)` |
| Повний екран | `На весь екран` / `Вийти з повного екрана` | `На весь екран (F)` |
| Швидка закладка (`.video-meta`) | `+ Закладка` (`aria-label="Додати закладку на поточний час"`) | `Додати закладку на поточний час (D)` |
| Автоперехід (картка) | `Наступне відео через {N} с` · `Дивитися зараз` · `Скасувати` | — |

### 5.3. Бокова панель, меню налаштувань та порожні стани

| Розділ | Елемент | Затверджений текст українською |
|---|---|---|
| Вкладки | Назви | `Плейлист` · `Розділи` · `Закладки` |
| Плейлист | Перемикач | `Автоперехід` (`aria-label="Автоперехід до наступного відео"`) |
| Плейлист | Мітки джерела | `Демо` · `Локальний файл` · `Посилання` |
| Плейлист | Видалення | `aria-label="Видалити «{назва}» із плейлиста"` |
| Плейлист | Порожній стан | **Плейлист порожній** — *Перетягніть відеофайл сюди або натисніть «Відкрити файл».* |
| Розділи | Порожній стан | **Для цього відео розділів немає** — *Створюйте власні позначки часу у вкладці «Закладки».* |
| Закладки | Форма | Поле: `Нотатка до цього моменту (необов’язково)` · Кнопка: `Зберегти` (`aria-label="Зберегти закладку"`) |
| Закладки | Видалення | `aria-label="Видалити закладку на {час}"` |
| Закладки | Порожній стан | **Закладок ще немає** — *Збережіть важливий момент відео, щоб швидко повернутися до нього.* |
| Налаштування | Секції | `Швидкість відтворення` · `Субтитри` (`Доріжка субтитрів`, `Розмір шрифту`: `Малий` / `Середній` / `Великий`, `Фон субтитрів`: `0%` / `50%` / `85%`) · `Повтор та A–B цикл` (`Повтор відео`, `Повтор фрагмента (A–B)`: `Точка A`, `Точка B`, `Скинути`) · `Тема оформлення` (`Системна`, `Темна`, `Світла`) · `Швидкі дії` |

### 5.4. Повідомлення про помилки (Toast `5000 мс` / `.stage-error` / форма URL)

| Сценарій | Затверджений текст українською |
|---|---|
| Порожнє або некоректне посилання | `Введіть коректне посилання, що починається з http:// або https://.` |
| Небезпечний протокол (`javascript:`, `data:` тощо) | `Цей тип посилань не підтримується з міркувань безпеки. Використовуйте http:// або https://.` |
| Помилка завантаження відео (мережа / 404 / CORS) | `Не вдалося завантажити відео. Перевірте посилання, з’єднання з інтернетом або дозволи сервера.` |
| Непідтримуваний відеоформат / кодек | `Ваш браузер не підтримує формат або кодек цього відеофайлу. Спробуйте MP4 (H.264) або WebM.` |
| Непідтримуваний тип файлу при Drag & Drop | `Файл «{ім’я}» не розпізнано. Перетягніть відео (.mp4, .webm, .ogg, .mov, .mkv) або субтитри (.vtt, .srt).` |
| Помилка розбору субтитрів `.vtt` / `.srt` | `Не вдалося прочитати файл субтитрів «{ім’я}». Переконайтеся, що файл у кодуванні UTF-8 має коректний формат SRT або WebVTT.` |
| Помилка знімка кадру (`SecurityError`) | `Не вдалося зберегти знімок кадру: зовнішній сервер забороняє експорт зображення з цього відео.` |
| Помилка «Картинка в картинці» | `Режим «Картинка в картинці» недоступний у цьому браузері або заблокований налаштуваннями.` |
| Помилка повного екрана | `Не вдалося перейти в повноекранний режим.` |

### 5.5. Сповіщення OSD, Toast та живі оголошення (`aria-live="polite"`)

| Подія | Візуально (OSD `750 мс` або Toast `5000 мс`) | `aria-live="polite"` (`#sr-announcer`) |
|---|---|---|
| Перемотування | OSD: `−5 с` / `+5 с` / `−10 с` / `+10 с` | `Перемотано на {±N} секунд, поточний час {час}` |
| Покадрове зміщення | OSD: `−1 кадр` / `+1 кадр` | `Попередній кадр` / `Наступний кадр` |
| Зміна гучності | OSD: `Гучність {N}%` / `Звук вимкнено` | `Гучність {N} відсотків` / `Звук вимкнено` |
| Зміна швидкості | OSD: `Швидкість {N}×` (з комою, напр. `1,5×`) | `Швидкість {N}×` |
| Субтитри увімк./вимк. | OSD: `Субтитри увімкнено` / `Субтитри вимкнено` | `Субтитри увімкнено: {назва}` / `Субтитри вимкнено` |
| Додано субтитри | Toast (`status`): `Субтитри «{ім’я}» додано` | `Файл субтитрів «{ім’я}» додано та увімкнено` |
| Точки A–B / скидання | OSD: `Точка A: {час}` / `A–B: {A} – {B}` / `Повтор A–B скинуто` | `Встановлено точку A на {час}` / `Увімкнено повтор фрагмента з {A} до {B}` / `Повтор фрагмента A–B скинуто` |
| Знімок кадру | OSD: `Знімок кадру збережено` | `Знімок поточного кадру збережено у форматі PNG` |
| Додано / дублікат закладки | Toast (`status`): `Закладку на {час} збережено` / `Закладка на {час} уже існує` | `Закладку на {час} збережено` |
| Видалено закладку (Undo) | Toast (`status`, `5000 мс`): `Закладку на {час} видалено` + кнопка **`Скасувати`** | `Закладку на {час} видалено` |
| Видалено відео (Undo) | Toast (`status`, `5000 мс`): `Відео «{назва}» видалено з плейлиста` + кнопка **`Скасувати`** | `Відео «{назва}» видалено з плейлиста` |
| Автоперехід | Картка: `Наступне відео через 5 с` | `Наступне відео «{назва}» почнеться через 5 секунд` |
| Повтор відео | OSD: `Повтор увімкнено` / `Повтор вимкнено` | `Повтор поточного відео увімкнено` / `вимкнено` |
| Зміна теми | — | `Увімкнено темну тему` / `Увімкнено світлу тему` / `Тема відповідає системним налаштуванням` |
