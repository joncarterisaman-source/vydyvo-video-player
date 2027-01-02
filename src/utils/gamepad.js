/**
 * Підтримка Gamepad API (Xbox / PlayStation / Steam Deck / Nintendo Switch) для «Видиво».
 * 0% навантаження на CPU без підключеного геймпада: опитування (requestAnimationFrame)
 * запускається лише після події `gamepadconnected` і зупиняється на `gamepaddisconnected`.
 */

export const DEFAULT_GAMEPAD_DEBOUNCE_MS = 220;

export const GAMEPAD_BUTTON_ACTIONS = Object.freeze({
  0: 'togglePlay',      // A / Cross
  2: 'toggleSubtitles', // X / Square
  3: 'toggleFullscreen',// Y / Triangle
  4: 'prevVideo',       // LB / L1
  5: 'nextVideo',       // RB / R1
  9: 'toggleShortcuts', // Start / Menu
  12: 'volumeUp',       // D-Pad Up (+10%)
  13: 'volumeDown',     // D-Pad Down (-10%)
  14: 'seekBackward',   // D-Pad Left (-10 с)
  15: 'seekForward',    // D-Pad Right (+10 с)
});

/**
 * Чиста функція визначення дій за станом кнопок геймпада з урахуванням debounce.
 * @param {ArrayLike<{ pressed?: boolean, value?: number } | null>} buttons
 * @param {Map<number, number>} lastTriggeredAt
 * @param {number} nowMs
 * @param {number} [debounceMs]
 * @returns {string[]}
 */
export function collectTriggeredGamepadActions(
  buttons,
  lastTriggeredAt,
  nowMs,
  debounceMs = DEFAULT_GAMEPAD_DEBOUNCE_MS,
) {
  if (!buttons || typeof buttons.length !== 'number') return [];
  const triggered = [];

  for (const [idxStr, actionName] of Object.entries(GAMEPAD_BUTTON_ACTIONS)) {
    const idx = Number(idxStr);
    const btn = buttons[idx];
    const isPressed = Boolean(btn && (btn.pressed || (typeof btn.value === 'number' && btn.value > 0.5)));

    if (!isPressed) continue;

    const prevTime = lastTriggeredAt.get(idx) ?? -Infinity;
    if (nowMs - prevTime >= debounceMs) {
      lastTriggeredAt.set(idx, nowMs);
      triggered.push(actionName);
    }
  }

  return triggered;
}

/**
 * Створює контролер геймпада з автоматичним запуском/зупинкою опитування.
 * @param {Record<string, () => void>} handlers
 * @param {{ debounceMs?: number }} [options]
 * @returns {{ start: () => void, destroy: () => void }}
 */
export function createGamepadController(handlers = {}, options = {}) {
  const debounceMs = Number(options.debounceMs) > 0 ? Number(options.debounceMs) : DEFAULT_GAMEPAD_DEBOUNCE_MS;
  const abortController = new AbortController();
  const { signal } = abortController;
  const lastTriggeredAt = new Map();

  let rafId = null;
  let started = false;

  function hasConnectedGamepad() {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return false;
    }
    const pads = navigator.getGamepads();
    if (!pads) return false;
    for (let i = 0; i < pads.length; i += 1) {
      if (pads[i] && pads[i].connected) return true;
    }
    return false;
  }

  function stopPolling() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function poll() {
    if (!hasConnectedGamepad()) {
      rafId = null;
      return;
    }

    const pads = navigator.getGamepads();
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();

    for (let i = 0; i < pads.length; i += 1) {
      const pad = pads[i];
      if (!pad || !pad.connected || !pad.buttons) continue;

      const actions = collectTriggeredGamepadActions(pad.buttons, lastTriggeredAt, now, debounceMs);
      for (const action of actions) {
        if (typeof handlers[action] === 'function') {
          handlers[action]();
        }
      }
    }

    rafId = window.requestAnimationFrame(poll);
  }

  function startPolling() {
    if (rafId !== null) return;
    if (!hasConnectedGamepad()) return;
    rafId = window.requestAnimationFrame(poll);
  }

  function start() {
    if (started || typeof window === 'undefined') return;
    started = true;

    window.addEventListener(
      'gamepadconnected',
      () => {
        startPolling();
      },
      { signal },
    );

    window.addEventListener(
      'gamepaddisconnected',
      () => {
        if (!hasConnectedGamepad()) {
          stopPolling();
          lastTriggeredAt.clear();
        }
      },
      { signal },
    );

    // Якщо геймпад уже був підключений до відкриття сторінки
    if (hasConnectedGamepad()) {
      startPolling();
    }
  }

  function destroy() {
    stopPolling();
    abortController.abort();
    lastTriggeredAt.clear();
    started = false;
  }

  return { start, destroy };
}
