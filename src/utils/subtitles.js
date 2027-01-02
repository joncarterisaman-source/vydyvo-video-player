/**
 * Робота із субтитрами (v1.2.0):
 * - автодекодування кодувань UTF-8 / UTF-16LE / UTF-16BE / Windows-1251;
 * - парсери 4 форматів: WebVTT (.vtt), SubRip (.srt), ASS/SSA (.ass, .ssa), YouTube SBV (.sbv);
 * - зсув синхронізації субтитрів (subtitleOffset) та XSS-безпечна санітизація реплік.
 */

const SRT_TIMESTAMP_PATTERN = /^(\d{1,3}:)?(\d{1,2}):(\d{2})[,.](\d{1,3})$/;
const VTT_TIMESTAMP_PATTERN = /^(\d{1,3}:)?(\d{2}):(\d{2})\.(\d{3})$/;
const ASS_TIMESTAMP_PATTERN = /^(\d{1,2}):(\d{2}):(\d{2})\.(\d{1,3})$/;
const SBV_TIMESTAMP_PATTERN = /^(\d{1,3}:)?(\d{1,2}):(\d{2})\.(\d{1,3})$/;
const VTT_HEADER_PATTERN = /^WEBVTT(?:\s|$|[-–—])/;

/**
 * Видаляє UTF-8 BOM (Byte Order Mark) на початку тексту, якщо він присутній.
 * @param {string} text
 * @returns {string}
 */
