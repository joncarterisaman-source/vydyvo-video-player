/**
 * Робота із субтитрами та текстами пісень (v1.3.0):
 * - автодекодування кодувань UTF-8 / UTF-16LE / UTF-16BE / Windows-1251 / KOI8-U;
 * - парсери 7 форматів: WebVTT (.vtt), SubRip (.srt), ASS/SSA (.ass, .ssa),
 *   YouTube SBV (.sbv), TTML/DFXP (.ttml, .dfxp, .xml), LRC (.lrc), MicroDVD (.sub);
 * - зсув синхронізації субтитрів (subtitleOffset) та XSS-безпечна санітизація реплік.
 */

const SRT_TIMESTAMP_PATTERN = /^(\d{1,3}:)?(\d{1,2}):(\d{2})[,.](\d{1,3})$/;
const VTT_TIMESTAMP_PATTERN = /^(\d{1,3}:)?(\d{2}):(\d{2})\.(\d{3})$/;
const ASS_TIMESTAMP_PATTERN = /^(\d{1,2}):(\d{2}):(\d{2})\.(\d{1,3})$/;
const SBV_TIMESTAMP_PATTERN = /^(\d{1,3}:)?(\d{1,2}):(\d{2})\.(\d{1,3})$/;
const VTT_HEADER_PATTERN = /^WEBVTT(?:\s|$|[-–—])/;

const UK_COMMON_LOWER_RE = /[оаиітвекрсулмпднзгчяйюїєґ]/g;
const CYRILLIC_LOWER_RE = /[а-яіїєґё]/g;
const CYRILLIC_UPPER_RE = /[А-ЯІЇЄҐЁ]/g;
const BOX_AND_REPLACEMENT_RE = /[\u2500-\u259F\uFFFD]/g;
const WEIRD_CASE_MIX_RE = /[а-яіїєґ][А-ЯІЇЄҐ]|[А-ЯІЇЄҐ]{2}[а-яіїєґ]/g;

/**
 * Оцінює правдоподібність декодованого кириличного тексту (для вибору між Windows-1251 та KOI8-U).
 * У KOI8-U та Windows-1251 регістри літер інвертовані, тому неправильне кодування дає
 * переважно ВЕЛИКІ літери, змішаний регістр всередині слів і псевдографіку.
 * @param {string} text
 * @returns {number}
 */
function scoreCyrillicReadability(text) {
  if (!text) return 0;
  const commonLower = (text.match(UK_COMMON_LOWER_RE) || []).length;
  const allLower = (text.match(CYRILLIC_LOWER_RE) || []).length;
  const allUpper = (text.match(CYRILLIC_UPPER_RE) || []).length;
  const boxChars = (text.match(BOX_AND_REPLACEMENT_RE) || []).length;
  const weirdMix = (text.match(WEIRD_CASE_MIX_RE) || []).length;
  return commonLower * 3 + allLower * 2 + allUpper * 0.4 - boxChars * 6 - weirdMix * 4;
}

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
 * суворого UTF-8 та автоматичного вибору між Windows-1251 (за замовчуванням) і KOI8-U.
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

  // Суворий UTF-8; якщо є невалідні байти — обираємо між Windows-1251 (надійний дефолт) та KOI8-U
  try {
    return stripBom(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    const cp1251 = stripBom(new TextDecoder('windows-1251').decode(bytes));
    try {
      const koi8u = stripBom(new TextDecoder('koi8-u').decode(bytes));
      if (scoreCyrillicReadability(koi8u) > scoreCyrillicReadability(cp1251)) {
        return koi8u;
      }
    } catch {
      /* Середовище без підтримки koi8-u — залишаємо Windows-1251 */
    }
    return cp1251;
  }
}

/**
 * Форматує мілісекунди у рядок WebVTT `HH:MM:SS.mmm`.
 * @param {number} totalMs
 * @returns {string}
 */
