/**
 * Єдиний реєстр підтримуваних форматів відеоплеєра «Видиво» (v1.4.0 — «Усі існуючі формати»):
 * 40+ відеоконтейнерів і кодеків, 25+ аудіоформатів, 14 форматів субтитрів/текстів,
 * 5 форматів плейлистів + CUE-розділи та перелік форматів із рекомендацією FFmpeg-транскодування.
 */

export const VIDEO_EXTENSIONS = Object.freeze([
  '.mp4', '.m4v', '.webm', '.mkv', '.mov', '.qt', '.ogv', '.ogg', '.ogm',
  '.m3u8', '.mpd', '.flv', '.f4v', '.ts', '.m2ts', '.mts', '.trp', '.tp',
  '.avi', '.divx', '.xvid', '.wmv', '.asf', '.vob', '.mpg', '.mpeg', '.m2v', '.mpv',
  '.3gp', '.3g2', '.rm', '.rmvb', '.mxf', '.dv', '.wtv', '.dvr-ms',
  '.amv', '.mod', '.tod', '.ivf', '.y4m', '.hevc', '.h264', '.h265', '.av1',
  '.bik', '.smk', '.nsv', '.nuv', '.roq', '.swf',
]);

export const AUDIO_EXTENSIONS = Object.freeze([
  '.mp3', '.flac', '.wav', '.m4a', '.aac', '.oga', '.opus', '.wma',
  '.aiff', '.aif', '.aifc', '.alac', '.ape', '.wv', '.mpc',
  '.ac3', '.eac3', '.dts', '.amr', '.awb', '.caf', '.mka',
  '.ra', '.spx', '.tta', '.tak', '.dsf', '.dff', '.au', '.snd', '.gsm', '.voc',
]);

export const SUBTITLE_EXTENSIONS = Object.freeze([
  '.vtt', '.srt', '.ass', '.ssa', '.sbv', '.ttml', '.dfxp', '.xml',
  '.sub', '.lrc', '.smi', '.sami', '.stl', '.rt', '.jss', '.scc', '.txt',
]);

export const PLAYLIST_EXTENSIONS = Object.freeze([
  '.m3u', '.m3u8', '.xspf', '.pls', '.asx', '.wpl', '.cue',
]);

export const TRANSCODE_RECOMMENDED_EXTS = Object.freeze([
  '.avi', '.wmv', '.asf', '.vob', '.rm', '.rmvb', '.mpg', '.mpeg', '.m2v',
  '.divx', '.xvid', '.3gp', '.3g2', '.mxf', '.dv', '.wtv', '.dvr-ms', '.ogm',
  '.wma', '.ape', '.wv', '.ac3', '.eac3', '.dts', '.amr', '.caf', '.dsf', '.dff',
  '.aiff', '.aif',
]);

const VIDEO_EXT_SET = new Set(VIDEO_EXTENSIONS);
const AUDIO_EXT_SET = new Set(AUDIO_EXTENSIONS);
const SUBTITLE_EXT_SET = new Set(SUBTITLE_EXTENSIONS);
const PLAYLIST_IMPORT_EXT_SET = new Set(['.m3u', '.xspf', '.pls', '.asx', '.wpl']);
const TRANSCODE_EXT_SET = new Set(TRANSCODE_RECOMMENDED_EXTS);

const FORMAT_LABELS = Object.freeze({
  // Відео та потоки
  '.mp4': 'MP4',
  '.m4v': 'MP4',
  '.webm': 'WebM',
  '.mkv': 'MKV',
  '.mov': 'MOV',
  '.qt': 'MOV',
  '.ogv': 'OGG',
  '.ogg': 'OGG',
  '.ogm': 'OGM',
  '.m3u8': 'HLS',
  '.mpd': 'DASH',
  '.flv': 'FLV',
  '.f4v': 'FLV',
  '.ts': 'TS',
  '.m2ts': 'TS',
  '.mts': 'TS',
  '.trp': 'TS',
  '.tp': 'TS',
  '.avi': 'AVI',
  '.divx': 'AVI',
  '.xvid': 'AVI',
  '.wmv': 'WMV',
  '.asf': 'ASF',
  '.vob': 'VOB',
  '.mpg': 'MPG',
  '.mpeg': 'MPG',
  '.m2v': 'MPG',
  '.mpv': 'MPG',
  '.3gp': '3GP',
  '.3g2': '3GP',
  '.rm': 'RM',
  '.rmvb': 'RMVB',
  '.mxf': 'MXF',
  '.dv': 'DV',
  '.wtv': 'WTV',
  '.dvr-ms': 'WTV',
  '.amv': 'AMV',
  '.mod': 'MOD',
  '.tod': 'TOD',
  '.ivf': 'IVF',
  '.y4m': 'Y4M',
  '.hevc': 'HEVC',
  '.h265': 'HEVC',
  '.h264': 'H.264',
  '.av1': 'AV1',
  '.bik': 'BIK',
  '.smk': 'SMK',
  '.nsv': 'NSV',
  '.nuv': 'NUV',
  '.roq': 'RoQ',
  '.swf': 'SWF',
  // Аудіо
  '.mp3': 'MP3',
  '.flac': 'FLAC',
  '.wav': 'WAV',
  '.m4a': 'M4A',
  '.aac': 'AAC',
  '.oga': 'OGG',
  '.opus': 'Opus',
  '.wma': 'WMA',
  '.aiff': 'AIFF',
  '.aif': 'AIFF',
  '.aifc': 'AIFF',
  '.alac': 'ALAC',
  '.ape': 'APE',
  '.wv': 'WavPack',
  '.mpc': 'MPC',
  '.ac3': 'AC3',
  '.eac3': 'E-AC3',
  '.dts': 'DTS',
  '.amr': 'AMR',
  '.awb': 'AMR',
  '.caf': 'CAF',
  '.mka': 'MKA',
  '.ra': 'RA',
  '.spx': 'Speex',
  '.tta': 'TTA',
  '.tak': 'TAK',
  '.dsf': 'DSD',
  '.dff': 'DSD',
  '.au': 'AU',
  '.snd': 'AU',
  '.gsm': 'GSM',
  '.voc': 'VOC',
});

