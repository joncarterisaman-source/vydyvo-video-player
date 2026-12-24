import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE = 'http://127.0.0.1:4173';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required'],
});

const consoleErrors = [];
const pageErrors = [];
const httpErrors = [];

const context = await browser.newContext({
  viewport: { width: 414, height: 896 }, // iPhone 11 portrait
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('response', (r) => { if (r.status() >= 400) httpErrors.push(`${r.status()} ${r.url()}`); });

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForFunction(() => {
  const v = document.getElementById('video-el');
  return v && v.readyState >= 2 && v.duration > 10;
});

// 1. Check iPhone 11 & PWA metadata + playsinline
const metaInfo = await page.evaluate(() => {
  const video = document.getElementById('video-el');
  return {
    viewport: document.querySelector('meta[name="viewport"]')?.content || '',
    appleCapable: document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.content || '',
    appleTitle: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content || '',
    appleIcon: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href') || '',
    manifest: document.querySelector('link[rel="manifest"]')?.getAttribute('href') || '',
    playsinline: video?.hasAttribute('playsinline'),
    webkitPlaysinline: video?.hasAttribute('webkit-playsinline'),
    airplay: video?.getAttribute('x-webkit-airplay'),
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
});
assert.ok(metaInfo.viewport.includes('viewport-fit=cover'), 'viewport-fit=cover missing');
assert.equal(metaInfo.appleCapable, 'yes');
assert.equal(metaInfo.appleTitle, 'Видиво');
assert.ok(metaInfo.appleIcon.includes('apple-touch-icon-180.png'));
assert.equal(metaInfo.manifest, 'manifest.webmanifest');
assert.equal(metaInfo.playsinline, true);
assert.equal(metaInfo.webkitPlaysinline, true);
assert.equal(metaInfo.airplay, 'allow');
assert.equal(metaInfo.overflowX, 0, 'iPhone 11 portrait horizontal overflow');

// 2. Verify live playback + Ukrainian subtitles on iPhone 11 portrait
await page.evaluate(async () => {
  const v = document.getElementById('video-el');
  v.currentTime = 2.0;
  await v.play();
});
await page.waitForTimeout(800);
const iphonePlay = await page.evaluate(() => {
  const v = document.getElementById('video-el');
  return {
    currentTime: v.currentTime,
    subtitle: document.getElementById('subtitle-layer')?.innerText.trim() || '',
  };
});
assert.ok(iphonePlay.currentTime > 2.4, `Expected playback progress on iPhone 11, got ${iphonePlay.currentTime}`);
assert.ok(iphonePlay.subtitle.includes('Карпат'), `Expected Ukrainian subtitle on iPhone 11, got: ${iphonePlay.subtitle}`);
await page.screenshot({ path: path.join(root, 'proof/05-iphone11-portrait.png') });

// 3. Verify iPhone 11 landscape (896x414) — zero overflow
await page.setViewportSize({ width: 896, height: 414 });
await page.waitForTimeout(250);
const landscapeOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
assert.equal(landscapeOverflow, 0, 'iPhone 11 landscape horizontal overflow');

// 4. Verify iPad Air/Pro portrait (820x1180)
await page.setViewportSize({ width: 820, height: 1180 });
await page.waitForTimeout(250);
const ipadOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
assert.equal(ipadOverflow, 0, 'iPad portrait horizontal overflow');
await page.screenshot({ path: path.join(root, 'proof/06-ipad-portrait.png') });

// 5. Verify Service Worker registers cleanly without breaking Range requests
const swState = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker?.ready;
  return Boolean(reg && reg.active);
});
assert.equal(swState, true, 'Service Worker did not activate');

// Check Range 206 still works after SW activation
const rangeStatus = await page.evaluate(async () => {
  const res = await fetch('/media/carpathians-dawn.mp4', { headers: { Range: 'bytes=0-1023' } });
  return res.status;
});
assert.equal(rangeStatus, 206, 'Range 206 broken under Service Worker');

assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join('; ')}`);
assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join('; ')}`);
assert.equal(httpErrors.length, 0, `HTTP errors: ${httpErrors.join('; ')}`);

await browser.close();
console.log('PASS: iPhone 11 (portrait + landscape), iPad, PWA manifest + SW + Range 206 — 0 errors!');
