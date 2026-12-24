# Видиво — Український відеоплеєр

**Видиво** — сучасний, швидкий і доступний відеоплеєр із повністю українським інтерфейсом для **iPhone (зокрема iPhone 11)**, **iPad**, **Android**, **Windows**, **Linux** та веб-браузерів (PWA).

---

## Можливості

- **Працює «з коробки»:** 3 вбудовані українські HD-відео 720p (*«Карпати на світанку»*, *«Вечірній Київ: вогні Дніпра»*, *«Степові обрії України»*) зі звуком, розділами та синхронізованими субтитрами WebVTT.
- **Власні файли та посилання:** відкриття локальних відеофайлів (`.mp4`, `.webm`, `.mov`, `.mkv`, `.ogg`) кнопкою або Drag & Drop, імпорт субтитрів `.vtt` та `.srt` (миттєва конвертація у браузері з підтримкою кирилиці UTF-8), а також завантаження за прямим `http(s)://` URL.
- **Професійне керування:** плавна шкала прогресу (`step="any"`) із буфером і маркерами розділів, точний A–B повтор фрагмента (`requestAnimationFrame`), швидкість `0,25×–2×`, покадрове зміщення (`,` / `.`), закладки таймкодів із нотатками й Undo, знімок кадру PNG, режим театру, повний екран і «Картинка в картинці» (PiP).
- **Гарячі клавіші українською та англійською розкладками** (фізичний `event.code` для ЙЦУКЕН і QWERTY).
- **Доступність WCAG 2.1 AA:** темна, світла й системна теми, контраст субтитрів до `19.34:1`, налаштування розміру й фону субтитрів, повна навігація з клавіатури.

---

## Встановлення на всіх платформах

### iPhone (особливо iPhone 11) та iPad

**Спосіб 1 — Миттєве встановлення через Safari (PWA, без Mac і App Store):**
1. Відкрийте **«Видиво»** на GitHub Pages у Safari на вашому **iPhone 11** чи **iPad**:
   `https://joncarterisaman-source.github.io/vydyvo-video-player/`
2. Натисніть кнопку **«Поділитися»** (квадрат зі стрілкою вгору) → **«На екран «Додому»»** → **«Додати»**.
3. Додаток з’явиться з власною іконкою, працюватиме повноекранно з урахуванням вирізу (notch) та Home Indicator **iPhone 11**, підтримкою `playsinline`, iOS Fullscreen із субтитрами, Picture-in-Picture, AirPlay та офлайн-кешем.

**Спосіб 2 — Нативний iOS / iPadOS додаток (`platforms/ios/`, iOS 15.0+):**
- Автоматична збірка `vydyvo-ios-ipad-unsigned.ipa` доступна у [GitHub Releases](../../releases) (збирається на `macos-15` у GitHub Actions) — її можна встановити на **iPhone 11** та **iPad** через AltStore / SideStore / Sideloadly або підписати власним безкоштовним Apple ID у Xcode:
  ```bash
  node scripts/sync-web-assets.mjs platforms/ios/Vydyvo/www --no-webm
  cd platforms/ios && xcodegen generate && open Vydyvo.xcodeproj
  ```

### Android

- Завантажте готовий файл **`vydyvo-android.apk`** зі сторінки [GitHub Releases](../../releases) та встановіть на смартфон чи планшет (Android 7.0+ / API 24–35).
- Підтримує офлайн-відтворення через вбудований локальний HTTP 206 сервер, системний вибір локальних відео й субтитрів, нативний повноекранний режим та «Картинка в картинці» (PiP).
- Збірка з вихідного коду:
  ```bash
  cd platforms/android && ./gradlew assembleDebug
  ```

### Windows (10 / 11)

- **Портативний виконуваний файл (без встановлення):** завантажте **`vydyvo-windows-amd64.exe`** (або `vydyvo-windows-arm64.exe` для ARM) зі сторінки [GitHub Releases](../../releases) і запустіть подвійним кліком — відкривається одразу у власному вікні додатку без консолі.
- **Повноцінний Electron інсталятор (`.exe` NSIS / Portable):** доступний у [GitHub Releases](../../releases) або збирається з `platforms/desktop-electron/`:
  ```bash
  cd platforms/desktop-electron && npm install && npm run build:win
  ```

### Linux

- **Автономний бінарник (без залежностей):** завантажте **`vydyvo-linux-amd64`** (або `vydyvo-linux-arm64`) із [GitHub Releases](../../releases):
  ```bash
  chmod +x vydyvo-linux-amd64
  ./vydyvo-linux-amd64
  ```
  Для додавання ярлика в меню додатків Linux запустіть `platforms/desktop-go/install-linux.sh`.
- **Electron `.AppImage` / `.deb`:** доступні у [GitHub Releases](../../releases) або збираються локально:
  ```bash
  cd platforms/desktop-electron && npm install && npm run build:linux
  ```

---

## Локальний запуск і тестування

```bash
# Запустити локальний сервер із підтримкою HTTP 206 Partial Content
node server.mjs

# Перевірка синтаксису, модульних тестів (10/10) та E2E у Chrome (25/25)
npm run check
npm test
npm run test:e2e
```

## Структура проєкту

```text
├── index.html, manifest.webmanifest, sw.js   # Веб-ядро та офлайн PWA (iPhone 11 / iPad / Web)
├── src/                                      # Модульна логіка плеєра, стану, субтитрів і UI
├── styles/                                   # Дизайн-система, теми, адаптивність і safe-area
├── media/                                    # 3 вбудовані українські HD-відео (MP4 + WebM + VTT)
├── icons/                                    # Іконки для iOS, Android, Windows (.ico), Linux і PWA
├── platforms/
│   ├── android/                              # Нативний Kotlin Android-додаток (.apk)
│   ├── desktop-go/                           # Автономний Go-лаунчер для Linux і Windows
│   ├── desktop-electron/                     # Electron-додаток (.AppImage, .deb, NSIS .exe)
│   └── ios/                                  # Нативний SwiftUI проєкт для iPhone 11 та iPad
├── tests/                                    # Модульні (unit.test.mjs) і наскрізні (e2e-proof.mjs) тести
└── docs/                                     # ТЗ, затверджений дизайн, код-рев’ю, відгуки і акт QA
```