/**
 * Повертає розширення файлу або URL у нижньому регістрі (з крапкою, напр. `.mkv`), ігноруючи query/hash.
 * @param {string} pathOrUrl
 * @returns {string}
 */
export function getExtension(pathOrUrl) {
  if (typeof pathOrUrl !== 'string' || !pathOrUrl.trim()) return '';
  const trimmed = pathOrUrl.trim();
  let cleanPath = '';
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    cleanPath = parsed.pathname;
  } catch {
    cleanPath = trimmed.split(/[?#]/)[0];
  }
  const lastSlash = Math.max(cleanPath.lastIndexOf('/'), cleanPath.lastIndexOf('\\'));
  const base = lastSlash >= 0 ? cleanPath.slice(lastSlash + 1) : cleanPath;
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return '';
  return base.slice(dot).toLowerCase();
}

export function isVideoExtension(pathOrUrl) {
  return VIDEO_EXT_SET.has(getExtension(pathOrUrl));
}

export function isAudioExtension(pathOrUrl) {
  return AUDIO_EXT_SET.has(getExtension(pathOrUrl));
}

export function isMediaExtension(pathOrUrl) {
  const ext = getExtension(pathOrUrl);
  return VIDEO_EXT_SET.has(ext) || AUDIO_EXT_SET.has(ext);
}

export function isSubtitleExtension(pathOrUrl) {
  return SUBTITLE_EXT_SET.has(getExtension(pathOrUrl));
}

/**
 * Перевіряє, чи є файл імпортованим списком відтворення (.m3u, .xspf, .pls, .asx, .wpl).
 * (Примітка: .m3u8 обробляється як HLS-потік, а .cue — як файл розділів.)
 * @param {string} pathOrUrl
 * @returns {boolean}
 */
export function isPlaylistImportExtension(pathOrUrl) {
  return PLAYLIST_IMPORT_EXT_SET.has(getExtension(pathOrUrl));
}

export function isCueExtension(pathOrUrl) {
  return getExtension(pathOrUrl) === '.cue';
}

export function isTranscodeRecommended(pathOrUrl) {
  return TRANSCODE_EXT_SET.has(getExtension(pathOrUrl));
}

/**
 * Видаляє відоме медіарозширення наприкінці назви файлу.
 * @param {string} name
 * @returns {string}
 */
export function stripMediaExtension(name) {
  if (typeof name !== 'string') return '';
  const ext = getExtension(name);
  if (ext && (VIDEO_EXT_SET.has(ext) || AUDIO_EXT_SET.has(ext))) {
    return name.slice(0, -ext.length);
  }
  return name;
}

/**
 * Визначає читабельний бейдж формату медіафайлу або потоку для 65+ розширень
 * (MP4, WebM, MKV, MOV, HLS, DASH, FLV, TS, AVI, WMV, VOB, MPG, 3GP, MXF, RMVB,
 * MP3, FLAC, WAV, AAC, Opus, WMA, AIFF, AC3, DTS, APE, Аудіо тощо).
 * @param {{ src?: string, fileName?: string, isAudio?: boolean, mimeType?: string } | null} media
 * @returns {string}
 */
export function detectMediaFormat(media) {
  if (!media) return '';

  const candidates = [media.fileName, media.src].filter(Boolean);
  for (const candidate of candidates) {
    const ext = getExtension(String(candidate));
    if (ext && Object.hasOwn(FORMAT_LABELS, ext)) {
      return FORMAT_LABELS[ext];
    }
  }

  if (media.isAudio || String(media.mimeType || '').toLowerCase().startsWith('audio/')) {
    return 'Аудіо';
  }

  return '';
}
