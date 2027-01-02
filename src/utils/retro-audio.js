/**
 * Чистий браузерний ретро-аудіо декодер та MIDI/KAR синтезатор «Видиво» (v1.6.0, 1983–2027).
 * 0 зовнішніх серверів, працює офлайн у браузері та в Node.js:
 * - Sun/NeXT .au / .snd (1989): μ-law, A-law, linear PCM 8/16/24/32-bit, float32;
 * - Apple/Amiga .aiff / .aif / .aifc (1988): FORM/AIFF/COMM (80-bit IEEE 754 extended) + SSND;
 * - Creative Sound Blaster .voc (1989, MS-DOS): блоки типів 1, 2, 3, 8, 9;
 * - Standard MIDI .mid / .midi / .kar (1983): SMF 0/1, tempo map, поліфонічний ADSR-синтезатор + витяг караоке у WebVTT.
 */

import { decodeSubtitleBytes } from './subtitles.js';
import { getExtension } from './formats.js';

const RETRO_AUDIO_EXTS = new Set(['.au', '.snd', '.aiff', '.aif', '.aifc', '.voc', '.mid', '.midi', '.kar']);

/**
 * Перевіряє, чи підтримується файл чистим браузерним ретро-аудіо декодером.
 * @param {string} nameOrUrl
 * @returns {boolean}
 */
export function isBrowserRetroAudio(nameOrUrl) {
  return RETRO_AUDIO_EXTS.has(getExtension(nameOrUrl));
}

/**
 * Кодує масив каналів Float32Array ([-1..1]) у стандартний 16-бітний PCM WAV Blob.
 * @param {Float32Array[]} floatChannels
 * @param {number} sampleRate
 * @returns {Blob}
 */
