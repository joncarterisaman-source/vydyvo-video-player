/**
 * Єдиний реєстр підтримуваних форматів відеоплеєра «Видиво» (v1.6.0 — «Усі формати всіх часів 1983–2027»):
 * 75+ відеоконтейнерів і кодеків, 55+ аудіо/MIDI/трекер-форматів, 18 форматів субтитрів/текстів,
 * 7 форматів плейлистів + CUE-розділи (150+ унікальних розширень).
 */

export const VIDEO_EXTENSIONS = Object.freeze([
  // Сучасні (17)
  '.mp4', '.m4v', '.webm', '.mkv', '.mk3d', '.mov', '.qt', '.ogv', '.ogg', '.ogm',
  '.hevc', '.h265', '.h264', '.av1', '.ivf', '.y4m', '.nut',
  // Стрімінг (13)
  '.m3u8', '.mpd', '.m4s', '.ts', '.m2ts', '.mts', '.trp', '.tp',
  '.flv', '.f4v', '.f4p', '.ism', '.ismv',
  // Класичні ПК / DVD / VCD / камери (29)
  '.avi', '.divx', '.xvid', '.wmv', '.asf',
  '.mpg', '.mpeg', '.mpe', '.m1v', '.m2v', '.mp2v', '.mpv', '.mpv2',
  '.vob', '.ifo', '.dat', '.svcd', '.evo', '.vro', '.tod',
  '.dv', '.dif', '.mxf', '.gxf', '.wtv', '.dvr-ms', '.tivo', '.rec', '.pvr',
  // Ретро / ігрові / мобільні 1989–2008 (27)
  '.3gp', '.3g2', '.3gpp', '.3gp2', '.rm', '.rmvb', '.rv', '.ram',
  '.smk', '.bik', '.bk2', '.roq', '.fli', '.flc', '.swf',
  '.amv', '.mtv', '.nsv', '.nuv', '.vivo', '.viv', '.ogx',
  '.mjpg', '.mjpeg', '.yuv', '.gif', '.apng',
]);

export const AUDIO_EXTENSIONS = Object.freeze([
  // Сучасні / lossless (25)
  '.mp3', '.flac', '.wav', '.wave', '.m4a', '.m4b', '.m4p', '.m4r',
  '.aac', '.adts', '.opus', '.oga', '.alac', '.ape', '.wv', '.wvc',
  '.tta', '.tak', '.shn', '.ofr', '.ofs', '.dsf', '.dff', '.mlp', '.thd',
  // Кінозвук (7)
  '.ac3', '.eac3', '.ec3', '.dts', '.dtshd', '.mka', '.caf',
  // Класика 1988–2005 (22)
  '.wma', '.aiff', '.aif', '.aifc', '.au', '.snd', '.voc', '.ra', '.rmj',
  '.amr', '.awb', '.spx', '.gsm', '.qcp', '.mpc', '.mp+', '.mpp',
  '.mp2', '.mp1', '.mpa', '.pcm', '.raw',
  // MIDI / трекери / чіптюн 1983–1999 (18)
  '.mid', '.midi', '.rmi', '.kar', '.mod', '.s3m', '.xm', '.it',
  '.mtm', '.669', '.med', '.nsf', '.sid', '.spc', '.vgm', '.vgz', '.psf', '.adx',
]);

export const SUBTITLE_EXTENSIONS = Object.freeze([
  '.vtt', '.srt', '.ass', '.ssa', '.sbv', '.ttml', '.dfxp', '.xml',
  '.sub', '.lrc', '.smi', '.sami', '.stl', '.rt', '.jss', '.scc', '.txt',
  '.usf', '.pjs', '.aqt', '.vplayer', '.cap',
]);

export const PLAYLIST_EXTENSIONS = Object.freeze([
  '.m3u', '.m3u8', '.xspf', '.pls', '.asx', '.wpl', '.b4s', '.smil', '.cue',
]);

