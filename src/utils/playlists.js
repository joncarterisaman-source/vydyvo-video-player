/**
 * Безпечний парсер плейлистів M3U / M3U8 (IPTV / списки #EXTINF) та XSPF (VLC XML) (v1.3.0).
 * 0 innerHTML: усі назви очищаються від тегів розмітки, а посилання проходять сувору валідацію.
 */

import { stripBom } from './subtitles.js';
import { deriveTitleFromUrl, validateVideoUrl } from './url-validator.js';

const DANGEROUS_SCHEME_RE = /^(?:javascript|data|vbscript|file|blob|about|mailto|tel|ftp):/i;
const ANY_SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;
const MEDIA_EXT_RE = /\.(mp4|m4v|webm|ogg|ogv|mov|mkv|avi|ts|m2ts|m3u8|mpd|flv|wmv|vob|3gp|mp3|wav|flac|m4a|opus)$/i;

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
    const withoutExt = decoded.replace(MEDIA_EXT_RE, '');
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
