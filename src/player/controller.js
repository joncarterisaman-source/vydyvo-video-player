/**
 * Головний контролер відеоплеєра «Видиво»:
 * інтеграція HTMLVideoElement, TextTrack з AbortController (C-2, M-1), HUD Auto-Hide,
 * touch scrubbing (C-4), A–B цикл (B-7), автоперехід (B-6, M-9), знімок кадру,
 * гарячі клавіші (event.code EN+UA, B-2), WAI-ARIA Tabs, нативні <dialog> і popover із фолбеками,
 * Drag & Drop та синхронізація тем.
 */

import {
  PLAYBACK_RATES,
  STORAGE_KEYS,
  getActiveChapterIndex,
  getStableVideoKey,
} from '../state/store.js';
import { clamp, formatSpeedUk, formatTime } from '../utils/time.js';
import {
  decodeSubtitleBytes,
  getOffsetActiveCues,
  parseSubtitleFileContent,
} from '../utils/subtitles.js';
import { deriveTitleFromUrl, validateVideoUrl } from '../utils/url-validator.js';
import { createGamepadController } from '../utils/gamepad.js';
import {
  parseAsxWplPlaylist,
  parseB4sPlaylist,
  parseCueSheet,
  parseM3uPlaylist,
  parsePlsPlaylist,
  parseSmilPlaylist,
  parseXspfPlaylist,
} from '../utils/playlists.js';
import {
  ALL_SUPPORTED_EXTENSIONS,
  detectMediaFormat,
  getExtension,
  isAudioExtension,
  isCueExtension,
  isMediaExtension,
  isPlaylistImportExtension,
  isSubtitleExtension,
  isTranscodeRecommended,
  stripMediaExtension,
} from '../utils/formats.js';
import { decodeRetroAudioToWav, isBrowserRetroAudio } from '../utils/retro-audio.js';
import { decodeFlic, isBrowserRetroVideo } from '../utils/retro-video.js';

const FRAME_STEP_SECONDS = 1 / 30;
const MAX_SUBTITLE_BYTES = 5 * 1024 * 1024; // 5 МБ (M-8)

const RANGE_NATIVE_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

const TEXT_INPUT_TYPES = new Set([
  'text',
  'url',
  'search',
  'email',
  'password',
  'number',
  'tel',
  'date',
  'datetime-local',
  'month',
  'time',
  'week',
]);

/**
 * Чиста функція маршрутизації гарячих клавіш (B-2, L-3, L-8).
 * Визначає, чи потрібно пропустити глобальний обробник, закрити фолбек-поповер або довідку.
 * @param {{ key?: string, code?: string, shiftKey?: boolean, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean }} event
 * @param {{
 *   targetTag?: string,
 *   targetInputType?: string,
 *   targetIsContentEditable?: boolean,
 *   targetIsInteractive?: boolean,
 *   hasOpenDialog?: boolean,
 *   isShortcutsDialogOpen?: boolean,
 *   isFormatsDialogOpen?: boolean,
 *   isSettingsPopoverOpen?: boolean,
 *   supportsNativePopover?: boolean
 * }} context
 * @returns {'ignore' | 'close-shortcuts' | 'close-formats' | 'close-popover-fallback' | 'handle'}
 */
export function classifyShortcutEvent(event, context = {}) {
  if (!event || event.ctrlKey || event.metaKey || event.altKey) {
    return 'ignore';
  }

  // Відкривати/закривати «Гарячі клавіші» лише по символу '?' (щоб українська кома Shift+Slash не спрацьовувала!)
  const isHelpCombo = event.key === '?';
  const isBlueKey = event.key === 'ColorF3Blue' || event.code === 'ColorF3Blue';

  // 1. Відкритий будь-який <dialog open>
  if (context.hasOpenDialog) {
    if (isHelpCombo && context.isShortcutsDialogOpen) {
      return 'close-shortcuts';
    }
    if (isBlueKey && context.isFormatsDialogOpen) {
      return 'close-formats';
    }
    return 'ignore';
  }

  // 2. Відкритий #settings-popover (вище за перевірку input, щоб Escape працював у фолбеку, B-2)
  if (context.isSettingsPopoverOpen) {
    if (!context.supportsNativePopover && event.key === 'Escape') {
      return 'close-popover-fallback';
    }
    return 'ignore';
  }

  // 3. Елемент у фокусі
  const tag = String(context.targetTag || '').toLowerCase();
  const inputType = String(context.targetInputType || '').toLowerCase();

  if (context.targetIsContentEditable || tag === 'textarea' || tag === 'select') {
    return 'ignore';
  }

  if (tag === 'input') {
    if (inputType === 'range') {
      // Залишаємо нативним слайдерам навігаційні клавіші, решту хоткеїв (Space, K, F, M, C...) пропускаємо!
      if (RANGE_NATIVE_KEYS.has(event.key) || RANGE_NATIVE_KEYS.has(event.code)) {
        return 'ignore';
      }
      return 'handle';
    }

    if (inputType === 'checkbox' || inputType === 'radio') {
      if (event.code === 'Space' || event.key === ' ') {
        return 'ignore';
      }
      if (inputType === 'radio' && RANGE_NATIVE_KEYS.has(event.key)) {
        return 'ignore';
      }
      return 'handle';
    }

    if (!inputType || TEXT_INPUT_TYPES.has(inputType)) {
      return 'ignore';
    }
  }

  // 4. Не перехоплюємо Space/Enter на кнопках, посиланнях, вкладках
  if ((event.code === 'Space' || event.code === 'Enter') && context.targetIsInteractive) {
    return 'ignore';
  }

  return 'handle';
}

/**
 * Обирає найкраще джерело відео для поточного браузера/рушія:
 * пріоритетно MP4 (H.264), а за відсутності H.264 (наприклад, відкриті збірки Electron) — WebM-резерв.
 * @param {{ src?: string, fallbackSrc?: string } | null} video
 * @param {(mime: string) => string} [canPlayType]
 * @returns {string}
 */
export function resolvePlayableSource(video, canPlayType) {
  if (!video || typeof video.src !== 'string' || !video.src) return '';
  if (
    video.fallbackSrc &&
    typeof canPlayType === 'function' &&
    canPlayType('video/mp4; codecs="avc1.42E01E"') === ''
  ) {
    return video.fallbackSrc;
  }
  return video.src;
}

