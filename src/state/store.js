/**
 * Централізоване сховище стану відеоплеєра «Видиво»:
 * плейлист, закладки, автозбереження позиції (Resume Playback), A–B цикл,
 * доріжки субтитрів, налаштування та керування ObjectURL.
 */

import { defaultStorage } from '../utils/storage.js';
import { clamp } from '../utils/time.js';
import { validateVideoUrl } from '../utils/url-validator.js';

export const STORAGE_KEYS = {
  THEME: 'vydyvo-theme',
  SETTINGS: 'vydyvo-settings',
  BOOKMARKS: 'vydyvo-bookmarks',
  PROGRESS: 'vydyvo-progress',
};

export const MAX_PROGRESS_ENTRIES = 50;
export const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const BUILTIN_VIDEOS = [
  {
    id: 'builtin-carpathians',
    storageKey: 'builtin-carpathians',
    title: 'Карпати на світанку',
    description:
      'Ранковий туман у смерекових долинах та перші промені сонця над вершинами українських Карпат.',
    src: 'media/carpathians-dawn.mp4',
    fallbackSrc: 'media/carpathians-dawn.webm',
    poster: 'media/carpathians-poster.jpg',
    duration: 18,
    sourceType: 'demo',
    sourceLabel: 'Демо',
    removable: false,
    isObjectUrl: false,
    chapters: [
      { time: 0, title: 'Пробудження гір' },
      { time: 6, title: 'Туман у долинах' },
      { time: 12, title: 'Золоті хребти' },
    ],
    subtitles: [
      {
        id: 'sub-carpathians-uk',
        label: 'Українська (вбудовані)',
        srclang: 'uk',
        src: 'media/carpathians-dawn.uk.vtt',
        isObjectUrl: false,
      },
    ],
    activeSubtitleId: 'sub-carpathians-uk',
  },
  {
    id: 'builtin-kyiv',
    storageKey: 'builtin-kyiv',
    title: 'Вечірній Київ: вогні Дніпра',
    description:
      'Панорама вечірньої столиці, сутінки над Дніпром, вогні мостів і золоті бані київських пагорбів.',
    src: 'media/kyiv-evening.mp4',
    fallbackSrc: 'media/kyiv-evening.webm',
    poster: 'media/kyiv-poster.jpg',
    duration: 16,
    sourceType: 'demo',
    sourceLabel: 'Демо',
    removable: false,
    isObjectUrl: false,
    chapters: [
      { time: 0, title: 'Сутінки над Дніпром' },
      { time: 5.5, title: 'Вогні київських мостів' },
      { time: 11, title: 'Нічний ритм столиці' },
    ],
    subtitles: [
      {
        id: 'sub-kyiv-uk',
        label: 'Українська (вбудовані)',
        srclang: 'uk',
        src: 'media/kyiv-evening.uk.vtt',
        isObjectUrl: false,
      },
    ],
    activeSubtitleId: 'sub-kyiv-uk',
  },
  {
    id: 'builtin-steppe',
    storageKey: 'builtin-steppe',
    title: 'Степові обрії України',
    description:
      'Безкраї золоті поля пшениці та соняшників під чистим блакитним небом у вечірній годині.',
    src: 'media/steppe-horizons.mp4',
    fallbackSrc: 'media/steppe-horizons.webm',
    poster: 'media/steppe-poster.jpg',
    duration: 15,
    sourceType: 'demo',
    sourceLabel: 'Демо',
    removable: false,
    isObjectUrl: false,
    chapters: [
      { time: 0, title: 'Безкраї поля' },
      { time: 5.2, title: 'Золото пшениці й соняшників' },
      { time: 10.4, title: 'Подих рідного краю' },
    ],
    subtitles: [
      {
        id: 'sub-steppe-uk',
        label: 'Українська (вбудовані)',
        srclang: 'uk',
        src: 'media/steppe-horizons.uk.vtt',
        isObjectUrl: false,
      },
    ],
    activeSubtitleId: 'sub-steppe-uk',
  },
];

export const DEFAULT_SETTINGS = {
  volume: 0.85,
  muted: false,
  playbackRate: 1,
  loop: false,
  autonext: true,
  subtitleSize: 'medium',
  subtitleBg: '85',
  subtitleOffset: 0,
  subtitlesEnabled: true,
  videoFit: 'contain',
  brightness: 100,
  contrast: 100,
  theme: 'system',
};

const AUDIO_EXT_RE = /\.(mp3|wav|flac|m4a|opus)$/i;

/**
 * Визначає читабельний бейдж формату медіафайлу/потоку (HLS, DASH, FLV, TS, MP4, WebM, MKV, Аудіо тощо).
 * @param {{ src?: string, fileName?: string, isAudio?: boolean, mimeType?: string } | null} media
 * @returns {string}
 */
