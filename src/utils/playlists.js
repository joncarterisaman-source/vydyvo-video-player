/**
 * Безпечний парсер плейлистів (7 форматів: M3U/M3U8, XSPF, PLS, ASX, WPL, B4S, SMIL)
 * та CUE-розділів (.cue) для відеоплеєра «Видиво» (v1.6.0).
 * 0 innerHTML: усі назви очищаються від тегів розмітки, а посилання проходять сувору валідацію.
 */

import { stripBom } from './subtitles.js';
import { deriveTitleFromUrl, validateVideoUrl } from './url-validator.js';
import { stripMediaExtension } from './formats.js';

const DANGEROUS_SCHEME_RE = /^(?:javascript|data|vbscript|file|blob|about|mailto|tel|ftp):/i;
const ANY_SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;

const XML_ENTITIES = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
  '&#39;': "'",
  '&nbsp;': ' ',
};

/**
 * Декодує базові XML-сутності (включно з числовими) у звичайний текст.
 * @param {string} raw
 * @returns {string}
 */
function decodeXmlEntities(raw) {
  if (typeof raw !== 'string' || !raw) return '';
  return raw
    .replace(/&(?:amp|lt|gt|quot|apos|#39|nbsp);/gi, (ent) => XML_ENTITIES[ent.toLowerCase()] ?? ent)
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      if (!Number.isInteger(code) || code < 32 || code > 0x10ffff) return '';
      try {
        return String.fromCodePoint(code);
      } catch {
        return '';
      }
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      if (!Number.isInteger(code) || code < 32 || code > 0x10ffff) return '';
      try {
        return String.fromCodePoint(code);
      } catch {
        return '';
      }
    });
}

/**
 * Витягує чистий текст із XML-вузла (підтримує CDATA, видаляє вкладені теги).
 * @param {string} raw
 * @returns {string}
 */
function cleanXmlText(raw) {
  if (typeof raw !== 'string') return '';
  const unwrapped = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  const withoutTags = unwrapped.replace(/<\/?[a-z0-9!:_-][^>]*>/gi, '');
  return decodeXmlEntities(withoutTags).replace(/\s+/g, ' ').trim();
}

/**
 * Очищає назву треку від потенційної розмітки та обмежує довжину.
 * @param {string} rawTitle
 * @returns {string}
 */
