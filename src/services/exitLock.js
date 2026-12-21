// Child Exit Lock ("قفل خروج الطفل — وضع التركيز") Service
// - Bridges native Android Screen Pinning (KioskLockPlugin: startLockTask / stopLockTask)
//   with safe graceful fallback in Web browsers.
// - Persists lock enabled state & 4-digit parent PIN (default: "1234") in BOTH
//   localStorage and SQLite/IndexedDB (app_settings).

import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { db } from './db';

const KioskLock = registerPlugin('KioskLock');

const LS_ENABLED_KEY = 'madrasat_exit_lock_enabled';
const LS_PIN_KEY = 'madrasat_exit_lock_pin';
const DEFAULT_EXIT_PIN = '1234';

class ExitLockService {
  constructor() {
    this.enabled = this._readSyncEnabled();
    this.pin = this._readSyncPin();
    this.listeners = new Set();
    this.lastAction = null;
  }

  _readSyncEnabled() {
    if (typeof window === 'undefined') return false;
    return window.localStorage?.getItem(LS_ENABLED_KEY) === '1';
  }

  _readSyncPin() {
    if (typeof window === 'undefined') return DEFAULT_EXIT_PIN;
    const saved = window.localStorage?.getItem(LS_PIN_KEY);
    return saved && /^\d{4}$/.test(saved) ? saved : DEFAULT_EXIT_PIN;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    const state = {
      enabled: this.enabled,
      pin: this.pin,
      isDefaultPin: this.pin === DEFAULT_EXIT_PIN,
    };
    this.listeners.forEach((fn) => fn(state));
  }

  async loadState() {
    try {
      const [dbEnabled, dbPin] = await Promise.all([
        db.getSetting('exit_lock_enabled', null),
        db.getSetting('exit_lock_pin', null),
      ]);
      if (dbEnabled !== null) {
        this.enabled = dbEnabled === '1';
        if (typeof window !== 'undefined') {
          window.localStorage?.setItem(LS_ENABLED_KEY, this.enabled ? '1' : '0');
        }
      }
      if (dbPin && /^\d{4}$/.test(dbPin)) {
        this.pin = dbPin;
        if (typeof window !== 'undefined') {
          window.localStorage?.setItem(LS_PIN_KEY, dbPin);
        }
      }
      this.emit();
      if (this.enabled && Capacitor.isNativePlatform()) {
        await this.enableKioskPinning();
      }
    } catch (_) {}
    return { enabled: this.enabled, pin: this.pin };
  }

  isEnabled() {
    return Boolean(this.enabled);
  }

  getPin() {
    return this.pin || DEFAULT_EXIT_PIN;
  }

  isUsingDefaultPin() {
    return this.getPin() === DEFAULT_EXIT_PIN;
  }

  verifyPin(inputPin) {
    const clean = String(inputPin || '').trim();
    return /^\d{4}$/.test(clean) && clean === this.getPin();
  }

  async setPin(newPin) {
    const clean = String(newPin || '').replace(/\D/g, '').slice(0, 4);
    if (!/^\d{4}$/.test(clean)) {
      throw new Error('يجب أن يتكوّن كود الخروج من 4 أرقام بالضبط.');
    }
    this.pin = clean;
    if (typeof window !== 'undefined') {
      window.localStorage?.setItem(LS_PIN_KEY, clean);
    }
    this.emit();
    try {
      await db.setSetting('exit_lock_pin', clean);
    } catch (_) {}
    return clean;
  }

  async enableKioskPinning() {
    this.lastAction = 'enableKioskPinning';
    if (!Capacitor.isNativePlatform()) {
      return { pinned: false, supported: false, webFallback: true };
    }
    try {
      return await KioskLock.enableKioskPinning();
    } catch (err) {
      console.warn('[ExitLock] enableKioskPinning failed:', err);
      return { pinned: false, supported: false, error: String(err) };
    }
  }

  async disableKioskPinning() {
    this.lastAction = 'disableKioskPinning';
    if (!Capacitor.isNativePlatform()) {
      return { pinned: false, supported: false, webFallback: true };
    }
    try {
      return await KioskLock.disableKioskPinning();
    } catch (err) {
      console.warn('[ExitLock] disableKioskPinning failed:', err);
      return { pinned: false, supported: false, error: String(err) };
    }
  }

  async enableLock() {
    this.enabled = true;
    if (typeof window !== 'undefined') {
      window.localStorage?.setItem(LS_ENABLED_KEY, '1');
    }
    this.emit();
    try {
      await db.setSetting('exit_lock_enabled', '1');
    } catch (_) {}
    const nativeRes = await this.enableKioskPinning();
    return { enabled: true, nativeRes };
  }

  async disableLock() {
    const nativeRes = await this.disableKioskPinning();
    this.enabled = false;
    if (typeof window !== 'undefined') {
      window.localStorage?.setItem(LS_ENABLED_KEY, '0');
    }
    this.emit();
    try {
      await db.setSetting('exit_lock_enabled', '0');
    } catch (_) {}
    return { enabled: false, nativeRes };
  }

  /**
   * Unpins screen cleanly (stopLockTask) and exits the Android app.
   * On Web preview, records clean unlock/exit without crashing.
   */
  async exitAppWithUnlock() {
    await this.disableKioskPinning();
    this.lastAction = 'exitedCleanly';
    if (Capacitor.isNativePlatform()) {
      try {
        await CapApp.exitApp();
      } catch (err) {
        console.warn('[ExitLock] CapApp.exitApp() error:', err);
      }
    }
    return { exited: true };
  }
}

export const exitLock = new ExitLockService();
if (typeof window !== 'undefined') {
  window.__madrasatExitLock = exitLock;
}
