/**
 * Робота із субтитрами та текстами пісень (v1.6.0):
 * - автодекодування 7 кодувань: UTF-8 / UTF-16LE / UTF-16BE / Windows-1251 / KOI8-U / ISO-8859-5 / IBM866;
 * - парсери 18 форматів: WebVTT (.vtt), SubRip (.srt), ASS/SSA (.ass, .ssa), YouTube SBV (.sbv),
 *   TTML/DFXP (.ttml, .dfxp, .xml), LRC (.lrc), MicroDVD (.sub), SubViewer 2.0 (.sub),
 *   SAMI (.smi, .sami), MPL2 (.txt), Spruce STL (.stl), RealText (.rt), JACOsub (.jss),
 *   Scenarist SCC (.scc), USF (.usf), PJS (.pjs), AQTitle (.aqt), VPlayer (.vplayer, .cap);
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
const CYRILLIC_PAIR_RE = /[а-яіїєґ]{2}/g;
const GARBAGE_SYMBOLS_RE = /[\u0080-\u009F\u2500-\u259F\uFFFD¤¦§©¬®°±µ¶·№]/g;
const WEIRD_CASE_MIX_RE = /[а-яіїєґ][А-ЯІЇЄҐ]|[А-ЯІЇЄҐ]{2}[а-яіїєґ]/g;

/**
 * Оцінює правдоподібність декодованого кириличного тексту (для вибору серед
 * Windows-1251, KOI8-U, ISO-8859-5 та IBM866).
 * Неправильне кодування породжує інвертований регістр, псевдографіку та службові символи.
 * @param {string} text
 * @returns {number}
 */