export function encodePcmToWav(floatChannels, sampleRate) {
  const channels = Array.isArray(floatChannels) && floatChannels.length > 0 ? floatChannels : [new Float32Array(0)];
  const numChannels = channels.length;
  const sr = Math.max(4000, Math.min(192000, Math.round(Number(sampleRate) || 22050)));
  const numFrames = channels[0].length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sample = channels[ch][i] || 0;
      const clamped = sample < -1 ? -1 : sample > 1 ? 1 : sample;
      const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
      view.setInt16(offset, int16, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

// === ITU-T G.711 μ-law та A-law таблиці декодування ===
const ULAW_TABLE = new Float32Array(256);
const ALAW_TABLE = new Float32Array(256);

for (let i = 0; i < 256; i += 1) {
  // μ-law (ITU-T G.711)
  const u = ~i & 0xff;
  const uSign = u & 0x80;
  const uExp = (u >> 4) & 0x07;
  const uMant = u & 0x0f;
  const uVal = (((uMant << 3) + 0x84) << uExp) - 0x84;
  ULAW_TABLE[i] = (uSign ? -uVal : uVal) / 32768;

  // A-law (ITU-T G.711)
  const a = i ^ 0x55;
  const aSign = a & 0x80;
  const aSeg = (a >> 4) & 0x07;
  const aMant = a & 0x0f;
  let aVal = (aMant << 4) + 8;
  if (aSeg !== 0) {
    aVal = (aVal + 0x100) << (aSeg - 1);
  }
  ALAW_TABLE[i] = (aSign ? aVal : -aVal) / 32768;
}

/**
 * Декодує Sun/NeXT .au / .snd (1989) у канали Float32Array.
 * @param {DataView} view
 * @param {Uint8Array} bytes
 */
function decodeSunAu(view, bytes) {
  if (bytes.byteLength < 24 || view.getUint32(0, false) !== 0x2e736e64) {
    throw new Error('Некоректний заголовок Sun AU (.au/.snd)');
  }

  const dataOffset = view.getUint32(4, false);
  const rawDataSize = view.getUint32(8, false);
  const encoding = view.getUint32(12, false);
  const sampleRate = view.getUint32(16, false) || 8000;
  const numChannels = Math.max(1, Math.min(8, view.getUint32(20, false) || 1));

  if (dataOffset < 24 || dataOffset >= bytes.byteLength) {
    throw new Error('Некоректний dataOffset у Sun AU');
  }

  const availableBytes = bytes.byteLength - dataOffset;
  const dataSize =
    rawDataSize === 0xffffffff || rawDataSize === 0 ? availableBytes : Math.min(rawDataSize, availableBytes);

  const bytesPerSampleMap = { 1: 1, 2: 1, 3: 2, 4: 3, 5: 4, 6: 4, 27: 1 };
  const bps = bytesPerSampleMap[encoding];
  if (!bps) {
    throw new Error(`Непідтримуване кодування Sun AU: ${encoding}`);
  }

  const numFrames = Math.floor(dataSize / (bps * numChannels));
  if (numFrames <= 0) {
    throw new Error('Файл Sun AU не містить аудіоданих');
  }

  const channels = Array.from({ length: numChannels }, () => new Float32Array(numFrames));
  let pos = dataOffset;

  for (let i = 0; i < numFrames; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      let sample = 0;
      if (encoding === 1) {
        sample = ULAW_TABLE[bytes[pos]];
      } else if (encoding === 27) {
        sample = ALAW_TABLE[bytes[pos]];
      } else if (encoding === 2) {
        sample = view.getInt8(pos) / 128;
      } else if (encoding === 3) {
        sample = view.getInt16(pos, false) / 32768;
      } else if (encoding === 4) {
        let v = (bytes[pos] << 16) | (bytes[pos + 1] << 8) | bytes[pos + 2];
        if (v & 0x800000) v |= 0xff000000;
        sample = v / 8388608;
      } else if (encoding === 5) {
        sample = view.getInt32(pos, false) / 2147483648;
      } else if (encoding === 6) {
        sample = view.getFloat32(pos, false);
      }
      channels[ch][i] = sample;
      pos += bps;
    }
  }

  return {
    channels,
    sampleRate,
    duration: numFrames / sampleRate,
    formatLabel: 'Sun AU 1989',
    vttLyrics: null,
  };
}

/**
 * Читає 80-бітне число IEEE 754 extended precision (використовується для sampleRate в AIFF).
 * @param {DataView} view
 * @param {number} offset
 * @returns {number}
 */
function readIeee80Extended(view, offset) {
  const b0 = view.getUint8(offset);
  const b1 = view.getUint8(offset + 1);
  const sign = b0 & 0x80 ? -1 : 1;
  const exponent = ((b0 & 0x7f) << 8) | b1;
  const hiMant = view.getUint32(offset + 2, false);
  const loMant = view.getUint32(offset + 6, false);

  if (exponent === 0 && hiMant === 0 && loMant === 0) return 0;
  if (exponent === 0x7fff) return Number.NaN;

  const exp = exponent - 16383;
  const val = hiMant * Math.pow(2, exp - 31) + loMant * Math.pow(2, exp - 63);
  return sign * val;
}

function readFourCC(bytes, offset) {
  return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
}

/**
 * Декодує Apple/Amiga .aiff / .aif / .aifc (1988) у канали Float32Array.
 * @param {DataView} view
 * @param {Uint8Array} bytes
 */
function decodeAiff(view, bytes) {
  if (bytes.byteLength < 12 || readFourCC(bytes, 0) !== 'FORM') {
    throw new Error('Некоректний заголовок AIFF (очікувався FORM)');
  }
  const formType = readFourCC(bytes, 8);
  if (formType !== 'AIFF' && formType !== 'AIFC') {
    throw new Error(`Непідтримуваний тип FORM: ${formType}`);
  }

  let numChannels = 0;
  let numSampleFrames = 0;
  let sampleSize = 0;
  let sampleRate = 44100;
  let compression = 'NONE';
  let ssndStart = -1;
  let ssndLength = 0;

  let pos = 12;
  while (pos + 8 <= bytes.byteLength) {
    const chunkId = readFourCC(bytes, pos);
    const chunkSize = view.getUint32(pos + 4, false);
    const chunkData = pos + 8;

    if (chunkId === 'COMM' && chunkData + 18 <= bytes.byteLength) {
      numChannels = view.getInt16(chunkData, false);
      numSampleFrames = view.getUint32(chunkData + 2, false);
      sampleSize = view.getInt16(chunkData + 6, false);
      const parsedSr = readIeee80Extended(view, chunkData + 8);
      if (Number.isFinite(parsedSr) && parsedSr > 0) {
        sampleRate = Math.round(parsedSr);
      }
      if (formType === 'AIFC' && chunkSize >= 22 && chunkData + 22 <= bytes.byteLength) {
        compression = readFourCC(bytes, chunkData + 18);
      }
    } else if (chunkId === 'SSND' && chunkData + 8 <= bytes.byteLength) {
      const ssndOffset = view.getUint32(chunkData, false);
      ssndStart = chunkData + 8 + ssndOffset;
      ssndLength = Math.max(0, Math.min(chunkSize - 8 - ssndOffset, bytes.byteLength - ssndStart));
    }

    pos = chunkData + chunkSize + (chunkSize & 1);
  }

  if (numChannels <= 0 || ssndStart < 0 || ssndLength <= 0) {
    throw new Error('У файлі AIFF відсутній блок COMM або SSND');
  }

  const safeChannels = Math.min(8, numChannels);
  const compLower = compression.toLowerCase();
  const isLittleEndian = compLower === 'sowt';
  const isFloat32 = compLower === 'fl32';
  const isUlaw = compLower === 'ulaw';
  const isAlaw = compLower === 'alaw';

  const bps = isUlaw || isAlaw ? 1 : Math.max(1, Math.ceil(sampleSize / 8));
  const maxFramesByData = Math.floor(ssndLength / (bps * safeChannels));
  const frames = numSampleFrames > 0 ? Math.min(numSampleFrames, maxFramesByData) : maxFramesByData;

  if (frames <= 0) {
    throw new Error('Файл AIFF не містить аудіокадрів');
  }

  const channels = Array.from({ length: safeChannels }, () => new Float32Array(frames));
  let cur = ssndStart;

  for (let i = 0; i < frames; i += 1) {
    for (let ch = 0; ch < safeChannels; ch += 1) {
      let sample = 0;
      if (isUlaw) {
        sample = ULAW_TABLE[bytes[cur]];
      } else if (isAlaw) {
        sample = ALAW_TABLE[bytes[cur]];
      } else if (isFloat32 && bps === 4) {
        sample = view.getFloat32(cur, false);
      } else if (bps === 1) {
        sample = view.getInt8(cur) / 128;
      } else if (bps === 2) {
        sample = view.getInt16(cur, isLittleEndian) / 32768;
      } else if (bps === 3) {
        let v = isLittleEndian
          ? bytes[cur] | (bytes[cur + 1] << 8) | (bytes[cur + 2] << 16)
          : (bytes[cur] << 16) | (bytes[cur + 1] << 8) | bytes[cur + 2];
        if (v & 0x800000) v |= 0xff000000;
        sample = v / 8388608;
      } else if (bps === 4) {
        sample = view.getInt32(cur, isLittleEndian) / 2147483648;
      }
      channels[ch][i] = sample;
      cur += bps;
    }
  }

  return {
    channels,
    sampleRate,
    duration: frames / sampleRate,
    formatLabel: 'AIFF 1988',
    vttLyrics: null,
  };
}

/**
 * Декодує Creative Sound Blaster .voc (1989, MS-DOS) у канали Float32Array.
 * Підтримує блоки типу 1 (8-bit PCM), 2 (continuation), 3 (silence), 8 (extended), 9 (new 8/16-bit PCM).
 * @param {DataView} view
 * @param {Uint8Array} bytes
 */
function decodeCreativeVoc(view, bytes) {
  const sig = 'Creative Voice File\x1a';
  if (bytes.byteLength < 26) {
    throw new Error('Файл Creative VOC занадто короткий');
  }
  for (let i = 0; i < sig.length; i += 1) {
    if (bytes[i] !== sig.charCodeAt(i)) {
      throw new Error('Некоректна сигнатура Creative Voice File (.voc)');
    }
  }

  const dataOffset = view.getUint16(20, true);
  if (dataOffset < 26 || dataOffset >= bytes.byteLength) {
    throw new Error('Некоректний dataOffset у VOC');
  }

  let sampleRate = 11025;
  let numChannels = 1;
  let pendingExtended = null;
  const chunksLeft = [];
  const chunksRight = [];
  let totalFrames = 0;

  let pos = dataOffset;
  while (pos < bytes.byteLength) {
    const blockType = bytes[pos++];
    if (blockType === 0) break; // Terminator
    if (pos + 3 > bytes.byteLength) break;

    const blockSize = bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16);
    pos += 3;
    const blockEnd = Math.min(pos + blockSize, bytes.byteLength);

    if (blockType === 8 && pos + 4 <= blockEnd) {
      // Extended info block (для наступного блоку типу 1)
      const extTc = view.getUint16(pos, true);
      const pack = bytes[pos + 2];
      const mode = bytes[pos + 3]; // 0 = mono, 1 = stereo
      const ch = mode === 1 ? 2 : 1;
      const sr = Math.round(256000000 / (ch * (65536 - extTc)));
      pendingExtended = { sampleRate: Math.max(4000, Math.min(48000, sr)), channels: ch, pack };
    } else if (blockType === 1 && pos + 2 <= blockEnd) {
      const tc = bytes[pos];
      const codec = bytes[pos + 1];
      if (pendingExtended) {
        sampleRate = pendingExtended.sampleRate;
        numChannels = pendingExtended.channels;
        pendingExtended = null;
      } else {
        sampleRate = Math.max(4000, Math.min(48000, Math.round(1000000 / Math.max(1, 256 - tc))));
        numChannels = 1;
      }

      const payloadStart = pos + 2;
      const payloadLen = blockEnd - payloadStart;
      if (codec === 0 && payloadLen > 0) {
        const frames = Math.floor(payloadLen / numChannels);
        const left = new Float32Array(frames);
        const right = numChannels === 2 ? new Float32Array(frames) : null;
        for (let i = 0; i < frames; i += 1) {
          left[i] = (bytes[payloadStart + i * numChannels] - 128) / 128;
          if (right) right[i] = (bytes[payloadStart + i * numChannels + 1] - 128) / 128;
        }
        chunksLeft.push(left);
        if (right) chunksRight.push(right);
        totalFrames += frames;
      }
    } else if (blockType === 2 && pos < blockEnd) {
      const payloadLen = blockEnd - pos;
      const frames = Math.floor(payloadLen / numChannels);
      const left = new Float32Array(frames);
      const right = numChannels === 2 ? new Float32Array(frames) : null;
      for (let i = 0; i < frames; i += 1) {
        left[i] = (bytes[pos + i * numChannels] - 128) / 128;
        if (right) right[i] = (bytes[pos + i * numChannels + 1] - 128) / 128;
      }
      chunksLeft.push(left);
      if (right) chunksRight.push(right);
      totalFrames += frames;
    } else if (blockType === 3 && pos + 3 <= blockEnd) {
      const silenceLen = view.getUint16(pos, true) + 1;
      const tc = bytes[pos + 2];
      if (totalFrames === 0) {
        sampleRate = Math.max(4000, Math.min(48000, Math.round(1000000 / Math.max(1, 256 - tc))));
      }
      chunksLeft.push(new Float32Array(silenceLen));
      if (numChannels === 2) chunksRight.push(new Float32Array(silenceLen));
      totalFrames += silenceLen;
    } else if (blockType === 9 && pos + 12 <= blockEnd) {
      sampleRate = Math.max(4000, Math.min(96000, view.getUint32(pos, true) || 22050));
      const bits = bytes[pos + 4];
      numChannels = Math.max(1, Math.min(2, bytes[pos + 5] || 1));
      const fmt = view.getUint16(pos + 6, true);
      const payloadStart = pos + 12;
      const payloadLen = blockEnd - payloadStart;

      if (bits === 16 || fmt === 4) {
        const frames = Math.floor(payloadLen / (2 * numChannels));
        const left = new Float32Array(frames);
        const right = numChannels === 2 ? new Float32Array(frames) : null;
        for (let i = 0; i < frames; i += 1) {
          const base = payloadStart + i * 2 * numChannels;
          left[i] = view.getInt16(base, true) / 32768;
          if (right) right[i] = view.getInt16(base + 2, true) / 32768;
        }
        chunksLeft.push(left);
        if (right) chunksRight.push(right);
        totalFrames += frames;
      } else {
        const frames = Math.floor(payloadLen / numChannels);
        const left = new Float32Array(frames);
        const right = numChannels === 2 ? new Float32Array(frames) : null;
        for (let i = 0; i < frames; i += 1) {
          const decode8 = (b) => (fmt === 6 ? ALAW_TABLE[b] : fmt === 7 ? ULAW_TABLE[b] : (b - 128) / 128);
          left[i] = decode8(bytes[payloadStart + i * numChannels]);
          if (right) right[i] = decode8(bytes[payloadStart + i * numChannels + 1]);
        }
        chunksLeft.push(left);
        if (right) chunksRight.push(right);
        totalFrames += frames;
      }
    }

    pos = blockEnd;
  }

  if (totalFrames <= 0) {
    throw new Error('У файлі Sound Blaster VOC не знайдено аудіоблоків');
  }

  const outLeft = new Float32Array(totalFrames);
  let cursor = 0;
  for (const seg of chunksLeft) {
    outLeft.set(seg, cursor);
    cursor += seg.length;
  }

  const channels = [outLeft];
  if (numChannels === 2 && chunksRight.length === chunksLeft.length) {
    const outRight = new Float32Array(totalFrames);
    let rCursor = 0;
    for (const seg of chunksRight) {
      outRight.set(seg, rCursor);
      rCursor += seg.length;
    }
    channels.push(outRight);
  }

  return {
    channels,
    sampleRate,
    duration: totalFrames / sampleRate,
    formatLabel: 'Sound Blaster VOC 1989',
    vttLyrics: null,
  };
}

