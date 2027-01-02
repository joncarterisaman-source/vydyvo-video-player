const TRANSLATIONS = {
  uk: {
    pageTitle: 'Видиво — Український кросплатформенний відеоплеєр',
    skip: 'Перейти до основного вмісту',
    brandName: 'Видиво',
    navPlatforms: 'Платформи',
    navFeatures: 'Можливості',
    navIos: 'iPhone 11 та iPad',
    navGallery: 'Скріншоти',
    navPress: 'Преса і GitHub',
    themeToggle: 'Тема',
    openPlayer: 'Відкрити плеєр',
    heroEyebrow: 'Відкритий код · Без реклами · 100% українською',
    heroTitle: 'Український відеоплеєр для кожного вашого екрана',
    heroLead: '«Видиво» працює однаково чисто на iPhone 11, iPad, Android, Windows і Linux. Підтримує локальні відео, субтитри WebVTT та SRT із кирилицею, розділи, точний A–B цикл, закладки таймкодів і повну клавіатурну доступність WCAG 2.1 AA.',
    heroLaunch: 'Відкрити веб-плеєр онлайн',
    heroDownloadCenter: 'Завантажити Видиво',
    heroDownloadHint: 'Android (.apk) · Windows (.exe) · Linux (.AppImage / .deb) · iPhone 11 та iPad (PWA / SwiftUI)',
    heroAllPlatforms: 'Усі платформи',
    statPlatformsLabel: 'Платформи',
    statPrivacyLabel: 'Приватність',
    statPrivacyVal: '0 трекерів, локальна обробка',
    statLicenseLabel: 'Ліцензія',
    heroCaption: 'Реальний кадр роботи плеєра «Видиво» у Google Chrome із вбудованим HD-відео та українськими субтитрами WebVTT.',
    platformsTitle: 'Завантажити або встановити на вашу платформу',
    platformsSub: 'Оберіть пристрій: усі десктопні й Android-збірки публікуються автоматично у GitHub Releases, а для iPhone 11 та iPad доступне миттєве встановлення PWA через Safari і нативний SwiftUI-проєкт.',
    cardIphoneTitle: 'iPhone (особливо iPhone 11)',
    cardIphoneDesc: 'Повна адаптація під екран Liquid Retina 414×896, виріз notch і Home Indicator у портретній та альбомній орієнтаціях, inline-відтворення, AirPlay, iOS Fullscreen із субтитрами та офлайн-кеш.',
    cardIphoneCta: 'Відкрити PWA у Safari',
    cardGuide: 'Інструкція',
    cardIpadTitle: 'iPad',
    cardIpadDesc: 'Зручний макет для портретного й альбомного перегляду, адаптація під Split View, підтримка гарячих клавіш клавіатури, великі цілі дотику ≥ 44px та «Картинка в картинці».',
    cardIpadCta: 'Встановити на iPad',
    cardSource: 'SwiftUI-код',
    cardAndroidDesc: 'Нативний Kotlin-додаток із вбудованим локальним сервером HTTP 206, системним вибором відео й субтитрів із пам’яті смартфона, повноекранним поворотом, жестом «Назад» і PiP.',
    cardDownloadApk: 'Завантажити .APK',
    cardWinDesc: 'Український інсталятор NSIS, портативна версія Electron і надлегкий автономний GUI-файл Go (~14 МБ) без встановлення та консольного вікна. Підтримка асоціацій відеофайлів.',
    cardDownloadWin: 'Завантажити .EXE',
    cardLinuxDesc: 'Готові пакети AppImage та .deb для Ubuntu/Debian, статичний бінарник Go для будь-якого дистрибутива, скрипт ярлика .desktop, запуск з CLI та WebM/MP4 сумісність.',
    cardDownloadLinux: 'Завантажити Linux',
    cardWebTitle: 'Веб-браузер (PWA)',
    cardWebDesc: 'Працює миттєво без встановлення. Ваші локальні файли та субтитри .srt/.vtt обробляються виключно у пам’яті пристрою і ніколи не завантажуються на сторонні сервери.',
    featuresTitle: 'Створено для щоденного комфорту без компромісів',
    featuresSub: 'Кожна деталь пройшла аудит дизайну, код-рев’ю, кросплатформенну перевірку та тестування реальними сценаріями користувачів.',
    feat1Title: 'Українські субтитри WebVTT та SRT',
    feat1Desc: 'Миттєва локальна конвертація .srt у WebVTT із чистою кирилицею UTF-8, 3 розміри шрифту, 3 рівні фону (контраст до 19.34:1) і захист від перекриття панеллю керування.',
    feat2Title: 'Точне керування й українська розкладка',
    feat2Desc: 'Усі гарячі клавіші працюють за фізичним кодом клавіш як на англійській (QWERTY), так і на українській (ЙЦУКЕН) розкладці: перемотування, покадровий крок, швидкість 0,25×–2×.',
    feat3Title: 'A–B повтор, розділи та закладки',
    feat3Desc: 'Ідеально для навчання, монтажу й вивчення мов: точний A–B цикл через requestAnimationFrame, навігація за розділами та закладки таймкодів із нотатками й кнопкою скасування видалення.',
    feat4Title: 'Мобільні жести та Media Session',
    feat4Desc: 'Подвійний тап ліворуч/праворуч для швидкого перемотування, автоматичне збереження позиції перегляду, керування з екрана блокування та навушників AirPods/Bluetooth.',
    feat5Title: 'Світла, темна та системна теми',
    feat5Desc: 'Благородна палітра «Теплий антрацит / Теплий алебастр» із контрастністю WCAG 2.1 AA, без мерехтіння при завантаженні (anti-FOUC) і з автоматичною синхронізацією статус-бара.',
    feat6Title: 'Прозорий відкритий код і тести',
    feat6Desc: 'Нуль зовнішніх трекерів, нуль небезпечного innerHTML, повне покриття модульними та наскрізними E2E-тестами у справжньому браузері Chromium перед кожним релізом.',
    iosEyebrow: 'Оптимізація під Apple iOS / iPadOS',
    iosTitle: 'Як встановити «Видиво» на iPhone 11 та iPad за 15 секунд',
    iosStep1: 'Відкрийте веб-плеєр «Видиво» у браузері Safari на вашому iPhone 11 або iPad.',
    iosStep2: 'Натисніть кнопку «Поділитися» (квадрат зі стрілкою вгору внизу екрана на iPhone або вгорі на iPad).',
    iosStep3: 'Оберіть пункт «На екран «Додому»» і натисніть «Додати» — іконка «Видиво» з’явиться поруч з іншими додатками.',
    iosStep4: 'Відкривайте власні відеофайли з додатку «Файли» або дивіться вбудовану відеотеку офлайн із підтримкою вирізу notch, субтитрів та AirPlay.',
    iosLaunchBtn: 'Відкрити у Safari зараз',
    iosXcodeBtn: 'Нативний SwiftUI проєкт (Xcode)',
    galleryTitle: 'Інтерфейс у деталях',
    gallerySub: 'Реальні знімки інтерфейсу у світлій і темній темах, меню налаштувань і довідці гарячих клавіш.',
    gal1: 'Світла тема «Теплий алебастр» і темне меню налаштувань поверх відео',
    gal2: 'Довідка гарячих клавіш із підтримкою української та англійської розкладок',
    pressTitle: 'Відкритий код, прескіт і поширення',
    pressDesc: '«Видиво» є відкритим проєктом. Журналісти, блогери, викладачі та розробники можуть вільно тестувати плеєр, ділитися посиланням, використовувати пресматеріали та долучатися до розвитку на GitHub.',
    pressReleases: 'Усі релізи',
    pressShortsBtn: 'YouTube Shorts (.mp4)',
    pressTrailerBtn: 'Трейлер 1080p (.mp4)',
    pressThumbBtn: 'Обкладинка YouTube',
    pressYtKitBtn: 'YouTube-кіт (SEO і сценарії)',
    pressKitBtn: 'Прескіт (UA / EN)',
    pressWikiBtn: 'Матеріали для Вікіпедії',
    footerCopy: 'Видиво — вільний український кросплатформенний відеоплеєр. Ліцензія MIT.',
  },
  en: {
    pageTitle: 'Vydyvo — Ukrainian Cross-Platform Open-Source Video Player',
    skip: 'Skip to main content',
    brandName: 'Vydyvo',
    navPlatforms: 'Platforms',
    navFeatures: 'Features',
    navIos: 'iPhone 11 & iPad',
    navGallery: 'Screenshots',
    navPress: 'Press & GitHub',
    themeToggle: 'Theme',
    openPlayer: 'Open Player',
    heroEyebrow: 'Open Source · Ad-Free · Ukrainian-First',
    heroTitle: 'A Ukrainian video player built for every screen you own',
    heroLead: 'Vydyvo runs smoothly on iPhone 11, iPad, Android, Windows, and Linux. Enjoy local video playback, UTF-8 Cyrillic WebVTT and SRT subtitles, chapters, frame-accurate A–B looping, timestamp bookmarks, and WCAG 2.1 AA accessibility.',
    heroLaunch: 'Open Web Player Online',
    heroDownloadCenter: 'Download Vydyvo',
    heroDownloadHint: 'Android (.apk) · Windows (.exe) · Linux (.AppImage / .deb) · iPhone 11 & iPad (PWA / SwiftUI)',
    heroAllPlatforms: 'All Platforms',
    statPlatformsLabel: 'Platforms',
    statPrivacyLabel: 'Privacy',
    statPrivacyVal: '0 trackers, local processing',
    statLicenseLabel: 'License',
    heroCaption: 'Actual live capture of Vydyvo in Google Chrome playing bundled HD video with Ukrainian WebVTT subtitles.',
    platformsTitle: 'Download or install on your platform',
    platformsSub: 'Pick your device: desktop and Android binaries are published automatically via GitHub Releases, while iPhone 11 and iPad support instant Safari PWA installation plus a native SwiftUI project.',
    cardIphoneTitle: 'iPhone (optimized for iPhone 11)',
    cardIphoneDesc: 'Tailored for the 414×896 Liquid Retina display, notch and Home Indicator safe areas in portrait and landscape, inline playback, AirPlay, iOS fullscreen captions, and offline caching.',
    cardIphoneCta: 'Open PWA in Safari',
    cardGuide: 'Install Guide',
    cardIpadTitle: 'iPad',
    cardIpadDesc: 'Adaptive portrait, landscape, and Split View layouts, Magic Keyboard shortcuts, ≥ 44px touch targets, and native Picture-in-Picture support.',
    cardIpadCta: 'Install on iPad',
    cardSource: 'SwiftUI Source',
    cardAndroidDesc: 'Native Kotlin app with an embedded HTTP 206 local media server, system picker for local videos and subtitles, fullscreen orientation handling, Back gesture, and PiP.',
    cardDownloadApk: 'Download .APK',
    cardWinDesc: 'Ukrainian NSIS installer, Electron portable build, and lightweight standalone Go GUI executable (~14 MB) with zero console flash and file associations.',
    cardDownloadWin: 'Download .EXE',
    cardLinuxDesc: 'Ready-to-run AppImage and .deb packages for Ubuntu/Debian, standalone static Go binary for any distro, .desktop launcher script, CLI file launch, and MP4/WebM support.',
    cardDownloadLinux: 'Download for Linux',
    cardWebTitle: 'Web Browser (PWA)',
    cardWebDesc: 'Works instantly with no installation. Local videos and .srt/.vtt subtitle files stay strictly on your device and are never uploaded to third-party servers.',
    featuresTitle: 'Engineered for everyday comfort without compromises',
    featuresSub: 'Every detail has passed design review, code audit, cross-platform verification, and multi-device user testing.',
    feat1Title: 'WebVTT & SRT Cyrillic Subtitles',
    feat1Desc: 'Instant in-browser .srt to WebVTT conversion with clean UTF-8 Cyrillic support, 3 font sizes, 3 background opacity modes (up to 19.34:1 contrast), and automatic HUD clearance.',
    feat2Title: 'Precision Controls & Dual Keyboard Layout',
    feat2Desc: 'Every shortcut uses physical key codes so playback, frame stepping, and 0.25×–2× speed controls work seamlessly on both Ukrainian (ЙЦУКЕН) and English (QWERTY) layouts.',
    feat3Title: 'A–B Loop, Chapters & Bookmarks',
    feat3Desc: 'Built for study, editing, and language learning: requestAnimationFrame A–B looping, clickable chapters, and persistent timestamp bookmarks with notes and Undo.',
    feat4Title: 'Touch Gestures & Media Session',
    feat4Desc: 'Double-tap left/right seeking on touchscreens, automatic playback position resume, and native Lock Screen, AirPods, Windows, and Linux MPRIS media controls.',
    feat5Title: 'Light, Dark & System Themes',
    feat5Desc: 'Refined Warm Anthracite and Warm Alabaster palettes meeting WCAG 2.1 AA contrast, anti-FOUC initialization, and synchronized mobile status bar colors.',
    feat6Title: 'Transparent Open Source & Automated Tests',
    feat6Desc: 'Zero trackers, zero unsafe innerHTML, backed by unit tests and real headless Chromium E2E tests on every release.',
    iosEyebrow: 'Tailored for Apple iOS & iPadOS',
    iosTitle: 'Install Vydyvo on iPhone 11 & iPad in 15 seconds',
    iosStep1: 'Open the Vydyvo web player in Safari on your iPhone 11 or iPad.',
    iosStep2: 'Tap the Share button (square with upward arrow at the bottom on iPhone or top on iPad).',
    iosStep3: 'Choose "Add to Home Screen" and tap "Add" — Vydyvo appears alongside your native apps.',
    iosStep4: 'Open local videos from the iOS Files app or play the built-in library offline with full notch safe-area, subtitles, and AirPlay support.',
    iosLaunchBtn: 'Open in Safari Now',
    iosXcodeBtn: 'Native SwiftUI Project (Xcode)',
    galleryTitle: 'Interface in Detail',
    gallerySub: 'Actual screenshots of light and dark themes, settings popover, and keyboard shortcuts dialog.',
    gal1: 'Warm Alabaster light theme with dark cinema settings popover',
    gal2: 'Keyboard shortcuts modal supporting Ukrainian and English layouts',
    pressTitle: 'Open Source, Press Kit & Outreach',
    pressDesc: 'Vydyvo is open source. Journalists, educators, reviewers, and developers are welcome to test the player, share it, use the press kit, and contribute on GitHub.',
    pressReleases: 'All Releases',
    pressShortsBtn: 'YouTube Shorts (.mp4)',
    pressTrailerBtn: '1080p Trailer (.mp4)',
    pressThumbBtn: 'YouTube Thumbnail',
    pressYtKitBtn: 'YouTube Kit (UA SEO & Scripts)',
    pressKitBtn: 'Press Kit (UA / EN)',
    pressWikiBtn: 'Wikipedia Drafts',
    footerCopy: 'Vydyvo — free Ukrainian cross-platform video player. MIT License.',
  },
};