function scoreCyrillicReadability(text) {
  if (!text) return 0;
  const commonLower = (text.match(UK_COMMON_LOWER_RE) || []).length;
  const allLower = (text.match(CYRILLIC_LOWER_RE) || []).length;
  const allUpper = (text.match(CYRILLIC_UPPER_RE) || []).length;
  const pairs = (text.match(CYRILLIC_PAIR_RE) || []).length;
  const garbageChars = (text.match(GARBAGE_SYMBOLS_RE) || []).length;
  const weirdMix = (text.match(WEIRD_CASE_MIX_RE) || []).length;
  return commonLower * 3 + allLower * 2 + pairs * 1.5 + allUpper * 0.4 - garbageChars * 6 - weirdMix * 4;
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
 * Автоматично декодує байти файлу субтитрів із підтримкою 7 кодувань:
 * UTF-8 BOM, UTF-16LE/BE BOM, суворого UTF-8 та автовибору серед
 * Windows-1251 (пріоритет за замовчуванням), KOI8-U, ISO-8859-5 та IBM866.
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

  // Суворий UTF-8; якщо є невалідні байти — обираємо найкраще з 4 кириличних кодувань (Windows-1251 — дефолт)
  try {
    return stripBom(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    let bestText = stripBom(new TextDecoder('windows-1251').decode(bytes));
    let bestScore = scoreCyrillicReadability(bestText);

    for (const encoding of ['koi8-u', 'iso-8859-5', 'ibm866']) {
      try {
        const candidate = stripBom(new TextDecoder(encoding).decode(bytes));
        const score = scoreCyrillicReadability(candidate);
        if (score > bestScore) {
          bestScore = score;
          bestText = candidate;
        }
      } catch {
        /* Ігноруємо кодування, недоступне у середовищі */
      }
    }

    return bestText;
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
 * Конвертує субтитри формату SAMI (.smi, .sami — `<SYNC Start=1000><P>...`) у валідний WebVTT.
 * Очищає HTML-теги, декодує сутності та використовує порожні `<SYNC>` як межі завершення реплік.
 * @param {string} samiText
 * @returns {string}
 */
export function convertSamiToVtt(samiText) {
  if (typeof samiText !== 'string') {
    throw new Error('Порожній або некоректний вміст SAMI (.smi)');
  }

  const cleaned = stripBom(samiText)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<head\b[\s\S]*?<\/head>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/\r\n?/g, '\n')
    .trim();

  if (!cleaned) {
    throw new Error('Файл SAMI (.smi) порожній');
  }

  const syncRegex = /<sync\b[^>]*\bstart\s*=\s*["']?(\d+)["']?[^>]*>([\s\S]*?)(?=<sync\b|<\/body\b|<\/sami\b|$)/gi;
  const entries = [];

  let match;
  while ((match = syncRegex.exec(cleaned)) !== null) {
    const startMs = Number(match[1]);
    if (!Number.isFinite(startMs) || startMs < 0) continue;

    const text = match[2]
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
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

    entries.push({ startMs, text });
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
    throw new Error('У файлі SAMI (.smi) не знайдено коректних реплік');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Конвертує субтитри формату MPL2 (.txt — `[startDeci][endDeci]Рядок1|Рядок2`, десяті секунди) у WebVTT.
 * @param {string} mpl2Text
 * @returns {string}
 */
export function convertMpl2ToVtt(mpl2Text) {
  if (typeof mpl2Text !== 'string') {
    throw new Error('Порожній або некоректний вміст MPL2');
  }

  const cleaned = stripBom(mpl2Text).replace(/\r\n?/g, '\n').trim();
  if (!cleaned) {
    throw new Error('Файл MPL2 порожній');
  }

  const cues = [];
  for (const rawLine of cleaned.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = /^\[(\d+)\]\[(\d+)\](.+)$/.exec(line);
    if (!match) continue;

    const startDeci = Number(match[1]);
    const endDeci = Number(match[2]);
    if (!Number.isFinite(startDeci) || !Number.isFinite(endDeci) || endDeci <= startDeci) continue;

    const text = match[3]
      .split('|')
      .map((part) => part.trim().replace(/^\/+/, '').replace(/-->/g, '--&gt;').trim())
      .filter((part) => part.length > 0)
      .join('\n');

    if (!text) continue;
    cues.push(`${formatMsToVtt(startDeci * 100)} --> ${formatMsToVtt(endDeci * 100)}\n${text}`);
  }

  if (cues.length === 0) {
    throw new Error('У файлі MPL2 не знайдено коректних реплік');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Конвертує субтитри формату SubViewer 2.0 (.sub — `00:00:01.00,00:00:05.00\nText[br]Line2`) у WebVTT.
 * @param {string} subViewerText
 * @returns {string}
 */
export function convertSubViewer2ToVtt(subViewerText) {
  if (typeof subViewerText !== 'string') {
    throw new Error('Порожній або некоректний вміст SubViewer 2.0');
  }

  const cleaned = stripBom(subViewerText).replace(/\r\n?/g, '\n').trim();
  if (!cleaned) {
    throw new Error('Файл SubViewer 2.0 порожній');
  }

  const timingRe = /^(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})\s*,\s*(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})$/;
  const lines = cleaned.split('\n');
  const cues = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    const match = timingRe.exec(line);
    if (!match) continue;

    const start = parseSrtTimestamp(match[1]);
    const end = parseSrtTimestamp(match[2]);
    if (!start || !end || end.ms <= start.ms) continue;

    const textLines = [];
    while (i + 1 < lines.length) {
      const next = lines[i + 1].trim();
      if (!next || timingRe.test(next)) break;
      i += 1;
      textLines.push(next);
    }

    const text = textLines
      .join('\n')
      .replace(/\[br\]/gi, '\n')
      .replace(/\{[^}]*\}/g, '')
      .replace(/-->/g, '--&gt;')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .join('\n');

    if (!text) continue;
    cues.push(`${start.formatted} --> ${end.formatted}\n${text}`);
  }

  if (cues.length === 0) {
    throw new Error('У файлі SubViewer 2.0 не знайдено коректних реплік');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Конвертує субтитри формату Spruce STL (.stl — `HH:MM:SS:FF , HH:MM:SS:FF , Text`) у WebVTT.
 * @param {string} stlText
 * @param {number} [fps=25]
 * @returns {string}
 */
export function convertSpruceStlToVtt(stlText, fps = 25) {
  if (typeof stlText !== 'string') {
    throw new Error('Порожній або некоректний вміст Spruce STL (.stl)');
  }

  const cleaned = stripBom(stlText).replace(/\r\n?/g, '\n').trim();
  if (!cleaned) {
    throw new Error('Файл Spruce STL (.stl) порожній');
  }

  const effectiveFps = Number.isFinite(Number(fps)) && Number(fps) > 0 ? Number(fps) : 25;
  const parseStlTc = (raw) => {
    const m = /^(\d{2}):(\d{2}):(\d{2})[:.;](\d{2})$/.exec(raw.trim());
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    const s = Number(m[3]);
    const ff = Number(m[4]);
    if (min > 59 || s > 59) return null;
    return Math.round(((h * 60 + min) * 60 + s) * 1000 + (ff / effectiveFps) * 1000);
  };

  const cues = [];
  for (const rawLine of cleaned.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//') || line.startsWith('$')) continue;

    const match = /^(\d{2}:\d{2}:\d{2}[:.;]\d{2})\s*,\s*(\d{2}:\d{2}:\d{2}[:.;]\d{2})\s*,\s*(.+)$/.exec(line);
    if (!match) continue;

    const startMs = parseStlTc(match[1]);
    const endMs = parseStlTc(match[2]);
    if (startMs === null || endMs === null || endMs <= startMs) continue;

    const text = match[3]
      .replace(/\^[IBUF]/gi, '')
      .split('|')
      .map((part) => part.trim().replace(/-->/g, '--&gt;'))
      .filter((part) => part.length > 0)
      .join('\n');

    if (!text) continue;
    cues.push(`${formatMsToVtt(startMs)} --> ${formatMsToVtt(endMs)}\n${text}`);
  }

  if (cues.length === 0) {
    throw new Error('У файлі Spruce STL (.stl) не знайдено коректних реплік');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Конвертує субтитри формату RealText (.rt — `<Time begin="..." end="..."/>Text`) у WebVTT.
 * @param {string} rtText
 * @returns {string}
 */
export function convertRealTextToVtt(rtText) {
  if (typeof rtText !== 'string') {
    throw new Error('Порожній або некоректний вміст RealText (.rt)');
  }

  const cleaned = stripBom(rtText)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\r\n?/g, '\n')
    .trim();

  if (!cleaned) {
    throw new Error('Файл RealText (.rt) порожній');
  }

  const parseRtTime = (raw) => {
    if (!raw) return null;
    const t = raw.trim();
    if (/^\d+(?:\.\d+)?$/.test(t)) {
      const sec = Number(t);
      return Number.isFinite(sec) && sec >= 0 ? Math.round(sec * 1000) : null;
    }
    const parsed = parseTtmlTimestamp(t);
    return parsed ? parsed.ms : null;
  };

  const getAttr = (attrs, name) => {
    const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s/>]+))`, 'i').exec(attrs);
    return m ? (m[1] ?? m[2] ?? m[3] ?? '') : '';
  };

  const timeTagRegex = /<time\b([^>]*?)\/?>([\s\S]*?)(?=<time\b|<\/window\b|$)/gi;
  const entries = [];

  let match;
  while ((match = timeTagRegex.exec(cleaned)) !== null) {
    const attrs = match[1];
    const body = match[2];
    const startMs = parseRtTime(getAttr(attrs, 'begin'));
    if (startMs === null) continue;

    const explicitEndMs = parseRtTime(getAttr(attrs, 'end'));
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

    entries.push({ startMs, explicitEndMs, text });
  }

  entries.sort((a, b) => a.startMs - b.startMs);

  const cues = [];
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (!entry.text) continue;

    let endMs = entry.explicitEndMs;
    if (endMs === null || endMs <= entry.startMs) {
      endMs = entry.startMs + 4000;
      for (let j = i + 1; j < entries.length; j += 1) {
        if (entries[j].startMs > entry.startMs) {
          endMs = entries[j].startMs;
          break;
        }
      }
    }

    if (endMs <= entry.startMs) continue;
    cues.push(`${formatMsToVtt(entry.startMs)} --> ${formatMsToVtt(endMs)}\n${entry.text}`);
  }

  if (cues.length === 0) {
    throw new Error('У файлі RealText (.rt) не знайдено коректних реплік');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Конвертує субтитри формату JACOsub (.jss — `HH:MM:SS.dd HH:MM:SS.dd Text` з `\n`) у WebVTT.
 * @param {string} jssText
 * @returns {string}
 */
export function convertJacoSubToVtt(jssText) {
  if (typeof jssText !== 'string') {
    throw new Error('Порожній або некоректний вміст JACOsub (.jss)');
  }

  const cleaned = stripBom(jssText).replace(/\r\n?/g, '\n').trim();
  if (!cleaned) {
    throw new Error('Файл JACOsub (.jss) порожній');
  }

  let timeres = 100;
  const parseJssTime = (raw) => {
    const m = /^(\d{1,2}:)?(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?$/.exec(raw.trim());
    if (!m) return null;
    const h = m[1] ? Number(m[1].slice(0, -1)) : 0;
    const min = Number(m[2]);
    const s = Number(m[3]);
    if (min > 59 || s > 59) return null;
    let fracMs = 0;
    if (m[4]) {
      if (timeres === 100) {
        fracMs = Number(m[4].padEnd(3, '0').slice(0, 3));
      } else {
        fracMs = Math.round((Number(m[4]) / timeres) * 1000);
      }
    }
    return ((h * 60 + min) * 60 + s) * 1000 + fracMs;
  };

  const cues = [];
  for (const rawLine of cleaned.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('#')) {
      const trMatch = /^#T(?:IMERES)?\s*(\d+)/i.exec(line);
      if (trMatch) {
        const val = Number(trMatch[1]);
        if (Number.isFinite(val) && val > 0 && val <= 1000) {
          timeres = val;
        }
      }
      continue;
    }

    const match = /^(\d{1,2}:\d{2}(?::\d{2})?(?:\.\d{1,3})?)\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\.\d{1,3})?)\s+(.+)$/.exec(line);
    if (!match) continue;

    const startMs = parseJssTime(match[1]);
    const endMs = parseJssTime(match[2]);
    if (startMs === null || endMs === null || endMs <= startMs) continue;

    let rawBody = match[3].trim();
    // Пропускаємо опційну JACOsub директиву вирівнювання (напр. JLR, JC, D, RDB) перед текстом
    rawBody = rawBody.replace(/^(?:[DJLRVBC]{1,4}|\[[^\]]+\])\s+(?=\S)/, '');

    const text = rawBody
      .replace(/\{[^}]*\}/g, '')
      .replace(/\\[nN]/g, '\n')
      .replace(/\\[a-zA-Z]/g, '')
      .replace(/~/g, ' ')
      .replace(/-->/g, '--&gt;')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .join('\n');

    if (!text) continue;
    cues.push(`${formatMsToVtt(startMs)} --> ${formatMsToVtt(endMs)}\n${text}`);
  }

  if (cues.length === 0) {
    throw new Error('У файлі JACOsub (.jss) не знайдено коректних реплік');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

const CEA608_BASIC_MAP = {
  0x2a: 'á',
  0x5c: 'é',
  0x5e: 'í',
  0x5f: 'ó',
  0x60: 'ú',
  0x7b: 'ç',
  0x7c: '÷',
  0x7d: 'Ñ',
  0x7e: 'ñ',
  0x7f: '█',
};

const CEA608_SPECIAL_MAP = {
  0x30: '®',
  0x31: '°',
  0x32: '½',
  0x33: '¿',
  0x34: '™',
  0x35: '¢',
  0x36: '£',
  0x37: '♪',
  0x38: 'à',
  0x39: ' ',
  0x3a: 'è',
  0x3b: 'â',
  0x3c: 'ê',
  0x3d: 'î',
  0x3e: 'ô',
  0x3f: 'û',
};

/**
 * Конвертує телевізійні закриті субтитри Scenarist SCC (.scc — `Scenarist_SCC V1.0`) із CEA-608 у WebVTT.
 * @param {string} sccText
 * @returns {string}
 */
export function convertSccToVtt(sccText) {
  if (typeof sccText !== 'string') {
    throw new Error('Порожній або некоректний вміст Scenarist SCC (.scc)');
  }

  const cleaned = stripBom(sccText).replace(/\r\n?/g, '\n').trim();
  if (!cleaned) {
    throw new Error('Файл Scenarist SCC (.scc) порожній');
  }

  const parseSccTc = (raw) => {
    const m = /^(\d{2}):(\d{2}):(\d{2})[:;](\d{2})$/.exec(raw.trim());
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    const s = Number(m[3]);
    const ff = Number(m[4]);
    if (min > 59 || s > 59) return null;
    return Math.round(((h * 60 + min) * 60 + s) * 1000 + (ff / 30) * 1000);
  };

  const events = [];
  for (const rawLine of cleaned.split('\n')) {
    const line = rawLine.trim();
    if (!line || /^Scenarist_SCC/i.test(line)) continue;

    const match = /^(\d{2}:\d{2}:\d{2}[:;]\d{2})\s+(.+)$/.exec(line);
    if (!match) continue;

    const startMs = parseSccTc(match[1]);
    if (startMs === null) continue;

    const tokens = match[2].trim().split(/\s+/);
    let out = '';
    let prevControl = '';
    let isEraseOnly = false;
    let hasText = false;

    for (const token of tokens) {
      if (!/^[0-9a-f]{4}$/i.test(token)) continue;
      const word = parseInt(token, 16);
      const b1 = (word >> 8) & 0x7f;
      const b2 = word & 0x7f;

      if (b1 === 0 && b2 === 0) continue;

      // Керуючі коди CEA-608 (0x10..0x1f)
      if (b1 >= 0x10 && b1 <= 0x1f) {
        const pairKey = `${b1.toString(16)}:${b2.toString(16)}`;
        if (pairKey === prevControl) {
          prevControl = '';
          continue;
        }
        prevControl = pairKey;

        // Спецсимволи CEA-608 (0x11 0x30..0x3f або канал 2: 0x19 0x30..0x3f)
        if ((b1 === 0x11 || b1 === 0x19) && b2 >= 0x30 && b2 <= 0x3f) {
          const special = CEA608_SPECIAL_MAP[b2];
          if (special) {
            out += special;
            hasText = true;
          }
          continue;
        }

        // EDM (Erase Displayed Memory: 0x14 0x2c / 0x1c 0x2c)
        if ((b1 === 0x14 || b1 === 0x1c) && b2 === 0x2c) {
          if (!hasText) isEraseOnly = true;
          continue;
        }

        // CR (0x14 0x2d) або PAC row positioning (0x11..0x17 з b2 >= 0x40) -> перенос рядка
        if (((b1 === 0x14 || b1 === 0x1c) && b2 === 0x2d) || (b2 >= 0x40 && b2 <= 0x7f)) {
          if (out.length > 0 && !out.endsWith('\n')) {
            out += '\n';
          }
        }
        continue;
      }

      prevControl = '';
      for (const byte of [b1, b2]) {
        if (byte >= 0x20 && byte <= 0x7f) {
          out += CEA608_BASIC_MAP[byte] ?? String.fromCharCode(byte);
          hasText = true;
        }
      }
    }

    const text = out
      .replace(/-->/g, '--&gt;')
      .split('\n')
      .map((l) => l.replace(/[ \t]+/g, ' ').trim())
      .filter((l) => l.length > 0)
      .join('\n');

    if (text) {
      events.push({ startMs, text });
    } else if (isEraseOnly) {
      events.push({ startMs, text: '' });
    }
  }

  events.sort((a, b) => a.startMs - b.startMs);

  const cues = [];
  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i];
    if (!ev.text) continue;

    let endMs = ev.startMs + 4000;
    for (let j = i + 1; j < events.length; j += 1) {
      if (events[j].startMs > ev.startMs) {
        endMs = events[j].startMs;
        break;
      }
    }
    if (endMs <= ev.startMs) continue;
    cues.push(`${formatMsToVtt(ev.startMs)} --> ${formatMsToVtt(endMs)}\n${ev.text}`);
  }

  if (cues.length === 0) {
    throw new Error('У файлі Scenarist SCC (.scc) не знайдено коректних реплік');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Конвертує субтитри формату Universal Subtitle Format (.usf — XML `<subtitle start="..." stop="...">`) у WebVTT.
 * @param {string} usfText
 * @returns {string}
 */
export function convertUsfToVtt(usfText) {
  if (typeof usfText !== 'string') {
    throw new Error('Порожній або некоректний вміст USF (.usf)');
  }

  const cleaned = stripBom(usfText)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\r\n?/g, '\n')
    .trim();

  if (!cleaned) {
    throw new Error('Файл USF (.usf) порожній');
  }

  const getAttr = (attrs, name) => {
    const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(attrs);
    return m ? (m[1] ?? m[2] ?? '') : '';
  };

  const subRegex = /<subtitle\b([^>]*)>([\s\S]*?)<\/subtitle>/gi;
  const cues = [];
  let match;

  while ((match = subRegex.exec(cleaned)) !== null) {
    const attrs = match[1];
    const body = match[2];

    const start = parseTtmlTimestamp(getAttr(attrs, 'start'));
    if (!start) continue;

    let end = parseTtmlTimestamp(getAttr(attrs, 'stop'));
    if (!end) {
      const dur = parseTtmlTimestamp(getAttr(attrs, 'duration'));
      if (dur && dur.ms > 0) {
        end = { formatted: formatMsToVtt(start.ms + dur.ms), ms: start.ms + dur.ms };
      }
    }
    if (!end || end.ms <= start.ms) continue;

    const textMatches = Array.from(body.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi));
    const rawBody = textMatches.length > 0 ? textMatches.map((m) => m[1]).join('\n') : body;

    const text = rawBody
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
    throw new Error('У файлі USF (.usf) не знайдено коректних реплік');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Конвертує субтитри формату Phoenix Japanimation Society (.pjs — `start,end,"text"`) у WebVTT.
 * За специфікацією PJS таймкоди вказані в десятих частках секунди (fps = 10).
 * @param {string} pjsText
 * @param {number} [fps=10]
 * @returns {string}
 */
export function convertPjsToVtt(pjsText, fps = 10) {
  if (typeof pjsText !== 'string') {
    throw new Error('Порожній або некоректний вміст PJS (.pjs)');
  }

  const cleaned = stripBom(pjsText).replace(/\r\n?/g, '\n').trim();
  if (!cleaned) {
    throw new Error('Файл PJS (.pjs) порожній');
  }

  const effectiveFps = Number.isFinite(Number(fps)) && Number(fps) > 0 ? Number(fps) : 10;
  const cues = [];

  for (const rawLine of cleaned.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    const match = /^(\d+)\s*,\s*(\d+)\s*,\s*"([\s\S]*)"$/.exec(line);
    if (!match) continue;

    const startUnits = Number(match[1]);
    const endUnits = Number(match[2]);
    if (!Number.isFinite(startUnits) || !Number.isFinite(endUnits) || endUnits <= startUnits) continue;

    const startMs = Math.round((startUnits / effectiveFps) * 1000);
    const endMs = Math.round((endUnits / effectiveFps) * 1000);
    if (endMs <= startMs) continue;

    const text = match[3]
      .split('|')
      .map((part) => part.trim().replace(/-->/g, '--&gt;'))
      .filter((part) => part.length > 0)
      .join('\n');

    if (!text) continue;
    cues.push(`${formatMsToVtt(startMs)} --> ${formatMsToVtt(endMs)}\n${text}`);
  }

  if (cues.length === 0) {
    throw new Error('У файлі PJS (.pjs) не знайдено коректних реплік');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Конвертує субтитри формату AQTitle (.aqt — `-->> frame` + рядки тексту) у WebVTT.
 * @param {string} aqtText
 * @param {number} [fps=25]
 * @returns {string}
 */
export function convertAqtToVtt(aqtText, fps = 25) {
  if (typeof aqtText !== 'string') {
    throw new Error('Порожній або некоректний вміст AQTitle (.aqt)');
  }

  const cleaned = stripBom(aqtText).replace(/\r\n?/g, '\n').trim();
  if (!cleaned) {
    throw new Error('Файл AQTitle (.aqt) порожній');
  }

  const effectiveFps = Number.isFinite(Number(fps)) && Number(fps) > 0 ? Number(fps) : 25;
  const lines = cleaned.split('\n');
  const events = [];

  let current = null;
  const flush = () => {
    if (!current) return;
    const text = current.lines
      .map((l) => l.trim().replace(/-->/g, '--&gt;'))
      .filter((l) => l.length > 0)
      .join('\n');
    events.push({ startMs: current.startMs, text });
    current = null;
  };

  for (const rawLine of lines) {
    const marker = /^-->>\s*(\d+)/.exec(rawLine.trim());
    if (marker) {
      flush();
      const frame = Number(marker[1]);
      if (Number.isFinite(frame) && frame >= 0) {
        current = { startMs: Math.round((frame / effectiveFps) * 1000), lines: [] };
      }
      continue;
    }
    if (current) {
      current.lines.push(rawLine);
    }
  }
  flush();

  events.sort((a, b) => a.startMs - b.startMs);

  const cues = [];
  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i];
    if (!ev.text) continue;

    let endMs = ev.startMs + 4000;
    for (let j = i + 1; j < events.length; j += 1) {
      if (events[j].startMs > ev.startMs) {
        endMs = events[j].startMs;
        break;
      }
    }
    if (endMs <= ev.startMs) continue;
    cues.push(`${formatMsToVtt(ev.startMs)} --> ${formatMsToVtt(endMs)}\n${ev.text}`);
  }

  if (cues.length === 0) {
    throw new Error('У файлі AQTitle (.aqt) не знайдено коректних реплік');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Конвертує субтитри формату VPlayer (.vplayer, .cap — `HH:MM:SS:Text`) у WebVTT.
 * @param {string} vplayerText
 * @returns {string}
 */
export function convertVplayerToVtt(vplayerText) {
  if (typeof vplayerText !== 'string') {
    throw new Error('Порожній або некоректний вміст VPlayer (.vplayer/.cap)');
  }

  const cleaned = stripBom(vplayerText).replace(/\r\n?/g, '\n').trim();
  if (!cleaned) {
    throw new Error('Файл VPlayer порожній');
  }

  const events = [];
  for (const rawLine of cleaned.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    const match = /^(\d{1,2}):(\d{2}):(\d{2})[:\s](.*)$/.exec(line);
    if (!match) continue;

    const h = Number(match[1]);
    const m = Number(match[2]);
    const s = Number(match[3]);
    if (m > 59 || s > 59) continue;

    const startMs = ((h * 60 + m) * 60 + s) * 1000;
    const text = match[4]
      .split('|')
      .map((part) => part.trim().replace(/-->/g, '--&gt;'))
      .filter((part) => part.length > 0)
      .join('\n');

    events.push({ startMs, text });
  }

  events.sort((a, b) => a.startMs - b.startMs);

  const cues = [];
  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i];
    if (!ev.text) continue;

    let endMs = ev.startMs + 4000;
    for (let j = i + 1; j < events.length; j += 1) {
      if (events[j].startMs > ev.startMs) {
        endMs = events[j].startMs;
        break;
      }
    }
    if (endMs <= ev.startMs) continue;
    cues.push(`${formatMsToVtt(ev.startMs)} --> ${formatMsToVtt(endMs)}\n${ev.text}`);
  }

  if (cues.length === 0) {
    throw new Error('У файлі VPlayer (.vplayer/.cap) не знайдено коректних реплік');
  }

  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}

/**
 * Розбирає вміст файлу субтитрів або текстів пісень (18 форматів:
 * .vtt, .srt, .ass/.ssa, .sbv, .ttml/.dfxp/.xml, .lrc, .sub [MicroDVD + SubViewer 2.0],
 * .smi/.sami, .txt [MPL2], .stl, .rt, .jss, .scc, .usf, .pjs, .aqt, .vplayer/.cap)
 * і повертає валідний WebVTT.
 * @param {string} content
 * @param {string} [filename]
 * @returns {{ vttContent: string, format: 'vtt' | 'srt' | 'ass' | 'sbv' | 'ttml' | 'lrc' | 'sub' | 'subviewer' | 'sami' | 'mpl2' | 'stl' | 'rt' | 'jss' | 'scc' | 'usf' | 'pjs' | 'aqt' | 'vplayer' }}
 */
export function parseSubtitleFileContent(content, filename = '') {
  const lower = String(filename || '').toLowerCase();
  const trimmed = stripBom(String(content || '')).trim();

  if (lower.endsWith('.usf')) {
    return { vttContent: convertUsfToVtt(trimmed), format: 'usf' };
  }

  if (lower.endsWith('.pjs')) {
    return { vttContent: convertPjsToVtt(trimmed), format: 'pjs' };
  }

  if (lower.endsWith('.aqt')) {
    return { vttContent: convertAqtToVtt(trimmed), format: 'aqt' };
  }

  if (lower.endsWith('.vplayer') || lower.endsWith('.cap')) {
    return { vttContent: convertVplayerToVtt(trimmed), format: 'vplayer' };
  }

  if (lower.endsWith('.smi') || lower.endsWith('.sami')) {
    return { vttContent: convertSamiToVtt(trimmed), format: 'sami' };
  }

  if (lower.endsWith('.stl')) {
    return { vttContent: convertSpruceStlToVtt(trimmed), format: 'stl' };
  }

  if (lower.endsWith('.rt')) {
    return { vttContent: convertRealTextToVtt(trimmed), format: 'rt' };
  }

  if (lower.endsWith('.jss')) {
    return { vttContent: convertJacoSubToVtt(trimmed), format: 'jss' };
  }

  if (lower.endsWith('.scc')) {
    return { vttContent: convertSccToVtt(trimmed), format: 'scc' };
  }

  if (lower.endsWith('.ttml') || lower.endsWith('.dfxp') || lower.endsWith('.xml')) {
    if (/<usfsubtitles\b|<subtitle\b[^>]*\bstart\s*=/i.test(trimmed)) {
      return { vttContent: convertUsfToVtt(trimmed), format: 'usf' };
    }
    return { vttContent: convertTtmlToVtt(trimmed), format: 'ttml' };
  }

  if (lower.endsWith('.lrc')) {
    return { vttContent: convertLrcToVtt(trimmed), format: 'lrc' };
  }

  if (lower.endsWith('.sub')) {
    // Авторозрізнення MicroDVD ({start}{end}) та SubViewer 2.0 (HH:MM:SS.cc,HH:MM:SS.cc)
    if (/^\{\d+\}\{\d+\}/m.test(trimmed)) {
      return { vttContent: convertMicroDvdToVtt(trimmed), format: 'sub' };
    }
    if (/^\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}\s*,\s*\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}/m.test(trimmed)) {
      return { vttContent: convertSubViewer2ToVtt(trimmed), format: 'subviewer' };
    }
    try {
      return { vttContent: convertMicroDvdToVtt(trimmed), format: 'sub' };
    } catch {
      return { vttContent: convertSubViewer2ToVtt(trimmed), format: 'subviewer' };
    }
  }

  if (lower.endsWith('.txt') && /^\[\d+\]\[\d+\]/m.test(trimmed)) {
    return { vttContent: convertMpl2ToVtt(trimmed), format: 'mpl2' };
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
  if (/^Scenarist_SCC/im.test(trimmed)) {
    return { vttContent: convertSccToVtt(trimmed), format: 'scc' };
  }
  if (/<usfsubtitles\b|<subtitle\b[^>]*\bstart\s*=/i.test(trimmed)) {
    return { vttContent: convertUsfToVtt(trimmed), format: 'usf' };
  }
  if (/<sami\b|<sync\b[^>]*\bstart\s*=/i.test(trimmed)) {
    return { vttContent: convertSamiToVtt(trimmed), format: 'sami' };
  }
  if (/<time\b[^>]*\bbegin\s*=/i.test(trimmed)) {
    return { vttContent: convertRealTextToVtt(trimmed), format: 'rt' };
  }
  if (/<tt\b/i.test(trimmed) || /<p\b[^>]*\bbegin\s*=/i.test(trimmed)) {
    return { vttContent: convertTtmlToVtt(trimmed), format: 'ttml' };
  }
  if (/^-->>\s*\d+/m.test(trimmed)) {
    return { vttContent: convertAqtToVtt(trimmed), format: 'aqt' };
  }
  if (/^\d+\s*,\s*\d+\s*,\s*"/m.test(trimmed)) {
    return { vttContent: convertPjsToVtt(trimmed), format: 'pjs' };
  }
  if (/^\[Script Info\]/im.test(trimmed) || /^Dialogue\s*:/im.test(trimmed)) {
    return { vttContent: convertAssToVtt(trimmed), format: 'ass' };
  }
  if (/^\[\d+\]\[\d+\]/m.test(trimmed)) {
    return { vttContent: convertMpl2ToVtt(trimmed), format: 'mpl2' };
  }
  if (/^\{\d+\}\{\d+\}/m.test(trimmed)) {
    return { vttContent: convertMicroDvdToVtt(trimmed), format: 'sub' };
  }
  if (/^\d{1,2}:\d{2}:\d{2}:[^\s\d]/m.test(trimmed)) {
    return { vttContent: convertVplayerToVtt(trimmed), format: 'vplayer' };
  }
  if (/^\d{2}:\d{2}:\d{2}[:.;]\d{2}\s*,\s*\d{2}:\d{2}:\d{2}[:.;]\d{2}\s*,/m.test(trimmed)) {
    return { vttContent: convertSpruceStlToVtt(trimmed), format: 'stl' };
  }
  if (/^\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/m.test(trimmed)) {
    return { vttContent: convertLrcToVtt(trimmed), format: 'lrc' };
  }
  if (/^\[INFORMATION\]/im.test(trimmed) || /\[br\]/i.test(trimmed)) {
    return { vttContent: convertSubViewer2ToVtt(trimmed), format: 'subviewer' };
  }
  if (/^\d{1,3}:\d{2}:\d{2}\.\d{1,3},\d{1,3}:\d{2}:\d{2}\.\d{1,3}/m.test(trimmed)) {
    return { vttContent: convertSbvToVtt(trimmed), format: 'sbv' };
  }
  if (/^\d{1,2}:\d{2}:\d{2}(?:\.\d{1,3})?\s+\d{1,2}:\d{2}:\d{2}(?:\.\d{1,3})?\s+\S/m.test(trimmed)) {
    return { vttContent: convertJacoSubToVtt(trimmed), format: 'jss' };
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
