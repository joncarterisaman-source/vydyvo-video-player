/**
 * Робота із субтитрами: надійний парсер SRT → WebVTT, валідація WebVTT
 * та безпечна санітизація реплік без використання innerHTML.
 */

const SRT_TIMESTAMP_PATTERN = /^(\d{1,3}:)?(\d{1,2}):(\d{2})[,.](\d{1,3})$/;
const VTT_TIMESTAMP_PATTERN = /^(\d{1,3}:)?(\d{2}):(\d{2})\.(\d{3})$/;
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
 * Підтримує UTF-8 BOM, CRLF/CR/LF, багаторядкові репліки, кому або крапку в мілісекундах,
 * координати після часу завершення, перевіряє end > start та екранує `-->` усередині реплік.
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
    // Ігноруємо коментарі NOTE, блоки STYLE і REGION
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
 * Розбирає вміст файлу субтитрів (.vtt або .srt) і повертає валідний WebVTT.
 * @param {string} content
 * @param {string} [filename]
 * @returns {{ vttContent: string, format: 'vtt' | 'srt' }}
 */
export function parseSubtitleFileContent(content, filename = '') {
  const lower = String(filename || '').toLowerCase();
  const trimmed = stripBom(String(content || '')).trim();

  if (lower.endsWith('.srt')) {
    return { vttContent: convertSrtToVtt(trimmed), format: 'srt' };
  }

  if (lower.endsWith('.vtt')) {
    return { vttContent: normalizeVtt(trimmed), format: 'vtt' };
  }

  if (VTT_HEADER_PATTERN.test(trimmed)) {
    return { vttContent: normalizeVtt(trimmed), format: 'vtt' };
  }

  return { vttContent: convertSrtToVtt(trimmed), format: 'srt' };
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
 * Безпечно очищає текст репліки WebVTT/SRT від тегів розмітки (`<c...>`, `<v ...>`,
 * `<i>`, `<b>`, `<u>`, тайм-тегів `<00:01.000>`, ASS-тегів `{\an8}` і HTML-тегів),
 * не пошкоджуючи звичайні знаки порівняння (`x < 5 і y > 10`),
 * та декодує базові сутності для рендеру через textContent / createTextNode.
 * @param {string} rawCueText
 * @returns {string}
 */
export function sanitizeCueText(rawCueText) {
  if (typeof rawCueText !== 'string') return '';

  const withoutTags = rawCueText
    .replace(/\r\n?/g, '\n')
    // Видаляємо теги стилів ASS/SSA типу {\an8}, {\i1}
    .replace(/\{\\[^}]+\}/g, '')
    // Видаляємо WebVTT та HTML теги (<v Speaker>, <c.yellow>, <i>, <00:01.000>, <script>, <!...>),
    // залишаючи недоторканими вирази на кшталт «x < 5 і y > 10»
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
