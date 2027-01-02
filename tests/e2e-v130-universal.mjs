import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE = 'http://127.0.0.1:4173';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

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

const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
attachErrorListeners(page, 'player');

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForFunction(() => {
  const v = document.getElementById('video-el');
  return (
    v &&
    v.readyState >= 2 &&
    typeof window.__vydyvoOpenExternal === 'function' &&
    typeof window.dashjs === 'object' &&
    typeof window.mpegts === 'object'
  );
}, { timeout: 15000 });

// 1. MPEG-DASH (.mpd) playback via local dash.js
await page.evaluate(() => {
  window.__vydyvoOpenExternal('http://127.0.0.1:4173/media/dash/carpathians.mpd', 'Карпати (MPEG-DASH)');
});
await page.waitForFunction(() => {
  const v = document.getElementById('video-el');
  return v && v.readyState >= 2 && v.videoWidth === 1280;
}, { timeout: 15000 });
await page.evaluate(async () => {
  const v = document.getElementById('video-el');
  v.muted = true;
  v.currentTime = 0.5;
  await v.play();
});
await page.waitForTimeout(1100);
const dashMetrics = await page.evaluate(() => {
  const v = document.getElementById('video-el');
  return {
    readyState: v.readyState,
    currentTime: v.currentTime,
    videoWidth: v.videoWidth,
    videoHeight: v.videoHeight,
    badge: document.getElementById('video-stats')?.textContent?.trim() || '',
  };
});
assert.ok(dashMetrics.readyState >= 2, `DASH readyState too low: ${dashMetrics.readyState}`);
assert.ok(dashMetrics.currentTime > 0.9, `DASH playback did not advance: ${dashMetrics.currentTime}`);
assert.ok(dashMetrics.badge.includes('DASH'), `Expected DASH badge, got: ${dashMetrics.badge}`);
console.log('[PASS] 1. MPEG-DASH (.mpd) playback via local dash.js:', dashMetrics);

// 2. FLV (.flv) playback via local mpegts.js
await page.evaluate(() => {
  window.__vydyvoOpenExternal('http://127.0.0.1:4173/media/sample-carpathians.flv', 'Карпати (FLV)');
});
await page.waitForFunction(() => {
  const v = document.getElementById('video-el');
  return v && v.readyState >= 1 && v.videoWidth === 1280;
}, { timeout: 15000 });
await page.waitForTimeout(300);
const flvMetrics = await page.evaluate(() => {
  const v = document.getElementById('video-el');
  return {
    readyState: v.readyState,
    videoWidth: v.videoWidth,
    videoHeight: v.videoHeight,
    badge: document.getElementById('video-stats')?.textContent?.trim() || '',
  };
});
assert.ok(flvMetrics.readyState >= 1, `FLV readyState too low: ${flvMetrics.readyState}`);
assert.equal(flvMetrics.videoWidth, 1280, `Expected FLV videoWidth === 1280, got: ${flvMetrics.videoWidth}`);
assert.ok(flvMetrics.badge.includes('FLV'), `Expected FLV badge, got: ${flvMetrics.badge}`);
console.log('[PASS] 2. FLV (.flv) playback via local mpegts.js:', flvMetrics);

// 3. MPEG-TS (.ts) playback via local mpegts.js
await page.evaluate(() => {
  window.__vydyvoOpenExternal('http://127.0.0.1:4173/media/sample-carpathians.ts', 'Карпати (MPEG-TS)');
});
await page.waitForFunction(() => {
  const v = document.getElementById('video-el');
  const badge = document.getElementById('video-stats')?.textContent?.trim() || '';
  return v && v.readyState >= 1 && badge.includes('TS');
}, { timeout: 15000 });
await page.waitForTimeout(300);
const tsMetrics = await page.evaluate(() => {
  const v = document.getElementById('video-el');
  return {
    readyState: v.readyState,
    videoWidth: v.videoWidth,
    videoHeight: v.videoHeight,
    badge: document.getElementById('video-stats')?.textContent?.trim() || '',
  };
});
assert.ok(tsMetrics.readyState >= 1, `MPEG-TS readyState too low: ${tsMetrics.readyState}`);
assert.ok(tsMetrics.badge.includes('TS'), `Expected TS badge, got: ${tsMetrics.badge}`);
console.log('[PASS] 3. MPEG-TS (.ts) playback via local mpegts.js:', tsMetrics);

