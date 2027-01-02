import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const BASE = 'http://127.0.0.1:4173';

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required', '--disable-gpu', '--no-sandbox'],
});

const errors = [];
const attachErrorListeners = (page, label) => {
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[${label}] console.error: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`[${label}] pageerror: ${e}`));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`[${label}] HTTP ${r.status()}: ${r.url()}`);
  });
};

try {
  // =========================================================================
  // 1. /legacy/ (Епоха 2009–2017: чистий ES5, без ESM/CSS-змінних)
  // =========================================================================
  const legacyPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  attachErrorListeners(legacyPage, 'legacy');

  const legacyRes = await legacyPage.goto(`${BASE}/legacy/`, { waitUntil: 'networkidle' });
  assert.equal(legacyRes.status(), 200, `/legacy/ returned HTTP ${legacyRes.status()}`);

  await legacyPage.waitForFunction(() => {
    const v = document.getElementById('legacy-video');
    return v && v.readyState >= 1 && v.videoWidth > 0;
  }, { timeout: 15000 });

  await legacyPage.evaluate(() => {
    const v = document.getElementById('legacy-video');
    v.muted = true;
  });
  const tBefore = await legacyPage.evaluate(() => document.getElementById('legacy-video').currentTime);
  await legacyPage.click('#legacy-btn-play');
  await legacyPage.waitForFunction(
    (start) => document.getElementById('legacy-video').currentTime > start + 0.35,
    tBefore,
    { timeout: 8000 },
  );
  const legacyPlayMetrics = await legacyPage.evaluate(() => {
    const v = document.getElementById('legacy-video');
    return {
      videoWidth: v.videoWidth,
      videoHeight: v.videoHeight,
      readyState: v.readyState,
      currentTime: Number(v.currentTime.toFixed(3)),
      title: document.getElementById('legacy-video-title')?.textContent?.trim(),
    };
  });
  assert.ok(legacyPlayMetrics.videoWidth > 0, `Legacy videoWidth <= 0: ${legacyPlayMetrics.videoWidth}`);
  assert.ok(legacyPlayMetrics.currentTime > tBefore + 0.35, `Legacy currentTime did not advance`);

  // Перемикання швидкості на 1.5x
  await legacyPage.selectOption('#legacy-speed', '1.5');
  const legacyRate = await legacyPage.evaluate(() => document.getElementById('legacy-video').playbackRate);
  assert.equal(legacyRate, 1.5, `Expected legacy playbackRate === 1.5, got ${legacyRate}`);

  // Перемикання плейлиста на друге відео
  const secondTrackBtn = legacyPage.locator('#legacy-playlist .legacy-track-btn').nth(1);
  await secondTrackBtn.click();
  await legacyPage.waitForFunction(() => {
    const title = document.getElementById('legacy-video-title')?.textContent?.trim() || '';
    const v = document.getElementById('legacy-video');
    return title.includes('Вечірній Київ') && v && v.readyState >= 1 && v.videoWidth > 0;
  }, { timeout: 15000 });
  const secondTrackInfo = await legacyPage.evaluate(() => {
    const v = document.getElementById('legacy-video');
    return {
      title: document.getElementById('legacy-video-title')?.textContent?.trim(),
      videoWidth: v.videoWidth,
      playbackRate: v.playbackRate,
    };
  });
  assert.ok(secondTrackInfo.title.includes('Вечірній Київ'), `Legacy track switch failed: ${secondTrackInfo.title}`);
  assert.equal(secondTrackInfo.playbackRate, 1.5, `Legacy speed did not persist across track switch: ${secondTrackInfo.playbackRate}`);
  await legacyPage.close();
  console.log('[PASS] 1. /legacy/ (2009–2017):', { legacyPlayMetrics, legacyRate, secondTrackInfo });

  // =========================================================================
  // 2. /retro/ (Епоха 1993–2008: чистий HTML 3.2/4.01, 0 JS, 0 CSS)
  // =========================================================================
  const retroPage = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  attachErrorListeners(retroPage, 'retro');

  const retroRes = await retroPage.goto(`${BASE}/retro/`, { waitUntil: 'networkidle' });
  assert.equal(retroRes.status(), 200, `/retro/ returned HTTP ${retroRes.status()}`);

  const retroAudit = await retroPage.evaluate(() => {
    const scripts = document.querySelectorAll('script').length;
    const stylesheets = document.querySelectorAll('link[rel="stylesheet"]').length;
    const styles = document.querySelectorAll('style').length;
    const hrefs = Array.from(document.querySelectorAll('a[href]')).map((a) => ({
      href: a.getAttribute('href'),
      absUrl: a.href,
    }));
    return { scripts, stylesheets, styles, hrefs };
  });
  assert.equal(retroAudit.scripts, 0, `/retro/ must have 0 <script> tags, found ${retroAudit.scripts}`);
  assert.equal(retroAudit.stylesheets, 0, `/retro/ must have 0 <link rel="stylesheet"> tags, found ${retroAudit.stylesheets}`);
  assert.equal(retroAudit.styles, 0, `/retro/ must have 0 <style> tags, found ${retroAudit.styles}`);

  const mediaAndPlaylistLinks = retroAudit.hrefs.filter(
    (l) => l.href.startsWith('../media/') || l.href === 'stream.m3u' || l.href === 'stream.pls',
  );
  assert.ok(mediaAndPlaylistLinks.some((l) => l.href === 'stream.m3u'), '/retro/ missing stream.m3u link');
  assert.ok(mediaAndPlaylistLinks.some((l) => l.href === 'stream.pls'), '/retro/ missing stream.pls link');
  assert.ok(mediaAndPlaylistLinks.length >= 15, `Expected >= 15 direct media/playlist links in /retro/, got ${mediaAndPlaylistLinks.length}`);

  for (const link of mediaAndPlaylistLinks) {
    const resp = await fetch(link.absUrl, { method: 'GET' });
    assert.equal(resp.status, 200, `/retro/ link ${link.href} (${link.absUrl}) returned HTTP ${resp.status}`);
    await resp.body?.cancel();
  }
  await retroPage.close();
  console.log('[PASS] 2. /retro/ (1993–2008):', {
    scripts: retroAudit.scripts,
    stylesheets: retroAudit.stylesheets,
    verifiedLinks200: mediaAndPlaylistLinks.length,
  });

  // =========================================================================
  // 3. Modern Web (/): <noscript>, <script nomodule>, Smart TV, #shortcuts-dialog
  // =========================================================================
  const rawIndexHtml = await (await fetch(`${BASE}/`)).text();
  assert.ok(
    /<noscript>[\s\S]*retro\/index\.html[\s\S]*<\/noscript>/i.test(rawIndexHtml),
    'Modern / missing <noscript> link to retro/index.html',
  );
  assert.ok(/<script\s+nomodule\b/i.test(rawIndexHtml), 'Modern / missing <script nomodule> fallback');

  const modernPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  attachErrorListeners(modernPage, 'modern');

  const modernRes = await modernPage.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  assert.equal(modernRes.status(), 200, `/ returned HTTP ${modernRes.status()}`);
  await modernPage.waitForFunction(() => {
    const v = document.getElementById('video-el');
    return v && v.readyState >= 2 && v.videoWidth === 1280;
  }, { timeout: 15000 });

  // Перевірка Smart TV пульта: ChannelDown -> 2-ге відео, ChannelUp -> 1-ше відео
  const initialTitle = await modernPage.locator('#video-title').textContent();
  await modernPage.evaluate(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ChannelDown', bubbles: true, cancelable: true }));
  });
  await modernPage.waitForFunction(
    (prev) => document.getElementById('video-title')?.textContent?.trim() !== prev.trim(),
    initialTitle,
    { timeout: 8000 },
  );
  const titleAfterChDown = (await modernPage.locator('#video-title').textContent()).trim();

  await modernPage.evaluate(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ChannelUp', bubbles: true, cancelable: true }));
  });
  await modernPage.waitForFunction(
    (expected) => document.getElementById('video-title')?.textContent?.trim() === expected.trim(),
    initialTitle,
    { timeout: 8000 },
  );
  const titleAfterChUp = (await modernPage.locator('#video-title').textContent()).trim();
  assert.equal(titleAfterChUp, initialTitle.trim(), 'ChannelUp did not switch back to previous video');

  // Перевірка Smart TV ColorF0Red (перемикач субтитрів)
  const ccBefore = await modernPage.locator('#btn-cc').getAttribute('aria-pressed');
  await modernPage.evaluate(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ColorF0Red', bubbles: true, cancelable: true }));
  });
  await modernPage.waitForTimeout(150);
  const ccAfter = await modernPage.locator('#btn-cc').getAttribute('aria-pressed');
  assert.notEqual(ccAfter, ccBefore, `ColorF0Red did not toggle #btn-cc (stayed ${ccBefore})`);
  // Повернемо субтитри назад
  await modernPage.evaluate(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ColorF0Red', bubbles: true, cancelable: true }));
  });

  // Перевірка Smart TV ColorF3Blue (діагностика форматів #formats-dialog)
  await modernPage.evaluate(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ColorF3Blue', bubbles: true, cancelable: true }));
  });
  await modernPage.waitForTimeout(150);
  const formatsOpenedByBlue = await modernPage.evaluate(() => Boolean(document.getElementById('formats-dialog')?.open));
  assert.equal(formatsOpenedByBlue, true, 'ColorF3Blue did not open #formats-dialog');
  await modernPage.keyboard.press('Escape');
  await modernPage.waitForTimeout(150);
  const formatsClosedByEsc = await modernPage.evaluate(() => !document.getElementById('formats-dialog')?.open);
  assert.equal(formatsClosedByEsc, true, 'Escape did not close #formats-dialog');

  // Перевірка #shortcuts-dialog на наявність секцій Gamepad та Smart TV
  await modernPage.click('#btn-shortcuts');
  await modernPage.waitForTimeout(150);
  const shortcutsCheck = await modernPage.evaluate(() => {
    const dlg = document.getElementById('shortcuts-dialog');
    const headings = Array.from(dlg.querySelectorAll('.shortcuts-group-title')).map((el) => el.textContent.trim());
    return {
      open: Boolean(dlg?.open),
      headings,
      hasGamepad: headings.some((h) => /Геймпад|Gamepad/i.test(h)),
      hasSmartTv: headings.some((h) => /Smart TV/i.test(h)),
    };
  });
  assert.equal(shortcutsCheck.open, true, '#shortcuts-dialog did not open');
  assert.equal(shortcutsCheck.hasGamepad, true, `Gamepad section missing in #shortcuts-dialog: ${shortcutsCheck.headings}`);
  assert.equal(shortcutsCheck.hasSmartTv, true, `Smart TV section missing in #shortcuts-dialog: ${shortcutsCheck.headings}`);
  await modernPage.keyboard.press('Escape');
  await modernPage.close();
  console.log('[PASS] 3. Modern Web (/):', {
    noscriptRetro: true,
    scriptNomodule: true,
    smartTvRemote: { titleAfterChDown, titleAfterChUp, ccToggled: `${ccBefore}->${ccAfter}`, formatsOpenedByBlue, formatsClosedByEsc },
    shortcutsCheck,
  });

  // =========================================================================
  // 4. Офіційний вебсайт (/website/): центр #btn-hero-download, нові картки, UA/EN
  // =========================================================================
  const sitePage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  attachErrorListeners(sitePage, 'website');

  const siteRes = await sitePage.goto(`${BASE}/website/`, { waitUntil: 'networkidle' });
  assert.equal(siteRes.status(), 200, `/website/ returned HTTP ${siteRes.status()}`);

  const siteMetricsUk = await sitePage.evaluate(() => {
    const btn = document.getElementById('btn-hero-download');
    const container = btn?.closest('.hero-download-center') || btn?.parentElement;
    const btnRect = btn.getBoundingClientRect();
    const contRect = container.getBoundingClientRect();
    const viewportCenter = window.innerWidth / 2;
    const btnCenter = btnRect.left + btnRect.width / 2;
    const contCenter = contRect.left + contRect.width / 2;

    const cards = Array.from(document.querySelectorAll('.platform-card')).map((card) => ({
      title: card.querySelector('h3')?.textContent?.trim() || '',
      text: card.textContent.replace(/\s+/g, ' ').trim(),
      visible: card.getBoundingClientRect().height > 0,
      links: Array.from(card.querySelectorAll('a[href]')).map((a) => a.getAttribute('href')),
    }));

    return {
      lang: document.documentElement.lang,
      heroTitle: document.querySelector('h1')?.textContent?.trim() || '',
      deltaViewportPx: Number(Math.abs(btnCenter - viewportCenter).toFixed(2)),
      deltaContainerPx: Number(Math.abs(btnCenter - contCenter).toFixed(2)),
      cardCount: cards.length,
      hasBsdUnixCard: cards.some((c) => c.visible && /BSD.*Solaris.*AIX.*Plan 9/i.test(c.title)),
      hasSmartTvConsoleCard: cards.some((c) => c.visible && /Smart TV/i.test(c.title) && /консол/i.test(c.title)),
      hasLegacyRetroCard: cards.some(
        (c) =>
          c.visible &&
          /Класичні та Ретро-системи/i.test(c.title) &&
          c.links.some((h) => h.includes('legacy/')) &&
          c.links.some((h) => h.includes('retro/')),
      ),
      hasTerminalDockerCard: cards.some((c) => c.visible && /Термінал/i.test(c.title) && /Docker/i.test(c.title)),
    };
  });

  assert.ok(siteMetricsUk.deltaViewportPx <= 2, `#btn-hero-download not centered in viewport: delta=${siteMetricsUk.deltaViewportPx}px`);
  assert.ok(siteMetricsUk.deltaContainerPx <= 2, `#btn-hero-download not centered in container: delta=${siteMetricsUk.deltaContainerPx}px`);
  assert.equal(siteMetricsUk.hasBsdUnixCard, true, 'Missing BSD/Unix/Solaris/AIX/Plan 9 card');
  assert.equal(siteMetricsUk.hasSmartTvConsoleCard, true, 'Missing Smart TV/Consoles card');
  assert.equal(siteMetricsUk.hasLegacyRetroCard, true, 'Missing Legacy/Retro (/legacy/ & /retro/) card');
  assert.equal(siteMetricsUk.hasTerminalDockerCard, true, 'Missing Terminal/Docker card');

  // Перемикання мови UA -> EN -> UA
  await sitePage.click('#btn-lang');
  await sitePage.waitForTimeout(150);
  const enState = await sitePage.evaluate(() => ({
    lang: document.documentElement.lang,
    btnText: document.getElementById('btn-lang')?.textContent?.trim(),
    heroTitle: document.querySelector('h1')?.textContent?.trim(),
    legacyCardTitle: document.querySelector('[data-i18n="cardLegacyTitle"]')?.textContent?.trim(),
    serverCardTitle: document.querySelector('[data-i18n="cardServerTitle"]')?.textContent?.trim(),
  }));
  assert.equal(enState.lang, 'en', `Expected lang="en" after toggle, got ${enState.lang}`);
  assert.notEqual(enState.heroTitle, siteMetricsUk.heroTitle, 'Hero title did not switch to English');
  assert.ok(/Legacy|Retro/i.test(enState.legacyCardTitle || ''), `Legacy card title not translated to EN: ${enState.legacyCardTitle}`);
  assert.ok(/Terminal|Docker/i.test(enState.serverCardTitle || ''), `Terminal/Docker card not translated to EN: ${enState.serverCardTitle}`);

  await sitePage.click('#btn-lang');
  await sitePage.waitForTimeout(150);
  const ukRestored = await sitePage.evaluate(() => ({
    lang: document.documentElement.lang,
    heroTitle: document.querySelector('h1')?.textContent?.trim(),
  }));
  assert.equal(ukRestored.lang, 'uk', `Expected lang="uk" after switching back, got ${ukRestored.lang}`);
  assert.equal(ukRestored.heroTitle, siteMetricsUk.heroTitle, 'Ukrainian hero title did not restore cleanly');

  await sitePage.close();
  console.log('[PASS] 4. Official Website (/website/):', { siteMetricsUk, enState, ukRestored });

  assert.equal(errors.length, 0, `Errors encountered (${errors.length}):\n${errors.join('\n')}`);
  console.log('ALL v1.5.0 ALL-ERAS E2E CHECKS PASSED WITH 0 ERRORS!');
} finally {
  await browser.close();
}