const RELEASES_URL = 'https://github.com/joncarterisaman-source/vydyvo-video-player/releases/latest';
let currentLang = 'uk';

function detectPlatform() {
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const isIpad = /iPad/i.test(ua) || (platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIpad) return 'ipad';
  if (/iPhone|iPod/i.test(ua)) return 'iphone';
  if (/Android/i.test(ua)) return 'android';
  if (/Win/i.test(ua) || /Win/i.test(platform)) return 'windows';
  if (/Linux/i.test(ua) || /Linux/i.test(platform)) return 'linux';
  return 'generic';
}

function updateHeroDownloadButton() {
  const btn = document.getElementById('btn-hero-download');
  if (!btn) return;
  const os = detectPlatform();
  const labels = {
    uk: {
      android: { text: 'Завантажити для Android (.apk)', href: RELEASES_URL },
      windows: { text: 'Завантажити для Windows (.exe)', href: RELEASES_URL },
      linux: { text: 'Завантажити для Linux (.AppImage / .deb)', href: RELEASES_URL },
      iphone: { text: 'Встановити на iPhone (Safari PWA)', href: '#iphone11' },
      ipad: { text: 'Встановити на iPad (Safari PWA)', href: '#iphone11' },
      generic: { text: 'Завантажити Видиво', href: RELEASES_URL },
    },
    en: {
      android: { text: 'Download for Android (.apk)', href: RELEASES_URL },
      windows: { text: 'Download for Windows (.exe)', href: RELEASES_URL },
      linux: { text: 'Download for Linux (.AppImage / .deb)', href: RELEASES_URL },
      iphone: { text: 'Install on iPhone (Safari PWA)', href: '#iphone11' },
      ipad: { text: 'Install on iPad (Safari PWA)', href: '#iphone11' },
      generic: { text: 'Download Vydyvo', href: RELEASES_URL },
    },
  };
  const choice = labels[currentLang][os] || labels[currentLang].generic;
  btn.textContent = choice.text;
  btn.setAttribute('href', choice.href);
  if (choice.href.startsWith('http')) {
    btn.setAttribute('target', '_blank');
    btn.setAttribute('rel', 'noopener');
  } else {
    btn.removeAttribute('target');
    btn.removeAttribute('rel');
  }
}

