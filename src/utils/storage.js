/**
 * Безпечна обгортка над localStorage із try/catch та резервним збереженням у пам’яті
 * (для приватного режиму браузера, блокування сховища або перевищення квоти).
 */

/**
 * Створює безпечний адаптер сховища.
 * @param {Storage | null} [backend]
 */
export function createStorage(backend) {
  const memoryFallback = new Map();

  function resolveBackend() {
    if (backend !== undefined) return backend;
    try {
      return typeof globalThis !== 'undefined' && globalThis.localStorage
        ? globalThis.localStorage
        : null;
    } catch {
      return null;
    }
  }

  return {
    /**
     * @param {string} key
     * @returns {string | null}
     */
    getItem(key) {
      const store = resolveBackend();
      if (store) {
        try {
          const value = store.getItem(key);
          if (value !== null) return value;
        } catch {
          // Фолбек до пам’яті
        }
      }
      return memoryFallback.has(key) ? memoryFallback.get(key) : null;
    },

    /**
     * @param {string} key
     * @param {string} value
     * @returns {boolean}
     */
    setItem(key, value) {
      const strValue = String(value);
      memoryFallback.set(key, strValue);
      const store = resolveBackend();
      if (store) {
        try {
          store.setItem(key, strValue);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    },

    /**
     * @param {string} key
     * @returns {boolean}
     */
    removeItem(key) {
      memoryFallback.delete(key);
      const store = resolveBackend();
      if (store) {
        try {
          store.removeItem(key);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    },

    /**
     * @template T
     * @param {string} key
     * @param {T} fallback
     * @returns {T}
     */
    getJson(key, fallback) {
      const raw = this.getItem(key);
      if (raw === null) return fallback;
      try {
        return JSON.parse(raw);
      } catch {
        return fallback;
      }
    },

    /**
     * @param {string} key
     * @param {unknown} value
     * @returns {boolean}
     */
    setJson(key, value) {
      try {
        const serialized = JSON.stringify(value);
        return this.setItem(key, serialized);
      } catch {
        return false;
      }
    },
  };
}

export const defaultStorage = createStorage();
