// Offline-First IndexedDB Store for StarKidz-Grade Academy Upgrades
// Stores:
//  - review_queue: Smart Mistake Review spaced repetition (+1 day, +3 days)
//  - study_sessions: Daily study time & score analytics (powers 7-day SVG chart)
//  - writing_evaluations: Parent Writing Expression Evaluator (/10 Algerian rubric)
//  - certificates: Earned "بطاقة استحسان" certificates
// Bridges seamlessly with existing SQLite/IndexedDB service (src/services/db.js)
// and provides full one-tap JSON Backup & Restore.

import { db } from '../services/db';

const EXT_DB_NAME = 'madrasat_ikhwa_academy_v4';
const EXT_DB_VERSION = 1;
const STORES = ['review_queue', 'study_sessions', 'writing_evaluations', 'certificates'];

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const THREE_DAYS_MS = 3 * ONE_DAY_MS;

const PREF_KEYS = [
  'madrasat_dark_mode',
  'madrasat_eye_rest_enabled',
  'madrasat_parent_pin_v4',
  'madrasat_voice_profile',
  'madrasat_voice_pitch',
  'madrasat_voice_speed',
  'madrasat_exit_lock_enabled',
  'madrasat_exit_lock_pin',
];

export function formatDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

class OfflineAcademyStore {
  constructor() {
    this.idb = null;
    this.readyPromise = null;
    this.memory = new Map(STORES.map((s) => [s, new Map()]));
  }

  async init() {
    if (this.readyPromise) return this.readyPromise;
    this.readyPromise = this._open();
    return this.readyPromise;
  }