function extractLowerPathname(src) {
  if (typeof src !== 'string' || !src.trim()) return '';
  const trimmed = src.trim();
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    return parsed.pathname.toLowerCase();
  } catch {
    return trimmed.split(/[?#]/)[0].toLowerCase();
  }
}

/**
 * Перевіряє, чи є посилання або шлях HLS-потоком (.m3u8), ігноруючи query та hash.
 * @param {string} src
 * @returns {boolean}
 */
export function isHlsSource(src) {
  return extractLowerPathname(src).endsWith('.m3u8');
}

/**
 * Перевіряє, чи є посилання або шлях MPEG-DASH потоком (.mpd), ігноруючи query та hash.
 * @param {string} src
 * @returns {boolean}
 */
export function isDashSource(src) {
  return extractLowerPathname(src).endsWith('.mpd');
}

/**
 * Перевіряє, чи є посилання або шлях FLV-потоком (.flv, .f4v), ігноруючи query та hash.
 * @param {string} src
 * @returns {boolean}
 */
export function isFlvSource(src) {
  const pathname = extractLowerPathname(src);
  return pathname.endsWith('.flv') || pathname.endsWith('.f4v');
}

/**
 * Перевіряє, чи є посилання або шлях MPEG-TS потоком (.ts, .m2ts, .mts, .trp, .tp), ігноруючи query та hash.
 * @param {string} src
 * @returns {boolean}
 */
export function isMpegTsSource(src) {
  const pathname = extractLowerPathname(src);
  return (
    pathname.endsWith('.ts') ||
    pathname.endsWith('.m2ts') ||
    pathname.endsWith('.mts') ||
    pathname.endsWith('.trp') ||
    pathname.endsWith('.tp')
  );
}

/**
 * Ініціалізує контролер плеєра.
 * @param {{ dom: Record<string, HTMLElement>, store: ReturnType<import('../state/store.js').createStore>, renderer: ReturnType<import('../ui/renderer.js').createRenderer> }} deps
 */
export function createPlayerController({ dom, store, renderer }) {
  const videoEl = /** @type {HTMLVideoElement} */ (dom.videoEl);
  const supportsNativePopover = Object.hasOwn(HTMLElement.prototype, 'popover');
  const supportsAnchorPositioning =
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('position-area', 'block-start');
  const supportsStandardPiP =
    Boolean(document.pictureInPictureEnabled) &&
    typeof videoEl.requestPictureInPicture === 'function';
  const supportsWebkitPiP =
    typeof videoEl.webkitSupportsPresentationMode === 'function' &&
    typeof videoEl.webkitSetPresentationMode === 'function' &&
    Boolean(videoEl.webkitSupportsPresentationMode('picture-in-picture'));
  const supportsPiP = supportsStandardPiP || supportsWebkitPiP;

  const mediaDarkQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;
  const fineHoverQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(hover: hover) and (pointer: fine)')
      : null;
  const isIosVolumeReadOnly =
    typeof navigator !== 'undefined' &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

  const controllerAbort = new AbortController();
  const { signal: globalSignal } = controllerAbort;

  let tracksAbortController = null;
  let loadGeneration = 0;
  let lastLoadAutoplay = false;
  let hasUserInteracted = false;
  let hasRestoredProgressForLoad = false;
  let lastProgressSaveAt = 0;
  let isLoading = true;
  let isScrubbing = false;
  let inPiP = false;
  let inWebkitFullscreen = false;
  let theaterMode = false;
  let activeChapterIndex = -1;
  let lastCueSignature = '';
  let retriedWithoutCors = false;
  let retriedWithFallbackSrc = false;
  let retriedWithTranscode = false;
  let hideHudTimer = null;
  let waitingTimer = null;
  let autonextTimer = null;
  let autonextSecondsLeft = 0;
  let autonextTargetId = null;
  let dragDepth = 0;
  let highlightBookmarkTimer = null;
  let highlightedBookmarkId = null;
  let settingsKeyboardTrigger = false;
  let clickPlayTimer = null;
  let lastPointerType = 'mouse';
  let lastPointerClientX = 0;
  let suppressTouchPlayClick = false;
  let lastTouchTapTime = 0;
  let lastTouchTapZone = '';
  let touchTapTimer = null;
  let touchSeekAccum = 0;
  let abRafId = null;
  let hlsInstance = null;
  let dashInstance = null;
  let mpegtsInstance = null;
  let activeRetroAudioUrl = null;
  let retroVideoState = null;
  let wakeLockSentinel = null;
  let sleepMode = 'off';
  let sleepDeadlineMs = 0;
  let sleepTimerInterval = null;

  // === Допоміжні перевірки стану ===
  function isSettingsOpen() {
    if (!dom.settingsPopover) return false;
    if (supportsNativePopover) {
      try {
        return dom.settingsPopover.matches(':popover-open');
      } catch {
        return false;
      }
    }
    return dom.settingsPopover.classList.contains('is-open-fallback');
  }

  function positionSettingsPopoverFallback() {
    if (!dom.settingsPopover || supportsAnchorPositioning) return;
    if (window.innerWidth < 640) {
      dom.settingsPopover.style.removeProperty('right');
      dom.settingsPopover.style.removeProperty('bottom');
      return;
    }
    const triggerRect = dom.btnSettings.getBoundingClientRect();
    const rightPx = Math.max(12, Math.round(window.innerWidth - triggerRect.right));
    const bottomPx = Math.max(12, Math.round(window.innerHeight - triggerRect.top + 10));
    dom.settingsPopover.style.right = `${rightPx}px`;
    dom.settingsPopover.style.bottom = `${bottomPx}px`;
  }

  function closeSettingsPopover({ restoreFocus = false } = {}) {
    if (!dom.settingsPopover || !isSettingsOpen()) return;
    if (supportsNativePopover) {
      dom.settingsPopover.hidePopover();
    } else {
      dom.settingsPopover.classList.remove('is-open-fallback');
      dom.btnSettings.setAttribute('aria-expanded', 'false');
      scheduleHideControls();
      if (restoreFocus) {
        dom.btnSettings.focus();
      }
    }
  }

  function toggleSettingsPopoverFallback() {
    if (!dom.settingsPopover) return;
    const willOpen = !isSettingsOpen();
    if (willOpen) {
      positionSettingsPopoverFallback();
      dom.settingsPopover.classList.add('is-open-fallback');
      dom.btnSettings.setAttribute('aria-expanded', 'true');
      showControls(true);
      if (settingsKeyboardTrigger || dom.btnSettings.matches(':focus-visible')) {
        const firstFocusable = dom.settingsPopover.querySelector('input:checked, input, button');
        firstFocusable?.focus();
      }
    } else {
      closeSettingsPopover({ restoreFocus: true });
    }
    settingsKeyboardTrigger = false;
  }

  function getDuration() {
    if (Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
      return videoEl.duration;
    }
    const current = store.getCurrentVideo();
    return Number.isFinite(current?.duration) && current.duration > 0 ? current.duration : 0;
  }

  function isActiveGeneration(gen) {
    return gen === loadGeneration;
  }

  function hasCompleteABLoop() {
    const { a, b } = store.getState().abLoop;
    return a !== null && b !== null && b > a;
  }

  // Точний моніторинг A–B циклу через requestAnimationFrame (< 20 мс)
  function stopABMonitor() {
    if (abRafId !== null) {
      cancelAnimationFrame(abRafId);
      abRafId = null;
    }
  }

  function startABMonitor() {
    stopABMonitor();
    if (!hasCompleteABLoop() || videoEl.paused || videoEl.ended) return;
    const tick = () => {
      if (!hasCompleteABLoop() || videoEl.paused || videoEl.ended) {
        abRafId = null;
        return;
      }
      const { a, b } = store.getState().abLoop;
      if (!isScrubbing && a !== null && b !== null && b > a && videoEl.currentTime >= b) {
        videoEl.currentTime = a;
      }
      abRafId = window.requestAnimationFrame(tick);
    };
    abRafId = window.requestAnimationFrame(tick);
  }

  // === Безпечний запуск відтворення (M-5) ===
  function safePlay(expectedGen = loadGeneration) {
    const playPromise = videoEl.play();
    if (!playPromise || typeof playPromise.catch !== 'function') return;
    playPromise.catch((err) => {
      if (!isActiveGeneration(expectedGen)) return;
      if (err?.name === 'AbortError') return;

      renderer.renderPlayState({ paused: videoEl.paused, ended: videoEl.ended });
      if (err?.name === 'NotAllowedError') {
        renderer.showToast({
          message: 'Автовідтворення заблоковано браузером. Натисніть «Відтворити».',
          type: 'status',
        });
      } else {
        renderer.showToast({
          message: 'Не вдалося розпочати відтворення відео.',
          type: 'error',
        });
      }
    });
  }

  // === Теми оформлення (meta color-scheme + theme-color + data-theme + sync між вкладками) ===
  function syncThemeColorMeta(theme) {
    const themeMetas = document.querySelectorAll('meta[name="theme-color"]');
    if (themeMetas.length === 0) return;

    if (theme === 'dark' || theme === 'light') {
      const color = theme === 'dark' ? '#111315' : '#F6F4EF';
      themeMetas.forEach((m) => m.setAttribute('content', color));
      return;
    }

    themeMetas.forEach((m) => {
      const media = m.getAttribute('media') || '';
      if (media.includes('dark')) m.setAttribute('content', '#111315');
      else if (media.includes('light')) m.setAttribute('content', '#F6F4EF');
    });
  }

  function applyTheme(theme, { announce = false } = {}) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (theme === 'light' || theme === 'dark') {
      if (meta) meta.setAttribute('content', theme);
      document.documentElement.dataset.theme = theme;
    } else {
      if (meta) meta.setAttribute('content', 'light dark');
      delete document.documentElement.dataset.theme;
    }

    syncThemeColorMeta(theme);

    const systemDark = Boolean(mediaDarkQuery?.matches);
    renderer.renderTheme(theme, systemDark);

    if (announce) {
      if (theme === 'dark') renderer.announce('Увімкнено темну тему');
      else if (theme === 'light') renderer.announce('Увімкнено світлу тему');
      else renderer.announce('Тема відповідає системним налаштуванням');
    }
  }

  // === Media Session API (екран блокування, Control Center, AirPods, SMTC, MPRIS) ===
  function resolveAbsoluteAssetUrl(relativeOrUrl) {
    try {
      return new URL(relativeOrUrl, window.location.href).href;
    } catch {
      return '';
    }
  }

  function updateMediaSessionMetadata() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata !== 'function') {
      return;
    }
    const video = store.getCurrentVideo();
    if (!video) {
      try {
        navigator.mediaSession.metadata = null;
      } catch {
        /* Ігноруємо обмеження середовища */
      }
      return;
    }

    const chapterTitle =
      activeChapterIndex >= 0 && video.chapters?.[activeChapterIndex]
        ? video.chapters[activeChapterIndex].title
        : '';
    const artworkSrc = resolveAbsoluteAssetUrl(video.poster || 'icons/icon-512.png');
    const artworkType = video.poster ? 'image/jpeg' : 'image/png';

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: video.title,
        artist: 'Видиво',
        album: chapterTitle || 'Український відеоплеєр',
        artwork: artworkSrc
          ? [{ src: artworkSrc, sizes: '512x512', type: artworkType }]
          : [],
      });
    } catch {
      /* Безпечний фолбек */
    }
  }

  function updateMediaSessionPlaybackState(state) {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = state;
    } catch {
      /* Безпечний фолбек */
    }
  }

  function updateMediaSessionPositionState() {
    if (
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator) ||
      typeof navigator.mediaSession.setPositionState !== 'function'
    ) {
      return;
    }
    const duration = getDuration();
    const position = Number(videoEl.currentTime || 0);
    const playbackRate = Number(videoEl.playbackRate || 1);
    if (
      !Number.isFinite(duration) ||
      duration <= 0 ||
      !Number.isFinite(position) ||
      position < 0 ||
      position > duration ||
      !Number.isFinite(playbackRate) ||
      playbackRate <= 0
    ) {
      return;
    }
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate,
        position,
      });
    } catch {
      /* iOS/WebView може відхилити setPositionState під час завантаження */
    }
  }

  function setupMediaSessionHandlers() {
    if (
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator) ||
      typeof navigator.mediaSession.setActionHandler !== 'function'
    ) {
      return;
    }

    const bindHandler = (action, handler) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        /* Конкретний action не підтримується платформою */
      }
    };

    bindHandler('play', () => {
      hasUserInteracted = true;
      safePlay();
    });
    bindHandler('pause', () => {
      videoEl.pause();
    });
    bindHandler('seekbackward', (details) => {
      const offset = Number(details?.seekOffset) || 10;
      seekBy(-offset);
    });
    bindHandler('seekforward', (details) => {
      const offset = Number(details?.seekOffset) || 10;
      seekBy(offset);
    });
    bindHandler('seekto', (details) => {
      if (!details || !Number.isFinite(details.seekTime)) return;
      if (details.fastSeek && typeof videoEl.fastSeek === 'function') {
        videoEl.fastSeek(clamp(details.seekTime, 0, getDuration()));
        updateMediaSessionPositionState();
      } else {
        seekTo(details.seekTime);
      }
    });
    bindHandler('previoustrack', () => {
      saveCurrentPlaybackProgress(true);
      if (store.selectPrev()) {
        hasUserInteracted = true;
        refreshPlaylistUI();
        loadCurrentVideo({ autoplay: true });
      }
    });
    bindHandler('nexttrack', () => {
      saveCurrentPlaybackProgress(true);
      if (store.selectNext()) {
        hasUserInteracted = true;
        refreshPlaylistUI();
        loadCurrentVideo({ autoplay: true });
      }
    });
  }

  // === Автозбереження позиції (Resume Playback) ===
  function saveCurrentPlaybackProgress(force = false) {
    const video = store.getCurrentVideo();
    if (!video) return;
    const duration = getDuration();
    if (!Number.isFinite(duration) || duration <= 0) return;
    const currentTime = Number(videoEl.currentTime || 0);
    if (!Number.isFinite(currentTime) || currentTime < 0) return;

    const now = Date.now();
    if (!force && now - lastProgressSaveAt < 2000) return;
    lastProgressSaveAt = now;

    const key = getStableVideoKey(video);
    if (!key) return;

    if (videoEl.ended || currentTime >= duration - 2) {
      store.clearProgress(key);
      return;
    }
    if (currentTime > 1) {
      store.saveProgress(key, currentTime, duration);
    }
  }

  // === Автоприховування HUD (CP-04: без sticky :hover на touch/pen) ===
  function isTouchOrPen(pointerType) {
    return pointerType === 'touch' || pointerType === 'pen';
  }

  function canHover() {
    return Boolean(fineHoverQuery?.matches) && !isTouchOrPen(lastPointerType);
  }

  function hasKeyboardFocusInHud() {
    const active = document.activeElement;
    if (!(active instanceof Element)) return false;
    if (!dom.hudTop.contains(active) && !dom.hudBottom.contains(active)) return false;
    try {
      return active.matches(':focus-visible');
    } catch {
      return false;
    }
  }

  function blurOnMouseClick(event) {
    if (event && event.detail > 0 && event.currentTarget instanceof HTMLElement) {
      event.currentTarget.blur();
    }
  }

  function shouldKeepControlsVisible() {
    const hovered =
      canHover() && (dom.hudTop.matches(':hover') || dom.hudBottom.matches(':hover'));
    return (
      videoEl.paused ||
      videoEl.ended ||
      isScrubbing ||
      isSettingsOpen() ||
      !dom.autonextCard.hidden ||
      !dom.stageError.hidden ||
      hovered ||
      hasKeyboardFocusInHud()
    );
  }

  function showControls(preventAutoHide = false) {
    dom.playerStage.dataset.controlsHidden = 'false';
    if (hideHudTimer) {
      clearTimeout(hideHudTimer);
      hideHudTimer = null;
    }
    if (!preventAutoHide) {
      scheduleHideControls();
    }
  }

  function scheduleHideControls() {
    if (hideHudTimer) {
      clearTimeout(hideHudTimer);
      hideHudTimer = null;
    }
    if (shouldKeepControlsVisible()) {
      dom.playerStage.dataset.controlsHidden = 'false';
      return;
    }
    hideHudTimer = window.setTimeout(() => {
      if (!shouldKeepControlsVisible()) {
        dom.playerStage.dataset.controlsHidden = 'true';
      }
      hideHudTimer = null;
    }, 3000);
  }

  // === Контракт TextTrack та рендер субтитрів (C-2, M-1, L-4) ===
  function getActiveTextTrack() {
    const video = store.getCurrentVideo();
    if (!video || !video.activeSubtitleId) return null;
    const trackEls = videoEl.querySelectorAll('track');
    for (const el of trackEls) {
      if (el.dataset.trackId === video.activeSubtitleId) {
        return el.track || null;
      }
    }
    return null;
  }

  function enforceTextTrackModes() {
    const video = store.getCurrentVideo();
    const activeId = video?.activeSubtitleId || null;
    const trackEls = videoEl.querySelectorAll('track');
    const managedTracks = new Set();
    const useNativeCaptions = inPiP || inWebkitFullscreen;

    trackEls.forEach((el) => {
      const textTrack = el.track;
      if (!textTrack) return;
      managedTracks.add(textTrack);
      const isActive = Boolean(activeId && el.dataset.trackId === activeId);
      const desiredMode = isActive ? (useNativeCaptions ? 'showing' : 'hidden') : 'disabled';
      if (textTrack.mode !== desiredMode) {
        textTrack.mode = desiredMode;
      }
    });

    // Захист від будь-яких сторонніх TextTrack поза PiP / системним iOS Fullscreen
    if (!useNativeCaptions && videoEl.textTracks) {
      for (let i = 0; i < videoEl.textTracks.length; i += 1) {
        const tt = videoEl.textTracks[i];
        if (!managedTracks.has(tt)) {
          if (tt.mode !== 'disabled') tt.mode = 'disabled';
        } else if (tt.mode === 'showing') {
          tt.mode = 'hidden';
        }
      }
    }
  }

  function syncActiveCues(force = false) {
    const { settings } = store.getState();
    if (inPiP || inWebkitFullscreen) {
      renderer.renderSubtitles([], {
        size: settings.subtitleSize,
        bg: settings.subtitleBg,
        hidden: true,
      });
      lastCueSignature = '';
      return;
    }

    const activeTrack = getActiveTextTrack();
    let cues = [];
    if (activeTrack) {
      const offset = Number(settings.subtitleOffset || 0);
      if (offset !== 0 && activeTrack.cues && activeTrack.cues.length > 0) {
        cues = getOffsetActiveCues(activeTrack.cues, videoEl.currentTime || 0, offset);
      } else if (activeTrack.activeCues) {
        cues = Array.from(activeTrack.activeCues);
      }
    }
    const signature = cues.map((c) => `${c.startTime}:${c.endTime}:${c.text}`).join('|');

    if (!force && signature === lastCueSignature) return;
    lastCueSignature = signature;

    renderer.renderSubtitles(cues, {
      size: settings.subtitleSize,
      bg: settings.subtitleBg,
      hidden: false,
    });
  }

  // === Screen Wake Lock + iOS Idle Timer Bridge ===
  function notifyIosIdleTimer(disabled) {
    try {
      window.webkit?.messageHandlers?.vydyvoIdleTimer?.postMessage(Boolean(disabled));
    } catch {
      /* Поза iOS WKWebView */
    }
  }

  async function acquireWakeLock() {
    notifyIosIdleTimer(true);
    if (document.hidden || typeof navigator === 'undefined' || !navigator.wakeLock) return;
    if (wakeLockSentinel) return;
    try {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
      });
    } catch {
      /* Wake Lock недоступний або відхилений браузером */
    }
  }

  function releaseWakeLock() {
    notifyIosIdleTimer(false);
    if (!wakeLockSentinel) return;
    const sentinel = wakeLockSentinel;
    wakeLockSentinel = null;
    sentinel.release().catch(() => {});
  }

  // === Життєвий цикл браузерних ретро-декодерів (AIFF/AU/VOC/MIDI-KAR, FLI/FLC) ===
  function revokeRetroAudioUrl() {
    if (activeRetroAudioUrl) {
      try {
        URL.revokeObjectURL(activeRetroAudioUrl);
      } catch {
        /* Ігноруємо помилки відкликання */
      }
      activeRetroAudioUrl = null;
    }
  }

  function renderRetroVideoFrame(stateObj) {
    if (!stateObj || !dom.retroCanvas) return;
    const { flic, frameIdx } = stateObj;
    const frame = flic.frames[frameIdx];
    if (!frame) return;
    const ctx = dom.retroCanvas.getContext('2d');
    if (!ctx) return;
    const imgData = ctx.createImageData(flic.width, flic.height);
    imgData.data.set(frame);
    ctx.putImageData(imgData, 0, 0);
  }

  function stopRetroVideoTimer() {
    if (retroVideoState?.timerId) {
      clearInterval(retroVideoState.timerId);
      retroVideoState.timerId = null;
    }
  }

  function startRetroVideoTimer() {
    if (!retroVideoState) return;
    stopRetroVideoTimer();
    const delay = Math.max(16, retroVideoState.flic.frameDelayMs);
    retroVideoState.timerId = window.setInterval(() => {
      if (!retroVideoState || !retroVideoState.playing) return;
      retroVideoState.frameIdx = (retroVideoState.frameIdx + 1) % retroVideoState.flic.frames.length;
      renderRetroVideoFrame(retroVideoState);
      const curSec = (retroVideoState.frameIdx * retroVideoState.flic.frameDelayMs) / 1000;
      renderer.renderTimeAndSeek({
        currentTime: curSec,
        duration: retroVideoState.totalDuration,
        isLoading: false,
        isScrubbing,
      });
    }, delay);
  }

  function stopRetroVideo() {
    stopRetroVideoTimer();
    retroVideoState = null;
    renderer.renderRetroVideoMode(false);
  }

  // === Життєвий цикл потокових та ретро-рушіїв (HLS.js, dash.js, mpegts.js, retro-audio/video) ===
  function destroyStreamingEngines() {
    stopRetroVideo();
    revokeRetroAudioUrl();
    if (hlsInstance) {
      try {
        hlsInstance.destroy();
      } catch {
        /* Ігноруємо помилки знищення HLS */
      }
      hlsInstance = null;
    }
    if (dashInstance) {
      try {
        dashInstance.reset();
      } catch {
        /* Ігноруємо помилки скидання DASH */
      }
      dashInstance = null;
    }
    if (mpegtsInstance) {
      try {
        mpegtsInstance.pause();
      } catch {
        /* Ігноруємо помилки паузи mpegts */
      }
      try {
        mpegtsInstance.unload();
      } catch {
        /* Ігноруємо помилки вивантаження mpegts */
      }
      try {
        mpegtsInstance.detachMediaElement();
      } catch {
        /* Ігноруємо помилки від’єднання mpegts */
      }
      try {
        mpegtsInstance.destroy();
      } catch {
        /* Ігноруємо помилки знищення mpegts */
      }
      mpegtsInstance = null;
    }
    renderer.renderHlsLevels([], -1, { onSelect: () => {} });
  }

  // === Таймер сну ===
  function clearSleepTimer({ silent = false } = {}) {
    if (sleepTimerInterval) {
      clearInterval(sleepTimerInterval);
      sleepTimerInterval = null;
    }
    const wasActive = sleepMode !== 'off';
    sleepMode = 'off';
    sleepDeadlineMs = 0;
    renderer.renderSleepTimer({ mode: 'off', label: '' });
    if (!silent && wasActive) {
      renderer.showOsd('Таймер сну вимкнено');
      renderer.announce('Таймер сну вимкнено');
    }
  }

  function updateSleepBadge() {
    if (sleepMode === 'off') {
      renderer.renderSleepTimer({ mode: 'off', label: '' });
      return;
    }
    if (sleepMode === 'end') {
      renderer.renderSleepTimer({ mode: 'end', label: 'Сон: кінець відео' });
      return;
    }
    const remainingSec = Math.max(0, Math.ceil((sleepDeadlineMs - Date.now()) / 1000));
    if (remainingSec <= 0) {
      clearSleepTimer({ silent: true });
      if (!videoEl.paused) {
        videoEl.pause();
      }
      renderer.showToast({ message: 'Таймер сну спрацював — відтворення поставлено на паузу.', type: 'status' });
      renderer.announce('Таймер сну спрацював, відтворення призупинено');
      return;
    }
    renderer.renderSleepTimer({ mode: sleepMode, label: `Сон: ${formatTime(remainingSec)}` });
  }

  function setSleepTimer(mode) {
    if (sleepTimerInterval) {
      clearInterval(sleepTimerInterval);
      sleepTimerInterval = null;
    }
    if (!mode || mode === 'off') {
      clearSleepTimer({ silent: false });
      return;
    }
    sleepMode = mode;
    if (mode === 'end') {
      sleepDeadlineMs = 0;
      updateSleepBadge();
      renderer.showOsd('Таймер сну: кінець відео');
      renderer.announce('Таймер сну встановлено на кінець відео');
      return;
    }
    const minutes = Number(mode);
    if (!Number.isFinite(minutes) || minutes <= 0) {
      clearSleepTimer({ silent: true });
      return;
    }
    sleepDeadlineMs = Date.now() + minutes * 60 * 1000;
    updateSleepBadge();
    sleepTimerInterval = window.setInterval(updateSleepBadge, 1000);
    renderer.showOsd(`Таймер сну: ${minutes} хв`);
    renderer.announce(`Таймер сну встановлено на ${minutes} хвилин`);
  }

  // === Зсув синхронізації субтитрів (G / H) ===
  function setSubtitleOffset(nextOffset, { showOsd = true } = {}) {
    const clamped = Math.round(clamp(nextOffset, -5, 5) * 4) / 4;
    store.updateSettings({ subtitleOffset: clamped });
    renderer.renderSubtitleOffset(clamped);
    syncActiveCues(true);
    if (showOsd) {
      const text =
        clamped === 0
          ? 'Синхронізація субтитрів: 0 с'
          : `Субтитри ${clamped > 0 ? '+' : '−'}${Math.abs(clamped).toFixed(2).replace('.', ',').replace(/,?0+$/, '')} с`;
      renderer.showOsd(text);
      renderer.announce(text);
    }
  }

  function rebuildVideoTracks(video, expectedGen = loadGeneration) {
    // M-1: очищаємо старі слухачі та переводимо старі треки у disabled
    if (tracksAbortController) {
      tracksAbortController.abort();
    }
    tracksAbortController = new AbortController();
    const { signal } = tracksAbortController;

    const oldTracks = videoEl.querySelectorAll('track');
    oldTracks.forEach((el) => {
      if (el.track) {
        el.track.mode = 'disabled';
      }
      el.remove();
    });
    lastCueSignature = '';

    if (!video || !Array.isArray(video.subtitles) || video.subtitles.length === 0) {
      syncActiveCues(true);
      return;
    }

    for (const sub of video.subtitles) {
      const trackEl = document.createElement('track');
      trackEl.kind = 'subtitles';
      trackEl.label = sub.label;
      trackEl.srclang = sub.srclang || 'uk';
      trackEl.src = sub.src;
      trackEl.dataset.trackId = sub.id;

      trackEl.addEventListener(
        'load',
        () => {
          if (!isActiveGeneration(expectedGen)) return;
          enforceTextTrackModes();
          syncActiveCues(true);
        },
        { signal },
      );

      videoEl.appendChild(trackEl);

      if (trackEl.track) {
        trackEl.track.addEventListener(
          'cuechange',
          () => {
            if (!isActiveGeneration(expectedGen)) return;
            syncActiveCues(false);
          },
          { signal },
        );
      }
    }

    enforceTextTrackModes();
    syncActiveCues(true);
  }

  // === Автоперехід (Autonext, B-6, M-9) ===
  function cancelAutonext() {
    if (autonextTimer) {
      clearInterval(autonextTimer);
      autonextTimer = null;
    }
    autonextSecondsLeft = 0;
    autonextTargetId = null;
    renderer.renderAutonext({ visible: false, secondsLeft: 0, nextVideo: null });
  }

  function startAutonext() {
    const nextVideo = store.getNextVideo();
    if (!nextVideo) return;

    cancelAutonext();
    autonextSecondsLeft = 5;
    autonextTargetId = nextVideo.id;
    renderer.renderAutonext({ visible: true, secondsLeft: autonextSecondsLeft, nextVideo });
    renderer.announce(`Наступне відео «${nextVideo.title}» почнеться через 5 секунд`);
    showControls(true);

    autonextTimer = window.setInterval(() => {
      const currentNext = store.getNextVideo();
      if (!currentNext || currentNext.id !== autonextTargetId) {
        cancelAutonext();
        renderer.renderPlayState({ paused: true, ended: videoEl.ended });
        return;
      }

      autonextSecondsLeft -= 1;
      if (autonextSecondsLeft <= 0) {
        cancelAutonext();
        if (store.selectNext()) {
          refreshPlaylistUI();
          loadCurrentVideo({ autoplay: true });
        }
        return;
      }
      renderer.renderAutonext({ visible: true, secondsLeft: autonextSecondsLeft, nextVideo: currentNext });
    }, 1000);
  }

  // === Завантаження поточного відео (B-8 + HLS + Audio Mode + Media Session + Resume) ===
  function loadCurrentVideo({ autoplay = false } = {}) {
    loadGeneration += 1;
    const gen = loadGeneration;
    lastLoadAutoplay = Boolean(autoplay);
    hasRestoredProgressForLoad = false;
    videoEl.dataset.loadGen = String(gen);
    retriedWithoutCors = false;
    retriedWithFallbackSrc = false;
    retriedWithTranscode = false;
    destroyStreamingEngines();
    stopABMonitor();
    cancelAutonext();
    clearWaitingTimer();
    renderer.renderError('');

    const video = store.getCurrentVideo();
    const state = store.getState();

    if (!video) {
      isLoading = false;
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.removeAttribute('poster');
      videoEl.load();
      rebuildVideoTracks(null, gen);
      renderer.renderAudioMode(false, '');
      renderer.renderLoading(false);
      renderer.renderVideoMeta(null);
      renderer.renderTimeAndSeek({ currentTime: 0, duration: 0, isLoading: false, isScrubbing: false });
      renderer.renderPlayState({ paused: true, ended: false });
      renderer.renderChapters(null, -1, { onSeek: handleChapterSeek });
      renderer.renderBookmarks([], { onSeek: handleBookmarkSeek, onEdit: handleEditBookmark, onDelete: handleDeleteBookmark });
      renderer.renderSubtitleControls(null, state.settings, { onSelectTrack: handleSelectSubtitleTrack });
      renderer.renderABLoop(state.abLoop, 0);
      renderer.renderSeekMarkers(null, [], 0);
      updateMediaSessionMetadata();
      updateMediaSessionPlaybackState('none');
      return;
    }

    const storageKey = getStableVideoKey(video);
    const bookmarks = store.getBookmarks(storageKey);

    isLoading = true;
    activeChapterIndex = getActiveChapterIndex(video, 0);

    renderer.renderAudioMode(Boolean(video.isAudio), video.title);
    renderer.renderLoading(true);
    renderer.renderVideoMeta(video);
    renderer.renderTimeAndSeek({ currentTime: 0, duration: 0, isLoading: true, isScrubbing: false });
    renderer.renderPlayState({ paused: true, ended: false });
    renderer.renderBuffered(null, 0);
    renderer.renderChapters(video, activeChapterIndex, { onSeek: handleChapterSeek });
    renderer.renderActiveChapter(video, activeChapterIndex);
    renderer.renderBookmarks(bookmarks, {
      highlightId: highlightedBookmarkId,
      onSeek: handleBookmarkSeek,
      onEdit: handleEditBookmark,
      onDelete: handleDeleteBookmark,
    });
    renderer.renderSubtitleControls(video, state.settings, { onSelectTrack: handleSelectSubtitleTrack });
    renderer.renderABLoop(state.abLoop, video.duration || 0);
    renderer.renderSeekMarkers(video, bookmarks, video.duration || 0);
    updateMediaSessionMetadata();
    updateMediaSessionPlaybackState('paused');

    videoEl.crossOrigin = 'anonymous';
    if (video.poster) {
      videoEl.poster = video.poster;
    } else {
      videoEl.removeAttribute('poster');
    }

    const chosenSrc = resolvePlayableSource(video, (mime) =>
      typeof videoEl.canPlayType === 'function' ? videoEl.canPlayType(mime) : '',
    );
    retriedWithFallbackSrc = Boolean(video.fallbackSrc && chosenSrc === video.fallbackSrc);

    rebuildVideoTracks(video, gen);
    applySettingsToVideoElement();

    const sourceHint = video.fileName || '';
    const isHls = isHlsSource(chosenSrc) || isHlsSource(sourceHint);
    const isDash = isDashSource(chosenSrc) || isDashSource(sourceHint);
    const isFlv = isFlvSource(chosenSrc) || isFlvSource(sourceHint);
    const isMpegTs = isMpegTsSource(chosenSrc) || isMpegTsSource(sourceHint);

    if (isHls) {
      const canNativeHls =
        typeof videoEl.canPlayType === 'function' &&
        videoEl.canPlayType('application/vnd.apple.mpegurl') !== '';

      if (canNativeHls) {
        videoEl.src = chosenSrc;
        videoEl.load();
        if (autoplay) safePlay(gen);
        return;
      }

      if (typeof window.Hls === 'function' && window.Hls.isSupported()) {
        const HlsCtor = window.Hls;
        hlsInstance = new HlsCtor();
        hlsInstance.loadSource(chosenSrc);
        hlsInstance.attachMedia(videoEl);

        hlsInstance.on(HlsCtor.Events.MANIFEST_PARSED, (_evt, data) => {
          if (!isActiveGeneration(gen)) return;
          const levels = Array.isArray(data?.levels) ? data.levels : [];
          renderer.renderHlsLevels(levels, hlsInstance ? hlsInstance.currentLevel : -1, {
            onSelect: (levelIdx) => {
              if (!hlsInstance) return;
              hlsInstance.currentLevel = levelIdx;
              const label = levelIdx === -1 ? 'Авто' : levels[levelIdx]?.height ? `${levels[levelIdx].height}p` : `Рівень ${levelIdx + 1}`;
              renderer.showOsd(`Якість HLS: ${label}`);
              renderer.announce(`Якість HLS: ${label}`);
            },
          });
          if (autoplay) safePlay(gen);
        });

        hlsInstance.on(HlsCtor.Events.ERROR, (_evt, data) => {
          if (!isActiveGeneration(gen) || !data?.fatal) return;
          if (data.type === HlsCtor.ErrorTypes.NETWORK_ERROR) {
            hlsInstance?.startLoad();
            return;
          }
          if (data.type === HlsCtor.ErrorTypes.MEDIA_ERROR) {
            hlsInstance?.recoverMediaError();
            return;
          }
          destroyStreamingEngines();
          isLoading = false;
          renderer.renderLoading(false);
          const msg = 'Не вдалося відтворити HLS-потік (.m3u8). Перевірте посилання або доступність сервера.';
          renderer.renderError(msg);
          renderer.announce(`Помилка HLS: ${msg}`);
        });
        return;
      }
    }

    if (isDash && typeof window.dashjs?.MediaPlayer === 'function') {
      const dashUrl = resolveAbsoluteAssetUrl(chosenSrc) || chosenSrc;
      dashInstance = window.dashjs.MediaPlayer().create();
      if (typeof dashInstance.updateSettings === 'function') {
        dashInstance.updateSettings({
          debug: { logLevel: 0 },
        });
      }
      const dashEvents = window.dashjs.MediaPlayer.events;
      if (dashEvents?.ERROR && typeof dashInstance.on === 'function') {
        dashInstance.on(dashEvents.ERROR, () => {
          if (!isActiveGeneration(gen)) return;
          destroyStreamingEngines();
          isLoading = false;
          renderer.renderLoading(false);
          const msg = 'Не вдалося відтворити MPEG-DASH потік (.mpd). Перевірте посилання або доступність сервера.';
          renderer.renderError(msg);
          renderer.announce(`Помилка DASH: ${msg}`);
        });
      }
      dashInstance.initialize(videoEl, dashUrl, Boolean(autoplay));
      return;
    }

    if ((isFlv || isMpegTs) && typeof window.mpegts?.isSupported === 'function' && window.mpegts.isSupported()) {
      const streamUrl = resolveAbsoluteAssetUrl(chosenSrc) || chosenSrc;
      mpegtsInstance = window.mpegts.createPlayer({
        type: isFlv ? 'flv' : 'mpegts',
        url: streamUrl,
        isLive: false,
      });
      if (window.mpegts.Events?.ERROR && typeof mpegtsInstance.on === 'function') {
        mpegtsInstance.on(window.mpegts.Events.ERROR, () => {
          if (!isActiveGeneration(gen)) return;
          destroyStreamingEngines();
          isLoading = false;
          renderer.renderLoading(false);
          const label = isFlv ? 'FLV (.flv)' : 'MPEG-TS (.ts/.m2ts)';
          const msg = `Не вдалося відтворити потік ${label}. Перевірте файл або доступність сервера.`;
          renderer.renderError(msg);
          renderer.announce(`Помилка відтворення ${label}`);
        });
      }
      mpegtsInstance.attachMediaElement(videoEl);
      mpegtsInstance.load();
      if (autoplay) safePlay(gen);
      return;
    }

    const isRetroAudio = isBrowserRetroAudio(chosenSrc) || isBrowserRetroAudio(sourceHint);
    const isRetroVideo = isBrowserRetroVideo(chosenSrc) || isBrowserRetroVideo(sourceHint);

    if (isRetroAudio) {
      const fetchUrl = chosenSrc.startsWith('blob:') ? chosenSrc : resolveAbsoluteAssetUrl(chosenSrc) || chosenSrc;
      fetch(fetchUrl)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.arrayBuffer();
        })
        .then((buf) => {
          if (!isActiveGeneration(gen)) return;
          const decoded = decodeRetroAudioToWav(buf, sourceHint || chosenSrc);
          revokeRetroAudioUrl();
          const wavUrl = URL.createObjectURL(decoded.wavBlob);
          activeRetroAudioUrl = wavUrl;

          video.isAudio = true;
          video.formatBadge = decoded.formatLabel;
          store.updateVideoDuration(video.id, decoded.duration);

          if (decoded.vttLyrics && !video.subtitles.some((s) => s.label === 'Караоке (MIDI/KAR)')) {
            const karBlob = new Blob([decoded.vttLyrics], { type: 'text/vtt;charset=utf-8' });
            const karUrl = URL.createObjectURL(karBlob);
            store.addSubtitleTrack(video.id, {
              label: 'Караоке (MIDI/KAR)',
              srclang: 'uk',
              src: karUrl,
              isObjectUrl: true,
            });
            rebuildVideoTracks(video, gen);
            renderer.renderSubtitleControls(video, store.getState().settings, {
              onSelectTrack: handleSelectSubtitleTrack,
            });
          }

          renderer.renderAudioMode(true, video.title, decoded.formatLabel);
          renderer.renderVideoMeta(video, { duration: decoded.duration, isAudio: true });
          refreshPlaylistUI();

          videoEl.src = wavUrl;
          videoEl.load();
          if (autoplay) safePlay(gen);
        })
        .catch(() => {
          if (!isActiveGeneration(gen)) return;
          isLoading = false;
          renderer.renderLoading(false);
          const msg = 'Не вдалося декодувати ретро-аудіофайл у браузері. Перевірте цілісність файлу.';
          renderer.renderError(msg);
          renderer.announce(`Помилка декодування: ${msg}`);
        });
      return;
    }

    if (isRetroVideo) {
      const fetchUrl = chosenSrc.startsWith('blob:') ? chosenSrc : resolveAbsoluteAssetUrl(chosenSrc) || chosenSrc;
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.load();
      fetch(fetchUrl)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.arrayBuffer();
        })
        .then((buf) => {
          if (!isActiveGeneration(gen)) return;
          const flic = decodeFlic(buf);
          const totalDuration = Math.max(0.1, (flic.frames.length * flic.frameDelayMs) / 1000);
          video.isAudio = false;
          video.formatBadge = flic.formatLabel;
          store.updateVideoDuration(video.id, totalDuration);

          retroVideoState = {
            flic,
            frameIdx: 0,
            playing: Boolean(autoplay),
            timerId: null,
            totalDuration,
            videoId: video.id,
          };

          isLoading = false;
          renderer.renderLoading(false);
          renderer.renderAudioMode(false, '');
          renderer.renderRetroVideoMode(true, {
            width: flic.width,
            height: flic.height,
            badge: flic.formatLabel,
          });
          renderRetroVideoFrame(retroVideoState);
          renderer.renderVideoMeta(video, {
            duration: totalDuration,
            videoWidth: flic.width,
            videoHeight: flic.height,
            isAudio: false,
          });
          renderer.renderTimeAndSeek({
            currentTime: 0,
            duration: totalDuration,
            isLoading: false,
            isScrubbing: false,
          });
          renderer.renderPlayState({ paused: !retroVideoState.playing, ended: false });
          refreshPlaylistUI();
          if (retroVideoState.playing) {
            startRetroVideoTimer();
            scheduleHideControls();
          }
        })
        .catch(() => {
          if (!isActiveGeneration(gen)) return;
          stopRetroVideo();
          isLoading = false;
          renderer.renderLoading(false);
          const msg = 'Не вдалося декодувати ретро-анімацію Autodesk FLI/FLC. Перевірте цілісність файлу.';
          renderer.renderError(msg);
          renderer.announce(`Помилка декодування: ${msg}`);
        });
      return;
    }

    videoEl.src = chosenSrc;
    videoEl.load();

    if (autoplay) {
      safePlay(gen);
    }
  }

  function applySettingsToVideoElement() {
    const { settings } = store.getState();
    videoEl.volume = clamp(settings.volume, 0, 1);
    videoEl.muted = Boolean(settings.muted);
    videoEl.defaultPlaybackRate = settings.playbackRate;
    videoEl.playbackRate = settings.playbackRate;
    // B-7: якщо активний повний A–B цикл, вимикаємо нативний loop, щоб ended гарантовано повертав на точку A
    videoEl.loop = hasCompleteABLoop() ? false : Boolean(settings.loop);
  }

  function clearWaitingTimer() {
    if (waitingTimer) {
      clearTimeout(waitingTimer);
      waitingTimer = null;
    }
  }

  // === Дії відтворення ===
  function togglePlay() {
    const video = store.getCurrentVideo();
    if (!video) return;
    cancelAutonext();

    if (retroVideoState) {
      retroVideoState.playing = !retroVideoState.playing;
      if (retroVideoState.playing) {
        startRetroVideoTimer();
        renderer.renderPlayState({ paused: false, ended: false });
        renderer.announce('Відтворення');
        scheduleHideControls();
      } else {
        stopRetroVideoTimer();
        renderer.renderPlayState({ paused: true, ended: false });
        renderer.announce('Пауза');
        showControls(true);
      }
      return;
    }

    if (videoEl.ended) {
      videoEl.currentTime = hasCompleteABLoop() ? store.getState().abLoop.a : 0;
      safePlay();
      renderer.announce('Відтворення');
      return;
    }

    if (videoEl.paused) {
      safePlay();
      renderer.announce('Відтворення');
    } else {
      videoEl.pause();
      renderer.announce('Пауза');
    }
  }

  function seekTo(targetSeconds, { showOsdText = '', osdPosition = 'center', announceText = '' } = {}) {
    if (retroVideoState) {
      const duration = retroVideoState.totalDuration;
      if (duration <= 0) return;
      const clamped = clamp(targetSeconds, 0, duration);
      const idx = clamp(
        Math.floor((clamped / duration) * retroVideoState.flic.frames.length),
        0,
        retroVideoState.flic.frames.length - 1,
      );
      retroVideoState.frameIdx = idx;
      renderRetroVideoFrame(retroVideoState);
      renderer.renderTimeAndSeek({
        currentTime: clamped,
        duration,
        isLoading: false,
        isScrubbing: false,
      });
      if (showOsdText) renderer.showOsd(showOsdText, osdPosition);
      if (announceText) renderer.announce(announceText);
      showControls();
      return;
    }

    const duration = getDuration();
    if (duration <= 0) return;
    cancelAutonext();

    const clamped = clamp(targetSeconds, 0, duration);
    videoEl.currentTime = clamped;
    renderer.renderTimeAndSeek({
      currentTime: clamped,
      duration,
      isLoading: false,
      isScrubbing: false,
    });
    updateActiveChapter(clamped);
    syncActiveCues(false);

    if (showOsdText) renderer.showOsd(showOsdText, osdPosition);
    if (announceText) renderer.announce(announceText);
    showControls();
  }

  function seekBy(deltaSeconds) {
    const duration = getDuration();
    if (duration <= 0) return;
    const next = clamp(videoEl.currentTime + deltaSeconds, 0, duration);
    const sign = deltaSeconds < 0 ? '−' : '+';
    const absSec = Math.abs(deltaSeconds);
    const osd = `${sign}${absSec} с`;
    const pos = deltaSeconds < 0 ? 'left' : 'right';
    const announceDelta = deltaSeconds < 0 ? `-${absSec}` : `+${absSec}`;
    seekTo(next, {
      showOsdText: osd,
      osdPosition: pos,
      announceText: `Перемотано на ${announceDelta} секунд, поточний час ${formatTime(next)}`,
    });
  }

  function stepFrame(direction) {
    const duration = getDuration();
    if (duration <= 0) return;
    cancelAutonext();
    if (!videoEl.paused) {
      videoEl.pause();
    }
    const next = clamp(videoEl.currentTime + direction * FRAME_STEP_SECONDS, 0, duration);
    videoEl.currentTime = next;
    renderer.renderTimeAndSeek({
      currentTime: next,
      duration,
      isLoading: false,
      isScrubbing: false,
    });
    const isForward = direction > 0;
    renderer.showOsd(isForward ? '+1 кадр' : '−1 кадр', isForward ? 'right' : 'left');
    renderer.announce(isForward ? 'Наступний кадр' : 'Попередній кадр');
    showControls();
  }

  function setVolumePct(pct, { showOsd = false } = {}) {
    const clampedPct = clamp(Math.round(pct), 0, 100);
    const vol = clampedPct / 100;
    const muted = clampedPct === 0;
    store.updateSettings({ volume: vol, muted });
    applySettingsToVideoElement();
    renderer.renderVolume(store.getState().settings);

    if (showOsd) {
      if (muted) {
        renderer.showOsd('Звук вимкнено');
        renderer.announce('Звук вимкнено');
      } else {
        renderer.showOsd(`Гучність ${clampedPct}%`);
        renderer.announce(`Гучність ${clampedPct} відсотків`);
      }
    }
  }

  function toggleMute({ showOsd = true } = {}) {
    const { settings } = store.getState();
    const nextMuted = !settings.muted;
    let nextVolume = settings.volume;
    if (!nextMuted && nextVolume === 0) {
      nextVolume = 0.5;
    }
    store.updateSettings({ muted: nextMuted, volume: nextVolume });
    applySettingsToVideoElement();
    renderer.renderVolume(store.getState().settings);

    if (showOsd) {
      const pct = Math.round(nextVolume * 100);
      if (nextMuted) {
        renderer.showOsd('Звук вимкнено');
        renderer.announce('Звук вимкнено');
      } else {
        renderer.showOsd(`Гучність ${pct}%`);
        renderer.announce(`Гучність ${pct} відсотків`);
      }
    }
  }

  function setPlaybackRate(rate, { showOsd = true } = {}) {
    if (!PLAYBACK_RATES.includes(rate)) return;
    store.updateSettings({ playbackRate: rate });
    applySettingsToVideoElement();
    renderer.renderSpeed(rate);
    updateMediaSessionPositionState();
    if (showOsd) {
      const label = `Швидкість ${formatSpeedUk(rate)}`;
      renderer.showOsd(label);
      renderer.announce(label);
    }
  }

  function stepPlaybackRate(delta) {
    const currentRate = store.getState().settings.playbackRate;
    const idx = PLAYBACK_RATES.indexOf(currentRate);
    const nextIdx = clamp((idx === -1 ? 3 : idx) + delta, 0, PLAYBACK_RATES.length - 1);
    setPlaybackRate(PLAYBACK_RATES[nextIdx], { showOsd: true });
  }

  function updateActiveChapter(currentTime) {
    const video = store.getCurrentVideo();
    const nextIdx = getActiveChapterIndex(video, currentTime);
    if (nextIdx !== activeChapterIndex) {
      activeChapterIndex = nextIdx;
      renderer.renderActiveChapter(video, activeChapterIndex);
      updateMediaSessionMetadata();
    }
  }

  // === Субтитри ===
  function handleSelectSubtitleTrack(trackId) {
    const video = store.getCurrentVideo();
    if (!video) return;
    store.setActiveSubtitleTrack(video.id, trackId);
    enforceTextTrackModes();
    syncActiveCues(true);
    const updated = store.getCurrentVideo();
    renderer.renderSubtitleControls(updated, store.getState().settings, {
      onSelectTrack: handleSelectSubtitleTrack,
    });

    if (trackId) {
      const active = updated?.subtitles.find((t) => t.id === trackId);
      renderer.showOsd('Субтитри увімкнено');
      renderer.announce(`Субтитри увімкнено: ${active?.label || 'активна доріжка'}`);
    } else {
      renderer.showOsd('Субтитри вимкнено');
      renderer.announce('Субтитри вимкнено');
    }
  }

  function handleCcButton() {
    const video = store.getCurrentVideo();
    if (!video) return;

    if (!video.subtitles || video.subtitles.length === 0) {
      dom.fileSubtitleInput.click();
      return;
    }

    const result = store.toggleSubtitles(video.id);
    if (!result.toggled) return;
    enforceTextTrackModes();
    syncActiveCues(true);
    renderer.renderSubtitleControls(store.getCurrentVideo(), store.getState().settings, {
      onSelectTrack: handleSelectSubtitleTrack,
    });

    if (result.activeTrack) {
      renderer.showOsd('Субтитри увімкнено');
      renderer.announce(`Субтитри увімкнено: ${result.activeTrack.label}`);
    } else {
      renderer.showOsd('Субтитри вимкнено');
      renderer.announce('Субтитри вимкнено');
    }
  }

  // B-4 + M-8: захист від race conditions, ліміт розміру файлу та гарантоване revokeObjectURL
  async function importSubtitleFile(file) {
    const initialVideo = store.getCurrentVideo();
    if (!initialVideo) {
      renderer.showToast({
        message: 'Спочатку відкрийте відео, щоб додати до нього субтитри.',
        type: 'error',
      });
      return;
    }

    if (file.size > MAX_SUBTITLE_BYTES) {
      renderer.showToast({
        message: `Файл субтитрів «${file.name}» занадто великий (максимум 5 МБ).`,
        type: 'error',
      });
      return;
    }

    const targetVideoId = initialVideo.id;
    let blobUrl = '';

    try {
      const buffer = await file.arrayBuffer();
      const text = decodeSubtitleBytes(buffer);
      const { vttContent } = parseSubtitleFileContent(text, file.name);
      const blob = new Blob([vttContent], { type: 'text/vtt;charset=utf-8' });
      blobUrl = URL.createObjectURL(blob);
      const ext = getExtension(file.name);
      const cleanName = (ext ? file.name.slice(0, -ext.length) : file.name) || 'Зовнішні субтитри';

      const added = store.addSubtitleTrack(targetVideoId, {
        label: cleanName,
        srclang: 'uk',
        src: blobUrl,
        isObjectUrl: true,
      });

      if (!added) {
        URL.revokeObjectURL(blobUrl);
        return;
      }

      const currentVideo = store.getCurrentVideo();
      if (currentVideo && currentVideo.id === targetVideoId) {
        rebuildVideoTracks(currentVideo, loadGeneration);
        renderer.renderSubtitleControls(currentVideo, store.getState().settings, {
          onSelectTrack: handleSelectSubtitleTrack,
        });
        renderer.renderVideoMeta(currentVideo, {
          duration: getDuration(),
          videoWidth: videoEl.videoWidth,
          videoHeight: videoEl.videoHeight,
          isAudio: Boolean(currentVideo.isAudio || videoEl.videoWidth === 0),
        });
      }

      renderer.showToast({
        message: `Субтитри «${file.name}» додано`,
        type: 'success',
      });
      renderer.announce(`Файл субтитрів «${file.name}» додано та увімкнено`);
    } catch {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
      renderer.showToast({
        message: `Не вдалося прочитати файл субтитрів «${file.name}». Підтримуються 14 форматів (.vtt, .srt, .ass/.ssa, .sbv, .ttml/.dfxp, .lrc, .sub, .smi, .txt, .stl, .rt, .jss, .scc) та 7 кодувань.`,
        type: 'error',
      });
    }
  }

  async function importCueFile(file) {
    const currentVideo = store.getCurrentVideo();
    if (!currentVideo) {
      renderer.showToast({
        message: 'Спочатку відкрийте аудіо або відео, щоб додати розділи з CUE-файлу.',
        type: 'error',
      });
      return;
    }

    if (file.size > MAX_SUBTITLE_BYTES) {
      renderer.showToast({
        message: `Файл «${file.name}» занадто великий (максимум 5 МБ).`,
        type: 'error',
      });
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const text = decodeSubtitleBytes(buffer);
      const parsedChapters = parseCueSheet(text);

      if (parsedChapters.length === 0) {
        renderer.showToast({
          message: `У CUE-файлі «${file.name}» не знайдено жодного розділу INDEX 01.`,
          type: 'error',
        });
        return;
      }

      const applied = store.setVideoChapters(currentVideo.id, parsedChapters);
      const updatedVideo = store.getCurrentVideo();
      if (updatedVideo && updatedVideo.id === currentVideo.id) {
        const duration = getDuration();
        const storageKey = getStableVideoKey(updatedVideo);
        activeChapterIndex = getActiveChapterIndex(updatedVideo, videoEl.currentTime || 0);
        renderer.renderChapters(updatedVideo, activeChapterIndex, { onSeek: handleChapterSeek });
        renderer.renderActiveChapter(updatedVideo, activeChapterIndex);
        renderer.renderSeekMarkers(updatedVideo, store.getBookmarks(storageKey), duration);
        updateMediaSessionMetadata();
      }

      const msg = `Додано ${applied.length} розділів із CUE-файлу`;
      renderer.showToast({ message: msg, type: 'success' });
      renderer.announce(msg);
    } catch {
      renderer.showToast({
        message: `Не вдалося прочитати CUE-файл «${file.name}».`,
        type: 'error',
      });
    }
  }

  async function importPlaylistFile(file) {
    if (file.size > MAX_SUBTITLE_BYTES) {
      renderer.showToast({
        message: `Файл плейлиста «${file.name}» занадто великий (максимум 5 МБ).`,
        type: 'error',
      });
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const text = decodeSubtitleBytes(buffer);
      const ext = getExtension(file.name);
      let tracks = [];
      if (ext === '.xspf') {
        tracks = parseXspfPlaylist(text);
      } else if (ext === '.pls') {
        tracks = parsePlsPlaylist(text);
      } else if (ext === '.asx' || ext === '.wpl') {
        tracks = parseAsxWplPlaylist(text);
      } else if (ext === '.b4s') {
        tracks = parseB4sPlaylist(text);
      } else if (ext === '.smil') {
        tracks = parseSmilPlaylist(text);
      } else {
        tracks = parseM3uPlaylist(text);
      }

      if (tracks.length === 0) {
        renderer.showToast({
          message: `У плейлисті «${file.name}» не знайдено коректних медіапосилань.`,
          type: 'error',
        });
        return;
      }

      saveCurrentPlaybackProgress(true);
      hasUserInteracted = true;
      const added = store.addImportedPlaylist(tracks);
      if (added.length === 0) {
        renderer.showToast({
          message: `У плейлисті «${file.name}» не знайдено безпечних посилань для відтворення.`,
          type: 'error',
        });
        return;
      }

      refreshPlaylistUI();
      loadCurrentVideo({ autoplay: true });
      const msg = `Імпортовано ${added.length} елементів із плейлиста`;
      renderer.showToast({ message: msg, type: 'success' });
      renderer.announce(msg);
    } catch {
      renderer.showToast({
        message: `Не вдалося прочитати плейлист «${file.name}». Підтримуються 7 форматів: M3U, XSPF, PLS, ASX, WPL, B4S та SMIL.`,
        type: 'error',
      });
    }
  }

  // === Локальні медіафайли, зовнішній міст та URL ===
  function importVideoFiles(files) {
    const entries = files.map((file) => {
      const src = URL.createObjectURL(file);
      const title = stripMediaExtension(file.name).trim() || file.name;
      const isAudio = isAudioExtension(file.name) || file.type.startsWith('audio/');
      return {
        title,
        src,
        isObjectUrl: true,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type,
        isAudio,
      };
    });

    if (entries.length === 0) return;
    saveCurrentPlaybackProgress(true);
    hasUserInteracted = true;
    store.addLocalVideos(entries);
    refreshPlaylistUI();
    loadCurrentVideo({ autoplay: true });
    renderer.announce(`Додано медіа: ${entries[0].title}`);
  }

  /**
   * Визначає безпечний URL для автоматичного транскодування (напр. `/__external/<id>` → `/__transcode/<id>`).
   * @param {string} srcUrl
   * @param {string} [explicitTranscodeUrl]
   * @returns {string}
   */
  function deriveTranscodeUrl(srcUrl, explicitTranscodeUrl = '') {
    if (typeof explicitTranscodeUrl === 'string' && explicitTranscodeUrl.trim()) {
      const trimmed = explicitTranscodeUrl.trim();
      if (trimmed.startsWith('/')) {
        try {
          return new URL(trimmed, window.location.origin).href;
        } catch {
          return '';
        }
      }
      const check = validateVideoUrl(trimmed);
      return check.valid && check.url ? check.url : '';
    }

    if (typeof srcUrl !== 'string' || !srcUrl) return '';
    try {
      const parsed = new URL(srcUrl, window.location.origin);
      if (parsed.origin === window.location.origin && parsed.pathname.startsWith('/__external/')) {
        parsed.pathname = parsed.pathname.replace(/^\/__external\//, '/__transcode/');
        return parsed.href;
      }
    } catch {
      /* Ігноруємо некоректний URL */
    }
    return '';
  }

  /**
   * Уніфікований міст для відкриття зовнішніх відеофайлів із нативних обгорток (iOS, Android, Electron, Go).
   * @param {string} rawUrl
   * @param {string} [rawTitle]
   * @param {{ fileName?: string, fileSize?: number, autoplay?: boolean, transcodeUrl?: string }} [opts]
   */
  function openExternalMedia(rawUrl, rawTitle = '', opts = {}) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
    const trimmed = rawUrl.trim();

    let resolvedUrl = '';
    if (trimmed.startsWith('/')) {
      try {
        resolvedUrl = new URL(trimmed, window.location.origin).href;
      } catch {
        return false;
      }
    } else {
      const validation = validateVideoUrl(trimmed);
      if (!validation.valid || !validation.url) return false;
      resolvedUrl = validation.url;
    }

    const cleanTitle =
      String(rawTitle || '').trim() ||
      deriveTitleFromUrl(resolvedUrl);
    const transcodeUrl = deriveTranscodeUrl(resolvedUrl, opts?.transcodeUrl);

    saveCurrentPlaybackProgress(true);
    hasUserInteracted = true;
    store.addLocalVideos([
      {
        title: cleanTitle,
        src: resolvedUrl,
        transcodeUrl: transcodeUrl || undefined,
        isObjectUrl: false,
        fileName: opts?.fileName || cleanTitle,
        fileSize: Number.isFinite(Number(opts?.fileSize)) ? Number(opts.fileSize) : undefined,
      },
    ]);
    refreshPlaylistUI();
    loadCurrentVideo({ autoplay: opts?.autoplay !== false });
    renderer.announce(`Відкрито медіа: ${cleanTitle}`);
    return true;
  }

  async function handleDroppedOrSelectedFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const cueFiles = [];
    const playlistFiles = [];
    const videoFiles = [];
    const subtitleFiles = [];
    const unsupported = [];

    for (const file of files) {
      if (isCueExtension(file.name)) {
        cueFiles.push(file);
      } else if (isPlaylistImportExtension(file.name)) {
        playlistFiles.push(file);
      } else if (isSubtitleExtension(file.name) || file.type === 'text/vtt') {
        subtitleFiles.push(file);
      } else if (
        isMediaExtension(file.name) ||
        file.type.startsWith('video/') ||
        file.type.startsWith('audio/')
      ) {
        videoFiles.push(file);
      } else {
        unsupported.push(file);
      }
    }

    for (const plFile of playlistFiles) {
      await importPlaylistFile(plFile);
    }

    if (videoFiles.length > 0) {
      importVideoFiles(videoFiles);
    }

    for (const cueFile of cueFiles) {
      await importCueFile(cueFile);
    }

    for (const subFile of subtitleFiles) {
      await importSubtitleFile(subFile);
    }

    for (const badFile of unsupported) {
      renderer.showToast({
        message: `Файл «${badFile.name}» не розпізнано. Перетягніть відео, аудіо, плейлист (.m3u, .xspf, .pls, .asx, .wpl), розділи (.cue) або субтитри (14 форматів).`,
        type: 'error',
      });
    }
  }

  // === Закладки (із підтримкою стабільного ключа файлу) ===
  function addBookmarkAtCurrent(note = '', { fromQuickButton = false } = {}) {
    const video = store.getCurrentVideo();
    if (!video) return;

    const key = getStableVideoKey(video);
    const time = Math.floor(videoEl.currentTime || 0);
    const result = store.addBookmark(key, time, note);
    const formatted = formatTime(result.bookmark.time);

    if (result.status === 'duplicate') {
      highlightedBookmarkId = result.bookmark.id;
      if (highlightBookmarkTimer) clearTimeout(highlightBookmarkTimer);
      highlightBookmarkTimer = window.setTimeout(() => {
        highlightedBookmarkId = null;
        refreshBookmarksUI();
      }, 2200);

      refreshBookmarksUI();
      renderer.showToast({
        message: `Закладка на ${formatted} уже існує`,
        type: 'status',
      });
      renderer.announce(`Закладка на ${formatted} уже існує`);
      if (fromQuickButton) {
        activateTab('tab-bookmarks', false);
      }
      return;
    }

    refreshBookmarksUI();
    renderer.renderSeekMarkers(video, store.getBookmarks(key), getDuration());
    renderer.showToast({
      message: `Закладку на ${formatted} збережено`,
      type: 'success',
    });
    renderer.announce(`Закладку на ${formatted} збережено`);
  }

  function handleBookmarkSeek(time) {
    seekTo(time, {
      announceText: `Перехід до закладки ${formatTime(time)}`,
    });
  }

  function handleDeleteBookmark(bookmarkId) {
    const video = store.getCurrentVideo();
    if (!video) return;
    const key = getStableVideoKey(video);
    const removed = store.removeBookmark(key, bookmarkId);
    if (!removed) return;

    const videoId = video.id;
    const timeStr = formatTime(removed.time);
    refreshBookmarksUI();
    renderer.renderSeekMarkers(video, store.getBookmarks(key), getDuration());
    renderer.announce(`Закладку на ${timeStr} видалено`);

    renderer.showToast({
      message: `Закладку на ${timeStr} видалено`,
      type: 'status',
      undoLabel: 'Скасувати',
      onUndo: () => {
        store.restoreBookmark(key, removed);
        refreshBookmarksUI();
        const cur = store.getCurrentVideo();
        if (cur && cur.id === videoId) {
          renderer.renderSeekMarkers(cur, store.getBookmarks(key), getDuration());
        }
        renderer.announce(`Закладку на ${timeStr} відновлено`);
      },
    });
  }

  function handleChapterSeek(time, title) {
    seekTo(time, {
      announceText: `Розділ «${title}», ${formatTime(time)}`,
    });
  }

  // === Плейлист ===
  function handleSelectVideo(id) {
    hasUserInteracted = true;
    if (store.getCurrentVideo()?.id === id) {
      togglePlay();
      return;
    }
    saveCurrentPlaybackProgress(true);
    if (store.selectVideo(id)) {
      refreshPlaylistUI();
      loadCurrentVideo({ autoplay: true });
    }
  }

  function handleDeleteVideo(id) {
    const snapshot = store.removeVideo(id);
    if (!snapshot) return;

    // B-6: скасовуємо автоперехід, якщо видалено поточне або заплановане наступне відео
    if (autonextTargetId && (snapshot.wasCurrent || autonextTargetId === id)) {
      cancelAutonext();
      renderer.renderPlayState({ paused: true, ended: videoEl.ended });
    }

    refreshPlaylistUI();
    if (snapshot.wasCurrent) {
      loadCurrentVideo({ autoplay: false });
    }

    const title = snapshot.removed.title;
    renderer.announce(`Відео «${title}» видалено з плейлиста`);

    renderer.showToast({
      message: `Відео «${title}» видалено з плейлиста`,
      type: 'status',
      undoLabel: 'Скасувати',
      onUndo: () => {
        store.restoreVideo(snapshot);
        refreshPlaylistUI();
        if (snapshot.wasCurrent) {
          loadCurrentVideo({ autoplay: false });
        }
        renderer.announce(`Відео «${title}» відновлено у плейлисті`);
      },
      onDismiss: () => {
        store.finalizeRemovedVideo(snapshot.removed);
      },
    });
  }

  function refreshPlaylistUI() {
    renderer.renderPlaylist(store.getState(), {
      onSelect: handleSelectVideo,
      onDelete: handleDeleteVideo,
    });
  }

  function handleEditBookmark(bookmark) {
    const video = store.getCurrentVideo();
    if (!video || !bookmark) return;
    const edited = window.prompt(
      `Редагувати нотатку для позначки ${formatTime(bookmark.time)}:`,
      bookmark.note || '',
    );
    if (edited === null) return;
    const key = getStableVideoKey(video);
    const updated = store.updateBookmarkNote(key, bookmark.id, edited);
    if (!updated) return;
    refreshBookmarksUI();
    renderer.showToast({ message: 'Нотатку закладки оновлено', type: 'success' });
    renderer.announce('Нотатку закладки оновлено');
  }

  function exportBookmarksTxt() {
    const video = store.getCurrentVideo();
    if (!video) return;
    const list = store.getBookmarks(getStableVideoKey(video));
    if (list.length === 0) {
      renderer.showToast({ message: 'Немає закладок для експорту.', type: 'status' });
      return;
    }

    const lines = [
      `Видиво — Закладки: ${video.title}`,
      '',
      ...list.map((bm) => `${formatTime(bm.time)} — ${bm.note || `Позначка на ${formatTime(bm.time)}`}`),
      '',
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = (video.title || 'vydyvo')
      .toLowerCase()
      .replace(/[^a-zа-яіїєґ0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'zakladky';
    link.href = blobUrl;
    link.download = `vydyvo-${safeName}-zakladky.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    renderer.showToast({ message: 'Закладки експортовано у .txt', type: 'success' });
    renderer.announce('Закладки збережено у текстовий файл');
  }

  function refreshBookmarksUI() {
    const video = store.getCurrentVideo();
    const list = video ? store.getBookmarks(getStableVideoKey(video)) : [];
    renderer.renderBookmarks(list, {
      highlightId: highlightedBookmarkId,
      onSeek: handleBookmarkSeek,
      onEdit: handleEditBookmark,
      onDelete: handleDeleteBookmark,
    });
  }

  // === A–B цикл (B-7 + rAF) ===
  function handleSetPointA() {
    const duration = getDuration();
    if (!store.getCurrentVideo() || duration <= 0) return;
    const t = clamp(videoEl.currentTime || 0, 0, duration);
    const ab = store.setPointA(t, duration);
    applySettingsToVideoElement();
    if (hasCompleteABLoop()) startABMonitor();
    else stopABMonitor();
    renderer.renderABLoop(ab, duration);
    renderer.showOsd(`Точка A: ${formatTime(ab.a)}`);
    renderer.announce(`Встановлено точку A на ${formatTime(ab.a)}`);
  }

  function handleSetPointB() {
    const duration = getDuration();
    if (!store.getCurrentVideo() || duration <= 0) return;
    const t = clamp(videoEl.currentTime || 0, 0, duration);
    const ab = store.setPointB(t, duration);
    applySettingsToVideoElement();
    startABMonitor();
    renderer.renderABLoop(ab, duration);
    const aText = formatTime(ab.a ?? 0);
    const bText = formatTime(ab.b ?? 0);
    renderer.showOsd(`A–B: ${aText} – ${bText}`);
    renderer.announce(`Увімкнено повтор фрагмента з ${aText} до ${bText}`);
  }

  function handleResetAB() {
    if (!store.resetAB()) return;
    stopABMonitor();
    applySettingsToVideoElement();
    renderer.renderABLoop(store.getState().abLoop, getDuration());
    renderer.showOsd('Повтор A–B скинуто');
    renderer.announce('Повтор фрагмента A–B скинуто');
  }

  // === Знімок кадру PNG ===
  function captureSnapshot() {
    if (videoEl.readyState < 2 || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
      renderer.showToast({
        message: 'Зачекайте завантаження відео, щоб зберегти знімок кадру.',
        type: 'error',
      });
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = videoEl.videoWidth;
    canvas.height = videoEl.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    try {
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) {
          renderer.showToast({
            message:
              'Не вдалося зберегти знімок кадру: зовнішній сервер забороняє експорт зображення з цього відео.',
            type: 'error',
          });
          return;
        }
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const stamp = formatTime(videoEl.currentTime).replace(/:/g, '-');
        link.href = blobUrl;
        link.download = `vydyvo-kadr-${stamp}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);

        renderer.showOsd('Знімок кадру збережено');
        renderer.announce('Знімок поточного кадру збережено у форматі PNG');
      }, 'image/png');
    } catch {
      renderer.showToast({
        message:
          'Не вдалося зберегти знімок кадру: зовнішній сервер забороняє експорт зображення з цього відео.',
        type: 'error',
      });
    }
  }

  // === Режими: Fullscreen (включно з iOS WebKit), Theater, PiP (стандартний + iOS WebKit) ===
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === dom.playerStage) {
        await document.exitFullscreen();
      } else if (inWebkitFullscreen && typeof videoEl.webkitExitFullscreen === 'function') {
        videoEl.webkitExitFullscreen();
      } else if (
        document.fullscreenEnabled !== false &&
        typeof dom.playerStage.requestFullscreen === 'function'
      ) {
        await dom.playerStage.requestFullscreen();
      } else if (typeof videoEl.webkitEnterFullscreen === 'function') {
        // iPhone Safari: системний повноекранний режим із нативними українськими субтитрами
        videoEl.webkitEnterFullscreen();
      } else {
        throw new Error('Fullscreen API unavailable');
      }
    } catch {
      if (typeof videoEl.webkitEnterFullscreen === 'function') {
        try {
          videoEl.webkitEnterFullscreen();
          return;
        } catch {
          // Фолбек до сповіщення про помилку нижче
        }
      }
      renderer.showToast({
        message: 'Не вдалося перейти в повноекранний режим.',
        type: 'error',
      });
    }
  }

  function toggleTheater() {
    theaterMode = !theaterMode;
    renderer.renderTheaterState(theaterMode);
    renderer.announce(theaterMode ? 'Увімкнено режим театру' : 'Вимкнено режим театру');
  }

  async function togglePiP() {
    if (!supportsPiP) {
      renderer.showToast({
        message:
          'Режим «Картинка в картинці» недоступний у цьому браузері або заблокований налаштуваннями.',
        type: 'error',
      });
      return;
    }

    try {
      if (supportsStandardPiP) {
        if (document.pictureInPictureElement === videoEl) {
          await document.exitPictureInPicture();
        } else {
          await videoEl.requestPictureInPicture();
        }
      } else if (supportsWebkitPiP) {
        const nextMode =
          videoEl.webkitPresentationMode === 'picture-in-picture'
            ? 'inline'
            : 'picture-in-picture';
        videoEl.webkitSetPresentationMode(nextMode);
      }
    } catch {
      renderer.showToast({
        message:
          'Режим «Картинка в картинці» недоступний у цьому браузері або заблокований налаштуваннями.',
        type: 'error',
      });
    }
  }

  // === WAI-ARIA Tabs ===
  const tabButtons = Array.from(document.querySelectorAll('.tabs-bar [role="tab"]'));

  function activateTab(tabId, focusTab = true) {
    tabButtons.forEach((btn) => {
      const selected = btn.id === tabId;
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      btn.setAttribute('tabindex', selected ? '0' : '-1');
      const panelId = btn.getAttribute('aria-controls');
      const panel = panelId ? document.getElementById(panelId) : null;
      if (panel) panel.hidden = !selected;
      if (selected && focusTab) btn.focus();
    });
  }

  function setupTabs() {
    tabButtons.forEach((btn, idx) => {
      btn.addEventListener('click', () => activateTab(btn.id, false), { signal: globalSignal });
      btn.addEventListener(
        'keydown',
        (event) => {
          let nextIdx = -1;
          if (event.key === 'ArrowRight') {
            nextIdx = (idx + 1) % tabButtons.length;
          } else if (event.key === 'ArrowLeft') {
            nextIdx = (idx - 1 + tabButtons.length) % tabButtons.length;
          } else if (event.key === 'Home') {
            nextIdx = 0;
          } else if (event.key === 'End') {
            nextIdx = tabButtons.length - 1;
          } else {
            return;
          }

          event.preventDefault();
          event.stopPropagation();
          activateTab(tabButtons[nextIdx].id, true);
        },
        { signal: globalSignal },
      );
    });

    // Вкладки всередині #settings-popover (Відтворення | Субтитри | Зображення)
    const settingsTabButtons = Array.from(
      document.querySelectorAll('.settings-tabs [role="tab"]'),
    );
    const activateSettingsTab = (tabId, focusTab = true) => {
      settingsTabButtons.forEach((btn) => {
        const selected = btn.id === tabId;
        btn.setAttribute('aria-selected', selected ? 'true' : 'false');
        btn.setAttribute('tabindex', selected ? '0' : '-1');
        const panelId = btn.getAttribute('aria-controls');
        const panel = panelId ? document.getElementById(panelId) : null;
        if (panel) panel.hidden = !selected;
        if (selected && focusTab) btn.focus();
      });
    };

    settingsTabButtons.forEach((btn, idx) => {
      btn.addEventListener('click', () => activateSettingsTab(btn.id, false), {
        signal: globalSignal,
      });
      btn.addEventListener(
        'keydown',
        (event) => {
          let nextIdx = -1;
          if (event.key === 'ArrowRight') nextIdx = (idx + 1) % settingsTabButtons.length;
          else if (event.key === 'ArrowLeft')
            nextIdx = (idx - 1 + settingsTabButtons.length) % settingsTabButtons.length;
          else if (event.key === 'Home') nextIdx = 0;
          else if (event.key === 'End') nextIdx = settingsTabButtons.length - 1;
          else return;

          event.preventDefault();
          event.stopPropagation();
          activateSettingsTab(settingsTabButtons[nextIdx].id, true);
        },
        { signal: globalSignal },
      );
    });
  }

  // === Фолбек closedby="any" для Safari ===
  function setupDialogBackdropFallback(dialog) {
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pointerDownOutside = false;

    const isOutside = (event) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    dialog.addEventListener(
      'pointerdown',
      (event) => {
        pointerDownOutside = event.target === dialog && isOutside(event);
      },
      { signal: globalSignal },
    );

    dialog.addEventListener(
      'pointerup',
      (event) => {
        if (pointerDownOutside && event.target === dialog && isOutside(event)) {
          dialog.close();
        }
        pointerDownOutside = false;
      },
      { signal: globalSignal },
    );
  }

  // === Шкала прогресу (Pointer scrubbing + hover tooltip + blur M-4) ===
  function getTimeAtClientX(clientX) {
    const duration = getDuration();
    if (duration <= 0) return { time: 0, xPx: 0, wrapWidth: 0 };
    const visualRect = dom.seekbarWrap.querySelector('.seekbar-visual').getBoundingClientRect();
    const wrapRect = dom.seekbarWrap.getBoundingClientRect();
    const ratio = clamp((clientX - visualRect.left) / Math.max(visualRect.width, 1), 0, 1);
    const xPx = clamp(clientX - wrapRect.left, 0, wrapRect.width);
    return {
      time: ratio * duration,
      xPx,
      wrapWidth: wrapRect.width,
    };
  }

  function updateSeekTooltip(time, xPx, wrapWidth) {
    const video = store.getCurrentVideo();
    const chIdx = getActiveChapterIndex(video, time);
    const chapterTitle = chIdx >= 0 ? video.chapters[chIdx].title : '';
    renderer.renderTooltip({ visible: true, xPx, wrapWidth, time, chapterTitle });
  }

  function hideSeekTooltip() {
    renderer.renderTooltip({ visible: false, xPx: 0, wrapWidth: 0, time: 0, chapterTitle: '' });
  }

  function setupSeekbar() {
    dom.seekbarInput.addEventListener(
      'pointerdown',
      (event) => {
        if (dom.seekbarInput.disabled) return;
        isScrubbing = true;
        dom.seekbarWrap.dataset.scrubbing = 'true';
        dom.playerStage.dataset.scrubbing = 'true';
        cancelAutonext();
        showControls(true);

        const { time, xPx, wrapWidth } = getTimeAtClientX(event.clientX);
        updateSeekTooltip(time, xPx, wrapWidth);
      },
      { signal: globalSignal },
    );

    dom.seekbarInput.addEventListener(
      'input',
      () => {
        const duration = getDuration();
        if (duration <= 0) return;
        const targetTime = clamp(Number(dom.seekbarInput.value), 0, duration);
        renderer.renderScrubPreview({ time: targetTime, duration });
        videoEl.currentTime = targetTime;
        updateActiveChapter(targetTime);
        syncActiveCues(false);

        const wrapRect = dom.seekbarWrap.getBoundingClientRect();
        const visualRect = dom.seekbarWrap.querySelector('.seekbar-visual').getBoundingClientRect();
        const ratio = targetTime / duration;
        const xPx = visualRect.left - wrapRect.left + ratio * visualRect.width;
        updateSeekTooltip(targetTime, xPx, wrapRect.width);
      },
      { signal: globalSignal },
    );

    // Клавіатурне керування шкалою прогресу з чітким кроком ±5 с при step="any"
    dom.seekbarInput.addEventListener(
      'keydown',
      (event) => {
        if (dom.seekbarInput.disabled) return;
        const duration = getDuration();
        if (duration <= 0) return;

        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          event.stopPropagation();
          seekBy(-5);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          event.stopPropagation();
          seekBy(5);
        } else if (event.key === 'Home') {
          event.preventDefault();
          event.stopPropagation();
          seekTo(0, { showOsdText: '00:00', announceText: 'Початок відео' });
        } else if (event.key === 'End') {
          event.preventDefault();
          event.stopPropagation();
          seekTo(duration, { showOsdText: formatTime(duration), announceText: 'Кінець відео' });
        }
      },
      { signal: globalSignal },
    );

    // M-4: приховуємо тултіп при втраті фокусу клавіатури
    dom.seekbarInput.addEventListener(
      'blur',
      () => {
        if (!isScrubbing && !dom.seekbarWrap.matches(':hover')) {
          hideSeekTooltip();
        }
      },
      { signal: globalSignal },
    );

    const endScrubbing = () => {
      if (!isScrubbing) return;
      isScrubbing = false;
      dom.seekbarWrap.dataset.scrubbing = 'false';
      dom.playerStage.dataset.scrubbing = 'false';
      // Знімаємо фокус після перетягування мишею/дотиком, щоб працювали Space, ↑/↓ та auto-hide
      dom.seekbarInput.blur();
      if (!dom.seekbarWrap.matches(':hover')) {
        hideSeekTooltip();
      }
      scheduleHideControls();
    };

    window.addEventListener('pointerup', endScrubbing, { signal: globalSignal });
    window.addEventListener('pointercancel', endScrubbing, { signal: globalSignal });

    dom.seekbarWrap.addEventListener(
      'pointermove',
      (event) => {
        if (dom.seekbarInput.disabled) return;
        const { time, xPx, wrapWidth } = getTimeAtClientX(event.clientX);
        updateSeekTooltip(time, xPx, wrapWidth);
      },
      { signal: globalSignal },
    );

    dom.seekbarWrap.addEventListener(
      'pointerleave',
      () => {
        if (!isScrubbing) {
          hideSeekTooltip();
        }
      },
      { signal: globalSignal },
    );
  }

  // === Події HTMLVideoElement (B-7, B-8, M-4, M-11) ===
  function setupVideoEvents() {
    videoEl.addEventListener(
      'loadedmetadata',
      () => {
        if (Number(videoEl.dataset.loadGen) !== loadGeneration) return;
        const current = store.getCurrentVideo();
        if (!current) return;

        const duration = getDuration();
        const storageKey = getStableVideoKey(current);
        isLoading = false;
        clearWaitingTimer();

        if (Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
          store.updateVideoDuration(current.id, videoEl.duration);
          refreshPlaylistUI();
        }

        // Автозбереження позиції (Resume Playback): відновлюємо, якщо > 3 с і < duration - 4 с
        if (!hasRestoredProgressForLoad && duration > 8) {
          hasRestoredProgressForLoad = true;
          const saved = store.getSavedProgress(storageKey);
          if (saved && saved.time > 3 && saved.time < duration - 4) {
            videoEl.currentTime = saved.time;
            if (hasUserInteracted || lastLoadAutoplay) {
              renderer.showOsd(`Продовжено з ${formatTime(saved.time)}`);
            }
          }
        }

        applySettingsToVideoElement();
        enforceTextTrackModes();
        syncActiveCues(true);

        const bookmarks = store.getBookmarks(storageKey);
        const isAudioTrack = Boolean(current.isAudio || videoEl.videoWidth === 0);
        renderer.renderAudioMode(isAudioTrack, current.title, current.formatBadge || '');
        renderer.renderLoading(false);
        renderer.renderVideoMeta(current, {
          duration,
          videoWidth: videoEl.videoWidth,
          videoHeight: videoEl.videoHeight,
          isAudio: isAudioTrack,
        });
        renderer.renderTimeAndSeek({
          currentTime: videoEl.currentTime,
          duration,
          isLoading: false,
          isScrubbing,
        });
        renderer.renderBuffered(videoEl.buffered, duration);
        renderer.renderSeekMarkers(current, bookmarks, duration);
        renderer.renderABLoop(store.getState().abLoop, duration);
        updateActiveChapter(videoEl.currentTime || 0);
        updateMediaSessionMetadata();
        updateMediaSessionPositionState();
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'loadeddata',
      () => {
        if (Number(videoEl.dataset.loadGen) !== loadGeneration) return;
        isLoading = false;
        clearWaitingTimer();
        renderer.renderLoading(false);
        enforceTextTrackModes();
        syncActiveCues(true);
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'canplay',
      () => {
        if (Number(videoEl.dataset.loadGen) !== loadGeneration) return;
        clearWaitingTimer();
        renderer.renderLoading(false);
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'waiting',
      () => {
        const expectedGen = loadGeneration;
        clearWaitingTimer();
        waitingTimer = window.setTimeout(() => {
          if (isActiveGeneration(expectedGen)) {
            renderer.renderLoading(true);
          }
          waitingTimer = null;
        }, 200);
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'playing',
      () => {
        hasUserInteracted = true;
        isLoading = false;
        clearWaitingTimer();
        cancelAutonext();
        renderer.renderLoading(false);
        renderer.renderPlayState({ paused: false, ended: false });
        updateMediaSessionPlaybackState('playing');
        updateMediaSessionPositionState();
        acquireWakeLock();
        startABMonitor();
        scheduleHideControls();
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'play',
      () => {
        hasUserInteracted = true;
        cancelAutonext();
        renderer.renderPlayState({ paused: false, ended: false });
        updateMediaSessionPlaybackState('playing');
        updateMediaSessionPositionState();
        acquireWakeLock();
        startABMonitor();
        scheduleHideControls();
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'pause',
      () => {
        stopABMonitor();
        releaseWakeLock();
        saveCurrentPlaybackProgress(true);
        renderer.renderPlayState({ paused: true, ended: videoEl.ended });
        updateMediaSessionPlaybackState('paused');
        updateMediaSessionPositionState();
        showControls(true);
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'timeupdate',
      () => {
        const duration = getDuration();
        const current = videoEl.currentTime || 0;

        // B-7: A–B цикл спрацьовує лише під час відтворення і не перебиває скрабінг
        const { a, b } = store.getState().abLoop;
        if (!isScrubbing && !videoEl.paused && a !== null && b !== null && b > a) {
          if (current >= b) {
            videoEl.currentTime = a;
            return;
          }
        }

        if (!videoEl.paused && !isScrubbing) {
          saveCurrentPlaybackProgress(false);
        }

        renderer.renderTimeAndSeek({
          currentTime: current,
          duration,
          isLoading,
          isScrubbing,
        });
        updateActiveChapter(current);
        syncActiveCues(false);
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'seeked',
      () => {
        syncActiveCues(true);
        updateActiveChapter(videoEl.currentTime || 0);
        updateMediaSessionPositionState();
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'progress',
      () => {
        renderer.renderBuffered(videoEl.buffered, getDuration());
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'ended',
      () => {
        stopABMonitor();
        releaseWakeLock();
        const current = store.getCurrentVideo();
        if (current) {
          store.clearProgress(getStableVideoKey(current));
        }

        if (sleepMode === 'end') {
          clearSleepTimer({ silent: true });
          renderer.renderPlayState({ paused: true, ended: true });
          updateMediaSessionPlaybackState('paused');
          showControls(true);
          renderer.showToast({
            message: 'Таймер сну: відтворення зупинено після завершення відео.',
            type: 'status',
          });
          renderer.announce('Таймер сну зупинив відтворення після завершення відео');
          return;
        }

        const { abLoop, settings } = store.getState();
        if (abLoop.a !== null && abLoop.b !== null && abLoop.b > abLoop.a) {
          videoEl.currentTime = abLoop.a;
          safePlay();
          return;
        }

        renderer.renderPlayState({ paused: true, ended: true });
        updateMediaSessionPlaybackState('paused');
        showControls(true);

        if (!settings.loop && settings.autonext && store.getNextVideo()) {
          startAutonext();
        }
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'error',
      () => {
        // B-8: не показуємо помилку на порожньому плейлисті або застарілій генерації
        const current = store.getCurrentVideo();
        if (!current || !videoEl.getAttribute('src') || Number(videoEl.dataset.loadGen) !== loadGeneration) {
          return;
        }

        if (current.fallbackSrc && !retriedWithFallbackSrc) {
          retriedWithFallbackSrc = true;
          videoEl.src = current.fallbackSrc;
          videoEl.load();
          if (lastLoadAutoplay) {
            safePlay(loadGeneration);
          }
          return;
        }

        if (current.sourceType === 'url' && !retriedWithoutCors && videoEl.crossOrigin) {
          retriedWithoutCors = true;
          videoEl.removeAttribute('crossorigin');
          videoEl.src = current.src;
          videoEl.load();
          if (lastLoadAutoplay) {
            safePlay(loadGeneration);
          }
          return;
        }

        const transcodeCandidate = deriveTranscodeUrl(current.src, current.transcodeUrl);
        if (transcodeCandidate && !retriedWithTranscode) {
          retriedWithTranscode = true;
          renderer.showToast({
            message: 'Автоматичне транскодування формату…',
            type: 'status',
          });
          renderer.announce('Запущено автоматичне транскодування формату');
          videoEl.src = transcodeCandidate;
          videoEl.load();
          if (lastLoadAutoplay) {
            safePlay(loadGeneration);
          }
          return;
        }

        isLoading = false;
        clearWaitingTimer();
        renderer.renderLoading(false);

        const code = videoEl.error?.code;
        const detectedFormat = detectMediaFormat(current);
        const needsDesktopTranscoder = isTranscodeRecommended(current.fileName || current.src || '');
        let message =
          'Не вдалося завантажити медіа. Перевірте посилання, з’єднання з інтернетом або дозволи сервера.';
        if (code === 3 || code === 4 || needsDesktopTranscoder) {
          if (detectedFormat && (needsDesktopTranscoder || code === 4 || code === 3)) {
            message = `Браузер не підтримує формат ${detectedFormat}. Відкрийте цей файл у десктопній версії «Видиво» з автоматичним FFmpeg-транскодуванням або конвертуйте у MP4/WebM.`;
          } else if (code === 3 || (code === 4 && current.sourceType === 'local')) {
            message =
              'Ваш браузер не підтримує формат або кодек цього медіафайлу. Спробуйте десктопну версію «Видиво» з FFmpeg або формат MP4 (H.264) / WebM.';
          }
        }
        renderer.renderError(message);
        renderer.announce(`Помилка відтворення: ${message}`);
      },
      { signal: globalSignal },
    );

    // Контракт TextTrack (C-2)
    if (videoEl.textTracks && typeof videoEl.textTracks.addEventListener === 'function') {
      videoEl.textTracks.addEventListener(
        'change',
        () => {
          enforceTextTrackModes();
        },
        { signal: globalSignal },
      );
    }

    // Події Picture-in-Picture (стандартні + iOS/iPadOS WebKit)
    videoEl.addEventListener(
      'enterpictureinpicture',
      () => {
        inPiP = true;
        enforceTextTrackModes();
        syncActiveCues(true);
        renderer.renderPiPState({ supported: supportsPiP, active: true });
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'leavepictureinpicture',
      () => {
        inPiP = false;
        enforceTextTrackModes();
        syncActiveCues(true);
        renderer.renderPiPState({ supported: supportsPiP, active: false });
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'webkitpresentationmodechanged',
      () => {
        inPiP = videoEl.webkitPresentationMode === 'picture-in-picture';
        enforceTextTrackModes();
        syncActiveCues(true);
        renderer.renderPiPState({ supported: supportsPiP, active: inPiP });
      },
      { signal: globalSignal },
    );

    // Події системного Fullscreen на iPhone Safari (перемикання українських субтитрів у showing/hidden)
    videoEl.addEventListener(
      'webkitbeginfullscreen',
      () => {
        inWebkitFullscreen = true;
        enforceTextTrackModes();
        syncActiveCues(true);
        renderer.renderFullscreenState(true);
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'webkitendfullscreen',
      () => {
        inWebkitFullscreen = false;
        enforceTextTrackModes();
        syncActiveCues(true);
        renderer.renderFullscreenState(false);
        showControls();
      },
      { signal: globalSignal },
    );

    // Жести для touch / Apple Pencil (pen) + миша (CP-03, M-11)
    videoEl.addEventListener(
      'pointerdown',
      (event) => {
        lastPointerType = event.pointerType || 'mouse';
        lastPointerClientX = event.clientX;
        suppressTouchPlayClick =
          isTouchOrPen(lastPointerType) && dom.playerStage.dataset.controlsHidden === 'true';
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'pointercancel',
      () => {
        suppressTouchPlayClick = false;
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'click',
      (event) => {
        // Сенсорні пристрої та Apple Pencil: подвійний тап ліворуч/праворуч (±10 с), центр (Fullscreen), одинарний (HUD)
        if (isTouchOrPen(lastPointerType)) {
          const rect = videoEl.getBoundingClientRect();
          const clientX = event.clientX || lastPointerClientX;
          const relX = rect.width > 0 ? clamp((clientX - rect.left) / rect.width, 0, 1) : 0.5;
          const zone = relX < 0.35 ? 'left' : relX > 0.65 ? 'right' : 'center';
          const now = Date.now();
          const isDoubleTap = now - lastTouchTapTime <= 300 && zone === lastTouchTapZone;

          if (isDoubleTap) {
            lastTouchTapTime = now;
            if (touchTapTimer) {
              clearTimeout(touchTapTimer);
              touchTapTimer = null;
            }
            suppressTouchPlayClick = false;

            if (zone === 'left') {
              touchSeekAccum = touchSeekAccum <= 0 ? touchSeekAccum - 10 : -10;
              const next = clamp((videoEl.currentTime || 0) - 10, 0, getDuration());
              const label = `−${Math.abs(touchSeekAccum)} с`;
              renderer.showTapRipple('left', label);
              seekTo(next, {
                showOsdText: label,
                osdPosition: 'left',
                announceText: `Перемотано на -10 секунд, поточний час ${formatTime(next)}`,
              });
            } else if (zone === 'right') {
              touchSeekAccum = touchSeekAccum >= 0 ? touchSeekAccum + 10 : 10;
              const next = clamp((videoEl.currentTime || 0) + 10, 0, getDuration());
              const label = `+${touchSeekAccum} с`;
              renderer.showTapRipple('right', label);
              seekTo(next, {
                showOsdText: label,
                osdPosition: 'right',
                announceText: `Перемотано на +10 секунд, поточний час ${formatTime(next)}`,
              });
            } else {
              touchSeekAccum = 0;
              toggleFullscreen();
            }
            return;
          }

          // Перший тап
          lastTouchTapTime = now;
          lastTouchTapZone = zone;
          touchSeekAccum = 0;

          if (suppressTouchPlayClick) {
            suppressTouchPlayClick = false;
            showControls();
            return;
          }

          if (touchTapTimer) {
            clearTimeout(touchTapTimer);
            touchTapTimer = null;
          }
          touchTapTimer = window.setTimeout(() => {
            touchTapTimer = null;
            if (videoEl.paused) {
              togglePlay();
            } else if (dom.playerStage.dataset.controlsHidden === 'true') {
              showControls();
            } else if (!shouldKeepControlsVisible()) {
              dom.playerStage.dataset.controlsHidden = 'true';
            }
          }, 280);
          return;
        }

        // Миша: одинарний клік → Play/Pause (з розведенням від dblclick → Fullscreen)
        if (clickPlayTimer) {
          clearTimeout(clickPlayTimer);
          clickPlayTimer = null;
        }
        clickPlayTimer = window.setTimeout(() => {
          clickPlayTimer = null;
          togglePlay();
        }, 180);
      },
      { signal: globalSignal },
    );

    videoEl.addEventListener(
      'dblclick',
      () => {
        if (isTouchOrPen(lastPointerType)) return;
        suppressTouchPlayClick = false;
        if (clickPlayTimer) {
          clearTimeout(clickPlayTimer);
          clickPlayTimer = null;
        }
        toggleFullscreen();
      },
      { signal: globalSignal },
    );
  }

  // === Гарячі клавіші (event.code — EN + UA ЙЦУКЕН, B-2, M-3, L-3, L-8) ===
  function setupKeyboardShortcuts() {
    document.addEventListener(
      'keydown',
      (event) => {
        const target = event.target instanceof Element ? event.target : null;
        const openDialog = document.querySelector('dialog[open]');

        const decision = classifyShortcutEvent(event, {
          targetTag: target ? target.tagName : '',
          targetInputType: target instanceof HTMLInputElement ? target.type : '',
          targetIsContentEditable: target instanceof HTMLElement ? target.isContentEditable : false,
          targetIsInteractive: target ? Boolean(target.closest('button, a, [role="tab"]')) : false,
          hasOpenDialog: Boolean(openDialog),
          isShortcutsDialogOpen: openDialog === dom.shortcutsDialog,
          isFormatsDialogOpen: openDialog === dom.formatsDialog,
          isSettingsPopoverOpen: isSettingsOpen(),
          supportsNativePopover,
        });

        if (decision === 'ignore') return;

        if (decision === 'close-shortcuts') {
          event.preventDefault();
          dom.shortcutsDialog.close();
          return;
        }

        if (decision === 'close-formats') {
          event.preventDefault();
          dom.formatsDialog?.close();
          return;
        }

        if (decision === 'close-popover-fallback') {
          event.preventDefault();
          closeSettingsPopover({ restoreFocus: true });
          return;
        }

        // Апаратні медіаклавіші Smart TV / пультів / клавіатур
        const mediaKey = event.key || event.code;
        switch (mediaKey) {
          case 'MediaPlayPause':
            event.preventDefault();
            togglePlay();
            return;
          case 'MediaPlay':
            event.preventDefault();
            if (videoEl.paused || videoEl.ended) {
              togglePlay();
            }
            return;
          case 'MediaPause':
            event.preventDefault();
            if (!videoEl.paused) {
              videoEl.pause();
              renderer.announce('Пауза');
            }
            return;
          case 'MediaFastForward':
            event.preventDefault();
            seekBy(10);
            return;
          case 'MediaRewind':
            event.preventDefault();
            seekBy(-10);
            return;
          case 'MediaTrackNext':
            event.preventDefault();
            saveCurrentPlaybackProgress(true);
            if (store.selectNext()) {
              hasUserInteracted = true;
              refreshPlaylistUI();
              loadCurrentVideo({ autoplay: true });
            }
            return;
          case 'MediaTrackPrevious':
            event.preventDefault();
            saveCurrentPlaybackProgress(true);
            if (store.selectPrev()) {
              hasUserInteracted = true;
              refreshPlaylistUI();
              loadCurrentVideo({ autoplay: true });
            }
            return;
          case 'MediaStop':
            event.preventDefault();
            videoEl.pause();
            seekTo(0, { showOsdText: 'Зупинено', announceText: 'Відтворення зупинено' });
            return;
          case 'ChannelUp':
            event.preventDefault();
            saveCurrentPlaybackProgress(true);
            if (store.selectPrev()) {
              hasUserInteracted = true;
              refreshPlaylistUI();
              loadCurrentVideo({ autoplay: true });
            }
            return;
          case 'ChannelDown':
            event.preventDefault();
            saveCurrentPlaybackProgress(true);
            if (store.selectNext()) {
              hasUserInteracted = true;
              refreshPlaylistUI();
              loadCurrentVideo({ autoplay: true });
            }
            return;
          case 'ColorF0Red':
            event.preventDefault();
            handleCcButton();
            return;
          case 'ColorF1Green':
            event.preventDefault();
            addBookmarkAtCurrent('', { fromQuickButton: false });
            return;
          case 'ColorF2Yellow': {
            event.preventDefault();
            const fitModes = ['contain', 'cover', '16:9', '4:3'];
            const fitLabels = {
              contain: 'Авто (Вписати)',
              cover: 'Заповнити екран',
              '16:9': '16:9',
              '4:3': '4:3',
            };
            const curFit = store.getState().settings.videoFit || 'contain';
            const nextFit = fitModes[(fitModes.indexOf(curFit) + 1) % fitModes.length];
            store.updateSettings({ videoFit: nextFit });
            renderer.renderVisualSettings(store.getState().settings);
            renderer.showOsd(`Пропорції: ${fitLabels[nextFit]}`);
            renderer.announce(`Співвідношення сторін: ${fitLabels[nextFit]}`);
            return;
          }
          case 'ColorF3Blue':
            event.preventDefault();
            if (dom.formatsDialog?.open) {
              dom.formatsDialog.close();
            } else {
              dom.btnOpenFormats?.click();
            }
            return;
          default:
            break;
        }

        // Фікс української Windows-розкладки: відкривати довідку ЛИШЕ за символом '?' (не Shift+Slash ',')
        const isHelpCombo = event.key === '?';
        if (isHelpCombo) {
          event.preventDefault();
          dom.shortcutsDialog.showModal();
          return;
        }

        const { code, shiftKey } = event;

        if (!shiftKey) {
          switch (code) {
            case 'Space':
            case 'KeyK':
              event.preventDefault();
              togglePlay();
              return;
            case 'ArrowLeft':
              event.preventDefault();
              seekBy(-5);
              return;
            case 'ArrowRight':
              event.preventDefault();
              seekBy(5);
              return;
            case 'KeyJ':
              event.preventDefault();
              seekBy(-10);
              return;
            case 'KeyL':
              event.preventDefault();
              seekBy(10);
              return;
            case 'Comma':
              event.preventDefault();
              stepFrame(-1);
              return;
            case 'Period':
              event.preventDefault();
              stepFrame(1);
              return;
            case 'ArrowUp': {
              event.preventDefault();
              if (isIosVolumeReadOnly) {
                renderer.showOsd('Керуйте гучністю кнопками пристрою');
                return;
              }
              const { settings } = store.getState();
              const basePct = settings.muted ? 0 : Math.round(settings.volume * 100);
              setVolumePct(basePct + 5, { showOsd: true });
              return;
            }
            case 'ArrowDown': {
              event.preventDefault();
              if (isIosVolumeReadOnly) {
                renderer.showOsd('Керуйте гучністю кнопками пристрою');
                return;
              }
              const { settings } = store.getState();
              const basePct = settings.muted ? 0 : Math.round(settings.volume * 100);
              setVolumePct(basePct - 5, { showOsd: true });
              return;
            }
            case 'KeyM':
              event.preventDefault();
              toggleMute({ showOsd: true });
              return;
            case 'KeyC':
              event.preventDefault();
              handleCcButton();
              return;
            case 'KeyG':
              event.preventDefault();
              setSubtitleOffset((store.getState().settings.subtitleOffset || 0) - 0.25, { showOsd: true });
              return;
            case 'KeyH':
              event.preventDefault();
              setSubtitleOffset((store.getState().settings.subtitleOffset || 0) + 0.25, { showOsd: true });
              return;
            case 'KeyF':
              event.preventDefault();
              toggleFullscreen();
              return;
            case 'KeyT':
              event.preventDefault();
              toggleTheater();
              return;
            case 'KeyP':
              event.preventDefault();
              togglePiP();
              return;
            case 'BracketLeft':
            case 'KeyA':
              event.preventDefault();
              handleSetPointA();
              return;
            case 'BracketRight':
            case 'KeyB':
              event.preventDefault();
              handleSetPointB();
              return;
            case 'Backslash':
              event.preventDefault();
              handleResetAB();
              return;
            case 'KeyD':
              event.preventDefault();
              addBookmarkAtCurrent('', { fromQuickButton: false });
              return;
            case 'KeyS':
              event.preventDefault();
              captureSnapshot();
              return;
            default:
              break;
          }

          if (/^Digit[0-9]$/.test(code)) {
            const digit = Number(code.slice(5));
            const duration = getDuration();
            if (duration > 0) {
              event.preventDefault();
              const targetTime = (digit / 10) * duration;
              seekTo(targetTime, {
                showOsdText: `${digit * 10}%`,
                announceText: `Перехід до ${digit * 10} відсотків, ${formatTime(targetTime)}`,
              });
            }
          }
          return;
        }

        switch (code) {
          case 'Comma':
            event.preventDefault();
            stepPlaybackRate(-1);
            return;
          case 'Period':
            event.preventDefault();
            stepPlaybackRate(1);
            return;
          case 'KeyP':
            event.preventDefault();
            if (store.selectPrev()) {
              refreshPlaylistUI();
              loadCurrentVideo({ autoplay: true });
            }
            return;
          case 'KeyN':
            event.preventDefault();
            if (store.selectNext()) {
              refreshPlaylistUI();
              loadCurrentVideo({ autoplay: true });
            }
            return;
          case 'KeyA':
            event.preventDefault();
            handleResetAB();
            return;
          default:
            break;
        }
      },
      { signal: globalSignal },
    );
  }

  // === Прив’язка елементів інтерфейсу ===
  async function handleShareAction() {
    const video = store.getCurrentVideo();
    const shareTitle = video ? `${video.title} — Видиво` : 'Видиво — Український відеоплеєр';
    const shareUrl = window.location.href;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: video?.description || 'Український відеоплеєр «Видиво»',
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const tmp = document.createElement('textarea');
        tmp.value = shareUrl;
        tmp.setAttribute('readonly', '');
        tmp.style.position = 'fixed';
        tmp.style.opacity = '0';
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand('copy');
        tmp.remove();
      }
      renderer.showToast({ message: 'Посилання скопійовано!', type: 'success' });
      renderer.announce('Посилання скопійовано в буфер обміну');
    } catch {
      renderer.showToast({
        message: 'Не вдалося скопіювати посилання.',
        type: 'error',
      });
    }
  }

  function setupUiBindings() {
    dom.btnOpenFile.addEventListener('click', () => dom.fileVideoInput.click(), { signal: globalSignal });
    dom.btnAddSubtitles.addEventListener('click', () => dom.fileSubtitleInput.click(), { signal: globalSignal });
    dom.btnHeaderTheme?.addEventListener(
      'click',
      (event) => {
        const currentTheme = store.getState().settings.theme;
        const systemDark = Boolean(mediaDarkQuery?.matches);
        const currentlyDark =
          currentTheme === 'dark' || (currentTheme === 'system' && systemDark);
        const nextTheme = store.setTheme(currentlyDark ? 'light' : 'dark');
        applyTheme(nextTheme, { announce: true });
        blurOnMouseClick(event);
      },
      { signal: globalSignal },
    );
    dom.btnShare?.addEventListener(
      'click',
      (event) => {
        handleShareAction();
        blurOnMouseClick(event);
      },
      { signal: globalSignal },
    );
    dom.btnSettingsAddSub.addEventListener(
      'click',
      () => {
        closeSettingsPopover();
        dom.fileSubtitleInput.click();
      },
      { signal: globalSignal },
    );

    dom.fileVideoInput.addEventListener(
      'change',
      async () => {
        await handleDroppedOrSelectedFiles(dom.fileVideoInput.files);
        dom.fileVideoInput.value = '';
      },
      { signal: globalSignal },
    );

    dom.fileSubtitleInput.addEventListener(
      'change',
      async () => {
        await handleDroppedOrSelectedFiles(dom.fileSubtitleInput.files);
        dom.fileSubtitleInput.value = '';
      },
      { signal: globalSignal },
    );

    const clearUrlValidationState = () => {
      dom.urlFormError.hidden = true;
      dom.urlFormError.textContent = '';
      dom.inputVideoUrl.removeAttribute('aria-invalid');
      dom.inputVideoUrl.removeAttribute('aria-describedby');
    };

    dom.btnOpenUrl.addEventListener(
      'click',
      () => {
        clearUrlValidationState();
        dom.inputVideoUrl.value = '';
        dom.inputVideoTitle.value = '';
        dom.urlDialog.showModal();
      },
      { signal: globalSignal },
    );

    dom.inputVideoUrl.addEventListener('input', clearUrlValidationState, { signal: globalSignal });
    dom.urlDialog.addEventListener('close', clearUrlValidationState, { signal: globalSignal });

    dom.btnCloseUrlDialog.addEventListener('click', () => dom.urlDialog.close(), { signal: globalSignal });
    dom.btnCancelUrlDialog.addEventListener('click', () => dom.urlDialog.close(), { signal: globalSignal });

    dom.urlForm.addEventListener(
      'submit',
      (event) => {
        event.preventDefault();
        const validation = validateVideoUrl(dom.inputVideoUrl.value);
        if (!validation.valid) {
          dom.urlFormError.textContent = validation.errorMessage;
          dom.urlFormError.hidden = false;
          dom.inputVideoUrl.setAttribute('aria-invalid', 'true');
          dom.inputVideoUrl.setAttribute('aria-describedby', 'url-form-error');
          dom.inputVideoUrl.focus();
          return;
        }

        clearUrlValidationState();
        const title = dom.inputVideoTitle.value.trim() || deriveTitleFromUrl(validation.url);
        const added = store.addUrlVideo({ url: validation.url, title });
        if (!added) return;
        dom.urlDialog.close();
        refreshPlaylistUI();
        loadCurrentVideo({ autoplay: true });
        renderer.announce(`Відкрито відео за посиланням: ${title}`);
      },
      { signal: globalSignal },
    );

    const probeCanPlay = (mimes) => {
      if (typeof videoEl.canPlayType !== 'function') return '';
      let best = '';
      for (const mime of mimes) {
        const res = videoEl.canPlayType(mime);
        if (res === 'probably') return 'probably';
        if (res === 'maybe') best = 'maybe';
      }
      return best;
    };

    const statusFromCanPlay = (res) => {
      if (res === 'probably') return { status: 'supported', statusText: 'Підтримується' };
      if (res === 'maybe') return { status: 'partial', statusText: 'Можливо' };
      return { status: 'unsupported', statusText: 'Не підтримується' };
    };

    const collectFormatsDiagnostics = () => {
      const hasMse = typeof window.MediaSource !== 'undefined' || typeof window.ManagedMediaSource !== 'undefined';
      const hlsNative = probeCanPlay(['application/vnd.apple.mpegurl', 'application/x-mpegURL']) !== '';
      const hlsJs = Boolean(typeof window.Hls === 'function' && window.Hls.isSupported?.());
      const dashSupported = Boolean(typeof window.dashjs?.MediaPlayer === 'function' && hasMse);
      const mpegtsSupported = Boolean(typeof window.mpegts?.isSupported === 'function' && window.mpegts.isSupported());

      return [
        {
          name: 'H.264 / AVC',
          details: 'Відеокодек (MP4, M4V, MOV, MKV)',
          ...statusFromCanPlay(probeCanPlay(['video/mp4; codecs="avc1.42E01E"', 'video/mp4; codecs="avc1.64001F"'])),
        },
        {
          name: 'H.265 / HEVC',
          details: 'Відеокодек (MP4, MOV, MKV)',
          ...statusFromCanPlay(probeCanPlay(['video/mp4; codecs="hvc1.1.6.L93.B0"', 'video/mp4; codecs="hev1.1.6.L93.B0"'])),
        },
        {
          name: 'VP9',
          details: 'Відеокодек (WebM, MKV)',
          ...statusFromCanPlay(probeCanPlay(['video/webm; codecs="vp9"', 'video/webm; codecs="vp09.00.10.08"'])),
        },
        {
          name: 'AV1',
          details: 'Сучасний відеокодек (MP4, WebM)',
          ...statusFromCanPlay(probeCanPlay(['video/mp4; codecs="av01.0.04M.08"', 'video/webm; codecs="av01.0.04M.08"'])),
        },
        {
          name: 'AAC',
          details: 'Аудіокодек (MP4, M4A, HLS, DASH)',
          ...statusFromCanPlay(probeCanPlay(['audio/mp4; codecs="mp4a.40.2"'])),
        },
        {
          name: 'Opus',
          details: 'Аудіокодек (WebM, OGG, Opus)',
          ...statusFromCanPlay(probeCanPlay(['audio/ogg; codecs="opus"', 'audio/webm; codecs="opus"'])),
        },
        {
          name: 'FLAC',
          details: 'Аудіо без втрат (FLAC)',
          ...statusFromCanPlay(probeCanPlay(['audio/flac', 'audio/x-flac'])),
        },
        {
          name: 'HLS (.m3u8)',
          details: hlsNative ? 'Нативний Safari / WebKit' : hlsJs ? 'Офлайн-рушій hls.js' : 'Потік HTTP Live Streaming',
          status: hlsNative || hlsJs ? 'supported' : 'unsupported',
          statusText: hlsNative || hlsJs ? 'Підтримується' : 'Не підтримується',
        },
        {
          name: 'MPEG-DASH (.mpd)',
          details: dashSupported ? 'Офлайн-рушій dash.js (MSE)' : 'Адаптивний потік DASH',
          status: dashSupported ? 'supported' : 'unsupported',
          statusText: dashSupported ? 'Підтримується' : 'Не підтримується',
        },
        {
          name: 'FLV / MPEG-TS (.flv, .ts)',
          details: mpegtsSupported ? 'Офлайн-рушій mpegts.js (MSE)' : 'Потоки FLV та MPEG-TS (.ts, .m2ts)',
          status: mpegtsSupported ? 'supported' : 'unsupported',
          statusText: mpegtsSupported ? 'Підтримується' : 'Не підтримується',
        },
        {
          name: 'Ретро-аудіо (1988–1989)',
          details: 'Apple/Amiga AIFF (.aiff/.aif), Sun/NeXT AU (.au/.snd), Sound Blaster VOC (.voc) — офлайн PCM декодер',
          status: 'supported',
          statusText: 'Підтримується',
        },
        {
          name: 'MIDI / Караоке (1983)',
          details: 'Standard MIDI (.mid/.midi/.kar) — поліфонічний ADSR-синтезатор + живі субтитри караоке',
          status: 'supported',
          statusText: 'Підтримується',
        },
        {
          name: 'Autodesk FLI / FLC (1989)',
          details: 'MS-DOS піксель-арт анімація (.fli/.flc) — чистий браузерний бінарний декодер на <canvas>',
          status: 'supported',
          statusText: 'Підтримується',
        },
        {
          name: 'Субтитри (18 форматів)',
          details: '.vtt, .srt, .ass/.ssa, .sbv, .ttml/.dfxp, .lrc, .sub, .smi, .txt (MPL2), .stl, .rt, .jss, .scc, .usf, .pjs, .aqt, .vplayer + 7 кодувань',
          status: 'supported',
          statusText: 'Підтримується',
        },
        {
          name: 'Плейлисти (7 + CUE)',
          details: 'M3U/M3U8, XSPF, PLS, ASX, WPL, B4S (Winamp), SMIL та розділи CUE Sheet (.cue)',
          status: 'supported',
          statusText: 'Підтримується',
        },
        {
          name: `Реєстр ${ALL_SUPPORTED_EXTENSIONS.length}+ форматів (1983–2027)`,
          details: '75+ відео, 55+ аудіо/MIDI/трекерів, 18 субтитрів, 7 плейлистів + CUE',
          status: 'supported',
          statusText: 'Підтримується',
        },
        {
          name: 'Десктопний FFmpeg',
          details: 'On-the-fly транскодування AVI, WMV, VOB, RMVB, MXF, WMA, AC3, DTS, APE',
          status: document.documentElement.dataset.native === 'true' ? 'supported' : 'partial',
          statusText: document.documentElement.dataset.native === 'true' ? 'Активно' : 'У ПК-версії',
        },
      ];
    };

    dom.btnOpenFormats?.addEventListener(
      'click',
      () => {
        closeSettingsPopover();
        renderer.renderFormatsDiagnostics(collectFormatsDiagnostics());
        dom.formatsDialog?.showModal();
      },
      { signal: globalSignal },
    );
    dom.btnCloseFormats?.addEventListener('click', () => dom.formatsDialog?.close(), { signal: globalSignal });
    dom.btnOkFormats?.addEventListener('click', () => dom.formatsDialog?.close(), { signal: globalSignal });

    dom.btnShortcuts.addEventListener('click', () => dom.shortcutsDialog.showModal(), { signal: globalSignal });
    dom.btnCloseShortcuts.addEventListener('click', () => dom.shortcutsDialog.close(), { signal: globalSignal });
    dom.btnOkShortcuts.addEventListener('click', () => dom.shortcutsDialog.close(), { signal: globalSignal });

    setupDialogBackdropFallback(dom.urlDialog);
    setupDialogBackdropFallback(dom.shortcutsDialog);
    setupDialogBackdropFallback(dom.formatsDialog);

    // Контроли HUD (клік мишею знімає фокус з кнопки, зберігаючи Tab-навігацію з клавіатури)
    dom.btnPlay.addEventListener(
      'click',
      (event) => {
        togglePlay();
        blurOnMouseClick(event);
      },
      { signal: globalSignal },
    );
    dom.bigPlayBtn.addEventListener(
      'click',
      (event) => {
        togglePlay();
        blurOnMouseClick(event);
      },
      { signal: globalSignal },
    );

    dom.btnPrev.addEventListener(
      'click',
      (event) => {
        if (store.selectPrev()) {
          refreshPlaylistUI();
          loadCurrentVideo({ autoplay: true });
        }
        blurOnMouseClick(event);
      },
      { signal: globalSignal },
    );
    dom.btnNext.addEventListener(
      'click',
      (event) => {
        if (store.selectNext()) {
          refreshPlaylistUI();
          loadCurrentVideo({ autoplay: true });
        }
        blurOnMouseClick(event);
      },
      { signal: globalSignal },
    );
    dom.btnMobilePrev.addEventListener(
      'click',
      () => {
        if (store.selectPrev()) {
          closeSettingsPopover();
          refreshPlaylistUI();
          loadCurrentVideo({ autoplay: true });
        }
      },
      { signal: globalSignal },
    );
    dom.btnMobileNext.addEventListener(
      'click',
      () => {
        if (store.selectNext()) {
          closeSettingsPopover();
          refreshPlaylistUI();
          loadCurrentVideo({ autoplay: true });
        }
      },
      { signal: globalSignal },
    );

    dom.btnMute.addEventListener(
      'click',
      (event) => {
        toggleMute({ showOsd: true });
        blurOnMouseClick(event);
      },
      { signal: globalSignal },
    );
    dom.volumeRange.addEventListener(
      'input',
      () => {
        setVolumePct(Number(dom.volumeRange.value), { showOsd: false });
      },
      { signal: globalSignal },
    );
    dom.volumeRange.addEventListener(
      'pointerup',
      () => {
        dom.volumeRange.blur();
        scheduleHideControls();
      },
      { signal: globalSignal },
    );
    dom.volumeRangeMobile.addEventListener(
      'input',
      () => {
        setVolumePct(Number(dom.volumeRangeMobile.value), { showOsd: false });
      },
      { signal: globalSignal },
    );

    dom.btnCc.addEventListener(
      'click',
      (event) => {
        handleCcButton();
        blurOnMouseClick(event);
      },
      { signal: globalSignal },
    );
    dom.btnSnapshot.addEventListener(
      'click',
      (event) => {
        captureSnapshot();
        blurOnMouseClick(event);
      },
      { signal: globalSignal },
    );
    dom.btnMobileSnapshot.addEventListener(
      'click',
      () => {
        closeSettingsPopover();
        captureSnapshot();
      },
      { signal: globalSignal },
    );

    dom.btnPip.addEventListener(
      'click',
      (event) => {
        togglePiP();
        blurOnMouseClick(event);
      },
      { signal: globalSignal },
    );
    dom.btnMobilePip.addEventListener(
      'click',
      () => {
        closeSettingsPopover();
        togglePiP();
      },
      { signal: globalSignal },
    );

    dom.btnTheater.addEventListener(
      'click',
      (event) => {
        toggleTheater();
        blurOnMouseClick(event);
      },
      { signal: globalSignal },
    );
    dom.btnFullscreen.addEventListener(
      'click',
      (event) => {
        toggleFullscreen();
        blurOnMouseClick(event);
      },
      { signal: globalSignal },
    );

    dom.hudSpeedBadge.addEventListener(
      'click',
      (event) => {
        setPlaybackRate(1, { showOsd: true });
        blurOnMouseClick(event);
      },
      { signal: globalSignal },
    );
    dom.btnHudAbClear.addEventListener(
      'click',
      (event) => {
        handleResetAB();
        blurOnMouseClick(event);
      },
      { signal: globalSignal },
    );

    // Картка автопереходу та екран помилки
    dom.btnAutonextNow.addEventListener(
      'click',
      () => {
        cancelAutonext();
        if (store.selectNext()) {
          refreshPlaylistUI();
          loadCurrentVideo({ autoplay: true });
        }
      },
      { signal: globalSignal },
    );

    dom.btnAutonextCancel.addEventListener(
      'click',
      () => {
        cancelAutonext();
        renderer.renderPlayState({ paused: true, ended: true });
      },
      { signal: globalSignal },
    );

    dom.btnErrorRetry.addEventListener('click', () => loadCurrentVideo({ autoplay: true }), {
      signal: globalSignal,
    });
    dom.btnErrorOpenFile.addEventListener('click', () => dom.fileVideoInput.click(), {
      signal: globalSignal,
    });

    // Кнопка закриття всередині #settings-popover
    dom.btnCloseSettings?.addEventListener(
      'click',
      () => closeSettingsPopover({ restoreFocus: true }),
      { signal: globalSignal },
    );

    // Поповер налаштувань (нативний + фолбек + гарантований автофокус із клавіатури через rAF)
    dom.btnSettings.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          settingsKeyboardTrigger = true;
        }
      },
      { signal: globalSignal },
    );

    const focusFirstInSettings = () => {
      window.requestAnimationFrame(() => {
        if (!isSettingsOpen()) return;
        const firstInteractive =
          dom.settingsPopover.querySelector('input:checked, button, input') ||
          dom.btnCloseSettings;
        firstInteractive?.focus();
      });
    };

    if (supportsNativePopover) {
      dom.settingsPopover.addEventListener(
        'toggle',
        (event) => {
          const isOpen = event.newState === 'open';
          const openedByKeyboard = settingsKeyboardTrigger || dom.btnSettings.matches(':focus-visible');
          settingsKeyboardTrigger = false;
          dom.btnSettings.setAttribute('aria-expanded', String(isOpen));
          if (isOpen) {
            positionSettingsPopoverFallback();
            showControls(true);
            if (openedByKeyboard) {
              focusFirstInSettings();
            }
          } else {
            scheduleHideControls();
            if (
              document.activeElement === document.body ||
              dom.settingsPopover.contains(document.activeElement)
            ) {
              dom.btnSettings.focus();
            }
          }
        },
        { signal: globalSignal },
      );
    } else {
      dom.btnSettings.removeAttribute('popovertarget');
      dom.btnSettings.addEventListener(
        'click',
        (event) => {
          event.stopPropagation();
          toggleSettingsPopoverFallback();
        },
        { signal: globalSignal },
      );
      document.addEventListener(
        'click',
        (event) => {
          if (
            isSettingsOpen() &&
            !dom.settingsPopover.contains(event.target) &&
            !dom.btnSettings.contains(event.target)
          ) {
            closeSettingsPopover({ restoreFocus: false });
          }
        },
        { signal: globalSignal },
      );
    }

    window.addEventListener(
      'resize',
      () => {
        if (isSettingsOpen()) {
          positionSettingsPopoverFallback();
        }
      },
      { signal: globalSignal },
    );

    // Елементи всередині #settings-popover
    dom.settingsSpeedGroup.addEventListener(
      'change',
      (event) => {
        const target = /** @type {HTMLInputElement} */ (event.target);
        if (target && target.name === 'playback-rate') {
          setPlaybackRate(Number(target.value), { showOsd: true });
        }
      },
      { signal: globalSignal },
    );

    dom.settingsPopover.addEventListener(
      'change',
      (event) => {
        const target = /** @type {HTMLInputElement} */ (event.target);
        if (!target) return;

        if (target.name === 'subtitle-size') {
          store.updateSettings({ subtitleSize: target.value });
          syncActiveCues(true);
          dom.subtitleLayer.dataset.subSize = target.value;
        } else if (target.name === 'subtitle-bg') {
          store.updateSettings({ subtitleBg: target.value });
          syncActiveCues(true);
          dom.subtitleLayer.dataset.subBg = target.value;
        } else if (target.name === 'theme-mode') {
          const nextTheme = store.setTheme(target.value);
          applyTheme(nextTheme, { announce: true });
        }
      },
      { signal: globalSignal },
    );

    dom.chkLoop.addEventListener(
      'change',
      () => {
        const loop = dom.chkLoop.checked;
        store.updateSettings({ loop });
        applySettingsToVideoElement();
        renderer.showOsd(loop ? 'Повтор увімкнено' : 'Повтор вимкнено');
        renderer.announce(
          loop ? 'Повтор поточного відео увімкнено' : 'Повтор поточного відео вимкнено',
        );
      },
      { signal: globalSignal },
    );

    dom.btnSetA.addEventListener('click', handleSetPointA, { signal: globalSignal });
    dom.btnSetB.addEventListener('click', handleSetPointB, { signal: globalSignal });
    dom.btnResetAb.addEventListener('click', handleResetAB, { signal: globalSignal });

    // Таймер сну, синхронізація субтитрів і налаштування зображення (v1.2.0)
    dom.settingsSleepGroup?.addEventListener(
      'change',
      (event) => {
        const target = /** @type {HTMLInputElement} */ (event.target);
        if (target && target.name === 'sleep-timer') {
          setSleepTimer(target.value);
        }
      },
      { signal: globalSignal },
    );
    dom.btnHudSleepClear?.addEventListener(
      'click',
      (event) => {
        clearSleepTimer({ silent: false });
        blurOnMouseClick(event);
      },
      { signal: globalSignal },
    );

    dom.btnSubOffsetMinus?.addEventListener(
      'click',
      () => setSubtitleOffset((store.getState().settings.subtitleOffset || 0) - 0.25, { showOsd: true }),
      { signal: globalSignal },
    );
    dom.btnSubOffsetReset?.addEventListener(
      'click',
      () => setSubtitleOffset(0, { showOsd: true }),
      { signal: globalSignal },
    );
    dom.btnSubOffsetPlus?.addEventListener(
      'click',
      () => setSubtitleOffset((store.getState().settings.subtitleOffset || 0) + 0.25, { showOsd: true }),
      { signal: globalSignal },
    );

    dom.settingsFitGroup?.addEventListener(
      'change',
      (event) => {
        const target = /** @type {HTMLInputElement} */ (event.target);
        if (target && target.name === 'video-fit') {
          store.updateSettings({ videoFit: target.value });
          renderer.renderVisualSettings(store.getState().settings);
        }
      },
      { signal: globalSignal },
    );

    dom.rangeBrightness?.addEventListener(
      'input',
      () => {
        store.updateSettings({ brightness: Number(dom.rangeBrightness.value) });
        renderer.renderVisualSettings(store.getState().settings);
      },
      { signal: globalSignal },
    );

    dom.rangeContrast?.addEventListener(
      'input',
      () => {
        store.updateSettings({ contrast: Number(dom.rangeContrast.value) });
        renderer.renderVisualSettings(store.getState().settings);
      },
      { signal: globalSignal },
    );

    dom.btnResetVisual?.addEventListener(
      'click',
      () => {
        store.updateSettings({ videoFit: 'contain', brightness: 100, contrast: 100 });
        renderer.renderVisualSettings(store.getState().settings);
        renderer.showOsd('Зображення скинуто');
        renderer.announce('Налаштування зображення скинуто до стандартних');
      },
      { signal: globalSignal },
    );

    // Закладки, експорт та автоперехід у боковій панелі
    dom.btnQuickBookmark.addEventListener(
      'click',
      (event) => {
        addBookmarkAtCurrent('', { fromQuickButton: true });
        blurOnMouseClick(event);
      },
      { signal: globalSignal },
    );

    dom.bookmarkForm.addEventListener(
      'submit',
      (event) => {
        event.preventDefault();
        addBookmarkAtCurrent(dom.bookmarkNoteInput.value, { fromQuickButton: false });
        dom.bookmarkNoteInput.value = '';
      },
      { signal: globalSignal },
    );

    dom.btnExportBookmarks?.addEventListener('click', exportBookmarksTxt, { signal: globalSignal });

    dom.chkAutonext.addEventListener(
      'change',
      () => {
        store.updateSettings({ autonext: dom.chkAutonext.checked });
      },
      { signal: globalSignal },
    );

    // Події активності для HUD Auto-Hide (hover лише для pointer: fine + :focus-visible)
    dom.playerStage.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType === 'mouse') showControls();
      },
      { signal: globalSignal },
    );
    dom.playerStage.addEventListener(
      'pointerdown',
      (event) => {
        lastPointerType = event.pointerType || 'mouse';
        if (!isTouchOrPen(lastPointerType)) {
          showControls();
        }
      },
      { signal: globalSignal },
    );
    dom.playerStage.addEventListener('pointerleave', () => scheduleHideControls(), { signal: globalSignal });
    dom.hudTop.addEventListener(
      'pointerenter',
      () => {
        if (canHover()) showControls(true);
      },
      { signal: globalSignal },
    );
    dom.hudBottom.addEventListener(
      'pointerenter',
      () => {
        if (canHover()) showControls(true);
      },
      { signal: globalSignal },
    );
    dom.hudTop.addEventListener('pointerleave', () => scheduleHideControls(), { signal: globalSignal });
    dom.hudBottom.addEventListener('pointerleave', () => scheduleHideControls(), { signal: globalSignal });
    dom.hudTop.addEventListener(
      'focusin',
      () => {
        if (hasKeyboardFocusInHud()) showControls(true);
      },
      { signal: globalSignal },
    );
    dom.hudBottom.addEventListener(
      'focusin',
      () => {
        if (hasKeyboardFocusInHud()) showControls(true);
      },
      { signal: globalSignal },
    );

    const handleHudFocusOut = (event) => {
      const next = event.relatedTarget;
      if (!dom.hudTop.contains(next) && !dom.hudBottom.contains(next)) {
        queueMicrotask(() => scheduleHideControls());
      }
    };
    dom.hudTop.addEventListener('focusout', handleHudFocusOut, { signal: globalSignal });
    dom.hudBottom.addEventListener('focusout', handleHudFocusOut, { signal: globalSignal });

    // Fullscreen change
    document.addEventListener(
      'fullscreenchange',
      () => {
        const isFs = document.fullscreenElement === dom.playerStage;
        renderer.renderFullscreenState(isFs);
        showControls();
      },
      { signal: globalSignal },
    );

    // Синхронізація теми між вкладками та при зміні ОС (НЕ видаляє збережений вибір!)
    window.addEventListener(
      'storage',
      (event) => {
        if (event.key !== STORAGE_KEYS.THEME) return;
        const val = event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : 'system';
        store.getState().settings.theme = val;
        applyTheme(val, { announce: false });
      },
      { signal: globalSignal },
    );

    mediaDarkQuery?.addEventListener(
      'change',
      () => {
        renderer.renderTheme(store.getState().settings.theme, Boolean(mediaDarkQuery.matches));
      },
      { signal: globalSignal },
    );

    // Drag & Drop файлів
    const hasFiles = (event) =>
      Array.from(event.dataTransfer?.types || []).includes('Files');

    document.addEventListener(
      'dragenter',
      (event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        dragDepth += 1;
        dom.dropOverlay.hidden = false;
      },
      { signal: globalSignal },
    );

    document.addEventListener(
      'dragover',
      (event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      },
      { signal: globalSignal },
    );

    document.addEventListener(
      'dragleave',
      (event) => {
        if (!hasFiles(event)) return;
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) {
          dom.dropOverlay.hidden = true;
        }
      },
      { signal: globalSignal },
    );

    document.addEventListener(
      'drop',
      async (event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        dragDepth = 0;
        dom.dropOverlay.hidden = true;
        await handleDroppedOrSelectedFiles(event.dataTransfer?.files);
      },
      { signal: globalSignal },
    );

    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) {
          saveCurrentPlaybackProgress(true);
          releaseWakeLock();
        } else if (!videoEl.paused && !videoEl.ended) {
          acquireWakeLock();
        }
      },
      { signal: globalSignal },
    );

    window.addEventListener(
      'vydyvo:android-pip',
      (event) => {
        const active = Boolean(event?.detail?.active);
        document.documentElement.dataset.androidPip = String(active);
      },
      { signal: globalSignal },
    );

    window.addEventListener(
      'pagehide',
      () => {
        saveCurrentPlaybackProgress(true);
        releaseWakeLock();
        destroyStreamingEngines();
        store.cleanupAllObjectUrls();
      },
      { signal: globalSignal },
    );
  }

  const gamepadController = createGamepadController({
    togglePlay: () => togglePlay(),
    toggleSubtitles: () => handleCcButton(),
    toggleFullscreen: () => toggleFullscreen(),
    prevVideo: () => {
      saveCurrentPlaybackProgress(true);
      if (store.selectPrev()) {
        hasUserInteracted = true;
        refreshPlaylistUI();
        loadCurrentVideo({ autoplay: true });
      }
    },
    nextVideo: () => {
      saveCurrentPlaybackProgress(true);
      if (store.selectNext()) {
        hasUserInteracted = true;
        refreshPlaylistUI();
        loadCurrentVideo({ autoplay: true });
      }
    },
    seekBackward: () => seekBy(-10),
    seekForward: () => seekBy(10),
    volumeUp: () => {
      if (isIosVolumeReadOnly) {
        renderer.showOsd('Керуйте гучністю кнопками пристрою');
        return;
      }
      const { settings } = store.getState();
      const basePct = settings.muted ? 0 : Math.round(settings.volume * 100);
      setVolumePct(basePct + 10, { showOsd: true });
    },
    volumeDown: () => {
      if (isIosVolumeReadOnly) {
        renderer.showOsd('Керуйте гучністю кнопками пристрою');
        return;
      }
      const { settings } = store.getState();
      const basePct = settings.muted ? 0 : Math.round(settings.volume * 100);
      setVolumePct(basePct - 10, { showOsd: true });
    },
    toggleShortcuts: () => {
      if (dom.shortcutsDialog?.open) {
        dom.shortcutsDialog.close();
      } else {
        dom.shortcutsDialog?.showModal();
      }
    },
  });

  // === Ініціалізація та очищення (L-6) ===
  function init() {
    if (isIosVolumeReadOnly) {
      document.documentElement.classList.add('is-ios-volume');
    }

    const state = store.getState();
    applyTheme(state.settings.theme, { announce: false });
    renderer.renderVolume(state.settings);
    renderer.renderSpeed(state.settings.playbackRate);
    renderer.renderLoop(state.settings.loop);
    renderer.renderSubtitleOffset(state.settings.subtitleOffset);
    renderer.renderVisualSettings(state.settings);
    renderer.renderSleepTimer({ mode: 'off', label: '' });
    renderer.renderPiPState({ supported: supportsPiP, active: false });
    renderer.renderTheaterState(false);
    renderer.renderFullscreenState(false);

    setupTabs();
    setupSeekbar();
    setupVideoEvents();
    setupUiBindings();
    setupKeyboardShortcuts();
    setupMediaSessionHandlers();
    gamepadController.start();

    refreshPlaylistUI();
    loadCurrentVideo({ autoplay: false });
  }

  function destroy() {
    saveCurrentPlaybackProgress(true);
    releaseWakeLock();
    destroyStreamingEngines();
    clearSleepTimer({ silent: true });
    gamepadController.destroy();
    controllerAbort.abort();
    tracksAbortController?.abort();
    stopABMonitor();
    cancelAutonext();
    clearWaitingTimer();
    if (hideHudTimer) clearTimeout(hideHudTimer);
    if (highlightBookmarkTimer) clearTimeout(highlightBookmarkTimer);
    if (clickPlayTimer) clearTimeout(clickPlayTimer);
    if (touchTapTimer) clearTimeout(touchTapTimer);
    store.cleanupAllObjectUrls();
  }

  return {
    init,
    destroy,
    loadCurrentVideo,
    togglePlay,
    openExternalMedia,
  };
}
