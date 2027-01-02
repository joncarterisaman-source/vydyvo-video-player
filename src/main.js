/**
 * Точка входу українського відеоплеєра «Видиво» (v1.1.0).
 * Підключає уніфікований міст для нативних обгорток (window.__vydyvoOpenExternal),
 * обробку черги window.__vydyvoPendingExternal та query-параметра ?open=...&title=...
 */

import { defaultStorage } from './utils/storage.js';
import { createStore } from './state/store.js';
import { createRenderer } from './ui/renderer.js';
import { createPlayerController } from './player/controller.js';

const NATIVE_WRAPPER_PORTS = new Set(['41731', '41732', '41733', '41734', '41739', '41740']);

function collectDom() {
  const byId = (id) => document.getElementById(id);

  return {
    srAnnouncer: byId('sr-announcer'),
    workspace: byId('workspace'),
    playerStage: byId('player-stage'),
    videoEl: byId('video-el'),
    retroCanvasWrap: byId('retro-canvas-wrap'),
    retroCanvas: byId('retro-canvas'),
    retroCanvasBadge: byId('retro-canvas-badge'),
    audioStageCover: byId('audio-stage-cover'),
    audioCoverTitle: byId('audio-cover-title'),
    audioCoverBadge: byId('audio-cover-badge'),
    tapRippleLeft: byId('tap-ripple-left'),
    tapRippleRight: byId('tap-ripple-right'),
    subtitleLayer: byId('subtitle-layer'),
    bigPlayBtn: byId('big-play-btn'),
    stageOsd: byId('stage-osd'),
    stageLoader: byId('stage-loader'),
    hudTop: byId('hud-top'),
    hudVideoTitle: byId('hud-video-title'),
    hudChapterSep: byId('hud-chapter-sep'),
    hudChapterName: byId('hud-chapter-name'),
    hudSleepBadge: byId('hud-sleep-badge'),
    hudSleepText: byId('hud-sleep-text'),
    btnHudSleepClear: byId('btn-hud-sleep-clear'),
    hudAbBadge: byId('hud-ab-badge'),
    hudAbText: byId('hud-ab-text'),
    btnHudAbClear: byId('btn-hud-ab-clear'),
    hudSpeedBadge: byId('hud-speed-badge'),
    hudBottom: byId('hud-bottom'),
    seekbarWrap: byId('seekbar-wrap'),
    seekbarBuffer: byId('seekbar-buffer'),
    seekbarProgress: byId('seekbar-progress'),
    seekbarAbRange: byId('seekbar-ab-range'),
    seekbarChapters: byId('seekbar-chapters'),
    seekbarBookmarks: byId('seekbar-bookmarks'),
    seekbarInput: byId('seekbar-input'),
    seekbarTooltip: byId('seekbar-tooltip'),
    seekbarTooltipTime: byId('seekbar-tooltip-time'),
    seekbarTooltipChapter: byId('seekbar-tooltip-chapter'),
    btnPlay: byId('btn-play'),
    btnPrev: byId('btn-prev'),
    btnNext: byId('btn-next'),
    btnMute: byId('btn-mute'),
    volumeRange: byId('volume-range'),
    timeDisplay: byId('time-display'),
    timeCurrent: byId('time-current'),
    timeTotal: byId('time-total'),
    timeDuration: byId('time-duration'),
    btnCc: byId('btn-cc'),
    btnSnapshot: byId('btn-snapshot'),
    btnPip: byId('btn-pip'),
    btnSettings: byId('btn-settings'),
    btnTheater: byId('btn-theater'),
    btnFullscreen: byId('btn-fullscreen'),
    autonextCard: byId('autonext-card'),
    autonextHeading: byId('autonext-heading'),
    autonextThumb: byId('autonext-thumb'),
    autonextTitle: byId('autonext-title'),
    btnAutonextNow: byId('btn-autonext-now'),
    btnAutonextCancel: byId('btn-autonext-cancel'),
    dropOverlay: byId('drop-overlay'),
    stageError: byId('stage-error'),
    stageErrorDesc: byId('stage-error-desc'),
    btnErrorRetry: byId('btn-error-retry'),
    btnErrorOpenFile: byId('btn-error-open-file'),
    settingsPopover: byId('settings-popover'),
    btnCloseSettings: byId('btn-close-settings'),
    settingsSpeedGroup: byId('settings-speed-group'),
    settingsHlsSection: byId('settings-hls-section'),
    settingsHlsLevels: byId('settings-hls-levels'),
    settingsSleepGroup: byId('settings-sleep-group'),
    settingsSubtitleTracks: byId('settings-subtitle-tracks'),
    btnSettingsAddSub: byId('btn-settings-add-sub'),
    subOffsetValue: byId('sub-offset-value'),
    btnSubOffsetMinus: byId('btn-sub-offset-minus'),
    btnSubOffsetReset: byId('btn-sub-offset-reset'),
    btnSubOffsetPlus: byId('btn-sub-offset-plus'),
    settingsFitGroup: byId('settings-fit-group'),
    rangeBrightness: byId('range-brightness'),
    valBrightness: byId('val-brightness'),
    rangeContrast: byId('range-contrast'),
    valContrast: byId('val-contrast'),
    btnResetVisual: byId('btn-reset-visual'),
    chkLoop: byId('chk-loop'),
    btnSetA: byId('btn-set-a'),
    btnSetB: byId('btn-set-b'),
    btnResetAb: byId('btn-reset-ab'),
    themeSystemHint: byId('theme-system-hint'),
    btnOpenFormats: byId('btn-open-formats'),
    btnMobilePrev: byId('btn-mobile-prev'),
    btnMobileNext: byId('btn-mobile-next'),
    volumeRangeMobile: byId('volume-range-mobile'),
    btnMobileSnapshot: byId('btn-mobile-snapshot'),
    btnMobilePip: byId('btn-mobile-pip'),
    toastRegionFullscreen: byId('toast-region-fullscreen'),
    toastRegion: byId('toast-region'),
    videoTitle: byId('video-title'),
    btnQuickBookmark: byId('btn-quick-bookmark'),
    videoStats: byId('video-stats'),
    videoDescription: byId('video-description'),
    countPlaylist: byId('count-playlist'),
    countChapters: byId('count-chapters'),
    countBookmarks: byId('count-bookmarks'),
    chkAutonext: byId('chk-autonext'),
    playlistList: byId('playlist-list'),
    playlistEmpty: byId('playlist-empty'),
    chaptersList: byId('chapters-list'),
    chaptersEmpty: byId('chapters-empty'),
    bookmarkForm: byId('bookmark-form'),
    bookmarkCurrentTime: byId('bookmark-current-time'),
    bookmarkNoteInput: byId('bookmark-note-input'),
    btnExportBookmarks: byId('btn-export-bookmarks'),
    bookmarksList: byId('bookmarks-list'),
    bookmarksEmpty: byId('bookmarks-empty'),
    btnOpenFile: byId('btn-open-file'),
    btnOpenUrl: byId('btn-open-url'),
    btnAddSubtitles: byId('btn-add-subtitles'),
    btnHeaderTheme: byId('btn-header-theme'),
    btnShare: byId('btn-share'),
    linkWebsite: byId('link-website'),
    btnShortcuts: byId('btn-shortcuts'),
    fileVideoInput: byId('file-video-input'),
    fileSubtitleInput: byId('file-subtitle-input'),
    urlDialog: byId('url-dialog'),
    btnCloseUrlDialog: byId('btn-close-url-dialog'),
    btnCancelUrlDialog: byId('btn-cancel-url-dialog'),
    urlForm: byId('url-form'),
    inputVideoUrl: byId('input-video-url'),
    inputVideoTitle: byId('input-video-title'),
    urlFormError: byId('url-form-error'),
    shortcutsDialog: byId('shortcuts-dialog'),
    btnCloseShortcuts: byId('btn-close-shortcuts'),
    btnOkShortcuts: byId('btn-ok-shortcuts'),
    formatsDialog: byId('formats-dialog'),
    btnCloseFormats: byId('btn-close-formats'),
    btnOkFormats: byId('btn-ok-formats'),
    formatsTableBody: byId('formats-table-body'),
  };
}