function sanitizeTrackTitle(rawTitle) {
  if (typeof rawTitle !== 'string') return '';
  return rawTitle
    .replace(/<\/?[a-z0-9!:_-][^>]*>/gi, '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

/**
 * Перевіряє посилання треку в плейлисті:
 * дозволяє валідні http(s) URL (через validateVideoUrl) або безпечні відносні шляхи без небезпечних схем.
 * @param {string} rawUrl
 * @returns {string | null}
 */
export function validatePlaylistUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Забороняємо контрольні символи
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;

  const stripped = trimmed.replace(/\s+/g, '');
  if (DANGEROUS_SCHEME_RE.test(stripped)) return null;

  // 1. Повний http:// або https:// URL
  const check = validateVideoUrl(trimmed);
  if (check.valid && check.url) {
    return check.url;
  }

  // 2. Блокуємо будь-які інші схеми (rtsp:, custom:, smb: тощо) та protocol-relative '//'
  if (ANY_SCHEME_RE.test(stripped) || trimmed.startsWith('//')) {
    return null;
  }

  // 3. Безпечний відносний шлях (напр. media/kyiv-evening.mp4, ./video.mp4, /media/hls/stream.m3u8)
  return trimmed;
}

/**
 * Формує читабельну назву треку з URL або відносного шляху.
 * @param {string} urlOrPath
 * @returns {string}
 */
function derivePlaylistTrackTitle(urlOrPath) {
  if (/^https?:\/\//i.test(urlOrPath)) {
    return deriveTitleFromUrl(urlOrPath);
  }
  try {
    const cleanPath = urlOrPath.split(/[?#]/)[0];
    const segments = cleanPath.split('/').filter(Boolean);
    const last = segments.length > 0 ? segments[segments.length - 1] : cleanPath;
    const decoded = decodeURIComponent(last);
    const withoutExt = stripMediaExtension(decoded);
    const cleaned = withoutExt.replace(/[_-]+/g, ' ').trim();
    return cleaned || 'Медіа з плейлиста';
  } catch {
    return 'Медіа з плейлиста';
  }
}

/**
 * Парсить плейлист у форматі M3U / M3U8 (#EXTINF:<duration>,<title> + URL/шляхи).
 * Ігнорує небезпечні схеми (javascript:, data:, file: тощо) та службові директиви.
 * @param {string} text
 * @returns {Array<{ title: string, url: string, duration: number | null }>}
 */
export function parseM3uPlaylist(text) {
  if (typeof text !== 'string') return [];

  const cleaned = stripBom(text).replace(/\r\n?/g, '\n');
  const lines = cleaned.split('\n');
  const items = [];

  let pendingTitle = '';
  let pendingDuration = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('#')) {
      if (/^#EXTINF:/i.test(line)) {
        const body = line.slice(line.indexOf(':') + 1);
        const commaIdx = body.indexOf(',');
        const metaPart = commaIdx === -1 ? body : body.slice(0, commaIdx);
        const titlePart = commaIdx === -1 ? '' : body.slice(commaIdx + 1);

        const durMatch = metaPart.trim().match(/^(-?\d+(?:\.\d+)?)/);
        const parsedDur = durMatch ? Number(durMatch[1]) : Number.NaN;
        pendingDuration = Number.isFinite(parsedDur) && parsedDur > 0 ? parsedDur : null;
        pendingTitle = sanitizeTrackTitle(titlePart);
      }
      continue;
    }

    const safeUrl = validatePlaylistUrl(line);
    if (safeUrl) {
      items.push({
        title: pendingTitle || derivePlaylistTrackTitle(safeUrl),
        url: safeUrl,
        duration: pendingDuration,
      });
    }

    pendingTitle = '';
    pendingDuration = null;
  }

  return items;
}

/**
 * Парсить плейлист у форматі XSPF (VLC XML Playlist: <track><title>...</title><location>...</location></track>).
 * Безпечний чистий парсинг без innerHTML та без виконання зовнішніх XML-сутностей.
 * @param {string} text
 * @returns {Array<{ title: string, url: string, duration: number | null }>}
 */
export function parseXspfPlaylist(text) {
  if (typeof text !== 'string') return [];

  const withoutComments = stripBom(text).replace(/<!--[\s\S]*?-->/g, '');
  const trackRegex = /<track\b[^>]*>([\s\S]*?)<\/track>/gi;
  const items = [];

  let match;
  while ((match = trackRegex.exec(withoutComments)) !== null) {
    const body = match[1];
    const locMatch = /<location\b[^>]*>([\s\S]*?)<\/location>/i.exec(body);
    if (!locMatch) continue;

    const rawLocation = cleanXmlText(locMatch[1]);
    const safeUrl = validatePlaylistUrl(rawLocation);
    if (!safeUrl) continue;

    const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(body);
    const title = titleMatch ? sanitizeTrackTitle(cleanXmlText(titleMatch[1])) : '';

    const durMatch = /<duration\b[^>]*>([\s\S]*?)<\/duration>/i.exec(body);
    let duration = null;
    if (durMatch) {
      const ms = Number(cleanXmlText(durMatch[1]));
      if (Number.isFinite(ms) && ms > 0) {
        duration = ms / 1000;
      }
    }

    items.push({
      title: title || derivePlaylistTrackTitle(safeUrl),
      url: safeUrl,
      duration,
    });
  }

  return items;
}

/**
 * Парсить плейлист у форматі PLS (.pls — INI-формат Winamp / Shoutcast: File1=..., Title1=..., Length1=...).
 * @param {string} text
 * @returns {Array<{ title: string, url: string, duration: number | null }>}
 */
export function parsePlsPlaylist(text) {
  if (typeof text !== 'string') return [];

  const cleaned = stripBom(text).replace(/\r\n?/g, '\n');
  const entriesByIndex = new Map();

  for (const rawLine of cleaned.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';') || line.startsWith('#') || line.startsWith('[')) continue;

    const match = /^(File|Title|Length)(\d+)\s*=\s*(.*)$/i.exec(line);
    if (!match) continue;

    const key = match[1].toLowerCase();
    const index = Number(match[2]);
    const value = match[3].trim();
    if (!Number.isInteger(index) || index <= 0) continue;

    let entry = entriesByIndex.get(index);
    if (!entry) {
      entry = { file: '', title: '', duration: null };
      entriesByIndex.set(index, entry);
    }

    if (key === 'file') {
      entry.file = value;
    } else if (key === 'title') {
      entry.title = sanitizeTrackTitle(value);
    } else if (key === 'length') {
      const sec = Number(value);
      entry.duration = Number.isFinite(sec) && sec > 0 ? sec : null;
    }
  }

  const sortedIndices = Array.from(entriesByIndex.keys()).sort((a, b) => a - b);
  const items = [];

  for (const idx of sortedIndices) {
    const entry = entriesByIndex.get(idx);
    const safeUrl = validatePlaylistUrl(entry.file);
    if (!safeUrl) continue;

    items.push({
      title: entry.title || derivePlaylistTrackTitle(safeUrl),
      url: safeUrl,
      duration: entry.duration,
    });
  }

  return items;
}

