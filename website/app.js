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
    heroEyebrow: 'Відкритий код · Без реклами · 100% українською · 1983–2027',
    heroTitle: 'Український відеоплеєр для всіх платформ і форматів усіх часів',
    heroLead: '«Видиво» v1.6 — 150+ форматів усіх часів (1983–2027) і 40+ платформ: 39 Go-бінарників (Win/Mac/Linux/BSD/Solaris/AIX/Plan 9), WASI WebAssembly, Python Universal, MS-DOS/Win9x/XP, Haiku, Smart TV, консолі, Legacy/Retro, браузерні декодери AIFF 1988, Sun AU 1989, Sound Blaster VOC 1989, MIDI/KAR 1983, Autodesk FLI/FLC 1989, 18 форматів субтитрів, 7 плейлистів і універсальний FFmpeg.',
    heroLaunch: 'Відкрити веб-плеєр онлайн',
    heroLegacyBtn: 'Класичний (2009–2017)',
    heroRetroBtn: 'Ретро HTML 3.2 (1993+)',
    heroDownloadCenter: 'Завантажити Видиво',
    heroDownloadHint: '40+ платформ: 39 Go · WASI · Python · DOS/Win9x · Haiku · Android TV · iPhone 11 та iPad · Smart TV · Legacy / Retro',
    heroAllPlatforms: 'Усі платформи',
    statPlatformsLabel: 'Платформи та формати',
    statPrivacyLabel: 'Приватність',
    statPrivacyVal: '0 трекерів, локальна обробка',
    statLicenseLabel: 'Ліцензія',
    heroCaption: 'Реальний кадр роботи плеєра «Видиво» у Google Chrome із вбудованим HD-відео та українськими субтитрами WebVTT.',
    platformsTitle: '40+ платформ усіх часів (1983–2027)',
    platformsSub: 'Оберіть будь-який пристрій будь-якої епохи: 39 Go-бінарників для Windows/macOS/Linux/BSD/Solaris/AIX/Plan 9, WASI WebAssembly, Python Universal, MS-DOS/Win9x/XP, Haiku, Smart TV, консолі, Docker/NAS, класичний /legacy/ та чистий /retro/.',
    cardIphoneTitle: 'iPhone (особливо iPhone 11)',
    cardIphoneDesc: 'Повна адаптація під екран Liquid Retina 414×896, виріз notch і Home Indicator у портретній та альбомній орієнтаціях, AirPlay, субтитри у Fullscreen, а для старіших iPhone 4S–8 працює режим /legacy/.',
    cardIphoneCta: 'Відкрити PWA у Safari',
    cardGuide: 'Інструкція',
    cardIpadTitle: 'iPad',
    cardIpadDesc: 'Зручний макет для портретного й альбомного перегляду, адаптація під Split View, гарячі клавіші, великі цілі дотику ≥ 44px, PiP і класичний режим для ранніх моделей iPad.',
    cardIpadCta: 'Встановити на iPad',
    cardSource: 'SwiftUI-код',
    cardAndroidDesc: 'Нативний Kotlin-додаток із локальним сервером HTTP 206, підтримкою Android TV / Google TV / Fire TV (Leanback + D-Pad пульт), вибором локальних файлів, PiP та режимом /legacy/ для Android 4.x.',
    cardDownloadApk: 'Завантажити .APK',
    cardMacTitle: 'macOS (M1–M4, Intel та Classic Mac)',
    cardMacDesc: 'Автономний бінарник Go, Electron (.dmg/.zip) та Homebrew-формула для Mac M1–M4 й Intel із FFmpeg-транскодером, плюс /legacy/ для Safari 5–11 і /retro/ (QuickTime/M3U) для Classic Mac OS.',
    cardDownloadMac: 'Завантажити macOS',
    cardWinDesc: 'Український інсталятор NSIS, портативна версія Electron, статичні Go-бінарники (x64, ARM64 і 32-bit x86) із FFmpeg-транскодером, Winget/Scoop, плюс /legacy/ (IE 9–11) і /retro/ (Winamp/WMP 6.4).',
    cardDownloadWin: 'Завантажити .EXE',
    cardLinuxDesc: 'Пакети AppImage та .deb, статичні бінарники для всіх CPU (включно з Raspberry Pi 1–5, RISC-V, IBM Z s390x, PowerPC, MIPS, LoongArch), Flatpak, Snap, AUR, Nix і Steam Deck із Gamepad API.',
    cardDownloadLinux: 'Завантажити Linux',
    cardBsdTitle: 'BSD, Unix, Solaris, AIX та Plan 9',
    cardBsdDesc: 'Справжні скомпільовані Go-бінарники (CGO_ENABLED=0) для всієї родини BSD, Oracle Solaris, Illumos (OpenIndiana/SmartOS), IBM AIX і Bell Labs Plan 9, плюс універсальний POSIX /bin/sh скрипт.',
    cardDownloadUnix: 'Завантажити BSD / Unix',
    cardTvConsoleTitle: 'Smart TV, Ігрові консолі та XR',
    cardTvConsoleDesc: 'Пакети для Samsung Tizen (.wgt) і LG webOS, навігація пультом Smart TV (кольорові кнопки й медіаклавіші), повна підтримка Gamepad API для Xbox, PlayStation, Nintendo Switch, Steam Deck та XR-гарнітур.',
    cardSmartTvPkg: 'Tizen / webOS',
    cardLegacyTitle: 'Класичні та Ретро-системи (1983–2017)',
    cardLegacyDesc: 'Батник VYDYVO.BAT для MS-DOS/Win9x, лаунчер .hta для Windows 98–XP, Haiku/BeOS скрипт, текстовий каталог /retro/compat.txt для 1980-х терміналів/telnet/curl, плюс /legacy/ (ES5) і /retro/ (HTML 3.2).',
    cardOpenLegacy: 'Відкрити /legacy/',
    cardOpenRetro: 'Відкрити /retro/',
    cardServerTitle: 'WASI, Python Universal, Docker і Термінал',
    cardServerDesc: 'WebAssembly WASI-модуль (.wasm), універсальний Python 3 сервер без залежностей (HTTP 206 + FFmpeg для IRIX/OpenVMS/z/OS/Haiku/Pi), --lan роздача, --tui ANSI-відео й Docker/Compose для NAS.',
    cardPackagesBtn: 'Пакетні менеджери',
    featuresTitle: 'Створено для щоденного комфорту без компромісів',
    featuresSub: 'Кожна деталь пройшла аудит дизайну, код-рев’ю, кросплатформенну перевірку та тестування реальними сценаріями користувачів.',
    feat1Title: '18 форматів субтитрів і текстів із 7 кодуваннями',
    feat1Desc: 'Підтримка .vtt, .srt, .ass, .ssa, .sbv, .ttml, .sub, .lrc, .smi, .stl, .rt, .jss, .scc, .usf, .pjs, .aqt та MPL2 з автовизначенням 7 кодувань (UTF-8/UTF-16/Windows-1251/KOI8-U тощо) й контрастом до 19.34:1.',
    feat2Title: '150+ форматів (1983–2027), декодери та FFmpeg',
    feat2Desc: 'Вбудовані браузерні декодери AIFF 1988, Sun AU 1989, Sound Blaster VOC 1989, MIDI/KAR 1983 та Autodesk FLI/FLC 1989 + потоки HLS/DASH/FLV/TS і універсальний FFmpeg-транскодер для AVI/WMV/VOB/SMK/BIK/ROQ/MKV.',
    feat3Title: 'Усі аудіоформати та 7 форматів плейлистів',
    feat3Desc: 'MP3/MP2/FLAC/Opus/WAV/M4A/AAC/ALAC/WMA/AIFF/AU/VOC/MIDI/APE/WavPack/AC-3/DTS/DSF із текстами LRC, плюс 7 форматів плейлистів (.m3u, .xspf, .pls, .asx/.wpl, .b4s, .smil, .cue) і A–B повтор.',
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
    heroEyebrow: 'Open Source · Ad-Free · Ukrainian-First · 1983–2027',
    heroTitle: 'A Ukrainian video player for every platform & format of every era',
    heroLead: 'Vydyvo v1.6 — 150+ formats of every era (1983–2027) and 40+ platforms: 39 Go binaries (Win/Mac/Linux/BSD/Solaris/AIX/Plan 9), WASI WebAssembly, Python Universal, MS-DOS/Win9x/XP, Haiku, Smart TVs, consoles, Legacy/Retro, in-browser decoders for AIFF 1988, Sun AU 1989, Sound Blaster VOC 1989, MIDI/KAR 1983, Autodesk FLI/FLC 1989, 18 subtitle formats, 7 playlists, and universal FFmpeg.',
    heroLaunch: 'Open Web Player Online',
    heroLegacyBtn: 'Classic (2009–2017)',
    heroRetroBtn: 'Retro HTML 3.2 (1993+)',
    heroDownloadCenter: 'Download Vydyvo',
    heroDownloadHint: '40+ platforms: 39 Go · WASI · Python · DOS/Win9x · Haiku · Android TV · iPhone 11 & iPad · Smart TV · Legacy / Retro',
    heroAllPlatforms: 'All Platforms',
    statPlatformsLabel: 'Platforms & Formats',
    statPrivacyLabel: 'Privacy',
    statPrivacyVal: '0 trackers, local processing',
    statLicenseLabel: 'License',
    heroCaption: 'Actual live capture of Vydyvo in Google Chrome playing bundled HD video with Ukrainian WebVTT subtitles.',
    platformsTitle: '40+ platforms of every era (1983–2027)',
    platformsSub: 'Pick any device from any era: 39 Go binaries for Windows/macOS/Linux/BSD/Solaris/AIX/Plan 9, WASI WebAssembly, Python Universal, MS-DOS/Win9x/XP, Haiku, Smart TVs, consoles, Docker/NAS, classic /legacy/, and zero-JS /retro/.',
    cardIphoneTitle: 'iPhone (optimized for iPhone 11)',
    cardIphoneDesc: 'Tailored for the 414×896 Liquid Retina display, notch and Home Indicator safe areas in portrait and landscape, AirPlay, fullscreen captions, plus /legacy/ support for older iPhone 4S–8.',
    cardIphoneCta: 'Open PWA in Safari',
    cardGuide: 'Install Guide',
    cardIpadTitle: 'iPad',
    cardIpadDesc: 'Adaptive portrait, landscape, and Split View layouts, Magic Keyboard shortcuts, ≥ 44px touch targets, PiP, and classic mode for early iPad generations.',
    cardIpadCta: 'Install on iPad',
    cardSource: 'SwiftUI Source',
    cardAndroidDesc: 'Native Kotlin app with an embedded HTTP 206 local media server, Android TV / Google TV / Fire TV Leanback + D-Pad support, local file picker, PiP, and /legacy/ for Android 4.x.',
    cardDownloadApk: 'Download .APK',
    cardMacTitle: 'macOS (M1–M4, Intel & Classic Mac)',
    cardMacDesc: 'Standalone native Go binary, Electron (.dmg/.zip), and Homebrew formula for M1–M4 & Intel Macs with FFmpeg transcoding, plus /legacy/ for Safari 5–11 and /retro/ (QuickTime/M3U) for Classic Mac OS.',
    cardDownloadMac: 'Download for macOS',
    cardWinDesc: 'Ukrainian NSIS installer, Electron portable build, static Go executables (x64, ARM64, and 32-bit x86) with FFmpeg transcoding, Winget/Scoop, plus /legacy/ (IE 9–11) and /retro/ (Winamp/WMP 6.4).',
    cardDownloadWin: 'Download .EXE',
    cardLinuxDesc: 'AppImage & .deb packages, static binaries for every CPU (Raspberry Pi 1–5, RISC-V, IBM Z s390x, PowerPC, MIPS, LoongArch), Flatpak, Snap, AUR, Nix, and Steam Deck Gamepad API.',
    cardDownloadLinux: 'Download for Linux',
    cardBsdTitle: 'BSD, Unix, Solaris, AIX & Plan 9',
    cardBsdDesc: 'Real compiled Go binaries (CGO_ENABLED=0) for FreeBSD, OpenBSD, NetBSD, DragonFly BSD, Oracle Solaris, Illumos (OpenIndiana/SmartOS), IBM AIX, and Bell Labs Plan 9, plus a universal POSIX /bin/sh script.',
    cardDownloadUnix: 'Download BSD / Unix',
    cardTvConsoleTitle: 'Smart TV, Game Consoles & XR',
    cardTvConsoleDesc: 'Samsung Tizen (.wgt) and LG webOS packages, Smart TV remote navigation (color & media keys), full Gamepad API for Xbox, PlayStation, Nintendo Switch, Steam Deck, Meta Quest, and Apple Vision Pro.',
    cardSmartTvPkg: 'Tizen / webOS',
    cardLegacyTitle: 'Classic & Retro Systems (1983–2017)',
    cardLegacyDesc: 'MS-DOS/Win9x VYDYVO.BAT, Windows 98–XP .hta launcher, Haiku/BeOS script, plain-text /retro/compat.txt catalog for 1980s terminals/telnet/curl, plus /legacy/ (ES5) and /retro/ (HTML 3.2).',
    cardOpenLegacy: 'Open /legacy/',
    cardOpenRetro: 'Open /retro/',
    cardServerTitle: 'WASI, Python Universal, Docker & Terminal',
    cardServerDesc: 'WebAssembly WASI module (.wasm), zero-pip Python 3 server (HTTP 206 + FFmpeg for IRIX/OpenVMS/z/OS/Haiku/Pi), --lan streaming, --tui ANSI video, and Docker/Compose for NAS.',
    cardPackagesBtn: 'Package Managers',
    featuresTitle: 'Engineered for everyday comfort without compromises',
    featuresSub: 'Every detail has passed design review, code audit, cross-platform verification, and multi-device user testing.',
    feat1Title: '18 Subtitle & Lyrics Formats Across 7 Encodings',
    feat1Desc: 'Supports .vtt, .srt, .ass, .ssa, .sbv, .ttml, .sub, .lrc, .smi, .stl, .rt, .jss, .scc, .usf, .pjs, .aqt, and MPL2 with auto-detection of 7 encodings (UTF-8, UTF-16, Windows-1251, KOI8-U, etc.) and up to 19.34:1 contrast.',
    feat2Title: '150+ Formats (1983–2027), Vintage Decoders & FFmpeg',
    feat2Desc: 'Built-in browser decoders for AIFF 1988, Sun AU 1989, Sound Blaster VOC 1989, MIDI/KAR 1983, and Autodesk FLI/FLC 1989 + HLS/DASH/FLV/TS streams and universal FFmpeg transcoding for AVI/WMV/VOB/SMK/BIK/ROQ/MKV.',
    feat3Title: 'Every Audio Format & 7 Playlist Formats',
    feat3Desc: 'Play MP3/MP2/FLAC/Opus/WAV/M4A/AAC/ALAC/WMA/AIFF/AU/VOC/MIDI/APE/WavPack/AC-3/DTS/DSF with LRC lyrics, open 7 playlist formats (.m3u, .xspf, .pls, .asx/.wpl, .b4s, .smil, .cue), and use A–B looping.',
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
