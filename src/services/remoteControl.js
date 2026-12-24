// Remote App Control & Force Update Lock Service
// - Static GitHub Raw JSON config (zero backend cost)
// - Reads APP_VERSION directly from package.json so it never goes stale
// - Supports: minVersion, latestVersion, updateUrl, forceLock,
//             maintenanceMode, maintenanceMessage, broadcastMessage
// - Only fetches when online; never breaks offline-first usage
// - Persists lock state in Capacitor Preferences / localStorage so disabling Wi-Fi cannot bypass an active lock

import { Capacitor, registerPlugin } from '@capacitor/core';
import pkg from '../../package.json';
import { getItemSync, removeItemSync, setItemSync } from '../utils/storage';

export const APP_VERSION = pkg.version || '4.3.3';

export const CONTROL_CONFIG_URL =
  'https://raw.githubusercontent.com/hocinemaassem-source/madrasat-smart-school/main/app-control.json';

export const CONTROL_CONFIG_EDIT_URL =
  'https://github.com/hocinemaassem-source/madrasat-smart-school/blob/main/app-control.json';

const STORAGE_LOCK_KEY = 'madrasat_remote_lock_v1';
const STORAGE_DISMISSED_BROADCAST_KEY = 'madrasat_dismissed_broadcast_v1';
const STORAGE_DISMISSED_UPDATE_KEY = 'madrasat_dismissed_optional_update_v1';
const FETCH_TIMEOUT_MS = 5000;

const KioskLock = registerPlugin('KioskLock');

const DEFAULT_LOCK_PAYLOAD = {
  minVersion: APP_VERSION,
  latestVersion: APP_VERSION,
  forceLock: false,
  maintenanceMode: false,
  maintenanceMessage: 'التطبيق في صيانة مؤقتة، سنعود للعمل قريباً إن شاء الله.',
  title: 'تحديث جديد متوفر',
  message: 'يرجى تحميل وتثبيت التحديث الجديد لمواصلة استخدام تطبيق مدرسة أم عبد الرحمان.',
  broadcastMessage: '',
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
 * Determines lock reason ('maintenance' | 'force' | 'update' | null).
 */
export function getLockReasonForConfig(config, currentVersion = APP_VERSION) {
  if (!config || typeof config !== 'object') return null;
  if (config.maintenanceMode === true) return 'maintenance';
  if (config.forceLock === true) return 'force';
  if (config.minVersion && compareSemver(currentVersion, config.minVersion) < 0) return 'update';
  return null;
}

/**
 * Determines whether the app must be locked for the given remote config payload.
 */
export function shouldLockForConfig(config, currentVersion = APP_VERSION) {
  return getLockReasonForConfig(config, currentVersion) !== null;
}

/**
 * Returns true if a newer optional version is available (without locking).
 */
export function isOptionalUpdateAvailable(config, currentVersion = APP_VERSION) {
  if (!config || typeof config !== 'object') return false;
  if (shouldLockForConfig(config, currentVersion)) return false;
  if (!config.latestVersion) return false;
  return compareSemver(currentVersion, config.latestVersion) < 0;
}

export function getActiveBroadcastMessage(config) {
  const msg = String(config?.broadcastMessage || '').trim();
  if (!msg) return '';
  if (typeof window !== 'undefined') {
    const dismissed = getItemSync(STORAGE_DISMISSED_BROADCAST_KEY);
    if (dismissed === msg) return '';
  }
  return msg;
}

export function dismissBroadcastMessage(message) {
  const msg = String(message || '').trim();
  if (!msg || typeof window === 'undefined') return;
  try {
    setItemSync(STORAGE_DISMISSED_BROADCAST_KEY, msg);
  } catch (_) {}
}

export function isOptionalUpdateDismissed(latestVersion) {
  if (!latestVersion || typeof window === 'undefined') return false;
  return getItemSync(STORAGE_DISMISSED_UPDATE_KEY) === String(latestVersion);
}

export function dismissOptionalUpdate(latestVersion) {
  if (!latestVersion || typeof window === 'undefined') return;
  try {
    setItemSync(STORAGE_DISMISSED_UPDATE_KEY, String(latestVersion));
  } catch (_) {}
}

/**
 * Reads any persisted lock state synchronously on startup.
 * Automatically clears stale locks if the newly installed APK already satisfies
 * APP_VERSION >= minVersion and neither maintenanceMode nor forceLock is set.
 */
export function getPersistedLockState() {
  if (typeof window === 'undefined') {
    return { locked: false, lockReason: null, config: null };
  }
  try {
    const raw = getItemSync(STORAGE_LOCK_KEY);
    if (!raw) return { locked: false, lockReason: null, config: null };
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.locked || !parsed.config) {
      return { locked: false, lockReason: null, config: null };
    }
    const merged = { ...DEFAULT_LOCK_PAYLOAD, ...parsed.config };
    const reason = getLockReasonForConfig(merged, APP_VERSION);
    if (!reason) {
      clearPersistedLockState();
      return { locked: false, lockReason: null, config: null };
    }
    return { locked: true, lockReason: reason, config: merged };
  } catch (_) {
    return { locked: false, lockReason: null, config: null };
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
 * Fetches CONTROL_CONFIG_URL only when online, with a 5-second timeout and cache-busting query param.
 * Updates persisted lock state accordingly and returns:
 * { locked, lockReason, config, offline, error, optionalUpdateVersion, broadcastMessage }
 */
export async function checkRemoteControl() {
  const persisted = getPersistedLockState();

  // Do not hit network when offline — keep app completely uninterrupted unless already locked
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      locked: persisted.locked,
      lockReason: persisted.lockReason,
      config: persisted.config,
      offline: true,
      error: 'offline',
      optionalUpdateVersion: null,
      broadcastMessage: '',
    };
  }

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
    const lockReason = getLockReasonForConfig(config, APP_VERSION);
    const locked = lockReason !== null;

    if (locked) {
      savePersistedLockState(config);
      return {
        locked: true,
        lockReason,
        config,
        offline: false,
        error: null,
        optionalUpdateVersion: null,
        broadcastMessage: '',
      };
    }

    clearPersistedLockState();
    const hasOpt =
      isOptionalUpdateAvailable(config, APP_VERSION) &&
      !isOptionalUpdateDismissed(config.latestVersion);
    return {
      locked: false,
      lockReason: null,
      config,
      offline: false,
      error: null,
      optionalUpdateVersion: hasOpt ? config.latestVersion : null,
      broadcastMessage: getActiveBroadcastMessage(config),
    };
  } catch (err) {
    if (timeoutId) clearTimeout(timeoutId);
    // Offline or timeout:
    // - If already locked in localStorage -> STAY LOCKED (cannot bypass by disabling Wi-Fi!)
    // - If not locked -> allow normal offline-first usage seamlessly
    return {
      locked: persisted.locked,
      lockReason: persisted.lockReason,
      config: persisted.config,
      offline: true,
      error: err?.name === 'AbortError' ? 'timeout' : String(err?.message || err),
      optionalUpdateVersion: null,
      broadcastMessage: '',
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
