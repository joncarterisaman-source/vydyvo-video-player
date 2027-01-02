import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const promoDir = path.join(root, 'promo');
const frames169 = path.join(promoDir, '_frames_16x9');
const frames916 = path.join(promoDir, '_frames_9x16');
fs.mkdirSync(frames169, { recursive: true });
fs.mkdirSync(frames916, { recursive: true });

function dataUri(relPath, mime) {
  const buf = fs.readFileSync(path.join(root, relPath));
  return `data:${mime};base64,${buf.toString('base64')}`;
}

const iconSvg = dataUri('icons/favicon.svg', 'image/svg+xml');
const shotDark = dataUri('proof/01-desktop-dark-playing.png', 'image/png');
const shotLight = dataUri('proof/02-desktop-light-settings.png', 'image/png');
const shotIphone = dataUri('proof/05-iphone11-portrait.png', 'image/png');
const shotIpad = dataUri('proof/06-ipad-portrait.png', 'image/png');
const shotSite = dataUri('proof/07-official-website.png', 'image/png');

const baseCss = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "DejaVu Sans", sans-serif;
    background: #111315;
    color: #F3F2EE;
    overflow: hidden;
    -webkit-font-smoothing: antialiased;
  }
  .badge {
    display: inline-flex; align-items: center; gap: 10px;
    background: rgba(234, 179, 72, 0.16); color: #F5C45E;
    border: 1px solid rgba(234, 179, 72, 0.45);
    padding: 10px 22px; border-radius: 999px;
    font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase;
  }
  .pill-row { display: flex; flex-wrap: wrap; gap: 12px; }
  .pill {
    background: #1C212A; border: 1px solid #303847; color: #E8ECF4;
    padding: 12px 20px; border-radius: 12px; font-weight: 700;
  }
  .pill-accent {
    background: #1E54C7; border-color: #3D73E6; color: #FFFFFF;
  }
  .shot {
    border-radius: 20px; border: 2px solid #2E3645;
    box-shadow: 0 28px 64px rgba(0, 0, 0, 0.58);
    display: block;
  }