export function detectMediaFormat(media) {
  if (!media) return '';
  if (media.isAudio) return 'Аудіо';
  const candidates = [media.fileName, media.src]
    .filter(Boolean)
    .map((v) => String(v).split(/[?#]/)[0].toLowerCase());
  const has = (fn) => candidates.some(fn);
  if (has((c) => c.endsWith('.m3u8'))) return 'HLS';
  if (has((c) => c.endsWith('.mpd'))) return 'DASH';
  if (has((c) => c.endsWith('.flv'))) return 'FLV';
  if (has((c) => c.endsWith('.ts') || c.endsWith('.m2ts'))) return 'TS';
  if (has((c) => AUDIO_EXT_RE.test(c)) || String(media.mimeType || '').startsWith('audio/')) return 'Аудіо';
  if (has((c) => c.endsWith('.mp4') || c.endsWith('.m4v'))) return 'MP4';
  if (has((c) => c.endsWith('.webm'))) return 'WebM';
  if (has((c) => c.endsWith('.mkv'))) return 'MKV';
  if (has((c) => c.endsWith('.mov'))) return 'MOV';
  if (has((c) => c.endsWith('.ogv') || c.endsWith('.ogg'))) return 'OGG';
  if (has((c) => c.endsWith('.avi'))) return 'AVI';
  if (has((c) => c.endsWith('.wmv'))) return 'WMV';
  if (has((c) => c.endsWith('.vob'))) return 'VOB';
  if (has((c) => c.endsWith('.3gp'))) return '3GP';
  return '';
}

function cloneBuiltinVideos() {
  return BUILTIN_VIDEOS.map((item) => ({
    ...item,
    chapters: item.chapters.map((ch) => ({ ...ch })),
    subtitles: item.subtitles.map((sub) => ({ ...sub })),
  }));
}

function generateId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Формує стабільний ключ для збереження прогресу та закладок відео.
 * Для локальних файлів використовує `name + size` (якщо доступно), щоб прогрес і закладки
 * відновлювалися при повторному відкритті того самого файлу.
 * @param {{ id?: string, storageKey?: string, sourceType?: string, src?: string, fileName?: string, fileSize?: number, title?: string } | null} video
 * @returns {string}
 */
export function getStableVideoKey(video) {
  if (!video) return '';
  if (typeof video.storageKey === 'string' && video.storageKey && !FORBIDDEN_KEYS.has(video.storageKey)) {
    return video.storageKey;
  }
  if (video.sourceType === 'local') {
    const name = typeof video.fileName === 'string' ? video.fileName.trim() : '';
    const size = Number(video.fileSize);
    if (name && Number.isFinite(size) && size >= 0) {
      return `local:${name}:${Math.floor(size)}`;
    }
  }
  if (video.sourceType === 'url' && typeof video.src === 'string' && video.src) {
    return `url:${video.src}`;
  }
  return typeof video.id === 'string' ? video.id : '';
}

/**
 * Безпечно валідує та очищає словник закладок із localStorage (захист від null, NaN, __proto__).
 * @param {unknown} raw
 * @returns {Record<string, Array<{ id: string, time: number, note: string }>>}
 */
function sanitizeBookmarksMap(raw) {
  const clean = Object.create(null);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return clean;
  }

  for (const key of Object.keys(raw)) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    const entries = raw[key];
    if (!Array.isArray(entries)) continue;

    const validEntries = [];
    const seenIds = new Set();
    for (const item of entries) {
      if (!item || typeof item !== 'object') continue;
      const rawTime = Number(item.time);
      if (!Number.isFinite(rawTime) || rawTime < 0) continue;

      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : generateId('bm');
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const note = typeof item.note === 'string' ? item.note.trim().slice(0, 120) : '';
      validEntries.push({
        id,
        time: Math.floor(rawTime),
        note,
      });
    }

    if (validEntries.length > 0) {
      validEntries.sort((a, b) => a.time - b.time);
      clean[key] = validEntries;
    }
  }

  return clean;
}

/**
 * Безпечно валідує словник позицій перегляду (vydyvo-progress, до MAX_PROGRESS_ENTRIES записів).
 * @param {unknown} raw
 * @returns {Record<string, { time: number, duration: number, updatedAt: number }>}
 */
function sanitizeProgressMap(raw) {
  const clean = Object.create(null);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return clean;
  }

  const pairs = [];
  for (const key of Object.keys(raw)) {
    if (!key || FORBIDDEN_KEYS.has(key)) continue;
    const entry = raw[key];
    if (!entry || typeof entry !== 'object') continue;
    const time = Number(entry.time);
    const duration = Number(entry.duration ?? 0);
    const updatedAt = Number(entry.updatedAt ?? 0);
    if (!Number.isFinite(time) || time < 0) continue;
    pairs.push([
      key,
      {
        time: Number(time.toFixed(2)),
        duration: Number.isFinite(duration) && duration >= 0 ? Number(duration.toFixed(2)) : 0,
        updatedAt: Number.isFinite(updatedAt) && updatedAt >= 0 ? updatedAt : 0,
      },
    ]);
  }

  pairs.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  for (const [k, v] of pairs.slice(0, MAX_PROGRESS_ENTRIES)) {
    clean[k] = v;
  }

  return clean;
}