export function stripBom(text) {
  if (typeof text !== 'string') return '';
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * Автоматично декодує байти файлу субтитрів із підтримкою UTF-8 BOM, UTF-16LE/BE BOM,
 * суворого UTF-8 та автоматичного переходу на Windows-1251 для кириличних файлів.
 * @param {ArrayBuffer | Uint8Array} bufferOrBytes
 * @returns {string}
 */
export function decodeSubtitleBytes(bufferOrBytes) {
  const bytes =
    bufferOrBytes instanceof Uint8Array
      ? bufferOrBytes
      : new Uint8Array(bufferOrBytes || new ArrayBuffer(0));

  if (bytes.byteLength === 0) return '';

  // UTF-8 BOM: EF BB BF
  if (bytes.byteLength >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return stripBom(new TextDecoder('utf-8').decode(bytes));
  }

  // UTF-16LE BOM: FF FE
  if (bytes.byteLength >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return stripBom(new TextDecoder('utf-16le').decode(bytes));
  }

  // UTF-16BE BOM: FE FF
  if (bytes.byteLength >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return stripBom(new TextDecoder('utf-16be').decode(bytes));
  }

  // Суворий UTF-8; якщо є невалідні байти — декодуємо як Windows-1251
  try {
    return stripBom(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return stripBom(new TextDecoder('windows-1251').decode(bytes));
  }
}

/**
 * Розбирає мітку часу SRT у мілісекунди та нормалізований рядок `HH:MM:SS.mmm`.
 * @param {string} raw
 * @returns {{ formatted: string, ms: number } | null}
 */
function parseSrtTimestamp(raw) {
  const match = raw.trim().match(SRT_TIMESTAMP_PATTERN);
  if (!match) return null;

  const hoursNum = match[1] ? Number(match[1].slice(0, -1)) : 0;
  const minutesNum = Number(match[2]);
  const secondsNum = Number(match[3]);
  const millisStr = match[4].padEnd(3, '0');
  const millisNum = Number(millisStr);

  if (minutesNum > 59 || secondsNum > 59) {
    return null;
  }

  const hours = String(hoursNum).padStart(2, '0');
  const minutes = String(minutesNum).padStart(2, '0');
  const seconds = String(secondsNum).padStart(2, '0');

  return {
    formatted: `${hours}:${minutes}:${seconds}.${millisStr}`,
    ms: ((hoursNum * 60 + minutesNum) * 60 + secondsNum) * 1000 + millisNum,
  };
}

/**
 * Розбирає мітку часу ASS/SSA (`H:MM:SS.cc`) у мілісекунди та `HH:MM:SS.mmm`.
 * @param {string} raw
 * @returns {{ formatted: string, ms: number } | null}
 */
function parseAssTimestamp(raw) {
  const match = raw.trim().match(ASS_TIMESTAMP_PATTERN);
  if (!match) return null;

  const hoursNum = Number(match[1]);
  const minutesNum = Number(match[2]);
  const secondsNum = Number(match[3]);
  const frac = match[4];
  const millisStr = frac.length === 2 ? `${frac}0` : frac.padEnd(3, '0').slice(0, 3);
  const millisNum = Number(millisStr);

  if (minutesNum > 59 || secondsNum > 59) return null;

  return {
    formatted: `${String(hoursNum).padStart(2, '0')}:${String(minutesNum).padStart(2, '0')}:${String(secondsNum).padStart(2, '0')}.${millisStr}`,
    ms: ((hoursNum * 60 + minutesNum) * 60 + secondsNum) * 1000 + millisNum,
  };
}

/**
 * Розбирає мітку часу SBV (`0:00:01.500` або `00:01.500`) у мілісекунди та `HH:MM:SS.mmm`.
 * @param {string} raw
 * @returns {{ formatted: string, ms: number } | null}
 */
function parseSbvTimestamp(raw) {
  const match = raw.trim().match(SBV_TIMESTAMP_PATTERN);
  if (!match) return null;

  const hoursNum = match[1] ? Number(match[1].slice(0, -1)) : 0;
  const minutesNum = Number(match[2]);
  const secondsNum = Number(match[3]);
  const millisStr = match[4].padEnd(3, '0').slice(0, 3);
  const millisNum = Number(millisStr);

  if (minutesNum > 59 || secondsNum > 59) return null;

  return {
    formatted: `${String(hoursNum).padStart(2, '0')}:${String(minutesNum).padStart(2, '0')}:${String(secondsNum).padStart(2, '0')}.${millisStr}`,
    ms: ((hoursNum * 60 + minutesNum) * 60 + secondsNum) * 1000 + millisNum,
  };
}

/**
 * Розбирає мітку часу WebVTT у мілісекунди.
 * @param {string} raw
 * @returns {number | null}
 */
function parseVttTimestampMs(raw) {
  const match = raw.trim().match(VTT_TIMESTAMP_PATTERN);
  if (!match) return null;

  const hoursNum = match[1] ? Number(match[1].slice(0, -1)) : 0;
  const minutesNum = Number(match[2]);
  const secondsNum = Number(match[3]);
  const millisNum = Number(match[4]);

  if (minutesNum > 59 || secondsNum > 59) {
    return null;
  }

  return ((hoursNum * 60 + minutesNum) * 60 + secondsNum) * 1000 + millisNum;
}

/**
 * Конвертує текст у форматі SubRip (.srt) у валідний WebVTT.
 * @param {string} srtText
 * @returns {string}
 */
export function convertSrtToVtt(srtText) {
  if (typeof srtText !== 'string') {
    throw new Error('Порожній або некоректний вміст SRT');
  }

  const cleaned = stripBom(srtText).replace(/\r\n?/g, '\n').trim();
  if (!cleaned) {
    throw new Error('Файл SRT не містить реплік');
  }

  const rawBlocks = cleaned.split(/\n{2,}/);
  const cues = [];

  for (const rawBlock of rawBlocks) {
    const lines = rawBlock
      .split('\n')
      .map((line) => line.trimEnd())
      .filter(
        (line, idx, arr) =>
          !(idx === 0 && line.trim() === '') && !(idx === arr.length - 1 && line.trim() === ''),
      );

    if (lines.length === 0) continue;

    let timingLineIdx = -1;
    for (let i = 0; i < Math.min(lines.length, 2); i += 1) {
      if (lines[i].includes('-->')) {
        timingLineIdx = i;
        break;
      }
    }

    if (timingLineIdx === -1) continue;

    const timingLine = lines[timingLineIdx].trim();
    const arrowIndex = timingLine.indexOf('-->');
    const rawStart = timingLine.slice(0, arrowIndex).trim();
    const restAfterArrow = timingLine.slice(arrowIndex + 3).trim();
    const endTokenMatch = restAfterArrow.match(/^([^\s]+)/);
    const rawEnd = endTokenMatch ? endTokenMatch[1] : '';

    const start = parseSrtTimestamp(rawStart);
    const end = parseSrtTimestamp(rawEnd);
    if (!start || !end || end.ms <= start.ms) continue;

    const textLines = lines
      .slice(timingLineIdx + 1)
      .map((line) => line.replace(/^\s+/, '').replace(/-->/g, '--&gt;'))
      .filter((line) => line.length > 0);

    if (textLines.length === 0) continue;

    cues.push(`${start.formatted} --> ${end.formatted}\n${textLines.join('\n')}`);
  }

  if (cues.length === 0) {
    throw new Error('У файлі SRT не знайдено коректних таймкодів');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Конвертує субтитри у форматі SubStation Alpha (.ass / .ssa) у валідний WebVTT.
 * Парсить секцію [Events] (рядок Format: та всі Dialogue:), очищає теги `{...}`,
 * перетворює `\N`/`\n` у переноси рядка, `\h` у пробіл і перевіряє `end > start`.
 * @param {string} assText
 * @returns {string}
 */
export function convertAssToVtt(assText) {
  if (typeof assText !== 'string') {
    throw new Error('Порожній або некоректний вміст ASS/SSA');
  }

  const cleaned = stripBom(assText).replace(/\r\n?/g, '\n');
  const lines = cleaned.split('\n');

  let inEvents = false;
  let startIdx = 1;
  let endIdx = 2;
  let textIdx = 9;
  const cues = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';')) continue;

    if (/^\[Events\]$/i.test(line)) {
      inEvents = true;
      continue;
    }
    if (line.startsWith('[') && line.endsWith(']')) {
      inEvents = false;
      continue;
    }

    if (inEvents && /^Format\s*:/i.test(line)) {
      const cols = line
        .slice(line.indexOf(':') + 1)
        .split(',')
        .map((c) => c.trim().toLowerCase());
      const s = cols.indexOf('start');
      const e = cols.indexOf('end');
      const t = cols.indexOf('text');
      if (s !== -1) startIdx = s;
      if (e !== -1) endIdx = e;
      if (t !== -1) textIdx = t;
      continue;
    }

    if (!/^Dialogue\s*:/i.test(line)) continue;

    const payload = line.slice(line.indexOf(':') + 1);
    const parts = [];
    let cursor = 0;
    for (let i = 0; i < textIdx; i += 1) {
      const comma = payload.indexOf(',', cursor);
      if (comma === -1) break;
      parts.push(payload.slice(cursor, comma).trim());
      cursor = comma + 1;
    }
    if (parts.length < textIdx) continue;
    parts.push(payload.slice(cursor));

    const start = parseAssTimestamp(parts[startIdx] || '');
    const end = parseAssTimestamp(parts[endIdx] || '');
    if (!start || !end || end.ms <= start.ms) continue;

    const rawText = parts[textIdx] || '';
    const cleanedText = rawText
      // Видаляємо всі ASS override-блоки {...}
      .replace(/\{[^}]*\}/g, '')
      // Переноси рядка та нерозривні пробіли
      .replace(/\\[Nn]/g, '\n')
      .replace(/\\h/g, ' ')
      .replace(/-->/g, '--&gt;')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .join('\n');

    if (!cleanedText) continue;

    cues.push(`${start.formatted} --> ${end.formatted}\n${cleanedText}`);
  }

  if (cues.length === 0) {
    throw new Error('У файлі ASS/SSA не знайдено коректних реплік Dialogue');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Конвертує субтитри формату YouTube SBV (.sbv) у валідний WebVTT.
 * @param {string} sbvText
 * @returns {string}
 */
export function convertSbvToVtt(sbvText) {
  if (typeof sbvText !== 'string') {
    throw new Error('Порожній або некоректний вміст SBV');
  }

  const cleaned = stripBom(sbvText).replace(/\r\n?/g, '\n').trim();
  if (!cleaned) {
    throw new Error('Файл SBV не містить реплік');
  }

  const blocks = cleaned.split(/\n{2,}/);
  const cues = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length < 2) continue;

    const timingLine = lines[0].trim();
    const commaIdx = timingLine.indexOf(',');
    if (commaIdx === -1) continue;

    const start = parseSbvTimestamp(timingLine.slice(0, commaIdx));
    const end = parseSbvTimestamp(timingLine.slice(commaIdx + 1));
    if (!start || !end || end.ms <= start.ms) continue;

    const textLines = lines
      .slice(1)
      .map((l) => l.trim().replace(/-->/g, '--&gt;'))
      .filter((l) => l.length > 0);
    if (textLines.length === 0) continue;

    cues.push(`${start.formatted} --> ${end.formatted}\n${textLines.join('\n')}`);
  }

  if (cues.length === 0) {
    throw new Error('У файлі SBV не знайдено коректних таймкодів');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Перевіряє та нормалізує текст WebVTT, ігноруючи коментарі NOTE і блоки STYLE/REGION.
 * @param {string} vttText
 * @returns {string}
 */
export function normalizeVtt(vttText) {
  if (typeof vttText !== 'string') {
    throw new Error('Некоректний вміст WebVTT');
  }

  const cleaned = stripBom(vttText).replace(/\r\n?/g, '\n').trim();
  if (!VTT_HEADER_PATTERN.test(cleaned)) {
    throw new Error('Файл WebVTT має починатися із заголовка WEBVTT');
  }

  const blocks = cleaned.split(/\n{2,}/).slice(1);
  let validCuesCount = 0;

  for (const block of blocks) {
    const trimmedBlock = block.trim();
    if (!trimmedBlock) continue;
    if (/^(?:NOTE|STYLE|REGION)(?:\s|$)/.test(trimmedBlock)) continue;

    const lines = trimmedBlock.split('\n');
    const timingLine = lines.find((line) => line.includes('-->'));
    if (!timingLine) continue;

    const arrowIdx = timingLine.indexOf('-->');
    const rawStart = timingLine.slice(0, arrowIdx).trim();
    const rest = timingLine.slice(arrowIdx + 3).trim();
    const endMatch = rest.match(/^([^\s]+)/);
    const rawEnd = endMatch ? endMatch[1] : '';

    const startMs = parseVttTimestampMs(rawStart);
    const endMs = parseVttTimestampMs(rawEnd);
    if (startMs !== null && endMs !== null && endMs > startMs) {
      validCuesCount += 1;
    }
  }

  if (validCuesCount === 0) {
    throw new Error('У файлі WebVTT не знайдено коректних реплік');
  }

  return `${cleaned}\n`;
}

/**
 * Розбирає вміст файлу субтитрів (.vtt, .srt, .ass, .ssa, .sbv) і повертає валідний WebVTT.
 * @param {string} content
 * @param {string} [filename]
 * @returns {{ vttContent: string, format: 'vtt' | 'srt' | 'ass' | 'sbv' }}
 */
export function parseSubtitleFileContent(content, filename = '') {
  const lower = String(filename || '').toLowerCase();
  const trimmed = stripBom(String(content || '')).trim();

  if (lower.endsWith('.ass') || lower.endsWith('.ssa')) {
    return { vttContent: convertAssToVtt(trimmed), format: 'ass' };
  }

  if (lower.endsWith('.sbv')) {
    return { vttContent: convertSbvToVtt(trimmed), format: 'sbv' };
  }

  if (lower.endsWith('.srt')) {
    return { vttContent: convertSrtToVtt(trimmed), format: 'srt' };
  }

  if (lower.endsWith('.vtt')) {
    return { vttContent: normalizeVtt(trimmed), format: 'vtt' };
  }

  // Автовизначення за вмістом
  if (VTT_HEADER_PATTERN.test(trimmed)) {
    return { vttContent: normalizeVtt(trimmed), format: 'vtt' };
  }
  if (/^\[Script Info\]/im.test(trimmed) || /^Dialogue\s*:/im.test(trimmed)) {
    return { vttContent: convertAssToVtt(trimmed), format: 'ass' };
  }
  if (/^\d{1,3}:\d{2}:\d{2}\.\d{1,3},\d{1,3}:\d{2}:\d{2}\.\d{1,3}/m.test(trimmed)) {
    return { vttContent: convertSbvToVtt(trimmed), format: 'sbv' };
  }

  return { vttContent: convertSrtToVtt(trimmed), format: 'srt' };
}

/**
 * Відбирає активні репліки субтитрів із урахуванням зсуву синхронізації (subtitleOffset у секундах).
 * Позитивний зсув (+0,5 с) затримує показ субтитрів; від’ємний (−0,5 с) прискорює показ.
 * @param {ArrayLike<{ startTime: number, endTime: number, text: string }> | null} cues
 * @param {number} currentTime
 * @param {number} [offsetSeconds]
 * @returns {Array<{ startTime: number, endTime: number, text: string }>}
 */
export function getOffsetActiveCues(cues, currentTime, offsetSeconds = 0) {
  if (!cues || !Number.isFinite(currentTime)) return [];
  const offset = Number.isFinite(offsetSeconds) ? offsetSeconds : 0;
  const queryTime = currentTime - offset;
  const active = [];
  for (let i = 0; i < cues.length; i += 1) {
    const cue = cues[i];
    if (!cue) continue;
    if (queryTime >= cue.startTime && queryTime <= cue.endTime) {
      active.push(cue);
    }
  }
  return active;
}

const BASIC_ENTITIES = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

/**
 * Безпечно очищає текст репліки WebVTT/SRT/ASS/SBV від тегів розмітки,
 * не пошкоджуючи звичайні знаки порівняння (`x < 5 і y > 10`),
 * та декодує базові сутності для рендеру через textContent / createTextNode.
 * @param {string} rawCueText
 * @returns {string}
 */
export function sanitizeCueText(rawCueText) {
  if (typeof rawCueText !== 'string') return '';

  const withoutTags = rawCueText
    .replace(/\r\n?/g, '\n')
    .replace(/\{\\[^}]+\}/g, '')
    .replace(/<\/?[a-z0-9!][^>]*>/gi, '');

  const decoded = withoutTags.replace(
    /&(?:amp|lt|gt|quot|#39|apos|nbsp);/gi,
    (entity) => BASIC_ENTITIES[entity.toLowerCase()] ?? entity,
  );

  return decoded
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n');
}