`;

// 1. YouTube Thumbnail (1280x720)
const thumbnailHtml = `<!doctype html><html lang="uk"><head><style>${baseCss}
  .wrap {
    width: 1280px; height: 720px; padding: 48px 54px;
    background: radial-gradient(circle at 18% 20%, #1B2C4A 0%, #111315 62%);
    display: grid; grid-template-columns: 560px 1fr; gap: 36px; align-items: center;
  }
  .brand { display: flex; align-items: center; gap: 16px; margin-bottom: 20px; }
  .brand img { width: 58px; height: 58px; border-radius: 14px; }
  .brand span { font-size: 36px; font-weight: 900; letter-spacing: -0.02em; }
  h1 { font-size: 62px; line-height: 1.05; font-weight: 900; letter-spacing: -0.03em; margin: 18px 0 22px; }
  .gold { color: #F5C45E; }
  .sub { font-size: 25px; color: #B7C0CE; line-height: 1.35; margin-bottom: 26px; font-weight: 600; }
  .right { position: relative; display: flex; align-items: center; justify-content: center; }
  .desktop-shot { width: 610px; border-radius: 18px; border: 3px solid #354055; box-shadow: 0 24px 60px rgba(0,0,0,0.65); }
  .phone-shot {
    position: absolute; right: -10px; bottom: -28px; width: 175px;
    border-radius: 22px; border: 4px solid #F5C45E; box-shadow: 0 20px 44px rgba(0,0,0,0.75);
  }
</style></head><body>
  <div class="wrap">
    <div>
      <div class="brand"><img src="${iconSvg}"><span>ВИДИВО</span></div>
      <div class="badge" style="font-size:17px;">Без реклами · Open Source</div>
      <h1><span class="gold">УКРАЇНСЬКИЙ</span><br>ВІДЕОПЛЕЄР</h1>
      <p class="sub">Субтитри SRT/VTT · A–B цикл · Офлайн</p>
      <div class="pill-row" style="font-size:18px;">
        <span class="pill pill-accent">iPhone 11 / iPad</span>
        <span class="pill">Android</span>
        <span class="pill">Windows</span>
        <span class="pill">Linux</span>
      </div>
    </div>
    <div class="right">
      <img class="desktop-shot" src="${shotDark}">
      <img class="phone-shot" src="${shotIphone}">
    </div>
  </div>
</body></html>`;

// 2. 16:9 Full HD Trailer Slides (1920x1080)
const slides169 = [
  `<!doctype html><html lang="uk"><head><style>${baseCss}
    .wrap {
      width: 1920px; height: 1080px; padding: 90px;
      background: radial-gradient(circle at 50% 30%, #1B2C4A 0%, #111315 68%);
      display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 30px;
    }
    .logo { width: 140px; height: 140px; border-radius: 32px; box-shadow: 0 20px 50px rgba(30,84,199,0.45); }
    h1 { font-size: 104px; font-weight: 900; letter-spacing: -0.03em; line-height: 1.05; }
    .lead { font-size: 40px; color: #B8C2D1; max-width: 1320px; line-height: 1.35; }
  </style></head><body><div class="wrap">
    <img class="logo" src="${iconSvg}">
    <div class="badge" style="font-size:24px;">Вільний проєкт · MIT License · 100% українською</div>
    <h1>Відеоплеєр «Видиво»</h1>
    <p class="lead">Сучасний український відеоплеєр без реклами й трекерів — для кожного вашого екрана</p>
    <div class="pill-row" style="font-size:26px; justify-content:center; margin-top:12px;">
      <span class="pill pill-accent">iPhone 11 та iPad</span>
      <span class="pill">Android APK</span>
      <span class="pill">Windows EXE</span>
      <span class="pill">Linux AppImage / .deb</span>
      <span class="pill">Web PWA</span>
    </div>
  </div></body></html>`,

  `<!doctype html><html lang="uk"><head><style>${baseCss}
    .wrap {
      width: 1920px; height: 1080px; padding: 68px 86px;
      background: #111315; display: grid; grid-template-columns: 620px 1fr; gap: 56px; align-items: center;
    }
    h2 { font-size: 64px; font-weight: 900; line-height: 1.1; margin: 22px 0 24px; }
    ul { list-style: none; display: flex; flex-direction: column; gap: 18px; font-size: 30px; color: #CDD5E0; }
    li::before { content: "▸ "; color: #F5C45E; font-weight: 900; }
    img.shot { width: 100%; }
  </style></head><body><div class="wrap">
    <div>
      <div class="badge" style="font-size:20px;">Кінотеатр без зайвого шуму</div>
      <h2>Повний контроль над переглядом</h2>
      <ul>
        <li>Українські субтитри WebVTT та SRT (UTF-8)</li>
        <li>Точний A–B повтор фрагмента</li>
        <li>Розділи, закладки й автопродовження</li>
        <li>Гарячі клавіші на ЙЦУКЕН і QWERTY</li>
      </ul>
    </div>
    <img class="shot" src="${shotDark}">
  </div></body></html>`,

  `<!doctype html><html lang="uk"><head><style>${baseCss}
    .wrap {
      width: 1920px; height: 1080px; padding: 68px 86px;
      background: radial-gradient(circle at 80% 30%, #1C2A44 0%, #111315 65%);
      display: grid; grid-template-columns: 640px 1fr; gap: 56px; align-items: center;
    }
    h2 { font-size: 64px; font-weight: 900; line-height: 1.1; margin: 22px 0 24px; }
    p { font-size: 32px; color: #BFC7D5; line-height: 1.4; margin-bottom: 24px; }
    .devices { display: flex; align-items: flex-end; justify-content: center; gap: 36px; }
    .phone { height: 780px; border-radius: 34px; border: 4px solid #3A465C; }
    .ipad { height: 840px; border-radius: 26px; border: 4px solid #3A465C; }
  </style></head><body><div class="wrap">
    <div>
      <div class="badge" style="font-size:20px;">Apple iOS &amp; iPadOS</div>
      <h2>Оптимізовано під iPhone 11 та iPad</h2>
      <p>Враховує виріз notch, Home Indicator, Split View, Apple Pencil, AirPods Media Session, подвійний тап ±10 с і працює офлайн.</p>
      <div class="pill-row" style="font-size:24px;">
        <span class="pill pill-accent">Safari PWA за 15 сек</span>
        <span class="pill">Нативний SwiftUI</span>
      </div>
    </div>
    <div class="devices">
      <img class="shot phone" src="${shotIphone}">
      <img class="shot ipad" src="${shotIpad}">
    </div>
  </div></body></html>`,

  `<!doctype html><html lang="uk"><head><style>${baseCss}
    .wrap {
      width: 1920px; height: 1080px; padding: 68px 86px;
      background: #F6F4EF; color: #16191D;
      display: grid; grid-template-columns: 1fr 620px; gap: 56px; align-items: center;
    }
    .badge { background: rgba(27,82,189,0.12); color: #1B52BD; border-color: rgba(27,82,189,0.35); }
    h2 { font-size: 62px; font-weight: 900; line-height: 1.1; margin: 22px 0 24px; color: #16191D; }
    p { font-size: 30px; color: #4A5260; line-height: 1.4; margin-bottom: 26px; }
    .pill { background: #FFFFFF; border-color: #D0CDC2; color: #16191D; }
    .pill-accent { background: #1E54C7; border-color: #1E54C7; color: #FFFFFF; }
    img.shot { width: 100%; border-color: #D0CDC2; }
  </style></head><body><div class="wrap">
    <img class="shot" src="${shotLight}">
    <div>
      <div class="badge" style="font-size:20px;">Android · Windows · Linux</div>
      <h2>Темна і світла теми. Справжні нативні збірки</h2>
      <p>Готовий Android .APK, інсталятор Windows .EXE, пакети Linux .AppImage і .deb та надлегкий Go-бінарник.</p>
      <div class="pill-row" style="font-size:23px;">
        <span class="pill pill-accent">Android .APK (12 МБ)</span>
        <span class="pill">Windows 10/11</span>
        <span class="pill">Ubuntu / Fedora / Arch</span>
      </div>
    </div>
  </div></body></html>`,

  `<!doctype html><html lang="uk"><head><style>${baseCss}
    .wrap {
      width: 1920px; height: 1080px; padding: 64px 86px;
      background: radial-gradient(circle at 50% 20%, #1B2C4A 0%, #111315 70%);
      display: grid; grid-template-columns: 740px 1fr; gap: 52px; align-items: center;
    }
    .brand { display: flex; align-items: center; gap: 18px; margin-bottom: 20px; }
    .brand img { width: 72px; height: 72px; border-radius: 18px; }
    .brand span { font-size: 46px; font-weight: 900; }
    h2 { font-size: 72px; font-weight: 900; line-height: 1.08; margin: 14px 0 24px; }
    .cta {
      display: inline-block; background: #1E54C7; color: #FFF;
      padding: 22px 42px; border-radius: 16px; font-size: 34px; font-weight: 900;
      box-shadow: 0 18px 44px rgba(30,84,199,0.5); margin-bottom: 24px;
    }
    .url { font-family: monospace; font-size: 25px; color: #F5C45E; word-break: break-all; }
    img.shot { width: 100%; }
  </style></head><body><div class="wrap">
    <div>
      <div class="brand"><img src="${iconSvg}"><span>Видиво v1.1.0</span></div>
      <h2>Спробуйте безкоштовно вже сьогодні</h2>
      <div class="cta">Завантажити Видиво ↓</div>
      <p class="url">joncarterisaman-source.github.io/vydyvo-video-player/website/</p>
      <p style="font-size:26px; color:#A8B2C2; margin-top:16px;">Усі посилання — в описі відео та на GitHub</p>
    </div>
    <img class="shot" src="${shotSite}">
  </div></body></html>`,
];

// 3. 9:16 Vertical YouTube Shorts Slides (1080x1920)
const slides916 = [
  `<!doctype html><html lang="uk"><head><style>${baseCss}
    .wrap {
      width: 1080px; height: 1920px; padding: 110px 72px;
      background: radial-gradient(circle at 50% 22%, #1D3154 0%, #111315 62%);
      display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 38px;
    }
    .logo { width: 180px; height: 180px; border-radius: 42px; box-shadow: 0 24px 60px rgba(30,84,199,0.5); }
    h1 { font-size: 92px; font-weight: 900; line-height: 1.06; letter-spacing: -0.03em; }
    .gold { color: #F5C45E; }
    p { font-size: 40px; color: #C2CBD8; line-height: 1.35; }
  </style></head><body><div class="wrap">
    <img class="logo" src="${iconSvg}">
    <div class="badge" style="font-size:26px;">Без реклами · Open Source</div>
    <h1><span class="gold">УКРАЇНСЬКИЙ</span><br>ВІДЕОПЛЕЄР<br>«ВИДИВО»</h1>
    <p>Один плеєр для iPhone 11, iPad, Android, Windows і Linux</p>
    <div class="pill-row" style="font-size:28px; justify-content:center;">
      <span class="pill pill-accent">100% українською</span>
      <span class="pill">0 трекерів</span>
      <span class="pill">Офлайн</span>
    </div>
  </div></body></html>`,

  `<!doctype html><html lang="uk"><head><style>${baseCss}
    .wrap {
      width: 1080px; height: 1920px; padding: 120px 60px;
      background: #111315; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 40px;
    }
    h2 { font-size: 72px; font-weight: 900; line-height: 1.1; }
    p { font-size: 36px; color: #B9C3D1; line-height: 1.4; }
    img.shot { width: 960px; }
  </style></head><body><div class="wrap">
    <div class="badge" style="font-size:24px;">Субтитри і контроль</div>
    <h2>SRT та WebVTT<br>із чистою кирилицею</h2>
    <img class="shot" src="${shotDark}">
    <p>Точний A–B цикл · Розділи · Закладки · Автопродовження з місця зупинки</p>
  </div></body></html>`,

  `<!doctype html><html lang="uk"><head><style>${baseCss}
    .wrap {
      width: 1080px; height: 1920px; padding: 100px 60px;
      background: radial-gradient(circle at 50% 60%, #1C2A44 0%, #111315 68%);
      display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 34px;
    }
    h2 { font-size: 74px; font-weight: 900; line-height: 1.08; }
    p { font-size: 35px; color: #B9C3D1; }
    img.phone { height: 1040px; border-radius: 42px; border: 5px solid #F5C45E; }
  </style></head><body><div class="wrap">
    <div class="badge" style="font-size:24px;">iPhone 11 · iPad · Android</div>
    <h2>Ідеально на iPhone 11</h2>
    <img class="shot phone" src="${shotIphone}">
    <p>Виріз notch · Подвійний тап ±10 с · AirPods Media Session · Офлайн PWA</p>
  </div></body></html>`,

  `<!doctype html><html lang="uk"><head><style>${baseCss}
    .wrap {
      width: 1080px; height: 1920px; padding: 120px 60px;
      background: #F6F4EF; color: #16191D;
      display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 40px;
    }
    .badge { background: rgba(27,82,189,0.12); color: #1B52BD; border-color: rgba(27,82,189,0.35); }
    h2 { font-size: 72px; font-weight: 900; line-height: 1.1; color: #16191D; }
    p { font-size: 36px; color: #4A5260; }
    img.shot { width: 960px; border-color: #D0CDC2; }
    .pill { background: #FFF; border-color: #D0CDC2; color: #16191D; }
    .pill-accent { background: #1E54C7; border-color: #1E54C7; color: #FFF; }
  </style></head><body><div class="wrap">
    <div class="badge" style="font-size:24px;">Windows · Linux · Android</div>
    <h2>Світла й темна теми.<br>Нативні збірки</h2>
    <img class="shot" src="${shotLight}">
    <div class="pill-row" style="font-size:28px; justify-content:center;">
      <span class="pill pill-accent">Android .APK</span>
      <span class="pill">Windows .EXE</span>
      <span class="pill">Linux .AppImage</span>
    </div>
  </div></body></html>`,

  `<!doctype html><html lang="uk"><head><style>${baseCss}
    .wrap {
      width: 1080px; height: 1920px; padding: 110px 60px;
      background: radial-gradient(circle at 50% 25%, #1D3154 0%, #111315 65%);
      display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 38px;
    }
    h2 { font-size: 78px; font-weight: 900; line-height: 1.08; }
    .cta {
      background: #1E54C7; color: #FFF; padding: 28px 54px; border-radius: 18px;
      font-size: 40px; font-weight: 900; box-shadow: 0 20px 50px rgba(30,84,199,0.55);
    }
    img.shot { width: 960px; }
    p { font-size: 34px; color: #F5C45E; font-weight: 700; }
  </style></head><body><div class="wrap">
    <div class="badge" style="font-size:24px;">Безкоштовно · GitHub</div>
    <h2>Завантажуйте<br>«Видиво» зараз</h2>
    <img class="shot" src="${shotSite}">
    <div class="cta">Завантажити Видиво ↓</div>
    <p>Пряме посилання — в описі та закріпленому коментарі!</p>
  </div></body></html>`,
];

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--disable-gpu', '--no-sandbox'],
});

const page = await browser.newPage();

async function capture(html, width, height, outPath) {
  await page.setViewportSize({ width, height });
  await page.setContent(html, { waitUntil: 'load' });
  await page.waitForTimeout(80);
  await page.screenshot({ path: outPath, type: 'png' });
}

await capture(thumbnailHtml, 1280, 720, path.join(promoDir, 'vydyvo-youtube-thumbnail-uk.png'));

for (let i = 0; i < slides169.length; i++) {
  await capture(slides169[i], 1920, 1080, path.join(frames169, `slide-${i + 1}.png`));
}
for (let i = 0; i < slides916.length; i++) {
  await capture(slides916[i], 1080, 1920, path.join(frames916, `slide-${i + 1}.png`));
}

await browser.close();
console.log('Rendered YouTube thumbnail + 5x 1080p slides + 5x 9:16 Shorts slides!');
