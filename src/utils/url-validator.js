/**
 * Сувора валідація посилань для відкриття відеопотоків за URL.
 * Дозволяє виключно протоколи http: та https:, блокує javascript:, data:, file:, vbscript: тощо.
 */

export const URL_ERROR_MESSAGES = {
  empty: 'Введіть посилання на відеофайл.',
  invalid: 'Введіть коректне посилання, що починається з http:// або https://.',
  unsafe_protocol:
    'Цей тип посилань не підтримується з міркувань безпеки. Використовуйте http:// або https://.',
};

const DANGEROUS_PROTOCOL_RE = /^(?:javascript|data|vbscript|file|blob|about|mailto|tel|ftp):/i;

/**
 * Валідує посилання, введене користувачем.
 * @param {string} rawInput
 * @returns {{ valid: boolean, url?: string, errorCode?: 'empty' | 'invalid' | 'unsafe_protocol', errorMessage?: string }}
 */
export function validateVideoUrl(rawInput) {
  if (typeof rawInput !== 'string') {
    return {
      valid: false,
      errorCode: 'empty',
      errorMessage: URL_ERROR_MESSAGES.empty,
    };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      errorCode: 'empty',
      errorMessage: URL_ERROR_MESSAGES.empty,
    };
  }

  // Явна перевірка небезпечних схем до парсингу URL (включно з пробілами/контрольними символами)
  const strippedControl = trimmed.replace(/[\u0000-\u001f\u007f\s]+/g, '');
  if (DANGEROUS_PROTOCOL_RE.test(strippedControl)) {
    return {
      valid: false,
      errorCode: 'unsafe_protocol',
      errorMessage: URL_ERROR_MESSAGES.unsafe_protocol,
    };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      errorCode: 'invalid',
      errorMessage: URL_ERROR_MESSAGES.invalid,
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      valid: false,
      errorCode: 'unsafe_protocol',
      errorMessage: URL_ERROR_MESSAGES.unsafe_protocol,
    };
  }

  if (!parsed.hostname) {
    return {
      valid: false,
      errorCode: 'invalid',
      errorMessage: URL_ERROR_MESSAGES.invalid,
    };
  }

  return {
    valid: true,
    url: parsed.href,
  };
}

/**
 * Формує читабельну назву відео з URL, якщо користувач не вказав власну.
 * @param {string} urlString
 * @returns {string}
 */
export function deriveTitleFromUrl(urlString) {
  try {
    const parsed = new URL(urlString);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const last = segments.length > 0 ? segments[segments.length - 1] : parsed.hostname;
    const decoded = decodeURIComponent(last);
    const withoutExt = decoded.replace(
      /\.(mp4|webm|ogg|ogv|mov|mkv|m4v|avi|ts|m2ts|m3u8|mpd|flv|wmv|vob|3gp|mp3|flac|wav|m4a|opus)$/i,
      '',
    );
    const cleaned = withoutExt.replace(/[_-]+/g, ' ').trim();
    return cleaned || parsed.hostname || 'Відео за посиланням';
  } catch {
    return 'Відео за посиланням';
  }
}