function isRunningInNativeWrapper() {
  return Boolean(window.__VYDYVO_NATIVE__) || NATIVE_WRAPPER_PORTS.has(String(window.location.port || ''));
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (isRunningInNativeWrapper()) return;

  const isLocalhost =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  if (window.location.protocol !== 'https:' && !isLocalhost) return;

  window.addEventListener(
    'load',
    () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        /* Тихий фолбек у середовищах без підтримки SW */
      });
    },
    { once: true },
  );
}

function setupExternalBridge(controller) {
  if (isRunningInNativeWrapper()) {
    document.documentElement.dataset.native = 'true';
  }

  window.__vydyvoOpenExternal = (url, title, opts) =>
    controller.openExternalMedia(url, title, opts);

  // Обробляємо файли, передані нативною обгорткою ще до ініціалізації модуля
  if (Array.isArray(window.__vydyvoPendingExternal) && window.__vydyvoPendingExternal.length > 0) {
    const queue = window.__vydyvoPendingExternal.splice(0);
    for (const item of queue) {
      if (Array.isArray(item)) {
        controller.openExternalMedia(item[0], item[1], item[2]);
      } else if (item && typeof item === 'object') {
        controller.openExternalMedia(item.url, item.title, item.opts || item);
      }
    }
  }

  // Підтримка query-параметрів ?open=<encoded-url>&title=<encoded-title> (напр. Go-лаунчер)
  try {
    const params = new URLSearchParams(window.location.search);
    const openUrl = params.get('open');
    if (openUrl) {
      const openTitle = params.get('title') || '';
      controller.openExternalMedia(openUrl, openTitle, { sourceType: 'local' });
    }
  } catch {
    /* Ігноруємо некоректний query string */
  }
}

function bootstrap() {
  const dom = collectDom();
  const store = createStore({ storage: defaultStorage });
  const renderer = createRenderer(dom);
  const controller = createPlayerController({ dom, store, renderer });
  controller.init();
  setupExternalBridge(controller);
  registerServiceWorker();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
