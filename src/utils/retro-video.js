/**
 * Чистий браузерний бінарний декодер ретро-відео Autodesk Animator .fli / .flc (1989–1991, MS-DOS).
 * 0 зовнішніх серверів — працює в браузері (на <canvas>) та в Node.js unit-тестах.
 * Підтримує 128-байтовий заголовок (0xAF11/0xAF12), кадри 0xF1FA та чанки:
 * COLOR_256 (4), DELTA_FLC (7), COLOR_64 (11), DELTA_FLI (12), BLACK (13), BYTE_RUN (15), LITERAL (16).
 */

import { getExtension } from './formats.js';

const RETRO_VIDEO_EXTS = new Set(['.fli', '.flc']);
const MAX_DIMENSION = 2048;
const MAX_FRAMES = 2000;

/**
 * Перевіряє, чи декодується відео чистим браузерним ретро-відео декодером (.fli / .flc).
 * @param {string} nameOrUrl
 * @returns {boolean}
 */
export function isBrowserRetroVideo(nameOrUrl) {
  return RETRO_VIDEO_EXTS.has(getExtension(nameOrUrl));
}

function applyPaletteChunk(view, bytes, start, end, palette, isSixBit) {
  let p = start;
  if (p + 2 > end) return;
  const numPackets = view.getUint16(p, true);
  p += 2;
  let colorIdx = 0;

  for (let pkt = 0; pkt < numPackets && p + 2 <= end; pkt += 1) {
    const skip = bytes[p++];
    let count = bytes[p++];
    if (count === 0) count = 256;
    colorIdx = (colorIdx + skip) & 0xff;

    for (let c = 0; c < count && p + 3 <= end; c += 1) {
      let r = bytes[p++];
      let g = bytes[p++];
      let b = bytes[p++];
      if (isSixBit) {
        r = ((r & 0x3f) << 2) | ((r & 0x3f) >> 4);
        g = ((g & 0x3f) << 2) | ((g & 0x3f) >> 4);
        b = ((b & 0x3f) << 2) | ((b & 0x3f) >> 4);
      }
      const palOff = ((colorIdx + c) & 0xff) * 3;
      palette[palOff] = r;
      palette[palOff + 1] = g;
      palette[palOff + 2] = b;
    }
    colorIdx = (colorIdx + count) & 0xff;
  }
}

function applyByteRunChunk(view, bytes, start, end, indices, width, height) {
  let p = start;
  for (let y = 0; y < height && p < end; y += 1) {
    p += 1; // Кількість пакетів (ігнорується у FLC, орієнтуємось на ширину рядка)
    const rowOff = y * width;
    let x = 0;

    while (x < width && p < end) {
      const count = view.getInt8(p++);
      if (count > 0) {
        if (p >= end) break;
        const val = bytes[p++];
        const limit = Math.min(width, x + count);
        for (; x < limit; x += 1) {
          indices[rowOff + x] = val;
        }
      } else if (count < 0) {
        const lit = -count;
        const limit = Math.min(width, x + lit);
        for (; x < limit && p < end; x += 1) {
          indices[rowOff + x] = bytes[p++];
        }
      } else {
        break;
      }
    }
  }
}

function applyDeltaFliChunk(view, bytes, start, end, indices, width, height) {
  let p = start;
  if (p + 4 > end) return;
  const firstLine = view.getUint16(p, true);
  const numLines = view.getUint16(p + 2, true);
  p += 4;

  for (let line = 0; line < numLines && p < end; line += 1) {
    const y = firstLine + line;
    if (y >= height) break;
    const rowOff = y * width;
    const packets = bytes[p++];
    let x = 0;

    for (let pkt = 0; pkt < packets && p + 2 <= end; pkt += 1) {
      x += bytes[p++];
      const count = view.getInt8(p++);
      if (count > 0) {
        const limit = Math.min(width, x + count);
        for (; x < limit && p < end; x += 1) {
          indices[rowOff + x] = bytes[p++];
        }
      } else if (count < 0) {
        if (p >= end) break;
        const val = bytes[p++];
        const limit = Math.min(width, x - count);
        for (; x < limit; x += 1) {
          indices[rowOff + x] = val;
        }
      }
    }
  }
}

function applyDeltaFlcChunk(view, bytes, start, end, indices, width, height) {
  let p = start;
  if (p + 2 > end) return;
  const numLines = view.getUint16(p, true);
  p += 2;
  let y = 0;

  for (let line = 0; line < numLines && y < height && p + 2 <= end; line += 1) {
    let packetCount = 0;
    let hasLastByte = false;
    let lastByte = 0;

    while (p + 2 <= end) {
      const word = view.getUint16(p, true);
      p += 2;
      const op = (word >> 14) & 0x03;
      if (op === 3) {
        // Пропуск рядків (від’ємне 16-бітне число)
        const signed = (word << 16) >> 16;
        y += -signed;
      } else if (op === 2) {
        hasLastByte = true;
        lastByte = word & 0xff;
      } else if (op === 0) {
        packetCount = word;
        break;
      } else {
        // Невизначений код — завершуємо рядок
        break;
      }
    }

    if (y >= height) break;
    const rowOff = y * width;
    let x = 0;

    for (let pkt = 0; pkt < packetCount && p + 2 <= end; pkt += 1) {
      x += bytes[p++];
      const count = view.getInt8(p++);
      if (count > 0) {
        const pixels = count * 2;
        const limit = Math.min(width, x + pixels);
        for (; x < limit && p < end; x += 1) {
          indices[rowOff + x] = bytes[p++];
        }
      } else if (count < 0) {
        if (p + 2 > end) break;
        const b0 = bytes[p++];
        const b1 = bytes[p++];
        const repeats = -count;
        for (let r = 0; r < repeats && x < width; r += 1) {
          indices[rowOff + x] = b0;
          x += 1;
          if (x < width) {
            indices[rowOff + x] = b1;
            x += 1;
          }
        }
      }
    }

    if (hasLastByte && width > 0) {
      indices[rowOff + width - 1] = lastByte;
    }
    y += 1;
  }
}