function formatMsToVtt(totalMs) {
  const safeMs = Math.max(0, Math.round(totalMs));
  const hours = Math.floor(safeMs / 3_600_000);
  const minutes = Math.floor((safeMs % 3_600_000) / 60_000);
  const seconds = Math.floor((safeMs % 60_000) / 1000);
  const millis = safeMs % 1000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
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
 * Розбирає мітку часу TTML/DFXP (`HH:MM:SS.mmm`, `HH:MM:SS:ff`, `MM:SS.mmm`, `12.5s`, `1500ms`, `2m`, `1h`).
 * @param {string} raw
 * @returns {{ formatted: string, ms: number } | null}
 */
function parseTtmlTimestamp(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Offset-time: 12.5s, 500ms, 1.5m, 0.5h
  const offsetMatch = /^(\d+(?:\.\d+)?)(ms|s|m|h)$/i.exec(trimmed);
  if (offsetMatch) {
    const val = Number(offsetMatch[1]);
    if (!Number.isFinite(val) || val < 0) return null;
    const unit = offsetMatch[2].toLowerCase();
    const mult = unit === 'ms' ? 1 : unit === 's' ? 1000 : unit === 'm' ? 60_000 : 3_600_000;
    const ms = Math.round(val * mult);
    return { formatted: formatMsToVtt(ms), ms };
  }

  // Clock-time із кадрами: HH:MM:SS:ff (25 fps за замовчуванням)
  const frameClockMatch = /^(\d{1,3}):(\d{2}):(\d{2}):(\d{2})$/.exec(trimmed);
  if (frameClockMatch) {
    const h = Number(frameClockMatch[1]);
    const m = Number(frameClockMatch[2]);
    const s = Number(frameClockMatch[3]);
    const frames = Number(frameClockMatch[4]);
    if (m > 59 || s > 59) return null;
    const ms = Math.round(((h * 60 + m) * 60 + s) * 1000 + (frames / 25) * 1000);
    return { formatted: formatMsToVtt(ms), ms };
  }

  // Стандартний clock-time: HH:MM:SS(.mmm) або MM:SS(.mmm)
  const clockMatch = /^(\d{1,3}:)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/.exec(trimmed);
  if (!clockMatch) return null;
  const h = clockMatch[1] ? Number(clockMatch[1].slice(0, -1)) : 0;
  const m = Number(clockMatch[2]);
  const s = Number(clockMatch[3]);
  const frac = clockMatch[4] ? Number(clockMatch[4].padEnd(3, '0')) : 0;
  if (m > 59 || s > 59) return null;
  const ms = ((h * 60 + m) * 60 + s) * 1000 + frac;
  return { formatted: formatMsToVtt(ms), ms };
}

/**
 * Конвертує телевізійні / стримінгові субтитри TTML / DFXP (.ttml, .dfxp, .xml) у валідний WebVTT.
 * Парсить елементи `<p begin="..." end="...">...</p>`, підтримує `dur`, `<br/>` та очищає вкладені теги.
 * @param {string} ttmlText
 * @returns {string}
 */
export function convertTtmlToVtt(ttmlText) {
  if (typeof ttmlText !== 'string') {
    throw new Error('Порожній або некоректний вміст TTML/DFXP');
  }

  const cleaned = stripBom(ttmlText)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\r\n?/g, '\n')
    .trim();

  if (!cleaned) {
    throw new Error('Файл TTML/DFXP не містить реплік');
  }

  const pRegex = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  const getAttr = (attrs, name) => {
    const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(attrs);
    return m ? (m[1] ?? m[2] ?? '') : '';
  };

  const cues = [];
  let match;
  while ((match = pRegex.exec(cleaned)) !== null) {
    const attrs = match[1];
    const body = match[2];

    const start = parseTtmlTimestamp(getAttr(attrs, 'begin'));
    if (!start) continue;

    let end = parseTtmlTimestamp(getAttr(attrs, 'end'));
    if (!end) {
      const dur = parseTtmlTimestamp(getAttr(attrs, 'dur'));
      if (dur && dur.ms > 0) {
        const endMs = start.ms + dur.ms;
        end = { formatted: formatMsToVtt(endMs), ms: endMs };
      }
    }
    if (!end || end.ms <= start.ms) continue;

    const text = body
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/?[a-z0-9!:_-][^>]*>/gi, '')
      .replace(
        /&(?:amp|lt|gt|quot|#39|apos|nbsp);/gi,
        (entity) => BASIC_ENTITIES[entity.toLowerCase()] ?? entity,
      )
      .replace(/-->/g, '--&gt;')
      .split('\n')
      .map((line) => line.replace(/[ \t]+/g, ' ').trim())
      .filter((line) => line.length > 0)
      .join('\n');

    if (!text) continue;
    cues.push(`${start.formatted} --> ${end.formatted}\n${text}`);
  }

  if (cues.length === 0) {
    throw new Error('У файлі TTML/DFXP не знайдено коректних реплік');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Конвертує синхронні тексти пісень LRC (.lrc) у валідний WebVTT.
 * Підтримує `[mm:ss.xx]`, `[mm:ss.xxx]`, кілька міток на рядок; час завершення визначається
 * за початком наступного рядка або +4 с для останньої репліки.
 * @param {string} lrcText
 * @returns {string}
 */
export function convertLrcToVtt(lrcText) {
  if (typeof lrcText !== 'string') {
    throw new Error('Порожній або некоректний вміст LRC');
  }

  const cleaned = stripBom(lrcText).replace(/\r\n?/g, '\n').trim();
  if (!cleaned) {
    throw new Error('Файл LRC порожній');
  }

  const tagRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const entries = [];

  for (const rawLine of cleaned.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    tagRegex.lastIndex = 0;
    const timestamps = [];
    let match;
    while ((match = tagRegex.exec(line)) !== null) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      if (seconds > 59) continue;
      const frac = match[3] || '';
      const millis =
        frac.length === 0
          ? 0
          : frac.length === 1
            ? Number(frac) * 100
            : frac.length === 2
              ? Number(frac) * 10
              : Number(frac.slice(0, 3));
      timestamps.push((minutes * 60 + seconds) * 1000 + millis);
    }

    if (timestamps.length === 0) continue;

    const lyricText = line
      .replace(tagRegex, '')
      // Прибираємо вбудовані word-level таймкоди Enhanced LRC <mm:ss.xx>
      .replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g, '')
      .replace(/-->/g, '--&gt;')
      .trim();

    for (const startMs of timestamps) {
      entries.push({ startMs, text: lyricText });
    }
  }

  entries.sort((a, b) => a.startMs - b.startMs);

  const cues = [];
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (!entry.text) continue;

    let endMs = entry.startMs + 4000;
    for (let j = i + 1; j < entries.length; j += 1) {
      if (entries[j].startMs > entry.startMs) {
        endMs = entries[j].startMs;
        break;
      }
    }

    if (endMs <= entry.startMs) continue;
    cues.push(`${formatMsToVtt(entry.startMs)} --> ${formatMsToVtt(endMs)}\n${entry.text}`);
  }

  if (cues.length === 0) {
    throw new Error('У файлі LRC не знайдено синхронних рядків тексту');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Конвертує субтитри формату MicroDVD (.sub — `{start}{end}Line1|Line2`) у валідний WebVTT.
 * @param {string} subText
 * @param {number} [fps=25]
 * @returns {string}
 */
export function convertMicroDvdToVtt(subText, fps = 25) {
  if (typeof subText !== 'string') {
    throw new Error('Порожній або некоректний вміст MicroDVD (.sub)');
  }

  const cleaned = stripBom(subText).replace(/\r\n?/g, '\n').trim();
  if (!cleaned) {
    throw new Error('Файл MicroDVD (.sub) порожній');
  }

  let effectiveFps = Number.isFinite(Number(fps)) && Number(fps) > 0 ? Number(fps) : 25;
  const lines = cleaned.split('\n');
  const cues = [];

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx].trim();
    if (!line) continue;

    const match = /^\{(\d+)\}\{(\d+)\}(.+)$/.exec(line);
    if (!match) continue;

    const startFrame = Number(match[1]);
    const endFrame = Number(match[2]);
    const rawBody = match[3].trim();

    // Підтримка заголовка FPS у першому рядку MicroDVD: {1}{1}23.976
    if (idx === 0 && startFrame === endFrame && /^\d+(?:\.\d+)?$/.test(rawBody)) {
      const headerFps = Number(rawBody);
      if (Number.isFinite(headerFps) && headerFps > 0 && headerFps <= 240) {
        effectiveFps = headerFps;
      }
      continue;
    }

    if (endFrame <= startFrame) continue;

    const startMs = Math.round((startFrame / effectiveFps) * 1000);
    const endMs = Math.round((endFrame / effectiveFps) * 1000);
    if (endMs <= startMs) continue;

    const text = rawBody
      .replace(/\{[a-z]:[^}]*\}/gi, '')
      .split('|')
      .map((part) => part.trim().replace(/-->/g, '--&gt;'))
      .filter((part) => part.length > 0)
      .join('\n');

    if (!text) continue;
    cues.push(`${formatMsToVtt(startMs)} --> ${formatMsToVtt(endMs)}\n${text}`);
  }

  if (cues.length === 0) {
    throw new Error('У файлі MicroDVD (.sub) не знайдено коректних реплік');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Розбирає вміст файлу субтитрів або текстів пісень (7 форматів:
 * .vtt, .srt, .ass/.ssa, .sbv, .ttml/.dfxp/.xml, .lrc, .sub) і повертає валідний WebVTT.
 * @param {string} content
 * @param {string} [filename]
 * @returns {{ vttContent: string, format: 'vtt' | 'srt' | 'ass' | 'sbv' | 'ttml' | 'lrc' | 'sub' }}
 */
export function parseSubtitleFileContent(content, filename = '') {
  const lower = String(filename || '').toLowerCase();
  const trimmed = stripBom(String(content || '')).trim();

  if (lower.endsWith('.ttml') || lower.endsWith('.dfxp') || lower.endsWith('.xml')) {
    return { vttContent: convertTtmlToVtt(trimmed), format: 'ttml' };
  }

  if (lower.endsWith('.lrc')) {
    return { vttContent: convertLrcToVtt(trimmed), format: 'lrc' };
  }

  if (lower.endsWith('.sub')) {
    return { vttContent: convertMicroDvdToVtt(trimmed), format: 'sub' };
  }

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
  if (/<tt\b/i.test(trimmed) || /<p\b[^>]*\bbegin\s*=/i.test(trimmed)) {
    return { vttContent: convertTtmlToVtt(trimmed), format: 'ttml' };
  }
  if (/^\[Script Info\]/im.test(trimmed) || /^Dialogue\s*:/im.test(trimmed)) {
    return { vttContent: convertAssToVtt(trimmed), format: 'ass' };
  }
  if (/^\{\d+\}\{\d+\}/m.test(trimmed)) {
    return { vttContent: convertMicroDvdToVtt(trimmed), format: 'sub' };
  }
  if (/^\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/m.test(trimmed)) {
    return { vttContent: convertLrcToVtt(trimmed), format: 'lrc' };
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
