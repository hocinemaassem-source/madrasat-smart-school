// Remote App Control & Force Update Lock Service
// - Static GitHub Raw JSON config (zero backend cost)
// - Semantic version comparison (APP_VERSION vs minVersion)
// - 5-second fetch timeout with cache-busting (?t=Date.now())
// - Persists lock state in localStorage so disabling Wi-Fi/data cannot bypass an active lock
// - Leaves offline-first usage 100% uninterrupted when up-to-date & unlocked

import { Capacitor, registerPlugin } from '@capacitor/core';
import { getItemSync, removeItemSync, setItemSync } from '../utils/storage';

export const APP_VERSION = '4.1.0';

export const CONTROL_CONFIG_URL =
  'https://raw.githubusercontent.com/hocinemaassem-source/madrasat-smart-school/main/app-control.json';

const STORAGE_LOCK_KEY = 'madrasat_remote_lock_v1';
const FETCH_TIMEOUT_MS = 5000;

const KioskLock = registerPlugin('KioskLock');

const DEFAULT_LOCK_PAYLOAD = {
  minVersion: APP_VERSION,
  latestVersion: APP_VERSION,
  forceLock: false,
  title: 'تحديث جديد متوفر',
  message: 'يرجى تحميل وتثبيت التحديث الجديد لمواصلة استخدام تطبيق مدرسة أم عبد الرحمان.',
  updateUrl: 'https://github.com/hocinemaassem-source/madrasat-smart-school/releases/latest',
};

/**
 * Compares two semantic version strings (e.g. "3.4.0" vs "3.10.0").
 * Returns -1 if a < b, 0 if a === b, 1 if a > b.
 */
export function compareSemver(a, b) {
  const parse = (v) =>
    String(v || '0.0.0')
      .replace(/^v/i, '')
      .split('.')
      .slice(0, 3)
      .map((n) => {
        const num = parseInt(n, 10);
        return Number.isFinite(num) ? num : 0;
      });

  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va < vb) return -1;
    if (va > vb) return 1;
  }
  return 0;
}

/**
 * Determines whether the app must be locked for the given remote config payload.
 */
export function shouldLockForConfig(config, currentVersion = APP_VERSION) {
  if (!config || typeof config !== 'object') return false;
  if (config.forceLock === true) return true;
  if (config.minVersion && compareSemver(currentVersion, config.minVersion) < 0) return true;
  return false;
}

/**
 * Reads any persisted lock state synchronously on startup.
 * Automatically clears stale locks if the newly installed APK already satisfies
 * APP_VERSION >= minVersion and forceLock was false!
 */
export function getPersistedLockState() {
  if (typeof window === 'undefined') return { locked: false, config: null };
  try {
    const raw = getItemSync(STORAGE_LOCK_KEY);
    if (!raw) return { locked: false, config: null };
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.locked || !parsed.config) {
      return { locked: false, config: null };
    }
    // If user installed a newer APK that satisfies minVersion (and it wasn't a manual forceLock), unlock immediately!
    if (!shouldLockForConfig(parsed.config, APP_VERSION)) {
      clearPersistedLockState();
      return { locked: false, config: null };
    }
    return { locked: true, config: { ...DEFAULT_LOCK_PAYLOAD, ...parsed.config } };
  } catch (_) {
    return { locked: false, config: null };
  }
}

export function savePersistedLockState(config) {
  if (typeof window === 'undefined') return;
  try {
    setItemSync(
      STORAGE_LOCK_KEY,
      JSON.stringify({
        locked: true,
        config: { ...DEFAULT_LOCK_PAYLOAD, ...config },
        savedAt: new Date().toISOString(),
      })
    );
  } catch (_) {}
}

export function clearPersistedLockState() {
  if (typeof window === 'undefined') return;
  try {
    removeItemSync(STORAGE_LOCK_KEY);
  } catch (_) {}
}

/**
 * Fetches CONTROL_CONFIG_URL with a 5-second timeout and cache-busting query param.
 * Updates persisted lock state accordingly and returns { locked, config, offline, error }.
 */
export async function checkRemoteControl() {
  const persisted = getPersistedLockState();
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller
    ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
    : null;

  try {
    const sep = CONTROL_CONFIG_URL.includes('?') ? '&' : '?';
    const url = `${CONTROL_CONFIG_URL}${sep}t=${Date.now()}`;
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller ? controller.signal : undefined,
    });
    if (timeoutId) clearTimeout(timeoutId);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();
    const config = { ...DEFAULT_LOCK_PAYLOAD, ...data };
    const locked = shouldLockForConfig(config, APP_VERSION);

    if (locked) {
      savePersistedLockState(config);
      return { locked: true, config, offline: false, error: null };
    }

    clearPersistedLockState();
    return { locked: false, config, offline: false, error: null };
  } catch (err) {
    if (timeoutId) clearTimeout(timeoutId);
    // Offline or timeout:
    // - If already locked in localStorage -> STAY LOCKED (cannot bypass by disabling Wi-Fi!)
    // - If not locked -> allow normal offline-first usage seamlessly
    return {
      locked: persisted.locked,
      config: persisted.config,
      offline: true,
      error: err?.name === 'AbortError' ? 'timeout' : String(err?.message || err),
    };
  }
}

/**
 * Opens the update URL in the external system browser (Android Intent / Web new tab).
 */
export async function openUpdateUrl(url) {
  const target = (url || DEFAULT_LOCK_PAYLOAD.updateUrl).trim();
  if (!target) return false;

  if (Capacitor.isNativePlatform()) {
    try {
      const res = await KioskLock.openExternalUrl({ url: target });
      if (res?.opened) return true;
    } catch (err) {
      console.warn('[RemoteControl] Native openExternalUrl fallback:', err);
    }
  }

  try {
    window.open(target, '_blank', 'noopener,noreferrer');
    return true;
  } catch (_) {
    return false;
  }
}
