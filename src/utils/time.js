/**
 * Утиліти для форматування та розбору часу й швидкості відтворення.
 */

/**
 * Обмежує число діапазоном [min, max].
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * Форматує секунди у рядок MM:SS або H:MM:SS.
 * Для некоректних або від’ємних значень повертає «00:00» (або «--:--», якщо передано allowPlaceholder).
 * @param {number} seconds
 * @param {{ allowPlaceholder?: boolean }} [options]
 * @returns {string}
 */
export function formatTime(seconds, options = {}) {
  const { allowPlaceholder = false } = options;
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return allowPlaceholder ? '--:--' : '00:00';
  }

  const totalSeconds = Math.floor(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  const paddedSecs = String(secs).padStart(2, '0');
  if (hours > 0) {
    const paddedMins = String(minutes).padStart(2, '0');
    return `${hours}:${paddedMins}:${paddedSecs}`;
  }

  const paddedMins = String(minutes).padStart(2, '0');
  return `${paddedMins}:${paddedSecs}`;
}

/**
 * Форматує швидкість відтворення за українським правописом (десяткова кома, напр. «1,5×», «1×»).
 * @param {number} rate
 * @returns {string}
 */
export function formatSpeedUk(rate) {
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
    return '1×';
  }
  const normalized = Number(rate.toFixed(2));
  return `${String(normalized).replace('.', ',')}×`;
}

/**
 * Розбирає таймкод у секунди.
 * Підтримує формати:
 * - HH:MM:SS.mmm / HH:MM:SS,mmm
 * - MM:SS.mmm / MM:SS,mmm / MM:SS
 * - SS.mmm / SS
 * @param {string} input
 * @returns {number | null}
 */
export function parseTimecode(input) {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  const normalized = trimmed.replace(',', '.');

  // HH:MM:SS(.mmm) або MM:SS(.mmm)
  const parts = normalized.split(':');
  if (parts.length === 3) {
    if (!/^\d{1,3}$/.test(parts[0]) || !/^\d{1,2}$/.test(parts[1]) || !/^\d{1,2}(\.\d{1,3})?$/.test(parts[2])) {
      return null;
    }
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    const s = Number(parts[2]);
    if (m >= 60 || s >= 60) return null;
    return h * 3600 + m * 60 + s;
  }

  if (parts.length === 2) {
    if (!/^\d{1,3}$/.test(parts[0]) || !/^\d{1,2}(\.\d{1,3})?$/.test(parts[1])) {
      return null;
    }
    const m = Number(parts[0]);
    const s = Number(parts[1]);
    if (s >= 60) return null;
    return m * 60 + s;
  }

  if (parts.length === 1 && /^\d+(\.\d{1,3})?$/.test(parts[0])) {
    return Number(parts[0]);
  }

  return null;
}

/**
 * Формує текстове значення прогресу для aria-valuetext («00:12 з 03:45»).
 * @param {number} current
 * @param {number} duration
 * @returns {string}
 */
export function formatTimeRangeLabel(current, duration) {
  const cur = formatTime(current);
  const dur = Number.isFinite(duration) && duration > 0 ? formatTime(duration) : '00:00';
  return `${cur} з ${dur}`;
}