/**
 * Парсить XML-плейлисти Windows Media ASX (.asx — `<entry><title>...</title><ref href="..."/></entry>`)
 * та WPL (.wpl — `<media src="..."/>`). 0 innerHTML, сувора валідація URL.
 * @param {string} text
 * @returns {Array<{ title: string, url: string, duration: number | null }>}
 */
export function parseAsxWplPlaylist(text) {
  if (typeof text !== 'string') return [];

  const withoutComments = stripBom(text).replace(/<!--[\s\S]*?-->/g, '');
  const items = [];

  const getAttr = (attrs, name) => {
    const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(attrs);
    return m ? decodeXmlEntities(m[1] ?? m[2] ?? '').trim() : '';
  };

  // 1. ASX: <entry>...</entry>
  const entryRegex = /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi;
  let match;
  while ((match = entryRegex.exec(withoutComments)) !== null) {
    const body = match[1];
    const refMatch = /<ref\b([^>]*?)\/?>/i.exec(body);
    if (!refMatch) continue;

    const rawHref = getAttr(refMatch[1], 'href');
    const safeUrl = validatePlaylistUrl(rawHref);
    if (!safeUrl) continue;

    const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(body);
    const title = titleMatch ? sanitizeTrackTitle(cleanXmlText(titleMatch[1])) : '';

    items.push({
      title: title || derivePlaylistTrackTitle(safeUrl),
      url: safeUrl,
      duration: null,
    });
  }

  if (items.length > 0) {
    return items;
  }

  // 2. WPL / SMIL: <media src="..." .../>
  const mediaRegex = /<media\b([^>]*?)\/?>/gi;
  while ((match = mediaRegex.exec(withoutComments)) !== null) {
    const attrs = match[1];
    const rawSrc = getAttr(attrs, 'src');
    const safeUrl = validatePlaylistUrl(rawSrc);
    if (!safeUrl) continue;

    const rawTitle = getAttr(attrs, 'trackTitle') || getAttr(attrs, 'title');
    const title = sanitizeTrackTitle(rawTitle);

    items.push({
      title: title || derivePlaylistTrackTitle(safeUrl),
      url: safeUrl,
      duration: null,
    });
  }

  return items;
}

/**
 * Парсить файл розмітки CUE Sheet (.cue) у масив розділів `{ time, title }`
 * (`TRACK`, `TITLE`, `PERFORMER`, `INDEX 01 mm:ss:ff`, де 75 кадрів = 1 с).
 * @param {string} text
 * @returns {Array<{ time: number, title: string }>}
 */
export function parseCueSheet(text) {
  if (typeof text !== 'string') return [];

  const cleaned = stripBom(text).replace(/\r\n?/g, '\n');
  const unquote = (raw) => {
    const t = raw.trim();
    if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
      return t.slice(1, -1).trim();
    }
    return t;
  };

  let albumPerformer = '';
  let currentTrack = null;
  const rawTracks = [];

  const pushTrack = () => {
    if (!currentTrack) return;
    const time = currentTrack.index01 ?? currentTrack.index00;
    if (Number.isFinite(time) && time >= 0) {
      const cleanTitle = sanitizeTrackTitle(currentTrack.title);
      const cleanPerformer = sanitizeTrackTitle(currentTrack.performer);
      let label = cleanTitle || `Трек ${currentTrack.number}`;
      if (cleanPerformer && cleanTitle && cleanPerformer !== albumPerformer) {
        label = `${cleanPerformer} — ${cleanTitle}`;
      }
      rawTracks.push({
        time: Number(time.toFixed(2)),
        title: label,
      });
    }
  };

  for (const rawLine of cleaned.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('REM ')) continue;

    const trackMatch = /^TRACK\s+(\d+)\b/i.exec(line);
    if (trackMatch) {
      pushTrack();
      currentTrack = {
        number: Number(trackMatch[1]),
        title: '',
        performer: '',
        index01: null,
        index00: null,
      };
      continue;
    }

    const titleMatch = /^TITLE\s+(.+)$/i.exec(line);
    if (titleMatch) {
      if (currentTrack) {
        currentTrack.title = unquote(titleMatch[1]);
      }
      continue;
    }

    const perfMatch = /^PERFORMER\s+(.+)$/i.exec(line);
    if (perfMatch) {
      const perf = unquote(perfMatch[1]);
      if (currentTrack) {
        currentTrack.performer = perf;
      } else {
        albumPerformer = perf;
      }
      continue;
    }

    const indexMatch = /^INDEX\s+(\d{2})\s+(\d{1,4}):(\d{2}):(\d{2})$/i.exec(line);
    if (indexMatch && currentTrack) {
      const idxCode = indexMatch[1];
      const mm = Number(indexMatch[2]);
      const ss = Number(indexMatch[3]);
      const ff = Number(indexMatch[4]);
      if (ss > 59 || ff > 74) continue;
      const seconds = mm * 60 + ss + ff / 75;
      if (idxCode === '01') {
        currentTrack.index01 = seconds;
      } else if (idxCode === '00' && currentTrack.index00 === null) {
        currentTrack.index00 = seconds;
      }
    }
  }

  pushTrack();
  rawTracks.sort((a, b) => a.time - b.time);
  return rawTracks;
}

