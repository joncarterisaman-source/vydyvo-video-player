import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const iconsDir = path.join(root, 'icons');
const svg = fs.readFileSync(path.join(iconsDir, 'favicon.svg'), 'utf8');

const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#225FD4"/>
      <stop offset="100%" stop-color="#143D94"/>
    </linearGradient>
    <linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F7CA63"/>
      <stop offset="100%" stop-color="#E5A22E"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <g transform="translate(51.2, 51.2) scale(0.8)">
    <path d="M188 148.5C188 135.4 202.3 127.3 213.6 133.9L377.4 229.4C388.6 235.9 388.6 252.1 377.4 258.6L213.6 354.1C202.3 360.7 188 352.6 188 339.5V148.5Z" fill="#F8F7F4"/>
    <circle cx="352" cy="146" r="30" fill="url(#accent)"/>
  </g>
</svg>`;

function buildIco(pngEntries) {
  const count = pngEntries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;
  for (const { size, data } of pngEntries) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    dirEntries.push(entry);
  }
  return Buffer.concat([header, ...dirEntries, ...pngEntries.map((e) => e.data)]);
}

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
const page = await browser.newPage();

async function renderPng(svgMarkup, size, outPath) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent;overflow:hidden;">${svgMarkup.replace(/width="512" height="512"/, `width="${size}" height="${size}"`)}</body></html>`);
  const buf = await page.screenshot({ type: 'png', omitBackground: true });
  if (outPath) fs.writeFileSync(outPath, buf);
  return buf;
}

await renderPng(svg, 1024, path.join(iconsDir, 'icon-1024.png'));
await renderPng(svg, 512, path.join(iconsDir, 'icon-512.png'));
await renderPng(svg, 192, path.join(iconsDir, 'icon-192.png'));
await renderPng(maskableSvg, 512, path.join(iconsDir, 'icon-maskable-512.png'));
await renderPng(maskableSvg, 180, path.join(iconsDir, 'apple-touch-icon-180.png'));

const icoSizes = [16, 32, 48, 64, 128, 256];
const icoEntries = [];
for (const size of icoSizes) {
  const data = await renderPng(svg, size, null);
  icoEntries.push({ size, data });
}
fs.writeFileSync(path.join(iconsDir, 'vydyvo.ico'), buildIco(icoEntries));

await browser.close();
console.log('Generated all PNG & ICO icons in icons/');
