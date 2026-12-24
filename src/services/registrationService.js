// Offline-First First-Time Registration Service
// - Saves registration immediately in Capacitor Preferences + localStorage as `pendingRegistration`
// - NEVER blocks entry when offline
// - Automatically syncs pending registration in the background when online and marks it `synced`
// - Stores registered email so ParentPinGate can assist with PIN recovery

import { Capacitor } from '@capacitor/core';
import { REGISTRATION_WEBHOOK_URL } from '../config/registrationConfig';
import { APP_VERSION } from './remoteControl';
import { getItemSync, setItemSync } from '../utils/storage';

export const REGISTRATION_DONE_KEY = 'madrasat_registration_done_v1';
export const PENDING_REGISTRATION_KEY = 'pendingRegistration';
export const REGISTERED_EMAIL_KEY = 'madrasat_registered_email_v1';

const SYNC_TIMEOUT_MS = 8000;
let syncInFlight = false;

export function detectDeviceModel() {
  try {
    const platform = Capacitor.isNativePlatform() ? Capacitor.getPlatform() : 'web';
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    const androidMatch = ua.match(/Android\s+[^;)]+;\s*([^;)]+?)(?:\s+Build\/|\))/i);
    if (androidMatch && androidMatch[1]) {
      return `${platform} • ${androidMatch[1].trim()}`;
    }
    if (/iPhone|iPad/i.test(ua)) {
      return `${platform} • Apple Mobile`;
    }
    return `${platform} • ${ua.slice(0, 48).trim() || 'Unknown'}`;
  } catch (_) {
    return 'unknown';
  }
}

export function isRegistrationDone() {
  if (typeof window === 'undefined') return true;
  return getItemSync(REGISTRATION_DONE_KEY) === '1';
}

export function getSavedRegistration() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = getItemSync(PENDING_REGISTRATION_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

export function getRegisteredEmail() {
  if (typeof window === 'undefined') return '';
  const direct = getItemSync(REGISTERED_EMAIL_KEY);
  if (direct) return direct;
  const saved = getSavedRegistration();
  return saved?.email || '';
}

/**
 * Persists registration locally first (100% offline-safe) and marks first-time onboarding done.
 */
export function saveRegistrationLocally({
  parentName,
  childrenCount,
  childrenNames,
  grade,
  email,
}) {
  const cleanChildren = (Array.isArray(childrenNames) ? childrenNames : [])
    .map((n) => String(n || '').trim())
    .filter(Boolean)
    .slice(0, 4);

  const count = Math.min(4, Math.max(1, Number(childrenCount) || cleanChildren.length || 1));
  const cleanEmail = String(email || '').trim();

  const record = {
    id: `reg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    parentName: String(parentName || '').trim(),
    childrenCount: count,
    childrenNames: cleanChildren,
    grade: String(grade || 'السنة الثالثة ابتدائي').trim(),
    email: cleanEmail,
    appVersion: APP_VERSION,
    deviceModel: detectDeviceModel(),
    installedAt: new Date().toISOString(),
    status: 'pending', // 'pending' | 'synced'
    syncedAt: null,
  };

  setItemSync(PENDING_REGISTRATION_KEY, JSON.stringify(record));
  setItemSync(REGISTRATION_DONE_KEY, '1');
  if (cleanEmail) {
    setItemSync(REGISTERED_EMAIL_KEY, cleanEmail);
  }
  return record;
}

/**
 * Sends `pendingRegistration` to the configured Google Apps Script Webhook when online.
 * Safe to call repeatedly on startup, resume, or `online` event.
 */
export async function syncPendingRegistration() {
  if (syncInFlight) return { ok: false, reason: 'in_flight' };
  const webhookUrl = String(REGISTRATION_WEBHOOK_URL || '').trim();
  if (!webhookUrl) return { ok: false, reason: 'webhook_not_configured' };

  const record = getSavedRegistration();
  if (!record || record.status === 'synced') {
    return { ok: true, reason: 'nothing_pending' };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, reason: 'offline' };
  }

  syncInFlight = true;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller
    ? setTimeout(() => controller.abort(), SYNC_TIMEOUT_MS)
    : null;

  try {
    // Use text/plain to avoid CORS preflight failures on Google Apps Script Web Apps
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        date: record.installedAt,
        parentName: record.parentName,
        childrenCount: record.childrenCount,
        childrenNames: record.childrenNames.join('، '),
        grade: record.grade,
        email: record.email,
        appVersion: record.appVersion,
        deviceModel: record.deviceModel,
        registrationId: record.id,
      }),
      signal: controller ? controller.signal : undefined,
    });
    if (timeoutId) clearTimeout(timeoutId);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const updated = {
      ...record,
      status: 'synced',
      syncedAt: new Date().toISOString(),
    };
    setItemSync(PENDING_REGISTRATION_KEY, JSON.stringify(updated));
    return { ok: true, reason: 'synced', record: updated };
  } catch (err) {
    if (timeoutId) clearTimeout(timeoutId);
    return {
      ok: false,
      reason: err?.name === 'AbortError' ? 'timeout' : String(err?.message || err),
    };
  } finally {
    syncInFlight = false;
  }
}