/**
 * Декодує бінарний файл Autodesk Animator (.fli / .flc) у масив RGBA-кадрів Uint8ClampedArray.
 * @param {ArrayBuffer | Uint8Array} arrayBuffer
 * @returns {{ width: number, height: number, frameDelayMs: number, frames: Uint8ClampedArray[], formatLabel: string }}
 */
export function decodeFlic(arrayBuffer) {
  const bytes =
    arrayBuffer instanceof Uint8Array
      ? arrayBuffer
      : new Uint8Array(arrayBuffer || new ArrayBuffer(0));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (bytes.byteLength < 128) {
    throw new Error('Файл Autodesk FLIC занадто короткий (очікувався 128-байтовий заголовок)');
  }

  const magic = view.getUint16(4, true);
  if (magic !== 0xaf11 && magic !== 0xaf12) {
    throw new Error(`Некоректна сигнатура Autodesk FLIC: 0x${magic.toString(16)}`);
  }

  const expectedFrames = Math.min(MAX_FRAMES, Math.max(1, view.getUint16(6, true)));
  const width = view.getUint16(8, true);
  const height = view.getUint16(10, true);
  const rawSpeed = view.getUint32(16, true);

  if (width <= 0 || height <= 0 || width > MAX_DIMENSION || height > MAX_DIMENSION) {
    throw new Error(`Некоректні розміри кадру FLIC: ${width}×${height}`);
  }

  // FLI (0xAF11) зберігає швидкість у 1/70 с (jiffies); FLC (0xAF12) — у мілісекундах
  const frameDelayMs =
    magic === 0xaf11
      ? Math.max(16, Math.round(((rawSpeed || 5) * 1000) / 70))
      : Math.max(16, rawSpeed || 70);

  const palette = new Uint8Array(256 * 3);
  const indices = new Uint8Array(width * height);
  const frames = [];

  let pos = 128;
  while (pos + 6 <= bytes.byteLength && frames.length < expectedFrames) {
    const chunkSize = view.getUint32(pos, true);
    const chunkType = view.getUint16(pos + 4, true);
    if (chunkSize < 6) break;
    const chunkEnd = Math.min(pos + chunkSize, bytes.byteLength);

    if (chunkType === 0xf1fa && pos + 16 <= chunkEnd) {
      const subChunks = view.getUint16(pos + 6, true);
      let subPos = pos + 16;

      for (let s = 0; s < subChunks && subPos + 6 <= chunkEnd; s += 1) {
        const subSize = view.getUint32(subPos, true);
        const subType = view.getUint16(subPos + 4, true);
        if (subSize < 6) break;
        const subDataStart = subPos + 6;
        const subEnd = Math.min(subPos + subSize, chunkEnd);

        if (subType === 4) {
          applyPaletteChunk(view, bytes, subDataStart, subEnd, palette, false);
        } else if (subType === 11) {
          applyPaletteChunk(view, bytes, subDataStart, subEnd, palette, true);
        } else if (subType === 13) {
          indices.fill(0);
        } else if (subType === 16) {
          const copyLen = Math.min(indices.length, subEnd - subDataStart);
          indices.set(bytes.subarray(subDataStart, subDataStart + copyLen), 0);
        } else if (subType === 15) {
          applyByteRunChunk(view, bytes, subDataStart, subEnd, indices, width, height);
        } else if (subType === 12) {
          applyDeltaFliChunk(view, bytes, subDataStart, subEnd, indices, width, height);
        } else if (subType === 7) {
          applyDeltaFlcChunk(view, bytes, subDataStart, subEnd, indices, width, height);
        }

        subPos = subEnd;
      }

      // Конвертуємо індексний буфер у RGBA Uint8ClampedArray
      const rgba = new Uint8ClampedArray(width * height * 4);
      for (let i = 0; i < indices.length; i += 1) {
        const palOff = indices[i] * 3;
        const dst = i * 4;
        rgba[dst] = palette[palOff];
        rgba[dst + 1] = palette[palOff + 1];
        rgba[dst + 2] = palette[palOff + 2];
        rgba[dst + 3] = 255;
      }
      frames.push(rgba);
    }

    pos = chunkEnd;
  }

  if (frames.length === 0) {
    throw new Error('У файлі Autodesk FLIC не знайдено жодного кадру 0xF1FA');
  }

  return {
    width,
    height,
    frameDelayMs,
    frames,
    formatLabel: 'Autodesk FLI/FLC 1989',
  };
}