/**
 * Парсить плейлист Winamp 3 XML (.b4s — `<entry Playstring="..."><Name>...</Name><Length>...</Length></entry>`).
 * @param {string} text
 * @returns {Array<{ title: string, url: string, duration: number | null }>}
 */
export function parseB4sPlaylist(text) {
  if (typeof text !== 'string') return [];

  const withoutComments = stripBom(text).replace(/<!--[\s\S]*?-->/g, '');
  const entryRegex = /<entry\b([^>]*)>([\s\S]*?)<\/entry>/gi;
  const items = [];

  let match;
  while ((match = entryRegex.exec(withoutComments)) !== null) {
    const attrs = match[1];
    const body = match[2];

    const psMatch = /\bPlaystring\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    if (!psMatch) continue;

    const rawUrl = decodeXmlEntities(psMatch[1] ?? psMatch[2] ?? '').trim();
    const safeUrl = validatePlaylistUrl(rawUrl);
    if (!safeUrl) continue;

    const nameMatch = /<Name\b[^>]*>([\s\S]*?)<\/Name>/i.exec(body);
    const title = nameMatch ? sanitizeTrackTitle(cleanXmlText(nameMatch[1])) : '';

    const lenMatch = /<Length\b[^>]*>([\s\S]*?)<\/Length>/i.exec(body);
    let duration = null;
    if (lenMatch) {
      const ms = Number(cleanXmlText(lenMatch[1]));
      if (Number.isFinite(ms) && ms > 0) {
        duration = ms / 1000;
      }
    }

    items.push({
      title: title || derivePlaylistTrackTitle(safeUrl),
      url: safeUrl,
      duration,
    });
  }

  return items;
}

/**
 * Парсить SMIL-плейлисти RealPlayer / QuickTime (.smil — `<video|audio|ref|media src="..." title="..." dur="..."/>`).
 * @param {string} text
 * @returns {Array<{ title: string, url: string, duration: number | null }>}
 */
export function parseSmilPlaylist(text) {
  if (typeof text !== 'string') return [];

  const withoutComments = stripBom(text).replace(/<!--[\s\S]*?-->/g, '');
  const tagRegex = /<(?:video|audio|ref|media)\b([^>]*?)\/?>/gi;
  const items = [];

  const getAttr = (attrs, name) => {
    const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(attrs);
    return m ? decodeXmlEntities(m[1] ?? m[2] ?? '').trim() : '';
  };

  let match;
  while ((match = tagRegex.exec(withoutComments)) !== null) {
    const attrs = match[1];
    const rawSrc = getAttr(attrs, 'src');
    const safeUrl = validatePlaylistUrl(rawSrc);
    if (!safeUrl) continue;

    const rawTitle = getAttr(attrs, 'title') || getAttr(attrs, 'alt');
    const title = sanitizeTrackTitle(rawTitle);

    let duration = null;
    const rawDur = getAttr(attrs, 'dur');
    if (rawDur) {
      const durMatch = /^(\d+(?:\.\d+)?)(ms|s|min|m|h)?$/i.exec(rawDur);
      if (durMatch) {
        const val = Number(durMatch[1]);
        const unit = (durMatch[2] || 's').toLowerCase();
        if (Number.isFinite(val) && val > 0) {
          duration =
            unit === 'ms' ? val / 1000 : unit === 'm' || unit === 'min' ? val * 60 : unit === 'h' ? val * 3600 : val;
        }
      }
    }

    items.push({
      title: title || derivePlaylistTrackTitle(safeUrl),
      url: safeUrl,
      duration,
    });
  }

  return items;
}