// 4. Playlists import (.m3u and .xspf) via #file-video-input
const initialPlaylistCount = await page.locator('#playlist-list .playlist-item').count();

await page.setInputFiles('#file-video-input', path.join(root, 'media/sample-playlist.m3u'));
await page.waitForFunction(
  (prev) => document.querySelectorAll('#playlist-list .playlist-item').length >= prev + 2,
  initialPlaylistCount,
  { timeout: 10000 },
);
const afterM3u = await page.evaluate(() =>
  Array.from(document.querySelectorAll('#playlist-list .playlist-item-title')).map((el) => el.textContent.trim()),
);
assert.ok(afterM3u.some((t) => t.includes('Карпати (HLS потік)')), `M3U track 1 missing: ${afterM3u}`);
assert.ok(afterM3u.some((t) => t.includes('Вечірній Київ (MP4)')), `M3U track 2 missing: ${afterM3u}`);
console.log('[PASS] 4a. M3U playlist import added tracks:', afterM3u.length);

const beforeXspfCount = afterM3u.length;
await page.setInputFiles('#file-video-input', path.join(root, 'media/sample-playlist.xspf'));
await page.waitForFunction(
  (prev) => document.querySelectorAll('#playlist-list .playlist-item').length >= prev + 1,
  beforeXspfCount,
  { timeout: 10000 },
);
const afterXspf = await page.evaluate(() =>
  Array.from(document.querySelectorAll('#playlist-list .playlist-item-title')).map((el) => el.textContent.trim()),
);
assert.ok(afterXspf.some((t) => t.includes('Степові обрії (XSPF)')), `XSPF track missing: ${afterXspf}`);
console.log('[PASS] 4b. XSPF playlist import added track:', afterXspf.length);

// Ensure a clean MP4 is loaded & paused for deterministic subtitle cue verification
await page.evaluate(() => {
  window.__vydyvoOpenExternal('http://127.0.0.1:4173/media/carpathians-dawn.mp4', 'Карпати на світанку (MP4)');
});
await page.waitForFunction(() => {
  const v = document.getElementById('video-el');
  return v && v.readyState >= 2 && v.duration > 10;
}, { timeout: 15000 });
await page.evaluate(() => {
  const v = document.getElementById('video-el');
  v.pause();
});

// 5a. TTML (.ttml) subtitles
await page.setInputFiles('#file-subtitle-input', path.join(root, 'media/sample-subtitles.ttml'));
await page.evaluate(() => {
  const v = document.getElementById('video-el');
  v.pause();
  v.currentTime = 2.0;
});
await page.waitForTimeout(300);
const ttmlText = await page.evaluate(() => document.getElementById('subtitle-layer')?.innerText.trim() || '');
assert.ok(ttmlText.includes('Підтримка стандарту TTML / DFXP'), `TTML subtitle did not render: "${ttmlText}"`);
assert.ok(!ttmlText.includes('<p') && !ttmlText.includes('</p>'), `Raw XML leaked in TTML: "${ttmlText}"`);
console.log('[PASS] 5a. TTML (.ttml) Cyrillic subtitle rendered:', ttmlText.replace(/\n/g, ' / '));

// 5b. LRC (.lrc) synced lyrics
await page.setInputFiles('#file-subtitle-input', path.join(root, 'media/sample-lyrics.lrc'));
await page.evaluate(() => {
  const v = document.getElementById('video-el');
  v.pause();
  v.currentTime = 2.0;
});
await page.waitForTimeout(300);
const lrcText = await page.evaluate(() => document.getElementById('subtitle-layer')?.innerText.trim() || '');
assert.ok(lrcText.includes('Тихий ранок прокидається над горами'), `LRC lyrics did not render: "${lrcText}"`);
assert.ok(!lrcText.includes('[00:'), `Raw LRC timestamps leaked: "${lrcText}"`);
console.log('[PASS] 5b. LRC (.lrc) Cyrillic synced lyrics rendered:', lrcText.replace(/\n/g, ' / '));