export const TRANSCODE_RECOMMENDED_EXTS = Object.freeze([
  '.avi', '.wmv', '.asf', '.vob', '.rm', '.rmvb', '.rv', '.mpg', '.mpeg', '.mpe', '.m1v', '.m2v',
  '.divx', '.xvid', '.3gp', '.3g2', '.3gpp', '.3gp2', '.mxf', '.gxf', '.dv', '.dif',
  '.wtv', '.dvr-ms', '.tivo', '.rec', '.pvr', '.ogm', '.smk', '.bik', '.bk2', '.roq', '.swf',
  '.wma', '.ape', '.wv', '.wvc', '.ac3', '.eac3', '.ec3', '.dts', '.dtshd', '.amr', '.awb',
  '.caf', '.dsf', '.dff', '.shn', '.ofr', '.ofs', '.mlp', '.thd', '.ra', '.rmj',
]);

export const ALL_SUPPORTED_EXTENSIONS = Object.freeze(
  Array.from(
    new Set([
      ...VIDEO_EXTENSIONS,
      ...AUDIO_EXTENSIONS,
      ...SUBTITLE_EXTENSIONS,
      ...PLAYLIST_EXTENSIONS,
    ]),
  ),
);

const VIDEO_EXT_SET = new Set(VIDEO_EXTENSIONS);
const AUDIO_EXT_SET = new Set(AUDIO_EXTENSIONS);
const SUBTITLE_EXT_SET = new Set(SUBTITLE_EXTENSIONS);
const PLAYLIST_IMPORT_EXT_SET = new Set(['.m3u', '.xspf', '.pls', '.asx', '.wpl', '.b4s', '.smil']);
const TRANSCODE_EXT_SET = new Set(TRANSCODE_RECOMMENDED_EXTS);

