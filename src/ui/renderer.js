/**
 * Модуль безпечного рендерингу інтерфейсу «Видиво».
 * Жодного innerHTML для даних користувача або реплік — виключно textContent / createElement / createElementNS.
 */

import { formatSpeedUk, formatTime, formatTimeRangeLabel, clamp } from '../utils/time.js';
import { sanitizeCueText } from '../utils/subtitles.js';
import { detectMediaFormat } from '../state/store.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Безпечно створює декоративний SVG-елемент (aria-hidden="true").
 * @param {number} size
 * @param {Array<{ tag: string, attrs: Record<string, string> }>} shapes
 * @param {Record<string, string>} [svgAttrs]
 */
function createSvgIcon(size, shapes, svgAttrs = {}) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const [key, val] of Object.entries(svgAttrs)) {
    svg.setAttribute(key, val);
  }
  for (const shape of shapes) {
    const el = document.createElementNS(SVG_NS, shape.tag);
    for (const [k, v] of Object.entries(shape.attrs)) {
      el.setAttribute(k, v);
    }
    svg.appendChild(el);
  }
  return svg;
}

const ICONS = {
  play: (size = 22) =>
    createSvgIcon(
      size,
      [{ tag: 'path', attrs: { d: 'M8 5.14v13.72a1 1 0 0 0 1.52.85l11.24-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z' } }],
      { fill: 'currentColor' },
    ),
  pause: (size = 22) =>
    createSvgIcon(
      size,
      [
        { tag: 'rect', attrs: { x: '6', y: '4', width: '4.5', height: '16', rx: '1.2' } },
        { tag: 'rect', attrs: { x: '13.5', y: '4', width: '4.5', height: '16', rx: '1.2' } },
      ],
      { fill: 'currentColor' },
    ),
  replay: (size = 22) =>
    createSvgIcon(
      size,
      [
        { tag: 'polyline', attrs: { points: '1 4 1 10 7 10' } },
        { tag: 'path', attrs: { d: 'M3.51 15a9 9 0 1 0 2.13-9.36L1 10' } },
      ],
      { fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    ),
  volHigh: () =>
    createSvgIcon(
      20,
      [
        { tag: 'polygon', attrs: { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5', fill: 'currentColor', stroke: 'none' } },
        { tag: 'path', attrs: { d: 'M15.54 8.46a5 5 0 0 1 0 7.07' } },
        { tag: 'path', attrs: { d: 'M19.07 4.93a10 10 0 0 1 0 14.14' } },
      ],
      { fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    ),
  volLow: () =>
    createSvgIcon(
      20,
      [
        { tag: 'polygon', attrs: { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5', fill: 'currentColor', stroke: 'none' } },
        { tag: 'path', attrs: { d: 'M15.54 8.46a5 5 0 0 1 0 7.07' } },
      ],
      { fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    ),
  volMuted: () =>
    createSvgIcon(
      20,
      [
        { tag: 'polygon', attrs: { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5', fill: 'currentColor', stroke: 'none' } },
        { tag: 'line', attrs: { x1: '23', y1: '9', x2: '17', y2: '15' } },
        { tag: 'line', attrs: { x1: '17', y1: '9', x2: '23', y2: '15' } },
      ],
      { fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    ),
  fsEnter: () =>
    createSvgIcon(
      20,
      [
        { tag: 'polyline', attrs: { points: '15 3 21 3 21 9' } },
        { tag: 'polyline', attrs: { points: '9 21 3 21 3 15' } },
        { tag: 'line', attrs: { x1: '21', y1: '3', x2: '14', y2: '10' } },
        { tag: 'line', attrs: { x1: '3', y1: '21', x2: '10', y2: '14' } },
      ],
      { fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    ),
  fsExit: () =>
    createSvgIcon(
      20,
      [
        { tag: 'polyline', attrs: { points: '4 14 10 14 10 20' } },
        { tag: 'polyline', attrs: { points: '20 10 14 10 14 4' } },
        { tag: 'line', attrs: { x1: '14', y1: '10', x2: '21', y2: '3' } },
        { tag: 'line', attrs: { x1: '3', y1: '21', x2: '10', y2: '14' } },
      ],
      { fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    ),
  theaterOff: () =>
    createSvgIcon(
      20,
      [{ tag: 'rect', attrs: { x: '2', y: '5', width: '20', height: '14', rx: '2' } }],
      { fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    ),
  theaterOn: () =>
    createSvgIcon(
      20,
      [
        { tag: 'rect', attrs: { x: '2', y: '6', width: '20', height: '12', rx: '2' } },
        { tag: 'line', attrs: { x1: '15', y1: '6', x2: '15', y2: '18' } },
      ],
      { fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    ),
  trash: () =>
    createSvgIcon(
      16,
      [
        { tag: 'polyline', attrs: { points: '3 6 5 6 21 6' } },
        { tag: 'path', attrs: { d: 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6' } },
        { tag: 'path', attrs: { d: 'M10 11v6M14 11v6' } },
        { tag: 'path', attrs: { d: 'M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2' } },
      ],
      { fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    ),
  close: () =>
    createSvgIcon(
      16,
      [
        { tag: 'line', attrs: { x1: '18', y1: '6', x2: '6', y2: '18' } },
        { tag: 'line', attrs: { x1: '6', y1: '6', x2: '18', y2: '18' } },
      ],
      { fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' },
    ),
  film: () =>
    createSvgIcon(
      20,
      [
        { tag: 'rect', attrs: { x: '2', y: '4', width: '20', height: '16', rx: '2' } },
        { tag: 'path', attrs: { d: 'M10 9l5 3-5 3V9z', fill: 'currentColor', stroke: 'none' } },
      ],
      { fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8' },
    ),
  sun: () =>
    createSvgIcon(
      18,
      [
        { tag: 'circle', attrs: { cx: '12', cy: '12', r: '5' } },
        { tag: 'line', attrs: { x1: '12', y1: '1', x2: '12', y2: '3' } },
        { tag: 'line', attrs: { x1: '12', y1: '21', x2: '12', y2: '23' } },
        { tag: 'line', attrs: { x1: '4.22', y1: '4.22', x2: '5.64', y2: '5.64' } },
        { tag: 'line', attrs: { x1: '18.36', y1: '18.36', x2: '19.78', y2: '19.78' } },
        { tag: 'line', attrs: { x1: '1', y1: '12', x2: '3', y2: '12' } },
        { tag: 'line', attrs: { x1: '21', y1: '12', x2: '23', y2: '12' } },
        { tag: 'line', attrs: { x1: '4.22', y1: '19.78', x2: '5.64', y2: '18.36' } },
        { tag: 'line', attrs: { x1: '18.36', y1: '5.64', x2: '19.78', y2: '4.22' } },
      ],
      { fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    ),
  moon: () =>
    createSvgIcon(
      18,
      [{ tag: 'path', attrs: { d: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z' } }],
      { fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    ),
  edit: () =>
    createSvgIcon(
      16,
      [
        { tag: 'path', attrs: { d: 'M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7' } },
        { tag: 'path', attrs: { d: 'M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z' } },
      ],
      { fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    ),
};

function replaceChildIcon(button, iconNode) {
  button.replaceChildren(iconNode);
}

/**
 * Створює рендерер DOM для інтерфейсу плеєра.
 * @param {Record<string, HTMLElement>} dom
 */
export function createRenderer(dom) {
  let osdTimer = null;
  let lastPlayIconState = '';
  let lastMuteIconState = '';
  let lastFsIconState = '';
  let lastTheaterIconState = '';
  let lastHeaderThemeIconState = '';

  function syncRangeCssVars(rangeEl, value) {
    if (!rangeEl) return;
    rangeEl.value = String(value);
    rangeEl.style.setProperty('--attr-min', rangeEl.min || '0');
    rangeEl.style.setProperty('--attr-max', rangeEl.max || '100');
    rangeEl.style.setProperty('--control-value', String(value));
  }

  return {
    /**
     * Оголошує подію у #sr-announcer (aria-live="polite").
     * @param {string} message
     */
    announce(message) {
      if (!dom.srAnnouncer || !message) return;
      dom.srAnnouncer.textContent = '';
      window.requestAnimationFrame(() => {
        dom.srAnnouncer.textContent = message;
      });
    },

    /**
     * Показує короткий OSD-індикатор (750 мс) усередині відеосцени.
     * @param {string} text
     * @param {'center' | 'left' | 'right'} [position]
     */
    showOsd(text, position = 'center') {
      if (!dom.stageOsd) return;
      if (osdTimer) {
        clearTimeout(osdTimer);
        osdTimer = null;
      }
      dom.stageOsd.textContent = text;
      dom.stageOsd.dataset.position = position;
      dom.stageOsd.hidden = false;

      osdTimer = window.setTimeout(() => {
        dom.stageOsd.hidden = true;
        osdTimer = null;
      }, 750);
    },

    /**
     * Показує сповіщення Toast на 5000 мс із паузою таймера при hover/focus,
     * кнопкою закриття «×» та опційною кнопкою «Скасувати» (Undo).
     * @param {{ message: string, type?: 'status' | 'error' | 'success', undoLabel?: string, onUndo?: () => void, onDismiss?: () => void, duration?: number }} opts
     */
    showToast({
      message,
      type = 'status',
      undoLabel = '',
      onUndo = null,
      onDismiss = null,
      duration = 5000,
    }) {
      const container =
        document.fullscreenElement === dom.playerStage && dom.toastRegionFullscreen
          ? dom.toastRegionFullscreen
          : dom.toastRegion;
      if (!container) return;

      const toast = document.createElement('div');
      toast.className = 'toast';
      if (type === 'error') {
        toast.classList.add('toast--error');
        toast.setAttribute('role', 'alert');
      } else {
        if (type === 'success') toast.classList.add('toast--success');
        toast.setAttribute('role', 'status');
      }

      const msgEl = document.createElement('span');
      msgEl.className = 'toast-message';
      msgEl.textContent = message;
      toast.appendChild(msgEl);

      const actionsEl = document.createElement('div');
      actionsEl.className = 'toast-actions';

      let closed = false;
      let timerId = null;
      let remaining = duration;
      let startedAt = Date.now();

      const closeToast = (wasUndone = false) => {
        if (closed) return;
        closed = true;
        if (timerId) {
          clearTimeout(timerId);
          timerId = null;
        }
        toast.remove();
        if (!wasUndone && typeof onDismiss === 'function') {
          onDismiss();
        }
      };

      const startTimer = () => {
        if (closed) return;
        if (timerId) {
          clearTimeout(timerId);
          timerId = null;
        }
        startedAt = Date.now();
        timerId = window.setTimeout(() => closeToast(false), Math.max(remaining, 300));
      };

      const pauseTimer = () => {
        if (closed || !timerId) return;
        clearTimeout(timerId);
        timerId = null;
        remaining = Math.max(remaining - (Date.now() - startedAt), 500);
      };

      if (undoLabel && typeof onUndo === 'function') {
        const undoBtn = document.createElement('button');
        undoBtn.type = 'button';
        undoBtn.className = 'toast-undo-btn';
        undoBtn.textContent = undoLabel;
        undoBtn.addEventListener('click', () => {
          onUndo();
          closeToast(true);
        });
        actionsEl.appendChild(undoBtn);
      }

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'toast-close-btn';
      closeBtn.setAttribute('aria-label', 'Закрити сповіщення');
      closeBtn.appendChild(ICONS.close());
      closeBtn.addEventListener('click', () => closeToast(false));
      actionsEl.appendChild(closeBtn);

      toast.appendChild(actionsEl);
      toast.addEventListener('mouseenter', pauseTimer);
      toast.addEventListener('mouseleave', () => {
        if (!toast.contains(document.activeElement)) {
          startTimer();
        }
      });
      toast.addEventListener('focusin', pauseTimer);
      toast.addEventListener('focusout', (event) => {
        if (!toast.matches(':hover') && !toast.contains(event.relatedTarget)) {
          startTimer();
        }
      });

      container.appendChild(toast);
      startTimer();
    },

    renderLoading(isLoading) {
      if (dom.stageLoader) {
        dom.stageLoader.hidden = !isLoading;
      }
      if (dom.playerStage) {
        dom.playerStage.setAttribute('aria-busy', isLoading ? 'true' : 'false');
      }
    },

    renderError(message) {
      if (!dom.stageError || !dom.stageErrorDesc) return;
      if (!message) {
        dom.stageError.hidden = true;
        dom.stageErrorDesc.textContent = '';
        return;
      }
      dom.stageErrorDesc.textContent = message;
      dom.stageError.hidden = false;
    },

    renderVideoMeta(video, { duration, videoWidth, videoHeight, isAudio = false } = {}) {
      if (!video) {
        dom.videoTitle.textContent = 'Відео не обрано';
        dom.hudVideoTitle.textContent = '';
        dom.videoStats.replaceChildren();
        dom.videoDescription.textContent = 'Відкрийте локальний файл або додайте відео за посиланням.';
        return;
      }

      dom.videoTitle.textContent = video.title;
      dom.hudVideoTitle.textContent = video.title;
      dom.videoDescription.textContent = video.description || '';

      const statsFrag = document.createDocumentFragment();

      const sourceBadge = document.createElement('span');
      sourceBadge.className = 'meta-pill';
      sourceBadge.textContent = video.sourceLabel;
      statsFrag.appendChild(sourceBadge);

      const formatLabel = detectMediaFormat({ ...video, isAudio: Boolean(video.isAudio || isAudio) });
      if (formatLabel) {
        const formatBadge = document.createElement('span');
        formatBadge.className = 'meta-pill meta-pill--format';
        formatBadge.textContent = formatLabel;
        statsFrag.appendChild(formatBadge);
      }

      const durVal = Number.isFinite(duration) && duration > 0 ? duration : video.duration;
      if (Number.isFinite(durVal) && durVal > 0) {
        const durEl = document.createElement('span');
        durEl.textContent = `Тривалість: ${formatTime(durVal)}`;
        statsFrag.appendChild(durEl);
      }

      if (videoWidth > 0 && videoHeight > 0) {
        const resEl = document.createElement('span');
        resEl.textContent = `${videoWidth}×${videoHeight}`;
        statsFrag.appendChild(resEl);
      }

      if (video.subtitles && video.subtitles.length > 0) {
        const subEl = document.createElement('span');
        subEl.textContent = `Субтитри: ${video.subtitles.length}`;
        statsFrag.appendChild(subEl);
      }

      dom.videoStats.replaceChildren(statsFrag);
    },

    renderAudioMode(active, title = '', badge = '') {
      if (dom.playerStage) {
        dom.playerStage.dataset.audio = String(Boolean(active));
      }
      if (dom.audioStageCover) {
        dom.audioStageCover.hidden = !active;
      }
      if (dom.audioCoverTitle) {
        dom.audioCoverTitle.textContent = title || '';
      }
      if (dom.audioCoverBadge) {
        const cleanBadge = active && badge ? String(badge) : '';
        dom.audioCoverBadge.textContent = cleanBadge;
        dom.audioCoverBadge.hidden = !cleanBadge;
      }
    },

    renderRetroVideoMode(active, { width = 0, height = 0, badge = '' } = {}) {
      if (dom.retroCanvasWrap) {
        dom.retroCanvasWrap.hidden = !active;
      }
      if (dom.retroCanvas && active && width > 0 && height > 0) {
        if (dom.retroCanvas.width !== width) dom.retroCanvas.width = width;
        if (dom.retroCanvas.height !== height) dom.retroCanvas.height = height;
      }
      if (dom.retroCanvasBadge) {
        const cleanBadge = active && badge ? String(badge) : '';
        dom.retroCanvasBadge.textContent = cleanBadge;
        dom.retroCanvasBadge.hidden = !cleanBadge;
      }
    },

    showTapRipple(side, label) {
      const target = side === 'left' ? dom.tapRippleLeft : dom.tapRippleRight;
      if (!target) return;
      const span = target.querySelector('.tap-ripple-label');
      if (span) span.textContent = label;
      target.hidden = true;
      // Перезапуск CSS-анімації
      void target.offsetWidth;
      target.hidden = false;
      window.setTimeout(() => {
        target.hidden = true;
      }, 480);
    },

    renderSleepTimer({ mode, label }) {
      if (dom.settingsSleepGroup) {
        dom.settingsSleepGroup.querySelectorAll('input[name="sleep-timer"]').forEach((r) => {
          r.checked = r.value === mode;
        });
      }
      if (!dom.hudSleepBadge || !dom.hudSleepText) return;
      if (mode === 'off' || !label) {
        dom.hudSleepBadge.hidden = true;
        dom.hudSleepText.textContent = '';
      } else {
        dom.hudSleepBadge.hidden = false;
        dom.hudSleepText.textContent = label;
      }
    },

    renderHlsLevels(levels, currentLevel, { onSelect }) {
      if (!dom.settingsHlsSection || !dom.settingsHlsLevels) return;
      if (!Array.isArray(levels) || levels.length === 0) {
        dom.settingsHlsSection.hidden = true;
        dom.settingsHlsLevels.replaceChildren();
        return;
      }

      dom.settingsHlsSection.hidden = false;
      const frag = document.createDocumentFragment();
      const buildPill = (value, label, checked) => {
        const lbl = document.createElement('label');
        lbl.className = 'radio-pill';
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'hls-quality';
        input.value = String(value);
        input.checked = checked;
        input.addEventListener('change', () => {
          if (input.checked) onSelect(Number(value));
        });
        const span = document.createElement('span');
        span.className = 'radio-pill-label';
        span.textContent = label;
        lbl.append(input, span);
        return lbl;
      };

      frag.appendChild(buildPill(-1, 'Авто', currentLevel === -1));
      levels.forEach((lvl, idx) => {
        const label = lvl.height ? `${lvl.height}p` : `Рівень ${idx + 1}`;
        frag.appendChild(buildPill(idx, label, currentLevel === idx));
      });
      dom.settingsHlsLevels.replaceChildren(frag);
    },

    renderSubtitleOffset(offsetSeconds) {
      if (!dom.subOffsetValue) return;
      const val = Number.isFinite(offsetSeconds) ? offsetSeconds : 0;
      const formatted = val === 0 ? '0 с' : `${val > 0 ? '+' : '−'}${Math.abs(val).toFixed(2).replace('.', ',').replace(/,?0+$/, '')} с`;
      dom.subOffsetValue.textContent = formatted;
    },

    renderVisualSettings({ videoFit, brightness, contrast }) {
      if (dom.videoEl) {
        dom.videoEl.dataset.fit = videoFit || 'contain';
        dom.videoEl.style.filter =
          brightness === 100 && contrast === 100
            ? ''
            : `brightness(${brightness}%) contrast(${contrast}%)`;
      }
      dom.settingsFitGroup?.querySelectorAll('input[name="video-fit"]').forEach((r) => {
        r.checked = r.value === videoFit;
      });
      if (dom.rangeBrightness) {
        syncRangeCssVars(dom.rangeBrightness, brightness);
        dom.rangeBrightness.setAttribute('aria-valuetext', `${brightness}%`);
      }
      if (dom.valBrightness) dom.valBrightness.textContent = `${brightness}%`;
      if (dom.rangeContrast) {
        syncRangeCssVars(dom.rangeContrast, contrast);
        dom.rangeContrast.setAttribute('aria-valuetext', `${contrast}%`);
      }
      if (dom.valContrast) dom.valContrast.textContent = `${contrast}%`;
    },

    renderActiveChapter(video, activeIndex) {
      const chapters = video?.chapters || [];
      const current = activeIndex >= 0 ? chapters[activeIndex] : null;

      if (current) {
        dom.hudChapterSep.hidden = false;
        dom.hudChapterName.hidden = false;
        dom.hudChapterName.textContent = current.title;
      } else {
        dom.hudChapterSep.hidden = true;
        dom.hudChapterName.hidden = true;
        dom.hudChapterName.textContent = '';
      }

      if (dom.chaptersList) {
        const buttons = dom.chaptersList.querySelectorAll('.chapter-btn');
        buttons.forEach((btn, idx) => {
          const isCurrent = idx === activeIndex;
          if (isCurrent) {
            btn.setAttribute('aria-current', 'true');
          } else {
            btn.removeAttribute('aria-current');
          }
          const arrow = btn.querySelector('.chapter-active-arrow');
          if (arrow) arrow.hidden = !isCurrent;
        });
      }
    },

    renderPlayState({ paused, ended }) {
      dom.playerStage.dataset.paused = String(Boolean(paused));
      dom.playerStage.dataset.ended = String(Boolean(ended));

      const stateKey = ended ? 'ended' : paused ? 'paused' : 'playing';
      if (stateKey === lastPlayIconState) return;
      lastPlayIconState = stateKey;

      if (ended) {
        replaceChildIcon(dom.btnPlay, ICONS.replay(20));
        dom.btnPlay.setAttribute('aria-label', 'Переглянути знову');
        dom.btnPlay.title = 'Переглянути знову';

        replaceChildIcon(dom.bigPlayBtn, ICONS.replay(28));
        dom.bigPlayBtn.setAttribute('aria-label', 'Переглянути знову');
        dom.bigPlayBtn.title = 'Переглянути знову';
      } else if (paused) {
        replaceChildIcon(dom.btnPlay, ICONS.play(22));
        dom.btnPlay.setAttribute('aria-label', 'Відтворити');
        dom.btnPlay.title = 'Відтворити (Пробіл)';

        replaceChildIcon(dom.bigPlayBtn, ICONS.play(30));
        dom.bigPlayBtn.setAttribute('aria-label', 'Відтворити');
        dom.bigPlayBtn.title = 'Відтворити (Пробіл)';
      } else {
        replaceChildIcon(dom.btnPlay, ICONS.pause(22));
        dom.btnPlay.setAttribute('aria-label', 'Пауза');
        dom.btnPlay.title = 'Пауза (Пробіл)';

        replaceChildIcon(dom.bigPlayBtn, ICONS.pause(28));
        dom.bigPlayBtn.setAttribute('aria-label', 'Пауза');
        dom.bigPlayBtn.title = 'Пауза (Пробіл)';
      }
    },

    renderTimeAndSeek({ currentTime, duration, isLoading, isScrubbing }) {
      const hasDuration = !isLoading && Number.isFinite(duration) && duration > 0;
      const safeCurrent = hasDuration ? clamp(currentTime, 0, duration) : 0;

      if (!hasDuration) {
        dom.timeCurrent.textContent = '--:--';
        if (dom.timeDuration) {
          dom.timeDuration.textContent = '--:--';
        } else {
          dom.timeTotal.textContent = ' / --:--';
        }
        dom.timeDisplay.dataset.long = 'false';
        dom.timeDisplay.setAttribute('aria-label', 'Завантаження тривалості');
        if (dom.bookmarkCurrentTime) dom.bookmarkCurrentTime.textContent = '00:00';
        dom.seekbarInput.disabled = true;
        dom.seekbarInput.value = '0';
        dom.seekbarInput.setAttribute('aria-valuetext', '00:00 з 00:00');
        dom.seekbarProgress.style.setProperty('--progress-pct', '0%');
        return;
      }

      const curText = formatTime(safeCurrent);
      const durText = formatTime(duration);
      dom.timeCurrent.textContent = curText;
      if (dom.timeDuration) {
        dom.timeDuration.textContent = durText;
      } else {
        dom.timeTotal.textContent = ` / ${durText}`;
      }
      dom.timeDisplay.dataset.long = duration >= 3600 ? 'true' : 'false';
      dom.timeDisplay.setAttribute('aria-label', formatTimeRangeLabel(safeCurrent, duration));
      if (dom.bookmarkCurrentTime) {
        dom.bookmarkCurrentTime.textContent = curText;
      }

      dom.seekbarInput.disabled = false;

      if (!isScrubbing) {
        const pct = clamp((safeCurrent / duration) * 100, 0, 100);
        dom.seekbarInput.max = String(duration);
        dom.seekbarInput.value = String(safeCurrent);
        dom.seekbarInput.setAttribute('aria-valuetext', formatTimeRangeLabel(safeCurrent, duration));
        dom.seekbarProgress.style.setProperty('--progress-pct', `${pct}%`);
      }
    },

    renderScrubPreview({ time, duration }) {
      if (!Number.isFinite(duration) || duration <= 0) return;
      const clamped = clamp(time, 0, duration);
      const pct = clamp((clamped / duration) * 100, 0, 100);
      dom.seekbarProgress.style.setProperty('--progress-pct', `${pct}%`);
      dom.seekbarInput.setAttribute('aria-valuetext', formatTimeRangeLabel(clamped, duration));
      dom.timeCurrent.textContent = formatTime(clamped);
    },

    renderTooltip({ visible, xPx, wrapWidth, time, chapterTitle }) {
      if (!dom.seekbarTooltip) return;
      if (!visible) {
        dom.seekbarTooltip.hidden = true;
        return;
      }

      dom.seekbarTooltipTime.textContent = formatTime(time);
      if (chapterTitle) {
        dom.seekbarTooltipChapter.textContent = chapterTitle;
        dom.seekbarTooltipChapter.hidden = false;
      } else {
        dom.seekbarTooltipChapter.textContent = '';
        dom.seekbarTooltipChapter.hidden = true;
      }

      dom.seekbarTooltip.hidden = false;
      const tipWidth = dom.seekbarTooltip.offsetWidth || 64;
      const half = tipWidth / 2;
      const clampedX = clamp(xPx, half, Math.max(half, wrapWidth - half));
      dom.seekbarTooltip.style.left = `${clampedX}px`;
    },

    renderBuffered(buffered, duration) {
      if (!dom.seekbarBuffer) return;
      if (!buffered || !Number.isFinite(duration) || duration <= 0) {
        dom.seekbarBuffer.replaceChildren();
        return;
      }
      const frag = document.createDocumentFragment();
      for (let i = 0; i < buffered.length; i += 1) {
        const startPct = clamp((buffered.start(i) / duration) * 100, 0, 100);
        const endPct = clamp((buffered.end(i) / duration) * 100, 0, 100);
        if (endPct <= startPct) continue;
        const seg = document.createElement('span');
        seg.className = 'seekbar-buffer-segment';
        seg.style.left = `${startPct}%`;
        seg.style.width = `${endPct - startPct}%`;
        frag.appendChild(seg);
      }
      dom.seekbarBuffer.replaceChildren(frag);
    },

    renderSeekMarkers(video, bookmarks, duration) {
      if (!dom.seekbarChapters || !dom.seekbarBookmarks) return;
      if (!Number.isFinite(duration) || duration <= 0) {
        dom.seekbarChapters.replaceChildren();
        dom.seekbarBookmarks.replaceChildren();
        return;
      }

      const chFrag = document.createDocumentFragment();
      for (const ch of video?.chapters || []) {
        if (ch.time <= 0 || ch.time >= duration) continue;
        const pct = (ch.time / duration) * 100;
        const mark = document.createElement('span');
        mark.className = 'seekbar-chapter-mark';
        mark.style.left = `${pct}%`;
        chFrag.appendChild(mark);
      }
      dom.seekbarChapters.replaceChildren(chFrag);

      const bmFrag = document.createDocumentFragment();
      for (const bm of bookmarks || []) {
        if (bm.time < 0 || bm.time > duration) continue;
        const pct = clamp((bm.time / duration) * 100, 0, 100);
        const dot = document.createElement('span');
        dot.className = 'seekbar-bookmark-mark';
        dot.style.left = `${pct}%`;
        bmFrag.appendChild(dot);
      }
      dom.seekbarBookmarks.replaceChildren(bmFrag);
    },

    renderABLoop(abLoop, duration) {
      const { a, b } = abLoop || { a: null, b: null };
      const hasAny = a !== null || b !== null;

      // Кнопки у налаштуваннях
      dom.btnSetA.textContent = a !== null ? `A · ${formatTime(a)}` : 'Точка A';
      dom.btnSetA.dataset.active = String(a !== null);

      dom.btnSetB.textContent = b !== null ? `B · ${formatTime(b)}` : 'Точка B';
      dom.btnSetB.dataset.active = String(b !== null);

      dom.btnResetAb.disabled = !hasAny;

      // Бейдж у верхньому HUD (лише там, без дублювання у video-meta)
      if (!hasAny) {
        dom.hudAbBadge.hidden = true;
        dom.hudAbText.textContent = '';
      } else {
        dom.hudAbBadge.hidden = false;
        dom.hudAbText.textContent =
          b !== null
            ? `A–B: ${formatTime(a ?? 0)} – ${formatTime(b)}`
            : `Точка A: ${formatTime(a)}`;
      }

      // Діапазон на шкалі прогресу
      if (hasAny && Number.isFinite(duration) && duration > 0) {
        const startPct = clamp(((a ?? 0) / duration) * 100, 0, 100);
        const endPct = b !== null ? clamp((b / duration) * 100, startPct, 100) : startPct;
        dom.seekbarAbRange.hidden = false;
        dom.seekbarAbRange.style.setProperty('--ab-start', `${startPct}%`);
        dom.seekbarAbRange.style.setProperty('--ab-width', `${Math.max(endPct - startPct, 0)}%`);
        const pinB = dom.seekbarAbRange.querySelector('.seekbar-ab-pin--b');
        if (pinB) pinB.hidden = b === null;
      } else {
        dom.seekbarAbRange.hidden = true;
      }
    },

    renderVolume({ volume, muted }) {
      const effectivePct = muted ? 0 : Math.round(clamp(volume, 0, 1) * 100);
      syncRangeCssVars(dom.volumeRange, effectivePct);
      syncRangeCssVars(dom.volumeRangeMobile, effectivePct);
      dom.volumeRange?.setAttribute('aria-valuetext', `${effectivePct}%`);
      dom.volumeRangeMobile?.setAttribute('aria-valuetext', `${effectivePct}%`);

      const muteState = muted || effectivePct === 0 ? 'muted' : effectivePct < 50 ? 'low' : 'high';
      if (muteState !== lastMuteIconState) {
        lastMuteIconState = muteState;
        if (muteState === 'muted') {
          replaceChildIcon(dom.btnMute, ICONS.volMuted());
          dom.btnMute.setAttribute('aria-label', 'Увімкнути звук');
          dom.btnMute.title = 'Увімкнути звук (M)';
        } else if (muteState === 'low') {
          replaceChildIcon(dom.btnMute, ICONS.volLow());
          dom.btnMute.setAttribute('aria-label', 'Вимкнути звук');
          dom.btnMute.title = 'Вимкнути звук (M)';
        } else {
          replaceChildIcon(dom.btnMute, ICONS.volHigh());
          dom.btnMute.setAttribute('aria-label', 'Вимкнути звук');
          dom.btnMute.title = 'Вимкнути звук (M)';
        }
      }
    },

    renderSpeed(rate) {
      const formatted = formatSpeedUk(rate);
      if (rate !== 1) {
        dom.hudSpeedBadge.hidden = false;
        dom.hudSpeedBadge.textContent = formatted;
      } else {
        dom.hudSpeedBadge.hidden = true;
        dom.hudSpeedBadge.textContent = '';
      }

      const radios = dom.settingsSpeedGroup?.querySelectorAll('input[name="playback-rate"]');
      radios?.forEach((radio) => {
        radio.checked = Number(radio.value) === rate;
      });
    },

    renderLoop(loop) {
      if (dom.chkLoop) dom.chkLoop.checked = Boolean(loop);
    },

    renderSubtitles(activeCues, { size, bg, hidden } = {}) {
      if (!dom.subtitleLayer) return;
      if (size) dom.subtitleLayer.dataset.subSize = size;
      if (bg !== undefined) dom.subtitleLayer.dataset.subBg = String(bg);
      if (hidden !== undefined) dom.subtitleLayer.hidden = Boolean(hidden);

      if (!Array.isArray(activeCues) || activeCues.length === 0) {
        dom.subtitleLayer.replaceChildren();
        return;
      }

      const frag = document.createDocumentFragment();
      for (const cue of activeCues) {
        const cleaned = sanitizeCueText(cue?.text || '');
        if (!cleaned) continue;

        const span = document.createElement('span');
        span.className = 'subtitle-cue';
        const lines = cleaned.split('\n');
        lines.forEach((line, idx) => {
          if (idx > 0) span.appendChild(document.createElement('br'));
          span.appendChild(document.createTextNode(line));
        });
        frag.appendChild(span);
      }
      dom.subtitleLayer.replaceChildren(frag);
    },

    renderSubtitleControls(video, settings, { onSelectTrack }) {
      const tracks = video?.subtitles || [];
      const activeId = video?.activeSubtitleId || null;
      const hasTracks = tracks.length > 0;

      // Кнопка CC у HUD (сталий aria-label при aria-pressed, M-9)
      if (!hasTracks) {
        dom.btnCc.removeAttribute('aria-pressed');
        dom.btnCc.setAttribute('aria-label', 'Додати субтитри (.vtt, .srt)');
        dom.btnCc.title = 'Додати субтитри (.vtt, .srt)';
      } else {
        dom.btnCc.setAttribute('aria-pressed', activeId ? 'true' : 'false');
        dom.btnCc.setAttribute('aria-label', 'Субтитри');
        dom.btnCc.title = activeId ? 'Вимкнути субтитри (C)' : 'Увімкнути субтитри (C)';
      }

      // Радіо-список доріжок у #settings-popover (без <select>!)
      const frag = document.createDocumentFragment();

      const buildTrackOption = (value, label, checked) => {
        const row = document.createElement('label');
        row.className = 'radio-row';

        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'subtitle-track';
        input.value = value;
        input.checked = checked;
        input.addEventListener('change', () => {
          if (input.checked) onSelectTrack(value === 'off' ? null : value);
        });

        const span = document.createElement('span');
        span.className = 'radio-row-text';
        span.textContent = label;

        row.append(input, span);
        return row;
      };

      frag.appendChild(buildTrackOption('off', 'Вимкнено', !activeId));
      for (const track of tracks) {
        frag.appendChild(buildTrackOption(track.id, track.label, activeId === track.id));
      }
      dom.settingsSubtitleTracks.replaceChildren(frag);

      // Розмір і фон субтитрів
      dom.settingsPopover
        .querySelectorAll('input[name="subtitle-size"]')
        .forEach((r) => {
          r.checked = r.value === settings.subtitleSize;
        });
      dom.settingsPopover
        .querySelectorAll('input[name="subtitle-bg"]')
        .forEach((r) => {
          r.checked = r.value === String(settings.subtitleBg);
        });

      dom.subtitleLayer.dataset.subSize = settings.subtitleSize;
      dom.subtitleLayer.dataset.subBg = String(settings.subtitleBg);
    },

    renderPlaylist(state, { onSelect, onDelete }) {
      const { playlist, currentVideoId, settings } = state;
      dom.countPlaylist.textContent = String(playlist.length);
      dom.chkAutonext.checked = Boolean(settings.autonext);

      const currentIdx = playlist.findIndex((item) => item.id === currentVideoId);
      const disablePrev = playlist.length <= 1 || currentIdx <= 0;
      const disableNext = playlist.length <= 1 || currentIdx === -1 || currentIdx >= playlist.length - 1;

      dom.btnPrev.disabled = disablePrev;
      dom.btnNext.disabled = disableNext;
      dom.btnMobilePrev.disabled = disablePrev;
      dom.btnMobileNext.disabled = disableNext;

      if (playlist.length === 0) {
        dom.playlistList.replaceChildren();
        dom.playlistEmpty.hidden = false;
        return;
      }

      dom.playlistEmpty.hidden = true;
      const frag = document.createDocumentFragment();

      for (const item of playlist) {
        const isCurrent = item.id === currentVideoId;
        const li = document.createElement('li');
        li.className = 'playlist-item';
        li.dataset.current = String(isCurrent);

        const selectBtn = document.createElement('button');
        selectBtn.type = 'button';
        selectBtn.className = 'playlist-select-btn';
        if (isCurrent) selectBtn.setAttribute('aria-current', 'true');
        selectBtn.addEventListener('click', () => onSelect(item.id));

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'playlist-thumb-wrap';

        if (item.poster) {
          const img = document.createElement('img');
          img.className = 'playlist-thumb';
          img.src = item.poster;
          img.alt = '';
          img.loading = 'lazy';
          thumbWrap.appendChild(img);
        } else {
          thumbWrap.appendChild(ICONS.film());
        }

        if (isCurrent) {
          const nowBadge = document.createElement('span');
          nowBadge.className = 'playlist-now-badge';
          nowBadge.setAttribute('aria-hidden', 'true');
          nowBadge.appendChild(ICONS.play(16));
          thumbWrap.appendChild(nowBadge);
        }

        const info = document.createElement('div');
        info.className = 'playlist-item-info';

        const titleEl = document.createElement('span');
        titleEl.className = 'playlist-item-title';
        titleEl.textContent = item.title;

        const metaEl = document.createElement('span');
        metaEl.className = 'playlist-item-meta';

        const durSpan = document.createElement('span');
        durSpan.className = 'playlist-item-duration';
        durSpan.textContent =
          Number.isFinite(item.duration) && item.duration > 0 ? formatTime(item.duration) : '--:--';

        const srcSpan = document.createElement('span');
        srcSpan.textContent = item.sourceLabel;

        metaEl.append(durSpan, srcSpan);
        info.append(titleEl, metaEl);
        selectBtn.append(thumbWrap, info);
        li.appendChild(selectBtn);

        if (item.removable) {
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'item-delete-btn';
          delBtn.setAttribute('aria-label', `Видалити «${item.title}» із плейлиста`);
          delBtn.title = `Видалити «${item.title}» із плейлиста`;
          delBtn.appendChild(ICONS.trash());
          delBtn.addEventListener('click', (event) => {
            event.stopPropagation();
            onDelete(item.id);
          });
          li.appendChild(delBtn);
        }

        frag.appendChild(li);
      }

      dom.playlistList.replaceChildren(frag);
    },

    renderChapters(video, activeIndex, { onSeek }) {
      const chapters = video?.chapters || [];
      dom.countChapters.textContent = String(chapters.length);

      if (chapters.length === 0) {
        dom.chaptersList.replaceChildren();
        dom.chaptersEmpty.hidden = false;
        return;
      }

      dom.chaptersEmpty.hidden = true;
      const frag = document.createDocumentFragment();

      chapters.forEach((chapter, idx) => {
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chapter-btn';
        if (idx === activeIndex) {
          btn.setAttribute('aria-current', 'true');
        }
        btn.addEventListener('click', (event) => {
          onSeek(chapter.time, chapter.title);
          if (event.detail > 0) btn.blur();
        });

        const badge = document.createElement('span');
        badge.className = 'time-badge';
        badge.textContent = formatTime(chapter.time);

        const title = document.createElement('span');
        title.className = 'chapter-title';
        title.textContent = chapter.title;

        const arrow = document.createElement('span');
        arrow.className = 'chapter-active-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '▶';
        arrow.hidden = idx !== activeIndex;

        btn.append(badge, title, arrow);
        li.appendChild(btn);
        frag.appendChild(li);
      });

      dom.chaptersList.replaceChildren(frag);
    },

    renderBookmarks(bookmarks, { highlightId = null, onSeek, onEdit, onDelete }) {
      const list = bookmarks || [];
      dom.countBookmarks.textContent = String(list.length);
      if (dom.btnExportBookmarks) {
        dom.btnExportBookmarks.disabled = list.length === 0;
      }

      if (list.length === 0) {
        dom.bookmarksList.replaceChildren();
        dom.bookmarksEmpty.hidden = false;
        return;
      }

      dom.bookmarksEmpty.hidden = true;
      const frag = document.createDocumentFragment();

      for (const bm of list) {
        const li = document.createElement('li');
        li.className = 'bookmark-item';
        li.dataset.bookmarkId = bm.id;
        li.dataset.highlight = String(highlightId === bm.id);

        const jumpBtn = document.createElement('button');
        jumpBtn.type = 'button';
        jumpBtn.className = 'bookmark-jump-btn';
        jumpBtn.addEventListener('click', (event) => {
          onSeek(bm.time);
          if (event.detail > 0) jumpBtn.blur();
        });

        const timeBadge = document.createElement('span');
        timeBadge.className = 'time-badge bookmark-time-badge';
        timeBadge.textContent = formatTime(bm.time);

        const noteEl = document.createElement('span');
        noteEl.className = bm.note ? 'bookmark-note' : 'bookmark-note bookmark-note--empty';
        noteEl.textContent = bm.note || `Позначка на ${formatTime(bm.time)}`;

        jumpBtn.append(timeBadge, noteEl);

        const actionsWrap = document.createElement('div');
        actionsWrap.className = 'bookmark-item-actions';

        if (typeof onEdit === 'function') {
          const editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'item-edit-btn';
          editBtn.setAttribute('aria-label', `Редагувати нотатку на ${formatTime(bm.time)}`);
          editBtn.title = `Редагувати нотатку на ${formatTime(bm.time)}`;
          editBtn.appendChild(ICONS.edit());
          editBtn.addEventListener('click', (event) => {
            event.stopPropagation();
            onEdit(bm);
          });
          actionsWrap.appendChild(editBtn);
        }

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'item-delete-btn';
        delBtn.setAttribute('aria-label', `Видалити закладку на ${formatTime(bm.time)}`);
        delBtn.title = `Видалити закладку на ${formatTime(bm.time)}`;
        delBtn.appendChild(ICONS.trash());
        delBtn.addEventListener('click', (event) => {
          event.stopPropagation();
          onDelete(bm.id);
        });
        actionsWrap.appendChild(delBtn);

        li.append(jumpBtn, actionsWrap);
        frag.appendChild(li);
      }

      dom.bookmarksList.replaceChildren(frag);
    },

    renderTheme(theme, systemPrefersDark) {
      dom.settingsPopover
        .querySelectorAll('input[name="theme-mode"]')
        .forEach((radio) => {
          radio.checked = radio.value === theme;
        });

      if (dom.themeSystemHint) {
        if (theme === 'system') {
          dom.themeSystemHint.hidden = false;
          dom.themeSystemHint.textContent = systemPrefersDark
            ? 'Системна зараз: темна'
            : 'Системна зараз: світла';
        } else {
          dom.themeSystemHint.hidden = true;
          dom.themeSystemHint.textContent = '';
        }
      }

      if (dom.btnHeaderTheme) {
        const effectiveDark = theme === 'dark' || (theme === 'system' && systemPrefersDark);
        const iconKey = effectiveDark ? 'sun' : 'moon';
        const label = effectiveDark ? 'Увімкнути світлу тему' : 'Увімкнути темну тему';
        dom.btnHeaderTheme.setAttribute('aria-label', label);
        dom.btnHeaderTheme.title = label;
        if (iconKey !== lastHeaderThemeIconState) {
          lastHeaderThemeIconState = iconKey;
          replaceChildIcon(dom.btnHeaderTheme, effectiveDark ? ICONS.sun() : ICONS.moon());
        }
      }
    },

    renderPiPState({ supported, active }) {
      if (!dom.btnPip || !dom.btnMobilePip) return;
      dom.btnPip.hidden = !supported;
      dom.btnMobilePip.hidden = !supported;

      dom.btnPip.setAttribute('aria-pressed', active ? 'true' : 'false');
      dom.btnPip.setAttribute('aria-label', 'Картинка в картинці');
      dom.btnPip.title = active ? 'Закрити «Картинку в картинці» (P)' : 'Картинка в картинці (P)';
      dom.btnMobilePip.textContent = active
        ? 'Закрити «Картинку в картинці»'
        : 'Картинка в картинці';
    },

    renderTheaterState(active) {
      dom.workspace.dataset.theater = String(Boolean(active));
      dom.btnTheater.setAttribute('aria-pressed', active ? 'true' : 'false');
      dom.btnTheater.setAttribute('aria-label', 'Режим театру');
      dom.btnTheater.title = active ? 'Вимкнути режим театру (T)' : 'Увімкнути режим театру (T)';

      const key = active ? 'on' : 'off';
      if (key !== lastTheaterIconState) {
        lastTheaterIconState = key;
        replaceChildIcon(dom.btnTheater, active ? ICONS.theaterOn() : ICONS.theaterOff());
      }
    },

    renderFullscreenState(active) {
      dom.btnFullscreen.setAttribute(
        'aria-label',
        active ? 'Вийти з повного екрана' : 'На весь екран',
      );
      dom.btnFullscreen.title = active ? 'Вийти з повного екрана (F)' : 'На весь екран (F)';

      const key = active ? 'on' : 'off';
      if (key !== lastFsIconState) {
        lastFsIconState = key;
        replaceChildIcon(dom.btnFullscreen, active ? ICONS.fsExit() : ICONS.fsEnter());
      }
    },

    renderAutonext({ visible, secondsLeft, nextVideo }) {
      dom.playerStage.dataset.autonext = String(Boolean(visible));
      if (!visible || !nextVideo) {
        dom.autonextCard.hidden = true;
        return;
      }
      dom.autonextCard.hidden = false;
      dom.autonextHeading.textContent = `Наступне відео через ${secondsLeft} с`;
      dom.autonextTitle.textContent = nextVideo.title;

      if (nextVideo.poster) {
        dom.autonextThumb.src = nextVideo.poster;
        dom.autonextThumb.hidden = false;
      } else {
        dom.autonextThumb.hidden = true;
        dom.autonextThumb.removeAttribute('src');
      }
    },

    /**
     * Безпечно рендерить таблицю живої діагностики кодеків і форматів (0 innerHTML).
     * @param {Array<{ name: string, details: string, status: 'supported' | 'partial' | 'unsupported', statusText: string }>} rows
     */
    renderFormatsDiagnostics(rows) {
      if (!dom.formatsTableBody) return;
      const frag = document.createDocumentFragment();
      for (const row of rows || []) {
        const tr = document.createElement('tr');

        const th = document.createElement('th');
        th.scope = 'row';
        th.textContent = row.name;

        const detailsTd = document.createElement('td');
        detailsTd.textContent = row.details;

        const statusTd = document.createElement('td');
        const badge = document.createElement('span');
        const level =
          row.status === 'supported' || row.status === 'partial' || row.status === 'unsupported'
            ? row.status
            : 'unsupported';
        badge.className = `format-status-badge format-status-badge--${level}`;
        badge.textContent = row.statusText;
        statusTd.appendChild(badge);

        tr.append(th, detailsTd, statusTd);
        frag.appendChild(tr);
      }
      dom.formatsTableBody.replaceChildren(frag);
    },
  };
}