  _open() {
    return new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      try {
        const req = indexedDB.open(EXT_DB_NAME, EXT_DB_VERSION);
        req.onupgradeneeded = (ev) => {
          const idb = ev.target.result;
          for (const store of STORES) {
            if (!idb.objectStoreNames.contains(store)) {
              idb.createObjectStore(store, { keyPath: 'id' });
            }
          }
        };
        req.onsuccess = (ev) => {
          this.idb = ev.target.result;
          resolve(this.idb);
        };
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async _getAll(storeName) {
    await this.init();
    if (!this.idb) {
      return Array.from(this.memory.get(storeName)?.values() || []);
    }
    return new Promise((resolve) => {
      try {
        const tx = this.idb.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch (_) {
        resolve([]);
      }
    });
  }

  async _put(storeName, record) {
    await this.init();
    this.memory.get(storeName)?.set(record.id, record);
    if (!this.idb) return record;
    return new Promise((resolve) => {
      try {
        const tx = this.idb.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(record);
        tx.oncomplete = () => resolve(record);
        tx.onerror = () => resolve(record);
      } catch (_) {
        resolve(record);
      }
    });
  }

  async _delete(storeName, id) {
    await this.init();
    this.memory.get(storeName)?.delete(id);
    if (!this.idb) return;
    return new Promise((resolve) => {
      try {
        const tx = this.idb.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }

  // =========================================================================
  // 1. SMART MISTAKE REVIEW (المراجعة المتباعدة: +1 يوم ثم +3 أيام)
  // =========================================================================
  async enqueueMistake({
    profileId,
    subjectId,
    subjectTitle,
    bookId,
    lessonId,
    lessonTitle,
    questionObj,
  }) {
    if (!profileId || !questionObj?.question) return null;
    const all = await this._getAll('review_queue');
    const fingerprint = `${profileId}::${lessonId || 'gen'}::${questionObj.question.slice(0, 80)}`;
    const existing = all.find((item) => item.id === fingerprint);
    const now = Date.now();

    const record = {
      id: fingerprint,
      profileId,
      subjectId: subjectId || 'arabic',
      subjectTitle: subjectTitle || 'درس للمراجعة',
      bookId: bookId || subjectId || 'arabic',
      lessonId: lessonId || 'general',
      lessonTitle: lessonTitle || 'مراجعة ذكية',
      questionObj,
      stage: 1, // 1 = +1 day interval, 2 = +3 days interval, 3 = mastered
      nextReviewAt: now + ONE_DAY_MS,
      dueImmediately: true, // Allow child to practice right away from Smart Review Bag too!
      wrongCount: (existing?.wrongCount || 0) + 1,
      mastered: false,
      createdAt: existing?.createdAt || new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    };
    return this._put('review_queue', record);
  }

  async getReviewQueue(profileId) {
    if (!profileId) return [];
    const all = await this._getAll('review_queue');
    return all
      .filter((r) => r.profileId === profileId && !r.mastered)
      .sort((a, b) => (a.nextReviewAt || 0) - (b.nextReviewAt || 0));
  }

  async getDueReviewItems(profileId) {
    const items = await this.getReviewQueue(profileId);
    const now = Date.now();
    return items.filter((r) => r.dueImmediately || (r.nextReviewAt || 0) <= now);
  }

  async markReviewAttempt(itemId, isCorrect) {
    const all = await this._getAll('review_queue');
    const item = all.find((r) => r.id === itemId);
    if (!item) return null;
    const now = Date.now();

    if (isCorrect) {
      if (item.stage === 1) {
        // Passed +1 day check → schedule +3 days spaced review
        return this._put('review_queue', {
          ...item,
          stage: 2,
          dueImmediately: false,
          nextReviewAt: now + THREE_DAYS_MS,
          updatedAt: new Date(now).toISOString(),
        });
      }
      // Passed +3 days check → mastered!
      return this._put('review_queue', {
        ...item,
        stage: 3,
        mastered: true,
        dueImmediately: false,
        nextReviewAt: null,
        updatedAt: new Date(now).toISOString(),
      });
    }

    // Wrong again → reset to +1 day interval
    return this._put('review_queue', {
      ...item,
      stage: 1,
      dueImmediately: false,
      wrongCount: (item.wrongCount || 1) + 1,
      nextReviewAt: now + ONE_DAY_MS,
      updatedAt: new Date(now).toISOString(),
    });
  }

  async deleteReviewItem(itemId) {
    return this._delete('review_queue', itemId);
  }

  // =========================================================================
  // 2. DAILY STUDY SESSIONS & ANALYTICS (Weekly Study Chart + Avg Score)
  // =========================================================================
  async recordStudySession({ profileId, subjectId, seconds = 60, scorePct = null }) {
    if (!profileId) return null;
    const now = new Date();
    const record = {
      id: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      profileId,
      subjectId: subjectId || 'arabic',
      dateKey: formatDateKey(now),
      seconds: Math.max(10, Math.round(seconds)),
      scorePct: scorePct === null || scorePct === undefined ? null : Math.round(scorePct),
      createdAt: now.toISOString(),
    };
    return this._put('study_sessions', record);
  }

  async getWeeklyStudyStats(profileId) {
    const all = await this._getAll('study_sessions');
    const mine = all.filter((s) => s.profileId === profileId);

    const arabicDays = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const days = [];
    const today = new Date();

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = formatDateKey(d);
      const daySessions = mine.filter((s) => s.dateKey === key);
      const totalSec = daySessions.reduce((acc, s) => acc + Number(s.seconds || 0), 0);
      days.push({
        dateKey: key,
        label: arabicDays[d.getDay()],
        shortLabel: arabicDays[d.getDay()].slice(0, 5),
        minutes: Math.round(totalSec / 60),
        seconds: totalSec,
        isToday: offset === 0,
      });
    }

    const scored = mine.filter((s) => typeof s.scorePct === 'number');
    const avgScore =
      scored.length > 0
        ? Math.round(scored.reduce((a, b) => a + b.scorePct, 0) / scored.length)
        : null;

    return {
      days,
      totalWeekMinutes: days.reduce((acc, d) => acc + d.minutes, 0),
      sessionCount: mine.length,
      avgScore,
    };
  }

  // =========================================================================
  // 3. WRITING EXPRESSION EVALUATOR (مصحح التعبير الكتابي)
  // =========================================================================
  async saveWritingEvaluation({ profileId, topic, criteria, totalOutOf10, feedback }) {
    if (!profileId) return null;
    const record = {
      id: `we_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      profileId,
      topic: (topic || 'تعبير كتابي').trim(),
      criteria,
      totalOutOf10: Number(totalOutOf10),
      feedback,
      createdAt: new Date().toISOString(),
    };
    return this._put('writing_evaluations', record);
  }

  async getWritingEvaluations(profileId) {
    const all = await this._getAll('writing_evaluations');
    return all
      .filter((w) => w.profileId === profileId)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  // =========================================================================
  // 4. CERTIFICATES ("بطاقة استحسان")
  // =========================================================================
  async saveCertificate({ profileId, studentName, subjectTitle, lessonTitle, scorePct }) {
    if (!profileId) return null;
    const record = {
      id: `cert_${profileId}_${Date.now()}`,
      profileId,
      studentName,
      subjectTitle,
      lessonTitle,
      scorePct: Math.round(scorePct || 100),
      createdAt: new Date().toISOString(),
    };
    return this._put('certificates', record);
  }

  async getCertificates(profileId) {
    const all = await this._getAll('certificates');
    return all
      .filter((c) => c.profileId === profileId)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  // =========================================================================
  // 5. FULL JSON BACKUP & RESTORE (Never lose progress on APK update!)
  // =========================================================================
  async exportFullBackup() {
    await db.init();
    await this.init();

    const coreTables = [
      'profiles',
      'progress',
      'rewards',
      'mistakes_log',
      'installed_packs',
      'app_settings',
    ];
    const coreData = {};
    for (const table of coreTables) {
      coreData[table] = await db.getAll(table);
    }

    const extData = {};
    for (const store of STORES) {
      extData[store] = await this._getAll(store);
    }

    const preferences = {};
    if (typeof window !== 'undefined' && window.localStorage) {
      for (const k of PREF_KEYS) {
        const val = window.localStorage.getItem(k);
        if (val !== null) preferences[k] = val;
      }
    }

    return {
      app: 'مدرسة الإخوة: آدم وعبد الرحمان',
      schemaVersion: 4,
      exportedAt: new Date().toISOString(),
      coreData,
      extData,
      preferences,
    };
  }

  async importFullBackup(payload) {
    if (!payload || typeof payload !== 'object' || !payload.coreData) {
      throw new Error('ملف النسخة الاحتياطية غير صالح أو تالف.');
    }
    await db.init();
    await this.init();

    let importedRecords = 0;

    // Restore core SQLite / IndexedDB tables
    for (const [table, rows] of Object.entries(payload.coreData)) {
      if (!Array.isArray(rows)) continue;
      for (const row of rows) {
        if (row && typeof row === 'object') {
          await db.put(table, row);
          importedRecords++;
        }
      }
    }

    // Restore extended IndexedDB tables
    if (payload.extData && typeof payload.extData === 'object') {
      for (const store of STORES) {
        const rows = payload.extData[store];
        if (!Array.isArray(rows)) continue;
        for (const row of rows) {
          if (row && row.id) {
            await this._put(store, row);
            importedRecords++;
          }
        }
      }
    }

    // Restore localStorage preferences safely
    if (
      payload.preferences &&
      typeof payload.preferences === 'object' &&
      typeof window !== 'undefined' &&
      window.localStorage
    ) {
      for (const k of PREF_KEYS) {
        if (typeof payload.preferences[k] === 'string') {
          window.localStorage.setItem(k, payload.preferences[k]);
        }
      }
    }

    return {
      ok: true,
      importedRecords,
      profilesCount: Array.isArray(payload.coreData.profiles)
        ? payload.coreData.profiles.length
        : 0,
    };
  }
}

export const offlineStore = new OfflineAcademyStore();
