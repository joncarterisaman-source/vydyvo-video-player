/**
 * Точка входу українського відеоплеєра «Видиво».
 */

import { defaultStorage } from './utils/storage.js';
import { createStore } from './state/store.js';
import { createRenderer } from './ui/renderer.js';
import { createPlayerController } from './player/controller.js';

function collectDom() {
  const byId = (id) => document.getElementById(id);

  return {
    srAnnouncer: byId('sr-announcer'),
    workspace: byId('workspace'),
    playerStage: byId('player-stage'),
    videoEl: byId('video-el'),
    subtitleLayer: byId('subtitle-layer'),
    bigPlayBtn: byId('big-play-btn'),
    stageOsd: byId('stage-osd'),
    stageLoader: byId('stage-loader'),
    hudTop: byId('hud-top'),
    hudVideoTitle: byId('hud-video-title'),
    hudChapterSep: byId('hud-chapter-sep'),
    hudChapterName: byId('hud-chapter-name'),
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
    settingsSubtitleTracks: byId('settings-subtitle-tracks'),
    btnSettingsAddSub: byId('btn-settings-add-sub'),
    chkLoop: byId('chk-loop'),
    btnSetA: byId('btn-set-a'),
    btnSetB: byId('btn-set-b'),
    btnResetAb: byId('btn-reset-ab'),
    themeSystemHint: byId('theme-system-hint'),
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
    bookmarksList: byId('bookmarks-list'),
    bookmarksEmpty: byId('bookmarks-empty'),
    btnOpenFile: byId('btn-open-file'),
    btnOpenUrl: byId('btn-open-url'),
    btnAddSubtitles: byId('btn-add-subtitles'),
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
  };
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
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

function bootstrap() {
  const dom = collectDom();
  const store = createStore({ storage: defaultStorage });
  const renderer = createRenderer(dom);
  const controller = createPlayerController({ dom, store, renderer });
  controller.init();
  registerServiceWorker();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
