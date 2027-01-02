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
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  attachErrorListeners(page, 'player');

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => {
    const v = document.getElementById('video-el');
    return v && v.readyState >= 2 && typeof window.__vydyvoOpenExternal === 'function';
  }, { timeout: 15000 });

  // =========================================================================
  // 1. 1983 Standard MIDI / Karaoke (media/sample-melody.kar)
  // =========================================================================
  await page.evaluate(() => {
    window.__vydyvoOpenExternal('http://127.0.0.1:4173/media/sample-melody.kar', 'Мелодія 1983 (MIDI/KAR)');
  });
  await page.waitForFunction(() => {
    const v = document.getElementById('video-el');
    const badge = document.getElementById('video-stats')?.textContent?.trim() || '';
    return v && Number.isFinite(v.duration) && v.duration > 1 && badge.includes('MIDI/KAR 1983');
  }, { timeout: 15000 });
  await page.evaluate(() => {
    const v = document.getElementById('video-el');
    v.pause();
    v.currentTime = 0.8;
  });
  await page.waitForFunction(() => {
    const txt = document.getElementById('subtitle-layer')?.innerText.trim() || '';
    return txt.length > 0 && /[А-Яа-яІіЇїЄєҐґ]/.test(txt);
  }, { timeout: 8000 });
  const karMetrics = await page.evaluate(() => ({
    duration: Number(document.getElementById('video-el').duration.toFixed(3)),
    badge: document.getElementById('video-stats')?.textContent?.trim() || '',
    lyrics: document.getElementById('subtitle-layer')?.innerText.trim() || '',
  }));
  assert.ok(karMetrics.duration > 1, `KAR duration <= 1: ${karMetrics.duration}`);
  assert.ok(karMetrics.badge.includes('MIDI/KAR 1983'), `Expected MIDI/KAR 1983 badge, got: ${karMetrics.badge}`);
  assert.ok(karMetrics.lyrics.includes('червона калина'), `Expected Ukrainian karaoke lyrics, got: "${karMetrics.lyrics}"`);
  console.log('[PASS] 1. 1983 MIDI/KAR + Ukrainian karaoke lyrics:', karMetrics);

  // =========================================================================
  // 2. 1988 Apple/Amiga AIFF (media/sample-classic.aiff)
  // =========================================================================
  await page.evaluate(() => {
    window.__vydyvoOpenExternal('http://127.0.0.1:4173/media/sample-classic.aiff', 'Класика 1988 (AIFF)');
  });
  await page.waitForFunction(() => {
    const v = document.getElementById('video-el');
    const badge = document.getElementById('video-stats')?.textContent?.trim() || '';
    return v && Number.isFinite(v.duration) && v.duration > 1 && badge.includes('AIFF 1988');
  }, { timeout: 15000 });
  const aiffMetrics = await page.evaluate(() => ({
    duration: Number(document.getElementById('video-el').duration.toFixed(3)),
    badge: document.getElementById('video-stats')?.textContent?.trim() || '',
  }));
  assert.ok(aiffMetrics.duration > 1, `AIFF duration <= 1: ${aiffMetrics.duration}`);
  assert.ok(aiffMetrics.badge.includes('AIFF 1988'), `Expected AIFF 1988 badge, got: ${aiffMetrics.badge}`);
  console.log('[PASS] 2. 1988 Apple/Amiga AIFF:', aiffMetrics);

  // =========================================================================
  // 3. 1989 Sun/NeXT μ-law AU (media/sample-sun.au)
  // =========================================================================
  await page.evaluate(() => {
    window.__vydyvoOpenExternal('http://127.0.0.1:4173/media/sample-sun.au', 'Sun Workstation 1989 (AU)');
  });
  await page.waitForFunction(() => {
    const v = document.getElementById('video-el');
    const badge = document.getElementById('video-stats')?.textContent?.trim() || '';
    return v && Number.isFinite(v.duration) && v.duration > 1 && badge.includes('Sun AU 1989');
  }, { timeout: 15000 });
  const auMetrics = await page.evaluate(() => ({
    duration: Number(document.getElementById('video-el').duration.toFixed(3)),
    badge: document.getElementById('video-stats')?.textContent?.trim() || '',
  }));
  assert.ok(auMetrics.duration > 1, `Sun AU duration <= 1: ${auMetrics.duration}`);
  assert.ok(auMetrics.badge.includes('Sun AU 1989'), `Expected Sun AU 1989 badge, got: ${auMetrics.badge}`);
  console.log('[PASS] 3. 1989 Sun/NeXT μ-law AU:', auMetrics);

  // =========================================================================
  // 4. 1989 Creative Sound Blaster VOC (media/sample-dos.voc)
  // =========================================================================
  await page.evaluate(() => {
    window.__vydyvoOpenExternal('http://127.0.0.1:4173/media/sample-dos.voc', 'MS-DOS Sound Blaster 1989 (VOC)');
  });
  await page.waitForFunction(() => {
    const v = document.getElementById('video-el');
    const badge = document.getElementById('video-stats')?.textContent?.trim() || '';
    return v && Number.isFinite(v.duration) && v.duration > 1 && badge.includes('Sound Blaster VOC 1989');
  }, { timeout: 15000 });
  const vocMetrics = await page.evaluate(() => ({
    duration: Number(document.getElementById('video-el').duration.toFixed(3)),
    badge: document.getElementById('video-stats')?.textContent?.trim() || '',
  }));
  assert.ok(vocMetrics.duration > 1, `VOC duration <= 1: ${vocMetrics.duration}`);
  assert.ok(vocMetrics.badge.includes('Sound Blaster VOC 1989'), `Expected Sound Blaster VOC 1989 badge, got: ${vocMetrics.badge}`);
  console.log('[PASS] 4. 1989 Creative Sound Blaster VOC:', vocMetrics);

  // =========================================================================
  // 5. 1989 Autodesk Animator FLI (media/sample-retro.fli) + cleanup on MP4
  // =========================================================================
  await page.evaluate(() => {
    window.__vydyvoOpenExternal('http://127.0.0.1:4173/media/sample-retro.fli', 'Autodesk Animator 1989 (FLI)');
  });
  await page.waitForFunction(() => {
    const wrap = document.getElementById('retro-canvas-wrap');
    const canvas = document.getElementById('retro-canvas');
    const stats = document.getElementById('video-stats')?.textContent?.trim() || '';
    return wrap && !wrap.hidden && canvas && canvas.width === 160 && canvas.height === 100 && stats.includes('Autodesk FLI/FLC 1989');
  }, { timeout: 15000 });
  const fliMetrics = await page.evaluate(() => {
    const wrap = document.getElementById('retro-canvas-wrap');
    const canvas = document.getElementById('retro-canvas');
    return {
      canvasHidden: wrap.hidden,
      width: canvas.width,
      height: canvas.height,
      statsBadge: document.getElementById('video-stats')?.textContent?.trim() || '',
      canvasBadge: document.getElementById('retro-canvas-badge')?.textContent?.trim() || '',
    };
  });
  assert.equal(fliMetrics.canvasHidden, false, '#retro-canvas-wrap did not become visible for FLI');
  assert.equal(fliMetrics.width, 160, `Expected FLI canvas width === 160, got ${fliMetrics.width}`);
  assert.equal(fliMetrics.height, 100, `Expected FLI canvas height === 100, got ${fliMetrics.height}`);
  assert.ok(fliMetrics.statsBadge.includes('Autodesk FLI/FLC 1989'), `Expected Autodesk FLI/FLC 1989 badge, got: ${fliMetrics.statsBadge}`);

  // Перемикання назад на MP4 має чисто сховати #retro-canvas-wrap
  await page.evaluate(() => {
    window.__vydyvoOpenExternal('http://127.0.0.1:4173/media/carpathians-dawn.mp4', 'Карпати (MP4)');
  });
  await page.waitForFunction(() => {
    const wrap = document.getElementById('retro-canvas-wrap');
    const v = document.getElementById('video-el');
    return wrap && wrap.hidden && v && v.readyState >= 2 && v.videoWidth === 1280;
  }, { timeout: 15000 });
  const canvasHiddenAfterMp4 = await page.evaluate(() => document.getElementById('retro-canvas-wrap')?.hidden);
  assert.equal(canvasHiddenAfterMp4, true, '#retro-canvas-wrap did not hide after switching back to MP4');
  console.log('[PASS] 5. 1989 Autodesk Animator FLI on #retro-canvas + cleanup on MP4:', { fliMetrics, canvasHiddenAfterMp4 });

  // =========================================================================
  // 6. 1992 Microsoft AVI (media/sample-classic.avi) via live /__transcode/
  // =========================================================================
  const transcodeEndpoint = `${BASE}/__transcode/media/sample-classic.avi`;
  const transcodeResp = await fetch(transcodeEndpoint);
  assert.equal(transcodeResp.status, 200, `/__transcode/ returned HTTP ${transcodeResp.status}`);
  assert.ok(
    (transcodeResp.headers.get('content-type') || '').includes('video/mp4'),
    `Expected video/mp4 Content-Type from /__transcode/, got: ${transcodeResp.headers.get('content-type')}`,
  );
  const mp4Buf = new Uint8Array(await transcodeResp.arrayBuffer());
  assert.ok(mp4Buf.byteLength > 2048, `Transcoded MP4 too small: ${mp4Buf.byteLength} bytes`);
  const ftypAscii = Buffer.from(mp4Buf.slice(4, 8)).toString('ascii');
  assert.equal(ftypAscii, 'ftyp', `Transcoded output missing MP4 ftyp box, got: ${ftypAscii}`);

  // Реальне відтворення AVI у <video> через автоматичний transcodeUrl фолбек у __vydyvoOpenExternal
  await page.evaluate((tcUrl) => {
    window.__vydyvoOpenExternal('http://127.0.0.1:4173/media/sample-classic.avi', 'Класичний AVI 1992', {
      transcodeUrl: tcUrl,
    });
  }, transcodeEndpoint);
  await page.waitForFunction(() => {
    const v = document.getElementById('video-el');
    return v && v.readyState >= 2 && v.videoWidth > 0 && v.src.includes('/__transcode/');
  }, { timeout: 20000 });
  const aviMetrics = await page.evaluate(() => {
    const v = document.getElementById('video-el');
    return {
      readyState: v.readyState,
      videoWidth: v.videoWidth,
      videoHeight: v.videoHeight,
      src: v.src,
      transcodedBytes: null,
    };
  });
  aviMetrics.transcodedBytes = mp4Buf.byteLength;
  assert.ok(aviMetrics.videoWidth > 0, `Transcoded AVI videoWidth <= 0: ${aviMetrics.videoWidth}`);
  console.log('[PASS] 6. 1992 Microsoft AVI via live /__transcode/ (FFmpeg MP4 stream):', aviMetrics);

  // =========================================================================
  // 7. ColorF3Blue toggle + #formats-dialog (>= 17 rows)
  // =========================================================================
  await page.evaluate(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ColorF3Blue', bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(200);
  const diagOpen = await page.evaluate(() => {
    const dlg = document.getElementById('formats-dialog');
    const rowCount = document.querySelectorAll('#formats-table-body tr').length;
    return { open: Boolean(dlg?.open), rowCount };
  });
  assert.equal(diagOpen.open, true, 'First ColorF3Blue did not open #formats-dialog');
  assert.ok(diagOpen.rowCount >= 17, `Expected >= 17 diagnostic rows in #formats-dialog, got ${diagOpen.rowCount}`);

  await page.evaluate(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ColorF3Blue', bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(200);
  const diagClosedBySecondBlue = await page.evaluate(() => !document.getElementById('formats-dialog')?.open);
  assert.equal(diagClosedBySecondBlue, true, 'Second ColorF3Blue did not close #formats-dialog');
  console.log('[PASS] 7. ColorF3Blue open+close toggle & #formats-dialog:', { ...diagOpen, closedBySecondBlue: diagClosedBySecondBlue });

  await page.close();

  // =========================================================================
  // 8. /retro/compat.txt & Official Website (/website/)
  // =========================================================================
  const compatResp = await fetch(`${BASE}/retro/compat.txt`);
  assert.equal(compatResp.status, 200, `/retro/compat.txt returned HTTP ${compatResp.status}`);
  const compatText = await compatResp.text();
  assert.ok(compatText.includes('ВИДИВО v1.6.0') && compatText.includes('1983'), '/retro/compat.txt missing v1.6.0 / 1983 header');

  const sitePage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  attachErrorListeners(sitePage, 'website');
  const siteRes = await sitePage.goto(`${BASE}/website/`, { waitUntil: 'networkidle' });
  assert.equal(siteRes.status(), 200, `/website/ returned HTTP ${siteRes.status()}`);
  const siteCheck = await sitePage.evaluate(() => {
    const btn = document.getElementById('btn-hero-download');
    const container = btn?.closest('.hero-download-center') || btn?.parentElement;
    const btnRect = btn.getBoundingClientRect();
    const contRect = container.getBoundingClientRect();
    const btnCenter = btnRect.left + btnRect.width / 2;
    const bodyText = document.body.textContent || '';
    return {
      deltaViewportPx: Number(Math.abs(btnCenter - window.innerWidth / 2).toFixed(2)),
      deltaContainerPx: Number(Math.abs(btnCenter - (contRect.left + contRect.width / 2)).toFixed(2)),
      hasV16: /v1\.6/i.test(bodyText),
      has150Plus: /150\+/.test(bodyText),
    };
  });
  assert.ok(siteCheck.deltaViewportPx <= 2, `#btn-hero-download not centered in viewport: ${siteCheck.deltaViewportPx}px`);
  assert.ok(siteCheck.deltaContainerPx <= 2, `#btn-hero-download not centered in container: ${siteCheck.deltaContainerPx}px`);
  assert.equal(siteCheck.hasV16, true, 'Website missing v1.6 mention');
  assert.equal(siteCheck.has150Plus, true, 'Website missing 150+ formats mention');
  await sitePage.close();
  console.log('[PASS] 8. /retro/compat.txt & Official Website (/website/):', {
    compatBytes: compatText.length,
    ...siteCheck,
  });

  assert.equal(errors.length, 0, `Errors encountered (${errors.length}):\n${errors.join('\n')}`);
  console.log('ALL v1.6.0 ALL-FORMATS ALL-ERAS (1983–2027) E2E CHECKS PASSED WITH 0 ERRORS!');
} finally {
  await browser.close();
}