// 5c. MicroDVD (.sub) subtitles
await page.setInputFiles('#file-subtitle-input', path.join(root, 'media/sample-microdvd.sub'));
await page.evaluate(() => {
  const v = document.getElementById('video-el');
  v.pause();
  v.currentTime = 2.0;
});
await page.waitForTimeout(300);
const subText = await page.evaluate(() => document.getElementById('subtitle-layer')?.innerText.trim() || '');
assert.ok(subText.includes('Перевірка MicroDVD (.sub) у плеєрі «Видиво»'), `MicroDVD subtitle did not render: "${subText}"`);
assert.ok(!subText.includes('{12}'), `Raw MicroDVD frame markers leaked: "${subText}"`);
console.log('[PASS] 5c. MicroDVD (.sub) Cyrillic subtitle rendered:', subText.replace(/\n/g, ' / '));

// 6. Live Codec Diagnostics Modal (#formats-dialog)
await page.click('#btn-settings');
await page.waitForTimeout(150);
await page.click('#btn-open-formats');
await page.waitForTimeout(200);
const diagInfo = await page.evaluate(() => {
  const dlg = document.getElementById('formats-dialog');
  const rows = Array.from(document.querySelectorAll('#formats-table-body tr')).map((tr) =>
    tr.textContent.replace(/\s+/g, ' ').trim(),
  );
  return { open: Boolean(dlg?.open), rowCount: rows.length, sample: rows.slice(0, 4) };
});
assert.equal(diagInfo.open, true, '#formats-dialog did not open');
assert.ok(diagInfo.rowCount >= 10, `Expected >= 10 diagnostic rows, got: ${diagInfo.rowCount}`);
await page.screenshot({ path: path.join(root, 'proof/09-v130-formats-dialog.png') });
await page.keyboard.press('Escape');
await page.waitForTimeout(150);
const dialogClosed = await page.evaluate(() => !document.getElementById('formats-dialog')?.open);
assert.equal(dialogClosed, true, '#formats-dialog did not close on Escape');
console.log('[PASS] 6. Live codec diagnostics #formats-dialog:', {
  rowCount: diagInfo.rowCount,
  closedOnEscape: dialogClosed,
  screenshot: 'proof/09-v130-formats-dialog.png',
});

// 7. Official website check (macOS card + central #btn-hero-download)
const sitePage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
attachErrorListeners(sitePage, 'website');
await sitePage.goto(`${BASE}/website/index.html`, { waitUntil: 'networkidle' });
const siteCheck = await sitePage.evaluate(() => {
  const heroBtn = document.getElementById('btn-hero-download');
  const headings = Array.from(document.querySelectorAll('h3')).map((h) => h.textContent.trim());
  const macHeading = headings.find((t) => /macOS/i.test(t)) || null;
  const macCard = macHeading
    ? Array.from(document.querySelectorAll('h3')).find((h) => /macOS/i.test(h.textContent))?.closest('article, .platform-card, .card')
    : null;
  return {
    heroBtnExists: Boolean(heroBtn),
    heroBtnText: heroBtn?.textContent?.trim() || '',
    macHeading,
    macCardVisible: Boolean(macCard && macCard.getBoundingClientRect().height > 0),
  };
});
assert.equal(siteCheck.heroBtnExists, true, '#btn-hero-download missing on website');
assert.ok(siteCheck.macHeading, 'macOS card heading missing on website');
assert.equal(siteCheck.macCardVisible, true, 'macOS card is not visible on website');
console.log('[PASS] 7. Official website verified (macOS card + #btn-hero-download):', siteCheck);

assert.equal(errors.length, 0, `Errors encountered (${errors.length}):\n${errors.join('\n')}`);
await browser.close();
console.log('ALL v1.3.0 UNIVERSAL FORMATS, PLAYLISTS, SUBTITLES, DIAGNOSTICS & WEBSITE E2E CHECKS PASSED WITH 0 ERRORS!');