/**
 * Знаходить індекс активного розділу для поточного часу відтворення.
 * @param {{ chapters?: Array<{ time: number, title: string }> } | null} video
 * @param {number} currentTime
 * @returns {number}
 */
export function getActiveChapterIndex(video, currentTime) {
  if (!video || !Array.isArray(video.chapters) || video.chapters.length === 0) {
    return -1;
  }
  const time = Number.isFinite(currentTime) ? currentTime : 0;
  let active = 0;
  for (let i = 0; i < video.chapters.length; i += 1) {
    if (time + 0.05 >= video.chapters[i].time) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

/**
 * Створює інстанс сховища стану плеєра.
 * @param {{ storage?: ReturnType<typeof import('../utils/storage.js').createStorage>, revokeObjectURL?: (url: string) => void }} [options]
 */
export function createStore(options = {}) {
  const storage = options.storage || defaultStorage;
  const revokeObjectURL =
    options.revokeObjectURL ||
    ((url) => {
      if (typeof globalThis.URL?.revokeObjectURL === 'function') {
        globalThis.URL.revokeObjectURL(url);
      }
    });

  // Завантаження та сувора валідація налаштувань (B-5, M-2)
  const savedSettingsRaw = storage.getJson(STORAGE_KEYS.SETTINGS, null);
  const savedSettings =
    savedSettingsRaw && typeof savedSettingsRaw === 'object' && !Array.isArray(savedSettingsRaw)
      ? savedSettingsRaw
      : {};
  const savedTheme = storage.getItem(STORAGE_KEYS.THEME);
  const validTheme = savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : 'system';

  const rawVol = savedSettings.volume;
  const parsedVol =
    rawVol !== null && rawVol !== undefined && rawVol !== '' && typeof rawVol !== 'boolean'
      ? Number(rawVol)
      : Number.NaN;
  const safeVolume = Number.isFinite(parsedVol) ? clamp(parsedVol, 0, 1) : DEFAULT_SETTINGS.volume;

  const parsedRate = Number(savedSettings.playbackRate);
  const safeRate = PLAYBACK_RATES.includes(parsedRate) ? parsedRate : DEFAULT_SETTINGS.playbackRate;

  const parsedOffset = Number(savedSettings.subtitleOffset);
  const safeSubtitleOffset = Number.isFinite(parsedOffset)
    ? Math.round(clamp(parsedOffset, -5, 5) * 4) / 4
    : DEFAULT_SETTINGS.subtitleOffset;

  const parsedBrightness = Number(savedSettings.brightness);
  const safeBrightness = Number.isFinite(parsedBrightness)
    ? Math.round(clamp(parsedBrightness, 80, 130))
    : DEFAULT_SETTINGS.brightness;

  const parsedContrast = Number(savedSettings.contrast);
  const safeContrast = Number.isFinite(parsedContrast)
    ? Math.round(clamp(parsedContrast, 80, 130))
    : DEFAULT_SETTINGS.contrast;

  const settings = {
    volume: safeVolume,
    muted: typeof savedSettings.muted === 'boolean' ? savedSettings.muted : DEFAULT_SETTINGS.muted,
    playbackRate: safeRate,
    loop: typeof savedSettings.loop === 'boolean' ? savedSettings.loop : DEFAULT_SETTINGS.loop,
    autonext:
      typeof savedSettings.autonext === 'boolean'
        ? savedSettings.autonext
        : DEFAULT_SETTINGS.autonext,
    subtitleSize: ['small', 'medium', 'large'].includes(savedSettings.subtitleSize)
      ? savedSettings.subtitleSize
      : DEFAULT_SETTINGS.subtitleSize,
    subtitleBg: ['0', '50', '85'].includes(String(savedSettings.subtitleBg))
      ? String(savedSettings.subtitleBg)
      : DEFAULT_SETTINGS.subtitleBg,
    subtitleOffset: safeSubtitleOffset,
    subtitlesEnabled:
      typeof savedSettings.subtitlesEnabled === 'boolean'
        ? savedSettings.subtitlesEnabled
        : DEFAULT_SETTINGS.subtitlesEnabled,
    videoFit: ['contain', 'cover', '16:9', '4:3'].includes(savedSettings.videoFit)
      ? savedSettings.videoFit
      : DEFAULT_SETTINGS.videoFit,
    brightness: safeBrightness,
    contrast: safeContrast,
    theme: validTheme,
  };

  const savedBookmarksRaw = storage.getJson(STORAGE_KEYS.BOOKMARKS, null);
  const bookmarksByVideo = sanitizeBookmarksMap(savedBookmarksRaw);

  const savedProgressRaw = storage.getJson(STORAGE_KEYS.PROGRESS, null);
  const progressByVideo = sanitizeProgressMap(savedProgressRaw);

  const playlist = cloneBuiltinVideos();
  if (!settings.subtitlesEnabled) {
    for (const v of playlist) {
      v.activeSubtitleId = null;
    }
  }

  /** Відео, що перебувають у вікні «Скасувати» (Undo) до остаточного відкликання ObjectURL (B-3) */
  const pendingRemovalVideos = new Set();

  const state = {
    playlist,
    currentVideoId: playlist[0]?.id || null,
    settings,
    bookmarksByVideo,
    progressByVideo,
    abLoop: { a: null, b: null },
  };

  const listeners = new Set();

  function notify(reason = 'update') {
    for (const listener of listeners) {
      listener(state, reason);
    }
  }

  function persistSettings() {
    const { theme: _theme, ...rest } = state.settings;
    storage.setJson(STORAGE_KEYS.SETTINGS, rest);
  }

  function persistBookmarks() {
    storage.setJson(STORAGE_KEYS.BOOKMARKS, state.bookmarksByVideo);
  }

  function persistProgress() {
    storage.setJson(STORAGE_KEYS.PROGRESS, state.progressByVideo);
  }

  function trimProgressLimit() {
    const keys = Object.keys(state.progressByVideo);
    if (keys.length <= MAX_PROGRESS_ENTRIES) return;
    keys.sort((a, b) => (state.progressByVideo[b]?.updatedAt || 0) - (state.progressByVideo[a]?.updatedAt || 0));
    for (const oldKey of keys.slice(MAX_PROGRESS_ENTRIES)) {
      delete state.progressByVideo[oldKey];
    }
  }

  function safeRevoke(url) {
    if (typeof url === 'string' && url.startsWith('blob:')) {
      try {
        revokeObjectURL(url);
      } catch {
        // Ігноруємо помилки відкликання
      }
    }
  }

  function revokeVideoResources(video) {
    if (!video) return;
    if (video.isObjectUrl && video.src) {
      safeRevoke(video.src);
    }
    if (video.poster) {
      safeRevoke(video.poster);
    }
    if (Array.isArray(video.subtitles)) {
      for (const track of video.subtitles) {
        if (track.isObjectUrl && track.src) {
          safeRevoke(track.src);
        }
      }
    }
  }

  return {
    getState() {
      return state;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    getCurrentVideo() {
      return state.playlist.find((item) => item.id === state.currentVideoId) || null;
    },

    getCurrentIndex() {
      return state.playlist.findIndex((item) => item.id === state.currentVideoId);
    },

    getNextVideo() {
      const idx = this.getCurrentIndex();
      if (idx < 0 || idx >= state.playlist.length - 1) return null;
      return state.playlist[idx + 1];
    },

    getPrevVideo() {
      const idx = this.getCurrentIndex();
      if (idx <= 0) return null;
      return state.playlist[idx - 1];
    },

    selectVideo(id) {
      const exists = state.playlist.some((item) => item.id === id);
      if (!exists) return false;
      state.currentVideoId = id;
      state.abLoop = { a: null, b: null };
      notify('video-selected');
      return true;
    },

    selectNext() {
      const next = this.getNextVideo();
      if (!next) return false;
      return this.selectVideo(next.id);
    },

    selectPrev() {
      const prev = this.getPrevVideo();
      if (!prev) return false;
      return this.selectVideo(prev.id);
    },

    /**
     * Додає локальний відеофайл (або кілька) до плейлиста й обирає перший доданий.
     * Підтримує опційні fileName + fileSize для стабільного ключа прогресу й закладок.
     * @param {Array<{ title: string, src: string, isObjectUrl?: boolean, duration?: number | null, fileName?: string, fileSize?: number }>} entries
     */
    addLocalVideos(entries) {
      if (!Array.isArray(entries) || entries.length === 0) return [];
      const created = entries.map((entry) => {
        const id = generateId('local');
        const fileName = typeof entry.fileName === 'string' ? entry.fileName.trim() : '';
        const fileSize = Number(entry.fileSize);
        const hasStableFileId = Boolean(fileName && Number.isFinite(fileSize) && fileSize >= 0);
        const storageKey = hasStableFileId
          ? `local:${fileName}:${Math.floor(fileSize)}`
          : id;

        const isAudio =
          Boolean(entry.isAudio) ||
          AUDIO_EXT_RE.test(fileName || String(entry.src || '').split(/[?#]/)[0]) ||
          String(entry.mimeType || '').startsWith('audio/');

        return {
          id,
          storageKey,
          hasStableStorageKey: hasStableFileId,
          fileName: fileName || undefined,
          fileSize: hasStableFileId ? Math.floor(fileSize) : undefined,
          mimeType: entry.mimeType || undefined,
          isAudio,
          title: String(entry.title || (isAudio ? 'Локальне аудіо' : 'Локальне відео')).trim() || 'Локальне відео',
          description: isAudio
            ? 'Локальний аудіофайл, відкритий із вашого пристрою.'
            : 'Локальний відеофайл, відкритий із вашого пристрою.',
          src: entry.src,
          poster: '',
          duration: Number.isFinite(entry.duration) ? entry.duration : null,
          sourceType: 'local',
          sourceLabel: isAudio ? 'Аудіофайл' : 'Локальний файл',
          removable: true,
          isObjectUrl: entry.isObjectUrl !== false,
          chapters: [],
          subtitles: [],
          activeSubtitleId: null,
        };
      });

      state.playlist.push(...created);
      state.currentVideoId = created[0].id;
      state.abLoop = { a: null, b: null };
      notify('playlist-added');
      return created;
    },

    /**
     * Додає відео за прямим посиланням HTTP(S) із валідацією defense-in-depth (M-10).
     * Повертає null, якщо посилання не проходить перевірку.
     * @param {{ url: string, title?: string }} params
     */
    addUrlVideo({ url, title }) {
      const check = validateVideoUrl(url);
      if (!check.valid || !check.url) {
        return null;
      }

      const id = generateId('url');
      const item = {
        id,
        storageKey: `url:${check.url}`,
        hasStableStorageKey: true,
        title: String(title || 'Відео за посиланням').trim() || 'Відео за посиланням',
        description: 'Відео, відкрите за прямим мережевим посиланням.',
        src: check.url,
        poster: '',
        duration: null,
        sourceType: 'url',
        sourceLabel: 'Посилання',
        removable: true,
        isObjectUrl: false,
        chapters: [],
        subtitles: [],
        activeSubtitleId: null,
      };
      state.playlist.push(item);
      state.currentVideoId = item.id;
      state.abLoop = { a: null, b: null };
      notify('playlist-added');
      return item;
    },

    /**
     * Додає треки, імпортовані з плейлиста M3U / XSPF, у кінець списку відтворення.
     * @param {Array<{ title: string, url: string, duration?: number | null }>} entries
     */
    addImportedPlaylist(entries) {
      if (!Array.isArray(entries) || entries.length === 0) return [];
      const created = [];
      for (const entry of entries) {
        if (!entry || typeof entry.url !== 'string' || !entry.url.trim()) continue;
        const src = entry.url.trim();
        const isHttp = /^https?:\/\//i.test(src);
        if (isHttp) {
          const check = validateVideoUrl(src);
          if (!check.valid || !check.url) continue;
        } else if (/^(?:javascript|data|vbscript|file|blob|about|mailto|tel|ftp):/i.test(src.replace(/\s+/g, ''))) {
          continue;
        }

        const isAudio = AUDIO_EXT_RE.test(src.split(/[?#]/)[0]);
        const id = generateId('pl');
        created.push({
          id,
          storageKey: isHttp ? `url:${src}` : `rel:${src}`,
          hasStableStorageKey: true,
          isAudio,
          title: String(entry.title || 'Медіа з плейлиста').trim() || 'Медіа з плейлиста',
          description: 'Елемент, імпортований із плейлиста M3U / XSPF.',
          src,
          poster: '',
          duration: Number.isFinite(entry.duration) && entry.duration > 0 ? entry.duration : null,
          sourceType: isHttp ? 'url' : 'local',
          sourceLabel: 'Плейлист',
          removable: true,
          isObjectUrl: false,
          chapters: [],
          subtitles: [],
          activeSubtitleId: null,
        });
      }

      if (created.length === 0) return [];
      state.playlist.push(...created);
      state.currentVideoId = created[0].id;
      state.abLoop = { a: null, b: null };
      notify('playlist-added');
      return created;
    },

    /**
     * Видаляє додане користувачем відео з плейлиста. ObjectURL реєструється в
     * pendingRemovalVideos до остаточної фіналізації або відновлення (B-3).
     * @param {string} id
     * @returns {{ removed: object, index: number, wasCurrent: boolean } | null}
     */
    removeVideo(id) {
      const index = state.playlist.findIndex((item) => item.id === id);
      if (index === -1) return null;
      const target = state.playlist[index];
      if (!target.removable) return null;

      state.playlist.splice(index, 1);
      pendingRemovalVideos.add(target);

      const wasCurrent = state.currentVideoId === id;
      if (wasCurrent) {
        const nextItem = state.playlist[index] || state.playlist[index - 1] || null;
        state.currentVideoId = nextItem ? nextItem.id : null;
        state.abLoop = { a: null, b: null };
      }

      notify(wasCurrent ? 'video-removed-current' : 'playlist-updated');
      return { removed: target, index, wasCurrent };
    },

    /**
     * Відновлює щойно видалене відео (Undo) без дублювання (M-10).
     * @param {{ removed: object, index: number, wasCurrent: boolean }} snapshot
     */
    restoreVideo(snapshot) {
      if (!snapshot || !snapshot.removed) return false;
      if (state.playlist.some((item) => item.id === snapshot.removed.id)) {
        pendingRemovalVideos.delete(snapshot.removed);
        return false;
      }

      pendingRemovalVideos.delete(snapshot.removed);
      const insertAt = clamp(snapshot.index, 0, state.playlist.length);
      state.playlist.splice(insertAt, 0, snapshot.removed);
      if (snapshot.wasCurrent) {
        state.currentVideoId = snapshot.removed.id;
        state.abLoop = { a: null, b: null };
      }
      notify(snapshot.wasCurrent ? 'video-restored-current' : 'playlist-updated');
      return true;
    },

    /**
     * Остаточно звільняє ObjectURL видаленого відео, його субтитрів та тимчасових закладок (B-3, M-10).
     * Для файлів із нестабільним ID також прибирає осиротілі закладки з localStorage.
     * @param {object} video
     */
    finalizeRemovedVideo(video) {
      if (!video) return;
      pendingRemovalVideos.delete(video);
      revokeVideoResources(video);
      if (!video.hasStableStorageKey && video.id && !FORBIDDEN_KEYS.has(video.id)) {
        if (Object.hasOwn(state.bookmarksByVideo, video.id)) {
          delete state.bookmarksByVideo[video.id];
          persistBookmarks();
        }
        if (Object.hasOwn(state.progressByVideo, video.id)) {
          delete state.progressByVideo[video.id];
          persistProgress();
        }
      }
    },

    updateVideoDuration(videoId, duration) {
      if (!Number.isFinite(duration) || duration <= 0) return;
      const video = state.playlist.find((item) => item.id === videoId);
      if (!video) return;
      if (video.duration !== duration) {
        video.duration = duration;
        notify('duration-updated');
      }
    },

    /**
     * Додає зовнішню доріжку субтитрів до відео та вмикає її.
     * @param {string} videoId
     * @param {{ label: string, src: string, srclang?: string, isObjectUrl?: boolean }} trackEntry
     */
    addSubtitleTrack(videoId, trackEntry) {
      const video = state.playlist.find((item) => item.id === videoId);
      if (!video) return null;

      const track = {
        id: generateId('sub'),
        label: String(trackEntry.label || 'Субтитри').trim(),
        srclang: trackEntry.srclang || 'uk',
        src: trackEntry.src,
        isObjectUrl: trackEntry.isObjectUrl !== false,
      };
      video.subtitles.push(track);
      video.activeSubtitleId = track.id;
      state.settings.subtitlesEnabled = true;
      persistSettings();
      notify('subtitles-updated');
      return track;
    },

    setActiveSubtitleTrack(videoId, trackId) {
      const video = state.playlist.find((item) => item.id === videoId);
      if (!video) return false;

      if (trackId === null) {
        video.activeSubtitleId = null;
        state.settings.subtitlesEnabled = false;
        persistSettings();
        notify('subtitles-updated');
        return true;
      }

      const exists = video.subtitles.some((t) => t.id === trackId);
      if (!exists) return false;
      video.activeSubtitleId = trackId;
      state.settings.subtitlesEnabled = true;
      persistSettings();
      notify('subtitles-updated');
      return true;
    },

    toggleSubtitles(videoId) {
      const video = state.playlist.find((item) => item.id === videoId);
      if (!video || video.subtitles.length === 0) {
        return { toggled: false, activeTrack: null };
      }

      if (video.activeSubtitleId) {
        video.activeSubtitleId = null;
        state.settings.subtitlesEnabled = false;
        persistSettings();
        notify('subtitles-updated');
        return { toggled: true, activeTrack: null };
      }

      const target = video.subtitles[video.subtitles.length - 1];
      video.activeSubtitleId = target.id;
      state.settings.subtitlesEnabled = true;
      persistSettings();
      notify('subtitles-updated');
      return { toggled: true, activeTrack: target };
    },

    // === Автозбереження позиції (Resume Playback, v1.1.0) ===
    getSavedProgress(videoKey) {
      if (!videoKey || FORBIDDEN_KEYS.has(videoKey)) return null;
      return Object.hasOwn(state.progressByVideo, videoKey)
        ? { ...state.progressByVideo[videoKey] }
        : null;
    },

    saveProgress(videoKey, timeSeconds, durationSeconds = 0) {
      if (!videoKey || FORBIDDEN_KEYS.has(videoKey)) return false;
      if (!Number.isFinite(timeSeconds) || timeSeconds < 0) return false;
      const safeDuration =
        Number.isFinite(durationSeconds) && durationSeconds > 0
          ? Number(durationSeconds.toFixed(2))
          : 0;
      const safeTime = safeDuration > 0
        ? Number(clamp(timeSeconds, 0, safeDuration).toFixed(2))
        : Number(timeSeconds.toFixed(2));

      state.progressByVideo[videoKey] = {
        time: safeTime,
        duration: safeDuration,
        updatedAt: Date.now(),
      };
      trimProgressLimit();
      persistProgress();
      return true;
    },

    clearProgress(videoKey) {
      if (!videoKey || FORBIDDEN_KEYS.has(videoKey)) return false;
      if (!Object.hasOwn(state.progressByVideo, videoKey)) return false;
      delete state.progressByVideo[videoKey];
      persistProgress();
      return true;
    },

    // === Закладки ===
    getBookmarks(videoKey) {
      if (!videoKey || FORBIDDEN_KEYS.has(videoKey)) return [];
      const list = Object.hasOwn(state.bookmarksByVideo, videoKey)
        ? state.bookmarksByVideo[videoKey]
        : null;
      if (!Array.isArray(list)) return [];
      return [...list].sort((a, b) => a.time - b.time);
    },

    /**
     * Додає закладку на вказаний час (ціла секунда).
     * Якщо нотатка порожня і на цю ж секунду вже існує порожня закладка — не створює дублікат.
     * @param {string} videoKey
     * @param {number} timeSeconds
     * @param {string} [note]
     * @returns {{ status: 'added' | 'duplicate', bookmark: { id: string, time: number, note: string } }}
     */
    addBookmark(videoKey, timeSeconds, note = '') {
      const wholeSecond = Math.max(0, Math.floor(Number.isFinite(timeSeconds) ? timeSeconds : 0));
      const cleanNote = String(note || '').trim().slice(0, 120);

      if (!Object.hasOwn(state.bookmarksByVideo, videoKey) || !Array.isArray(state.bookmarksByVideo[videoKey])) {
        state.bookmarksByVideo[videoKey] = [];
      }

      if (!cleanNote) {
        const duplicate = state.bookmarksByVideo[videoKey].find(
          (item) => Math.floor(item.time) === wholeSecond && !item.note,
        );
        if (duplicate) {
          return { status: 'duplicate', bookmark: duplicate };
        }
      }

      const bookmark = {
        id: generateId('bm'),
        time: wholeSecond,
        note: cleanNote,
      };
      state.bookmarksByVideo[videoKey].push(bookmark);
      state.bookmarksByVideo[videoKey].sort((a, b) => a.time - b.time);
      persistBookmarks();
      notify('bookmarks-updated');
      return { status: 'added', bookmark };
    },

    removeBookmark(videoKey, bookmarkId) {
      if (!Object.hasOwn(state.bookmarksByVideo, videoKey)) return null;
      const list = state.bookmarksByVideo[videoKey];
      if (!Array.isArray(list)) return null;
      const idx = list.findIndex((item) => item.id === bookmarkId);
      if (idx === -1) return null;
      const [removed] = list.splice(idx, 1);
      persistBookmarks();
      notify('bookmarks-updated');
      return removed;
    },

    updateBookmarkNote(videoKey, bookmarkId, newNote) {
      if (!Object.hasOwn(state.bookmarksByVideo, videoKey)) return null;
      const list = state.bookmarksByVideo[videoKey];
      if (!Array.isArray(list)) return null;
      const target = list.find((item) => item.id === bookmarkId);
      if (!target) return null;
      target.note = String(newNote || '').trim().slice(0, 120);
      persistBookmarks();
      notify('bookmarks-updated');
      return target;
    },

    restoreBookmark(videoKey, bookmark) {
      if (!bookmark || typeof bookmark.id !== 'string') return false;
      if (!Object.hasOwn(state.bookmarksByVideo, videoKey) || !Array.isArray(state.bookmarksByVideo[videoKey])) {
        state.bookmarksByVideo[videoKey] = [];
      }
      if (state.bookmarksByVideo[videoKey].some((item) => item.id === bookmark.id)) {
        return false;
      }
      state.bookmarksByVideo[videoKey].push(bookmark);
      state.bookmarksByVideo[videoKey].sort((a, b) => a.time - b.time);
      persistBookmarks();
      notify('bookmarks-updated');
      return true;
    },

    // === A–B цикл із суворим обмеженням у межах [0, maxDuration] (B-7) ===
    setPointA(timeSeconds, maxDuration) {
      if (!Number.isFinite(timeSeconds) || timeSeconds < 0) return state.abLoop;
      const hasMax = Number.isFinite(maxDuration) && maxDuration > 0;
      const bounded = hasMax ? clamp(timeSeconds, 0, maxDuration) : timeSeconds;
      const nextA = Number(bounded.toFixed(2));
      let nextB = state.abLoop.b;
      if (nextB !== null && (nextB <= nextA || (hasMax && nextB > maxDuration))) {
        nextB = null;
      }
      state.abLoop = { a: nextA, b: nextB };
      notify('ab-updated');
      return state.abLoop;
    },

    setPointB(timeSeconds, maxDuration) {
      if (!Number.isFinite(timeSeconds) || timeSeconds < 0) return state.abLoop;
      const hasMax = Number.isFinite(maxDuration) && maxDuration > 0;
      let nextA = state.abLoop.a;
      let nextB = Number((hasMax ? clamp(timeSeconds, 0, maxDuration) : timeSeconds).toFixed(2));

      if (nextA === null) {
        nextA = 0;
      } else if (hasMax) {
        nextA = Number(clamp(nextA, 0, maxDuration).toFixed(2));
      }

      if (nextB < nextA) {
        const tmp = nextA;
        nextA = nextB;
        nextB = tmp;
      }

      if (nextB - nextA < 0.2) {
        if (hasMax) {
          if (nextA + 0.5 <= maxDuration) {
            nextB = Number((nextA + 0.5).toFixed(2));
          } else {
            nextB = Number(maxDuration.toFixed(2));
            nextA = Number(Math.max(0, maxDuration - 0.5).toFixed(2));
          }
        } else {
          nextB = Number((nextA + 0.5).toFixed(2));
        }
      }

      state.abLoop = { a: nextA, b: nextB };
      notify('ab-updated');
      return state.abLoop;
    },

    resetAB() {
      if (state.abLoop.a === null && state.abLoop.b === null) return false;
      state.abLoop = { a: null, b: null };
      notify('ab-updated');
      return true;
    },

    // === Налаштування та тема ===
    updateSettings(partial) {
      if (!partial || typeof partial !== 'object') return;
      if (partial.volume !== undefined) {
        const parsed = Number(partial.volume);
        if (Number.isFinite(parsed)) {
          state.settings.volume = clamp(parsed, 0, 1);
        }
      }
      if (partial.muted !== undefined) {
        state.settings.muted = Boolean(partial.muted);
      }
      if (partial.playbackRate !== undefined && PLAYBACK_RATES.includes(Number(partial.playbackRate))) {
        state.settings.playbackRate = Number(partial.playbackRate);
      }
      if (partial.loop !== undefined) {
        state.settings.loop = Boolean(partial.loop);
      }
      if (partial.autonext !== undefined) {
        state.settings.autonext = Boolean(partial.autonext);
      }
      if (partial.subtitleSize !== undefined && ['small', 'medium', 'large'].includes(partial.subtitleSize)) {
        state.settings.subtitleSize = partial.subtitleSize;
      }
      if (partial.subtitleBg !== undefined && ['0', '50', '85'].includes(String(partial.subtitleBg))) {
        state.settings.subtitleBg = String(partial.subtitleBg);
      }
      if (partial.subtitleOffset !== undefined) {
        const parsed = Number(partial.subtitleOffset);
        if (Number.isFinite(parsed)) {
          state.settings.subtitleOffset = Math.round(clamp(parsed, -5, 5) * 4) / 4;
        }
      }
      if (partial.subtitlesEnabled !== undefined) {
        state.settings.subtitlesEnabled = Boolean(partial.subtitlesEnabled);
      }
      if (partial.videoFit !== undefined && ['contain', 'cover', '16:9', '4:3'].includes(partial.videoFit)) {
        state.settings.videoFit = partial.videoFit;
      }
      if (partial.brightness !== undefined) {
        const parsed = Number(partial.brightness);
        if (Number.isFinite(parsed)) {
          state.settings.brightness = Math.round(clamp(parsed, 80, 130));
        }
      }
      if (partial.contrast !== undefined) {
        const parsed = Number(partial.contrast);
        if (Number.isFinite(parsed)) {
          state.settings.contrast = Math.round(clamp(parsed, 80, 130));
        }
      }
      persistSettings();
      notify('settings-updated');
    },

    setTheme(theme) {
      const normalized = theme === 'light' || theme === 'dark' ? theme : 'system';
      state.settings.theme = normalized;
      if (normalized === 'system') {
        storage.removeItem(STORAGE_KEYS.THEME);
      } else {
        storage.setItem(STORAGE_KEYS.THEME, normalized);
      }
      notify('theme-updated');
      return normalized;
    },

    cleanupAllObjectUrls() {
      for (const video of state.playlist) {
        revokeVideoResources(video);
      }
      for (const pending of pendingRemovalVideos) {
        revokeVideoResources(pending);
      }
      pendingRemovalVideos.clear();
    },
  };
}