// === Standard MIDI (.mid / .midi / .kar, 1983) парсер і теплий поліфонічний ADSR-синтезатор ===

function formatSecToVtt(sec) {
  const safeMs = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(safeMs / 3_600_000);
  const m = Math.floor((safeMs % 3_600_000) / 60_000);
  const s = Math.floor((safeMs % 60_000) / 1000);
  const ms = safeMs % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function buildKarWebVtt(lyricEvents, totalDuration) {
  if (!Array.isArray(lyricEvents) || lyricEvents.length === 0) return null;

  const sorted = [...lyricEvents].sort((a, b) => a.time - b.time);
  const lines = [];
  let currentLine = null;

  const flushLine = () => {
    if (!currentLine) return;
    const text = currentLine.text.replace(/\s+/g, ' ').replace(/-->/g, '--&gt;').trim();
    if (text) {
      lines.push({ start: currentLine.start, text });
    }
    currentLine = null;
  };

  for (const ev of sorted) {
    let raw = ev.text.replace(/\r\n?/g, '\n');
    // Пропускаємо службові мета-теги формату Soft Karaoke (@KMIDI, @K, @T, @L, @I, @V)
    if (/^@[A-Za-z]/.test(raw.trim())) continue;

    const startsNewLine = raw.startsWith('/') || raw.startsWith('\\') || raw.startsWith('\n');
    raw = raw.replace(/^[/\\\n]+/, '');
    if (!raw.trim()) continue;

    if (startsNewLine || !currentLine || ev.time - currentLine.lastTime > 2.2) {
      flushLine();
      currentLine = { start: ev.time, lastTime: ev.time, text: raw };
    } else {
      currentLine.text += raw;
      currentLine.lastTime = ev.time;
    }
  }
  flushLine();

  if (lines.length === 0) return null;

  const cues = [];
  for (let i = 0; i < lines.length; i += 1) {
    const start = lines[i].start;
    const nextStart = i + 1 < lines.length ? lines[i + 1].start : Math.max(totalDuration, start + 3.5);
    const end = Math.max(start + 0.4, Math.min(nextStart, start + 8));
    cues.push(`${formatSecToVtt(start)} --> ${formatSecToVtt(end)}\n${lines[i].text}`);
  }

  return cues.length > 0 ? `WEBVTT\n\n${cues.join('\n\n')}\n` : null;
}

/**
 * Декодує та синтезує Standard MIDI (.mid / .midi / .kar, 1983) у стерео PCM + WebVTT караоке.
 * @param {DataView} view
 * @param {Uint8Array} bytes
 * @param {string} fileName
 */
function decodeMidiAndSynthesize(view, bytes, fileName = '') {
  if (bytes.byteLength < 14 || readFourCC(bytes, 0) !== 'MThd') {
    throw new Error('Некоректний заголовок Standard MIDI (очікувався MThd)');
  }

  const headerLen = view.getUint32(4, false);
  const numTracks = view.getUint16(10, false);
  const division = view.getUint16(12, false);
  const ticksPerQuarter = division & 0x8000 ? 480 : Math.max(1, division);

  const tempoChanges = [{ tick: 0, usPerQuarter: 500000 }]; // 120 BPM за замовчуванням
  const rawNotes = []; // { startTick, endTick, note, velocity, channel, program }
  const rawLyrics = []; // { tick, text }

  let pos = 8 + headerLen;
  for (let t = 0; t < numTracks && pos + 8 <= bytes.byteLength; t += 1) {
    const chunkId = readFourCC(bytes, pos);
    const chunkLen = view.getUint32(pos + 4, false);
    pos += 8;
    const trackEnd = Math.min(pos + chunkLen, bytes.byteLength);

    if (chunkId !== 'MTrk') {
      pos = trackEnd;
      continue;
    }

    let absTick = 0;
    let runningStatus = 0;
    const channelPrograms = new Uint8Array(16);
    const activeNotes = new Map(); // `${ch}:${note}` -> { startTick, velocity, channel, program }

    const readVlq = () => {
      let val = 0;
      let count = 0;
      while (pos < trackEnd && count < 4) {
        const b = bytes[pos++];
        val = (val << 7) | (b & 0x7f);
        count += 1;
        if ((b & 0x80) === 0) break;
      }
      return val;
    };

    while (pos < trackEnd) {
      absTick += readVlq();
      if (pos >= trackEnd) break;

      let status = bytes[pos];
      if (status & 0x80) {
        pos += 1;
        if (status < 0xf0) {
          runningStatus = status;
        }
      } else {
        status = runningStatus;
      }

      if (status === 0xff) {
        // Meta event
        if (pos >= trackEnd) break;
        const metaType = bytes[pos++];
        const metaLen = readVlq();
        const metaStart = pos;
        const metaEnd = Math.min(pos + metaLen, trackEnd);

        if (metaType === 0x51 && metaLen === 3 && metaStart + 3 <= trackEnd) {
          const usPerQuarter =
            (bytes[metaStart] << 16) | (bytes[metaStart + 1] << 8) | bytes[metaStart + 2];
          if (usPerQuarter > 0) {
            tempoChanges.push({ tick: absTick, usPerQuarter });
          }
        } else if ((metaType === 0x05 || metaType === 0x01) && metaEnd > metaStart) {
          const textBytes = bytes.subarray(metaStart, metaEnd);
          const decoded = decodeSubtitleBytes(textBytes);
          if (decoded) {
            rawLyrics.push({ tick: absTick, text: decoded });
          }
        } else if (metaType === 0x2f) {
          pos = metaEnd;
          break;
        }

        pos = metaEnd;
      } else if (status === 0xf0 || status === 0xf7) {
        const sysexLen = readVlq();
        pos = Math.min(pos + sysexLen, trackEnd);
      } else {
        const type = status & 0xf0;
        const ch = status & 0x0f;

        if (type === 0x90) {
          const note = bytes[pos++];
          const vel = bytes[pos++];
          const key = `${ch}:${note}`;
          if (vel > 0) {
            if (activeNotes.has(key)) {
              const prev = activeNotes.get(key);
              rawNotes.push({ ...prev, endTick: Math.max(absTick, prev.startTick + 1) });
            }
            activeNotes.set(key, {
              startTick: absTick,
              note,
              velocity: vel,
              channel: ch,
              program: channelPrograms[ch],
            });
          } else if (activeNotes.has(key)) {
            const prev = activeNotes.get(key);
            rawNotes.push({ ...prev, endTick: Math.max(absTick, prev.startTick + 1) });
            activeNotes.delete(key);
          }
        } else if (type === 0x80) {
          const note = bytes[pos++];
          pos += 1; // release velocity
          const key = `${ch}:${note}`;
          if (activeNotes.has(key)) {
            const prev = activeNotes.get(key);
            rawNotes.push({ ...prev, endTick: Math.max(absTick, prev.startTick + 1) });
            activeNotes.delete(key);
          }
        } else if (type === 0xc0) {
          channelPrograms[ch] = bytes[pos++] & 0x7f;
        } else if (type === 0xd0) {
          pos += 1;
        } else if (type === 0xa0 || type === 0xb0 || type === 0xe0) {
          pos += 2;
        }
      }
    }

    // Закриваємо незакриті ноти наприкінці доріжки
    for (const prev of activeNotes.values()) {
      rawNotes.push({ ...prev, endTick: Math.max(absTick, prev.startTick + ticksPerQuarter / 2) });
    }

    pos = trackEnd;
  }

  if (rawNotes.length === 0) {
    throw new Error('У MIDI-файлі не знайдено жодної ноти');
  }

  // Перетворення MIDI-тіків у секунди через відсортовану карту темпів
  tempoChanges.sort((a, b) => a.tick - b.tick);
  const tempoMap = [];
  let accSec = 0;
  let lastTick = 0;
  let lastUs = 500000;
  for (const tc of tempoChanges) {
    if (tc.tick > lastTick) {
      accSec += ((tc.tick - lastTick) / ticksPerQuarter) * (lastUs / 1_000_000);
    }
    tempoMap.push({ tick: tc.tick, sec: accSec, usPerQuarter: tc.usPerQuarter });
    lastTick = tc.tick;
    lastUs = tc.usPerQuarter;
  }

  const tickToSec = (tick) => {
    let seg = tempoMap[0];
    for (let i = 1; i < tempoMap.length; i += 1) {
      if (tempoMap[i].tick <= tick) seg = tempoMap[i];
      else break;
    }
    return seg.sec + ((tick - seg.tick) / ticksPerQuarter) * (seg.usPerQuarter / 1_000_000);
  };

  const MAX_SYNTH_SECONDS = 180;
  const timedNotes = rawNotes
    .map((n) => ({
      startSec: tickToSec(n.startTick),
      endSec: tickToSec(n.endTick),
      note: n.note,
      velocity: n.velocity / 127,
      channel: n.channel,
      program: n.program,
    }))
    .filter((n) => n.startSec < MAX_SYNTH_SECONDS);

  let totalSec = 0;
  for (const n of timedNotes) {
    if (n.endSec > totalSec) totalSec = n.endSec;
  }
  totalSec = Math.min(MAX_SYNTH_SECONDS, Math.max(0.5, totalSec + 0.45));

  const sampleRate = 22050;
  const totalSamples = Math.ceil(totalSec * sampleRate);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  // Детермінований генератор шуму для каналу перкусії (Ch 10)
  let noiseSeed = 0x13579bdf;
  const nextNoise = () => {
    noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
    return (noiseSeed / 0x80000000) - 1;
  };

  const TWO_PI = Math.PI * 2;
  for (const n of timedNotes) {
    const startIdx = Math.max(0, Math.floor(n.startSec * sampleRate));
    const isPerc = n.channel === 9;
    const releaseSec = isPerc ? 0.14 : 0.22;
    const noteDur = isPerc ? Math.min(0.28, Math.max(0.08, n.endSec - n.startSec)) : Math.max(0.06, n.endSec - n.startSec);
    const endIdx = Math.min(totalSamples, Math.floor((n.startSec + noteDur + releaseSec) * sampleRate));
    if (endIdx <= startIdx) continue;

    const gain = 0.22 * n.velocity;
    const pan = isPerc ? 0.5 : 0.3 + ((n.channel % 5) * 0.1);
    const lGain = gain * (1 - pan * 0.35);
    const rGain = gain * (0.65 + pan * 0.35);

    if (isPerc) {
      // Перкусія на каналі 10: бас-бочка (35/36) або робочий/хет шум
      const isKick = n.note === 35 || n.note === 36;
      const len = endIdx - startIdx;
      for (let i = 0; i < len; i += 1) {
        const t = i / sampleRate;
        const env = Math.exp(-t * (isKick ? 14 : 26));
        const val = isKick
          ? Math.sin(TWO_PI * (120 * Math.exp(-t * 18) + 42) * t) * env
          : nextNoise() * env * 0.65;
        left[startIdx + i] += val * lGain;
        right[startIdx + i] += val * rGain;
      }
      continue;
    }

    const freq = 440 * Math.pow(2, (n.note - 69) / 12);
    const attackSec = n.program >= 40 && n.program <= 55 ? 0.045 : 0.012;
    const decaySec = 0.14;
    const sustainLevel = n.program < 32 ? 0.55 : 0.72;
    const timbre = n.program >= 80 ? 'square' : n.program >= 56 ? 'saw' : n.program >= 40 ? 'string' : 'warm';
    const len = endIdx - startIdx;

    for (let i = 0; i < len; i += 1) {
      const t = i / sampleRate;
      let env = 0;
      if (t < attackSec) {
        env = t / attackSec;
      } else if (t < attackSec + decaySec && t < noteDur) {
        env = 1 - ((t - attackSec) / decaySec) * (1 - sustainLevel);
      } else if (t <= noteDur) {
        env = sustainLevel * Math.exp(-(t - attackSec) * 0.45);
      } else {
        const relT = t - noteDur;
        env = sustainLevel * Math.exp(-noteDur * 0.45) * Math.max(0, 1 - relT / releaseSec);
      }

      const phase = (freq * t) % 1;
      let osc = 0;
      if (timbre === 'square') {
        osc = (phase < 0.5 ? 0.65 : -0.65) + 0.35 * Math.sin(TWO_PI * phase);
      } else if (timbre === 'saw') {
        osc = (2 * phase - 1) * 0.55 + Math.sin(TWO_PI * phase) * 0.45;
      } else if (timbre === 'string') {
        const tri = 4 * Math.abs(phase - 0.5) - 1;
        const detuned = Math.sin(TWO_PI * freq * 1.003 * t);
        osc = tri * 0.6 + detuned * 0.4;
      } else {
        // Теплий фортепіанний/трикутний тембр із м’якою 2-ю гармонікою
        const tri = 4 * Math.abs(phase - 0.5) - 1;
        osc = tri * 0.55 + Math.sin(TWO_PI * phase) * 0.35 + Math.sin(TWO_PI * 2 * phase) * 0.1;
      }

      const s = osc * env;
      left[startIdx + i] += s * lGain;
      right[startIdx + i] += s * rGain;
    }
  }

  // М’яка нормалізація без кліпінгу
  let peak = 0;
  for (let i = 0; i < totalSamples; i += 1) {
    const a = Math.abs(left[i]);
    const b = Math.abs(right[i]);
    if (a > peak) peak = a;
    if (b > peak) peak = b;
  }
  if (peak > 0.88) {
    const scale = 0.88 / peak;
    for (let i = 0; i < totalSamples; i += 1) {
      left[i] *= scale;
      right[i] *= scale;
    }
  }

  const timedLyrics = rawLyrics.map((ev) => ({ time: tickToSec(ev.tick), text: ev.text }));
  const vttLyrics = buildKarWebVtt(timedLyrics, totalSec);
  const isKar = getExtension(fileName) === '.kar' || Boolean(vttLyrics);

  return {
    channels: [left, right],
    sampleRate,
    duration: totalSamples / sampleRate,
    formatLabel: isKar ? 'MIDI/KAR 1983' : 'MIDI 1983',
    vttLyrics,
  };
}

/**
 * Автоматично визначає формат ретро-аудіо за магічними байтами або розширенням
 * і декодує його в чистий PCM WAV Blob (плюс vttLyrics для .kar).
 * @param {ArrayBuffer | Uint8Array} arrayBuffer
 * @param {string} [fileName='']
 * @returns {{ wavBlob: Blob, duration: number, sampleRate: number, channels: number, formatLabel: string, vttLyrics: string | null }}
 */
export function decodeRetroAudioToWav(arrayBuffer, fileName = '') {
  const bytes =
    arrayBuffer instanceof Uint8Array
      ? arrayBuffer
      : new Uint8Array(arrayBuffer || new ArrayBuffer(0));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (bytes.byteLength < 12) {
    throw new Error('Файл ретро-аудіо порожній або пошкоджений');
  }

  const ext = getExtension(fileName);
  const magic = view.getUint32(0, false);
  const fourcc = readFourCC(bytes, 0);

  let decoded;
  if (magic === 0x2e736e64 || ext === '.au' || ext === '.snd') {
    decoded = decodeSunAu(view, bytes);
  } else if (fourcc === 'FORM' || ext === '.aiff' || ext === '.aif' || ext === '.aifc') {
    decoded = decodeAiff(view, bytes);
  } else if (fourcc === 'Crea' || ext === '.voc') {
    decoded = decodeCreativeVoc(view, bytes);
  } else if (fourcc === 'MThd' || ext === '.mid' || ext === '.midi' || ext === '.kar') {
    decoded = decodeMidiAndSynthesize(view, bytes, fileName);
  } else {
    throw new Error(`Непідтримуваний формат ретро-аудіо: ${fileName || fourcc}`);
  }

  const wavBlob = encodePcmToWav(decoded.channels, decoded.sampleRate);
  return {
    wavBlob,
    duration: Number(decoded.duration.toFixed(3)),
    sampleRate: decoded.sampleRate,
    channels: decoded.channels.length,
    formatLabel: decoded.formatLabel,
    vttLyrics: decoded.vttLyrics,
  };
}
