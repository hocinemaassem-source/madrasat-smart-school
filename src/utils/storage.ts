import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

const memoryCache = new Map<string, string>();
let hydrated = false;

function hasLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function isNativePreferencesAvailable(): boolean {
  try {
    return Capacitor.isNativePlatform() || typeof Preferences?.get === 'function';
  } catch {
    return false;
  }
}

/**
 * Hydrate in-memory cache and localStorage mirror from @capacitor/preferences.
 * Call early on app startup so synchronous readers get native-persisted values
 * even after Android WebView cache clears.
 */
export async function hydrateStorage(knownKeys: string[] = []): Promise<void> {
  if (hydrated) return;
  hydrated = true;

  if (!isNativePreferencesAvailable()) return;

  try {
    const { keys } = await Preferences.keys();
    const allKeys = Array.from(new Set([...(keys || []), ...knownKeys]));

    await Promise.all(
      allKeys.map(async (key) => {
        try {
          const { value } = await Preferences.get({ key });
          if (value !== null && value !== undefined) {
            memoryCache.set(key, value);
            if (hasLocalStorage()) {
              window.localStorage.setItem(key, value);
            }
          } else if (hasLocalStorage()) {
            // Migrate existing localStorage value into native Preferences
            const lsVal = window.localStorage.getItem(key);
            if (lsVal !== null) {
              memoryCache.set(key, lsVal);
              await Preferences.set({ key, value: lsVal });
            }
          }
        } catch {
          // Ignore individual key read failures
        }
      })
    );
  } catch {
    // Fallback silently to localStorage/memory
  }
}

export async function getItem(key: string): Promise<string | null> {
  if (isNativePreferencesAvailable()) {
    try {
      const { value } = await Preferences.get({ key });
      if (value !== null && value !== undefined) {
        memoryCache.set(key, value);
        if (hasLocalStorage()) {
          try {
            window.localStorage.setItem(key, value);
          } catch {
            // ignore quota errors
          }
        }
        return value;
      }
    } catch {
      // fall through to localStorage
    }
  }

  if (memoryCache.has(key)) {
    return memoryCache.get(key) ?? null;
  }

  if (hasLocalStorage()) {
    try {
      const lsVal = window.localStorage.getItem(key);
      if (lsVal !== null) {
        memoryCache.set(key, lsVal);
        return lsVal;
      }
    } catch {
      // ignore
    }
  }

  return null;
}

export async function setItem(key: string, value: string): Promise<void> {
  const str = String(value);
  memoryCache.set(key, str);

  if (hasLocalStorage()) {
    try {
      window.localStorage.setItem(key, str);
    } catch {
      // ignore
    }
  }

  if (isNativePreferencesAvailable()) {
    try {
      await Preferences.set({ key, value: str });
    } catch {
      // ignore
    }
  }
}

export async function removeItem(key: string): Promise<void> {
  memoryCache.delete(key);

  if (hasLocalStorage()) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }

  if (isNativePreferencesAvailable()) {
    try {
      await Preferences.remove({ key });
    } catch {
      // ignore
    }
  }
}

export function getItemSync(key: string): string | null {
  if (memoryCache.has(key)) {
    return memoryCache.get(key) ?? null;
  }
  if (hasLocalStorage()) {
    try {
      const val = window.localStorage.getItem(key);
      if (val !== null) {
        memoryCache.set(key, val);
      }
      return val;
    } catch {
      return null;
    }
  }
  return null;
}

export function setItemSync(key: string, value: string): void {
  const str = String(value);
  memoryCache.set(key, str);

  if (hasLocalStorage()) {
    try {
      window.localStorage.setItem(key, str);
    } catch {
      // ignore
    }
  }

  if (isNativePreferencesAvailable()) {
    void Preferences.set({ key, value: str }).catch(() => {});
  }
}

export function removeItemSync(key: string): void {
  memoryCache.delete(key);

  if (hasLocalStorage()) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }

  if (isNativePreferencesAvailable()) {
    void Preferences.remove({ key }).catch(() => {});
  }
}

export async function getJSON<T>(key: string, fallback: T): Promise<T> {
  const raw = await getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function setJSON<T>(key: string, value: T): Promise<void> {
  await setItem(key, JSON.stringify(value));
}

export const storage = {
  hydrate: hydrateStorage,
  getItem,
  setItem,
  removeItem,
  getItemSync,
  setItemSync,
  removeItemSync,
  getJSON,
  setJSON,
};

export default storage;