const FORMAT_LABELS = Object.freeze({
  // Сучасні відео
  '.mp4': 'MP4',
  '.m4v': 'MP4',
  '.webm': 'WebM',
  '.mkv': 'MKV',
  '.mk3d': 'MKV 3D',
  '.mov': 'MOV',
  '.qt': 'MOV',
  '.ogv': 'OGG',
  '.ogg': 'OGG',
  '.ogm': 'OGM',
  '.hevc': 'HEVC',
  '.h265': 'HEVC',
  '.h264': 'H.264',
  '.av1': 'AV1',
  '.ivf': 'IVF',
  '.y4m': 'Y4M',
  '.nut': 'NUT',
  // Стрімінг
  '.m3u8': 'HLS',
  '.mpd': 'DASH',
  '.m4s': 'DASH',
  '.ts': 'TS',
  '.m2ts': 'TS',
  '.mts': 'TS',
  '.trp': 'TS',
  '.tp': 'TS',
  '.flv': 'FLV',
  '.f4v': 'FLV',
  '.f4p': 'FLV',
  '.ism': 'Smooth',
  '.ismv': 'Smooth',
  // Класика ПК / DVD / VCD / камери
  '.avi': 'AVI',
  '.divx': 'AVI',
  '.xvid': 'AVI',
  '.wmv': 'WMV',
  '.asf': 'ASF',
  '.mpg': 'MPG',
  '.mpeg': 'MPG',
  '.mpe': 'MPG',
  '.m1v': 'MPEG-1',
  '.m2v': 'MPEG-2',
  '.mp2v': 'MPEG-2',
  '.mpv': 'MPG',
  '.mpv2': 'MPEG-2',
  '.vob': 'VOB',
  '.ifo': 'DVD',
  '.dat': 'VCD',
  '.svcd': 'SVCD',
  '.evo': 'HD-DVD',
  '.vro': 'DVD-VR',
  '.tod': 'TOD',
  '.dv': 'DV',
  '.dif': 'DV',
  '.mxf': 'MXF',
  '.gxf': 'GXF',
  '.wtv': 'WTV',
  '.dvr-ms': 'WTV',
  '.tivo': 'TiVo',
  '.rec': 'PVR',
  '.pvr': 'PVR',
  // Ретро / ігрові / мобільні
  '.3gp': '3GP',
  '.3g2': '3GP',
  '.3gpp': '3GP',
  '.3gp2': '3GP',
  '.rm': 'RM',
  '.rmvb': 'RMVB',
  '.rv': 'RealVideo',
  '.ram': 'RealMedia',
  '.smk': 'Smacker',
  '.bik': 'Bink',
  '.bk2': 'Bink 2',
  '.roq': 'RoQ',
  '.fli': 'FLI 1989',
  '.flc': 'FLC 1991',
  '.swf': 'SWF',
  '.amv': 'AMV',
  '.mtv': 'MTV',
  '.nsv': 'NSV',
  '.nuv': 'NUV',
  '.vivo': 'Vivo',
  '.viv': 'Vivo',
  '.ogx': 'OGG',
  '.mjpg': 'MJPEG',
  '.mjpeg': 'MJPEG',
  '.yuv': 'YUV',
  '.gif': 'GIF',
  '.apng': 'APNG',
  // Аудіо сучасні / lossless
  '.mp3': 'MP3',
  '.flac': 'FLAC',
  '.wav': 'WAV',
  '.wave': 'WAV',
  '.m4a': 'M4A',
  '.m4b': 'M4B',
  '.m4p': 'M4P',
  '.m4r': 'M4R',
  '.aac': 'AAC',
  '.adts': 'AAC',
  '.opus': 'Opus',
  '.oga': 'OGG',
  '.alac': 'ALAC',
  '.ape': 'APE',
  '.wv': 'WavPack',
  '.wvc': 'WavPack',
  '.tta': 'TTA',
  '.tak': 'TAK',
  '.shn': 'Shorten',
  '.ofr': 'OptimFROG',
  '.ofs': 'OptimFROG',
  '.dsf': 'DSD',
  '.dff': 'DSD',
  '.mlp': 'MLP',
  '.thd': 'TrueHD',
  // Кінозвук
  '.ac3': 'AC3',
  '.eac3': 'E-AC3',
  '.ec3': 'E-AC3',
  '.dts': 'DTS',
  '.dtshd': 'DTS-HD',
  '.mka': 'MKA',
  '.caf': 'CAF',
  // Класика аудіо
  '.wma': 'WMA',
  '.aiff': 'AIFF',
  '.aif': 'AIFF',
  '.aifc': 'AIFF',
  '.au': 'Sun AU',
  '.snd': 'Sun AU',
  '.voc': 'VOC',
  '.ra': 'RealAudio',
  '.rmj': 'RealAudio',
  '.amr': 'AMR',
  '.awb': 'AMR',
  '.spx': 'Speex',
  '.gsm': 'GSM',
  '.qcp': 'QCELP',
  '.mpc': 'MPC',
  '.mp+': 'MPC',
  '.mpp': 'MPC',
  '.mp2': 'MP2',
  '.mp1': 'MP1',
  '.mpa': 'MPA',
  '.pcm': 'PCM',
  '.raw': 'RAW PCM',
  // MIDI / трекери / чіптюн 1983–1999
  '.mid': 'MIDI 1983',
  '.midi': 'MIDI 1983',
  '.rmi': 'RMID',
  '.kar': 'MIDI/KAR',
  '.mod': 'MOD 1987',
  '.s3m': 'S3M',
  '.xm': 'XM',
  '.it': 'IT',
  '.mtm': 'MTM',
  '.669': '669',
  '.med': 'MED',
  '.nsf': 'NES NSF',
  '.sid': 'C64 SID',
  '.spc': 'SNES SPC',
  '.vgm': 'VGM',
  '.vgz': 'VGZ',
  '.psf': 'PSF',
  '.adx': 'ADX',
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
 * Перевіряє, чи є файл імпортованим списком відтворення (.m3u, .xspf, .pls, .asx, .wpl, .b4s, .smil).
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
 * Визначає читабельний бейдж формату медіафайлу або потоку для 150+ розширень (1983–2027).
 * @param {{ src?: string, fileName?: string, isAudio?: boolean, mimeType?: string, formatBadge?: string } | null} media
 * @returns {string}
 */
export function detectMediaFormat(media) {
  if (!media) return '';
  if (typeof media.formatBadge === 'string' && media.formatBadge.trim()) {
    return media.formatBadge.trim();
  }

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
