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
    heroLead: '«Видиво» v1.4 — «Усі існуючі формати» на iPhone 11, iPad, macOS (M1–M4 та Intel), Android, Windows, Linux, ChromeOS і Smart TV. 40+ відеоформатів, 25+ аудіоформатів, 4 потокові протоколи (HLS, MPEG-DASH, FLV, MPEG-TS), 14 форматів субтитрів і текстів із 7 кодуваннями, 5 форматів плейлистів та on-the-fly FFmpeg-транскодер на Windows, Linux і macOS.',
    heroLaunch: 'Відкрити веб-плеєр онлайн',
    heroDownloadCenter: 'Завантажити Видиво',
    heroDownloadHint: 'macOS (M1–M4 / Intel) · Windows (.exe) · Linux (.AppImage / .deb) · Android (.apk) · iPhone 11 та iPad · ChromeOS / Smart TV',
    heroAllPlatforms: 'Усі платформи',
    statPlatformsLabel: 'Платформи',
    statPrivacyLabel: 'Приватність',
    statPrivacyVal: '0 трекерів, локальна обробка',
    statLicenseLabel: 'Ліцензія',
    heroCaption: 'Реальний кадр роботи плеєра «Видиво» у Google Chrome із вбудованим HD-відео та українськими субтитрами WebVTT.',
    platformsTitle: 'Завантажити або встановити на вашу платформу',
    platformsSub: 'Оберіть пристрій: усі десктопні (macOS, Windows, Linux) й Android-збірки публікуються автоматично у GitHub Releases, а для iPhone 11, iPad, ChromeOS і Smart TV доступне миттєве встановлення PWA та нативний SwiftUI-проєкт.',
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
    cardMacTitle: 'macOS (Apple Silicon M1–M4 та Intel)',
    cardMacDesc: 'Автономний бінарник Go та Electron (.dmg/.zip) для Mac M1–M4 й Intel із вбудованим on-the-fly FFmpeg-транскодером для рідкісних відео (AVI/WMV/VOB/RMVB/MXF) та аудіо (WMA/APE/AC-3/DTS/AIFF/DSF).',
    cardDownloadMac: 'Завантажити macOS',
    cardWinDesc: 'Український інсталятор NSIS, портативна версія Electron і надлегкий автономний GUI-файл Go (~14 МБ) без консольного вікна. Асоціації 65+ форматів і on-the-fly FFmpeg-транскодер для AVI/WMV/VOB/MKV (AC-3/DTS).',
    cardDownloadWin: 'Завантажити .EXE',
    cardLinuxDesc: 'Готові пакети AppImage та .deb для Ubuntu/Debian, статичний бінарник Go для будь-якого дистрибутива, ярлик .desktop на 65+ форматів, CLI-запуск та on-the-fly FFmpeg-транскодер для відео й аудіо.',
    cardDownloadLinux: 'Завантажити Linux',
    cardWebTitle: 'Веб-браузер, ChromeOS та Smart TV',
    cardWebDesc: 'Працює миттєво без встановлення у браузерах, на Chromebook і Smart TV. 40+ відеоформатів, 25+ аудіоформатів, потоки HLS/DASH/FLV/TS, 5 форматів плейлистів і 14 форматів субтитрів обробляються локально на пристрої.',
    featuresTitle: 'Створено для щоденного комфорту без компромісів',
    featuresSub: 'Кожна деталь пройшла аудит дизайну, код-рев’ю, кросплатформенну перевірку та тестування реальними сценаріями користувачів.',
    feat1Title: '14 форматів субтитрів і текстів із 7 кодуваннями',
    feat1Desc: 'Підтримка .vtt, .srt, .ass, .ssa, .sbv, .ttml, .sub, .lrc, .smi, .stl, .rt, .jss, .scc та MPL2 з автовизначенням 7 кодувань (UTF-8/UTF-16/Windows-1251/KOI8-U тощо), зсувом таймінгу й контрастом до 19.34:1.',
    feat2Title: '40+ відеоформатів, 4 протоколи та FFmpeg-транскодер',
    feat2Desc: '4 потокові протоколи (HLS, MPEG-DASH, FLV, MPEG-TS) і 40+ відеоформатів (MP4, WebM, MKV, MOV, AVI, WMV, ASF, VOB, MPG, RMVB, 3GP, MXF) із автоматичним on-the-fly FFmpeg-транскодером на Windows, Linux і macOS.',
    feat3Title: '25+ аудіоформатів і 5 форматів плейлистів',
    feat3Desc: 'MP3, FLAC, Opus, WAV, M4A, AAC, ALAC, WMA, AIFF, APE, WavPack, AC-3, DTS, DSF/DFF із текстами LRC, а також 5 форматів плейлистів (.m3u, .xspf, .pls, .asx/.wpl, .cue), закладки таймкодів і A–B повтор.',
    feat4Title: 'Співвідношення сторін і корекція зображення',
    feat4Desc: 'Перемикання пропорцій кадру й заповнення екрана без чорних смуг, а також корекція яскравості, контрасту й насиченості відео в реальному часі з миттєвим скиданням.',
    feat5Title: 'Таймер сну, A–B повтор і закладки',
    feat5Desc: 'Таймер автоматичної паузи перед сном, точний A–B цикл через requestAnimationFrame, навігація за розділами та закладки таймкодів із нотатками й кнопкою скасування видалення.',
    feat6Title: 'Точне керування й українська розкладка',
    feat6Desc: 'Усі гарячі клавіші працюють за фізичним кодом клавіш як на англійській (QWERTY), так і на українській (ЙЦУКЕН) розкладці: перемотування, покадровий крок, швидкість 0,25×–2×.',
    feat7Title: 'Мобільні жести, Media Session і незгасання',
    feat7Desc: 'Подвійний тап ліворуч/праворуч ±10 с, автозбереження позиції перегляду, захист екрана iPhone 11 / iPad від згасання під час фільму та керування з екрана блокування й AirPods.',
    feat8Title: 'Світла, темна та системна теми',
    feat8Desc: 'Благородна палітра «Теплий антрацит / Теплий алебастр» із контрастністю WCAG 2.1 AA, без мерехтіння при завантаженні (anti-FOUC) і з автоматичною синхронізацією статус-бара.',
    feat9Title: 'Прозорий відкритий код і тести',
    feat9Desc: 'Нуль зовнішніх трекерів, нуль небезпечного innerHTML, повне покриття модульними та наскрізними E2E-тестами у справжньому браузері Chromium перед кожним релізом.',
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
    heroLead: 'Vydyvo v1.4 — Every Format You Own on iPhone 11, iPad, macOS (M1–M4 & Intel), Android, Windows, Linux, ChromeOS, and Smart TV. 40+ video formats, 25+ audio formats, 4 streaming protocols (HLS, MPEG-DASH, FLV, MPEG-TS), 14 subtitle & lyrics formats across 7 encodings, 5 playlist formats, and an on-the-fly FFmpeg transcoder on Windows, Linux, and macOS.',
    heroLaunch: 'Open Web Player Online',
    heroDownloadCenter: 'Download Vydyvo',
    heroDownloadHint: 'macOS (M1–M4 / Intel) · Windows (.exe) · Linux (.AppImage / .deb) · Android (.apk) · iPhone 11 & iPad · ChromeOS / Smart TV',
    heroAllPlatforms: 'All Platforms',
    statPlatformsLabel: 'Platforms',
    statPrivacyLabel: 'Privacy',
    statPrivacyVal: '0 trackers, local processing',
    statLicenseLabel: 'License',
    heroCaption: 'Actual live capture of Vydyvo in Google Chrome playing bundled HD video with Ukrainian WebVTT subtitles.',
    platformsTitle: 'Download or install on your platform',
    platformsSub: 'Pick your device: desktop (macOS, Windows, Linux) and Android builds are published automatically via GitHub Releases, while iPhone 11, iPad, ChromeOS, and Smart TV support instant PWA installation plus a native SwiftUI project.',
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
    cardMacTitle: 'macOS (Apple Silicon M1–M4 & Intel)',
    cardMacDesc: 'Standalone native Go binary and Electron (.dmg/.zip) for Apple Silicon M1–M4 & Intel Macs with an on-the-fly FFmpeg transcoder for legacy video (AVI/WMV/VOB/RMVB/MXF) and audio (WMA/APE/AC-3/DTS/AIFF/DSF).',
    cardDownloadMac: 'Download for macOS',
    cardWinDesc: 'Ukrainian NSIS installer, Electron portable build, and lightweight standalone Go GUI executable (~14 MB) with 65+ file associations and on-the-fly FFmpeg transcoding for AVI/WMV/VOB/MKV (AC-3/DTS).',
    cardDownloadWin: 'Download .EXE',
    cardLinuxDesc: 'Ready-to-run AppImage and .deb packages for Ubuntu/Debian, standalone static Go binary for any distro, 65+ format .desktop launcher, CLI launch, and on-the-fly FFmpeg video & audio transcoding.',
    cardDownloadLinux: 'Download for Linux',
    cardWebTitle: 'Web Browser, ChromeOS & Smart TV',
    cardWebDesc: 'Works instantly with no installation in desktop browsers, Chromebooks, and Smart TVs. 40+ video formats, 25+ audio formats, HLS/DASH/FLV/TS streams, 5 playlist formats, and 14 subtitle formats stay strictly on your device.',
    featuresTitle: 'Engineered for everyday comfort without compromises',
    featuresSub: 'Every detail has passed design review, code audit, cross-platform verification, and multi-device user testing.',
    feat1Title: '14 Subtitle & Lyrics Formats Across 7 Encodings',
    feat1Desc: 'Supports .vtt, .srt, .ass, .ssa, .sbv, .ttml, .sub, .lrc, .smi, .stl, .rt, .jss, .scc, and MPL2 with automatic detection of 7 encodings (UTF-8, UTF-16, Windows-1251, KOI8-U, etc.), timing shift, and up to 19.34:1 contrast.',
    feat2Title: '40+ Video Formats, 4 Protocols & FFmpeg Transcoder',
    feat2Desc: '4 streaming protocols (HLS, MPEG-DASH, FLV, MPEG-TS) and 40+ video formats (MP4, WebM, MKV, MOV, AVI, WMV, ASF, VOB, MPG, RMVB, 3GP, MXF) backed by an automatic on-the-fly FFmpeg transcoder on Windows, Linux, and macOS.',
    feat3Title: '25+ Audio Formats & 5 Playlist Formats',
    feat3Desc: 'Play MP3, FLAC, Opus, WAV, M4A, AAC, ALAC, WMA, AIFF, APE, WavPack, AC-3, DTS, and DSF/DFF with LRC lyrics, open 5 playlist formats (.m3u, .xspf, .pls, .asx/.wpl, .cue), save bookmarks, and use A–B looping.',
    feat4Title: 'Aspect Ratio, Fill Screen & Image Tuning',
    feat4Desc: 'Switch aspect ratios or fill widescreen displays without black bars, plus real-time brightness, contrast, and saturation adjustments with instant reset.',
    feat5Title: 'Sleep Timer, A–B Loop & Bookmarks',
    feat5Desc: 'Auto-pause sleep timer, frame-accurate requestAnimationFrame A–B looping, clickable chapters, and persistent timestamp bookmarks with notes and Undo.',
    feat6Title: 'Precision Controls & Dual Keyboard Layout',
    feat6Desc: 'Every shortcut uses physical key codes so playback, frame stepping, and 0.25×–2× speed controls work seamlessly on both Ukrainian (ЙЦУКЕН) and English (QWERTY) layouts.',
    feat7Title: 'Touch Gestures, Media Session & Wake Lock',
    feat7Desc: 'Double-tap ±10 s seeking, automatic playback resume, iPhone 11 / iPad idle-timer protection while watching, plus Lock Screen, AirPods, Windows SMTC, and Linux MPRIS controls.',
    feat8Title: 'Light, Dark & System Themes',
    feat8Desc: 'Refined Warm Anthracite and Warm Alabaster palettes meeting WCAG 2.1 AA contrast, anti-FOUC initialization, and synchronized mobile status bar colors.',
    feat9Title: 'Transparent Open Source & Automated Tests',
    feat9Desc: 'Zero trackers, zero unsafe innerHTML, backed by unit tests and real headless Chromium E2E tests on every release.',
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
  if (/Mac/i.test(ua) || /Mac/i.test(platform)) return 'macos';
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
      macos: { text: 'Завантажити для macOS (Apple Silicon / Intel)', href: RELEASES_URL },
      windows: { text: 'Завантажити для Windows (.exe)', href: RELEASES_URL },
      linux: { text: 'Завантажити для Linux (.AppImage / .deb)', href: RELEASES_URL },
      iphone: { text: 'Встановити на iPhone (Safari PWA)', href: '#iphone11' },
      ipad: { text: 'Встановити на iPad (Safari PWA)', href: '#iphone11' },
      generic: { text: 'Завантажити Видиво', href: RELEASES_URL },
    },
    en: {
      android: { text: 'Download for Android (.apk)', href: RELEASES_URL },
      macos: { text: 'Download for macOS (Apple Silicon / Intel)', href: RELEASES_URL },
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