function applyLang(lang) {
  currentLang = lang === 'en' ? 'en' : 'uk';
  const dict = TRANSLATIONS[currentLang];
  document.documentElement.lang = currentLang;
  document.title = dict.pageTitle;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key && Object.hasOwn(dict, key)) {
      el.textContent = dict[key];
    }
  });
  updateHeroDownloadButton();
  const langBtn = document.getElementById('btn-lang');
  if (langBtn) {
    langBtn.textContent = currentLang === 'uk' ? 'EN' : 'UA';
    langBtn.setAttribute('aria-label', currentLang === 'uk' ? 'Switch to English' : 'Перемкнути на українську');
  }
  try {
    localStorage.setItem('vydyvo-site-lang', currentLang);
  } catch {}
}

function toggleTheme() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const renderedDark = meta.content === 'dark' || (meta.content === 'light dark' && prefersDark);
  const next = renderedDark ? 'light' : 'dark';
  const systemScheme = prefersDark ? 'dark' : 'light';
  try {
    if (next === systemScheme) {
      localStorage.removeItem('color-scheme');
      meta.content = 'light dark';
      delete document.documentElement.dataset.theme;
    } else {
      localStorage.setItem('color-scheme', next);
      meta.content = next;
      document.documentElement.dataset.theme = next;
    }
  } catch {
    meta.content = next;
    document.documentElement.dataset.theme = next;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  try {
    const saved = localStorage.getItem('vydyvo-site-lang');
    if (saved === 'en' || saved === 'uk') {
      applyLang(saved);
    } else {
      updateHeroDownloadButton();
    }
  } catch {
    updateHeroDownloadButton();
  }

  document.getElementById('btn-lang')?.addEventListener('click', () => {
    applyLang(currentLang === 'uk' ? 'en' : 'uk');
  });
  document.getElementById('btn-theme')?.addEventListener('click', toggleTheme);
});
