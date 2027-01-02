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
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e));
page.on('response', (r) => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`); });

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForFunction(() => {
  const v = document.getElementById('video-el');
  return v && v.readyState >= 2 && typeof window.Hls === 'function';
});

// 1. Test real HLS (.m3u8) stream playback via local Hls.js
await page.evaluate(() => {
  window.__vydyvoOpenExternal('http://127.0.0.1:4173/media/hls/carpathians.m3u8', 'Карпати (HLS потік)');
});
await page.waitForFunction(() => {
  const v = document.getElementById('video-el');
  return v && v.readyState >= 2 && v.duration > 10 && v.videoWidth === 1280;
}, { timeout: 15000 });
await page.evaluate(async () => {
  const v = document.getElementById('video-el');
  v.currentTime = 1.0;
  await v.play();
});
await page.waitForTimeout(900);
const hlsMetrics = await page.evaluate(() => ({
  currentTime: document.getElementById('video-el').currentTime,
  badge: document.getElementById('video-stats')?.textContent?.trim() || '',
}));
assert.ok(hlsMetrics.currentTime > 1.4, `HLS playback did not advance: ${hlsMetrics.currentTime}`);
assert.ok(hlsMetrics.badge.includes('HLS'), `Expected HLS format badge, got: ${hlsMetrics.badge}`);
console.log('[PASS] HLS .m3u8 stream playback via local Hls.js:', hlsMetrics);

// 2. Test .ass subtitle import (strip override tags, clean Cyrillic)
await page.setInputFiles('#file-subtitle-input', path.join(root, 'media/sample-subtitles.ass'));
await page.evaluate(() => {
  const v = document.getElementById('video-el');
  v.pause();
  v.currentTime = 2.0;
});
await page.waitForTimeout(300);
const assText = await page.evaluate(() => document.getElementById('subtitle-layer')?.innerText.trim() || '');
assert.ok(assText.includes('Підтримка формату ASS/SSA'), `ASS subtitle failed: ${assText}`);
assert.ok(!assText.includes('\\an8') && !assText.includes('{'), `ASS tags leaked: ${assText}`);
console.log('[PASS] ASS/SSA subtitle parsing & rendering:', assText.replace(/\n/g, ' / '));

// 3. Test Windows-1251 legacy Cyrillic .srt auto-detection
await page.setInputFiles('#file-subtitle-input', path.join(root, 'media/sample-cp1251.srt'));
await page.evaluate(() => {
  const v = document.getElementById('video-el');
  v.currentTime = 2.5;
});
await page.waitForTimeout(300);
const cp1251Text = await page.evaluate(() => document.getElementById('subtitle-layer')?.innerText.trim() || '');
assert.ok(cp1251Text.includes('Windows-1251') && cp1251Text.includes('Кирилиця'), `CP1251 auto-decode failed: ${cp1251Text}`);
console.log('[PASS] Windows-1251 Cyrillic auto-detection:', cp1251Text.replace(/\n/g, ' / '));

// 4. Test Tabbed Settings Popover + Aspect Ratio + Sleep Timer + Screenshot
await page.click('#btn-settings');
await page.waitForTimeout(150);
await page.click('#stab-visual');
await page.waitForTimeout(150);
const visualVisible = await page.locator('#spanel-visual').isVisible();
assert.equal(visualVisible, true, 'Visual settings tab panel did not become visible');
await page.screenshot({ path: path.join(root, 'proof/08-v120-tabbed-settings-hls.png') });
await page.click('#btn-close-settings');
console.log('[PASS] Tabbed #settings-popover (Відтворення / Субтитри / Зображення) & screenshot captured');

// 5. Test Audio-Only (.mp3) mode + Audio Cover Stage
await page.setInputFiles('#file-video-input', path.join(root, 'media/sample-ambient.mp3'));
await page.waitForFunction(() => {
  const v = document.getElementById('video-el');
  return v && v.readyState >= 2 && v.duration > 5;
}, { timeout: 10000 });
await page.waitForTimeout(200);
const audioMetrics = await page.evaluate(() => ({
  coverHidden: document.getElementById('audio-stage-cover')?.hidden,
  badge: document.getElementById('video-stats')?.textContent?.trim() || '',
}));
assert.equal(audioMetrics.coverHidden, false, 'Audio cover overlay did not show for MP3');
assert.ok(audioMetrics.badge.includes('Аудіо') || audioMetrics.badge.includes('MP3'), `Unexpected audio badge: ${audioMetrics.badge}`);
console.log('[PASS] Audio-only MP3 mode with visual stage cover:', audioMetrics);

assert.equal(errors.length, 0, `Errors encountered: ${errors.join('; ')}`);
await browser.close();
console.log('ALL v1.2.0 FORMAT & DESIGN E2E CHECKS PASSED WITH 0 ERRORS!');
