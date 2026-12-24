// Local SQLite Database (@capacitor-community/sqlite) with IndexedDB Web Fallback
// Tables: profiles, grades, subjects, units, lessons, progress, rewards, mistakes_log, installed_packs
// Includes seamless one-time migration from legacy v1/v2 storage (madrasat_smart_db_v1 & madrasat_adam_abdelrahman_v1).

import { Capacitor } from '@capacitor/core';
import { GRADES_REGISTRY, G3_SUBJECT_BUILDINGS } from '../data/gradesRegistry';
import { STICKERS_CATALOG } from '../data/stickers';

const IDB_NAME = 'madrasat_abdelrahman_sqlite_v3';
const IDB_VERSION = 2;
const SQLITE_DB_NAME = 'madrasat_abdelrahman';
const MIGRATION_FLAG_KEY = 'madrasat_v3_migrated';

const TABLES = [
  'profiles',
  'grades',
  'subjects',
  'units',
  'lessons',
  'progress',
  'rewards',
  'mistakes_log',
  'installed_packs',
  'app_settings',
];

const DEFAULT_PROFILES = [
  {
    id: 'profile_adam',
    name: 'آدم',
    gender: 'boy',
    avatar: './assets/art/avatar-boy.webp',
    grade_code: 'G3',
    stars: 0,
    xp: 0,
    study_seconds: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'profile_abdelrahman',
    name: 'عبد الرحمان',
    gender: 'boy',
    avatar: './assets/art/avatar-boy.webp',
    grade_code: 'G3',
    stars: 0,
    xp: 0,
    study_seconds: 0,
    created_at: new Date().toISOString(),
  },
];

const SQLITE_SCHEMA = `
CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  gender TEXT NOT NULL DEFAULT 'boy',
  avatar TEXT NOT NULL,
  grade_code TEXT NOT NULL DEFAULT 'G3',
  stars INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  study_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS grades (
  code TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL,
  pack_id TEXT
);
CREATE TABLE IF NOT EXISTS subjects (
  id TEXT PRIMARY KEY NOT NULL,
  grade_code TEXT NOT NULL,
  title TEXT NOT NULL,
  color TEXT
);
CREATE TABLE IF NOT EXISTS units (
  id TEXT PRIMARY KEY NOT NULL,
  subject_id TEXT NOT NULL,
  number INTEGER NOT NULL,
  title TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS lessons (
  id TEXT PRIMARY KEY NOT NULL,
  unit_id TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  title TEXT NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS progress (
  key TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  book_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  stars INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  best_score INTEGER NOT NULL DEFAULT 0,
  time_spent_sec INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rewards (
  key TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL,
  sticker_id TEXT NOT NULL,
  unlocked_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mistakes_log (
  id TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  concept TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 1,
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS installed_packs (
  pack_id TEXT PRIMARY KEY NOT NULL,
  grade_code TEXT NOT NULL,
  version TEXT NOT NULL,
  total_bytes INTEGER NOT NULL DEFAULT 0,
  downloaded_bytes INTEGER NOT NULL DEFAULT 0,
  file_count INTEGER NOT NULL DEFAULT 0,
  checksum TEXT,
  status TEXT NOT NULL DEFAULT 'not_installed',
  installed_at TEXT
);
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT,
  updated_at TEXT NOT NULL
);
`;

class SchoolDatabase {
  constructor() {
    this.initialized = false;
    this.mode = 'idb'; // 'sqlite' | 'idb' | 'memory'
    this.sqliteConn = null;
    this.sqlite = null;
    this.idb = null;
    this.memory = new Map();
    TABLES.forEach((t) => this.memory.set(t, new Map()));
  }

  async init() {
    if (this.initialized) return this;

    // 1. Try native SQLite via @capacitor-community/sqlite on Android/iOS
    if (Capacitor.isNativePlatform()) {
      try {
        const mod = await import('@capacitor-community/sqlite');
        const sqlite = new mod.SQLiteConnection(mod.CapacitorSQLite);
        const retCC = (await sqlite.checkConnectionsConsistency()).result;
        const isConn = (await sqlite.isConnection(SQLITE_DB_NAME, false)).result;
        let conn;
        if (retCC && isConn) {
          conn = await sqlite.retrieveConnection(SQLITE_DB_NAME, false);
        } else {
          conn = await sqlite.createConnection(SQLITE_DB_NAME, false, 'no-encryption', 1, false);
        }
        await conn.open();
        await conn.execute(SQLITE_SCHEMA);
        this.sqlite = sqlite;
        this.sqliteConn = conn;
        this.mode = 'sqlite';
      } catch (err) {
        console.warn('[DB] Native SQLite unavailable, falling back to IndexedDB:', err);
        await this._initIdb();
      }
    } else {
      await this._initIdb();
    }

    this.initialized = true;
    await this._seedReferenceData();
    await this._migrateLegacyProgress();
    return this;
  }

  async _initIdb() {
    if (typeof indexedDB === 'undefined') {
      this.mode = 'memory';
      return;
    }
    this.mode = 'idb';
    this.idb = await new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        const keyMap = {
          profiles: 'id',
          grades: 'code',
          subjects: 'id',
          units: 'id',
          lessons: 'id',
          progress: 'key',
          rewards: 'key',
          mistakes_log: 'id',
          installed_packs: 'pack_id',
          app_settings: 'key',
        };
        for (const table of TABLES) {
          if (!db.objectStoreNames.contains(table)) {
            db.createObjectStore(table, { keyPath: keyMap[table] });
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  // ---- Generic CRUD Abstraction across SQLite / IndexedDB / Memory ----
  async getAll(table) {
    await this.init();
    if (this.mode === 'sqlite') {
      const res = await this.sqliteConn.query(`SELECT * FROM ${table}`);
      return res.values || [];
    }
    if (this.mode === 'idb') {
      return new Promise((resolve, reject) => {
        const tx = this.idb.transaction(table, 'readonly');
        const req = tx.objectStore(table).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    }
    return [...this.memory.get(table).values()];
  }

  async put(table, record) {
    await this.init();
    if (this.mode === 'sqlite') {
      const keys = Object.keys(record);
      const placeholders = keys.map(() => '?').join(', ');
      const values = keys.map((k) => {
        const v = record[k];
        if (typeof v === 'boolean') return v ? 1 : 0;
        return v ?? null;
      });
      await this.sqliteConn.run(
        `INSERT OR REPLACE INTO ${table} (${keys.join(', ')}) VALUES (${placeholders})`,
        values
      );
      return record;
    }
    if (this.mode === 'idb') {
      return new Promise((resolve, reject) => {
        const tx = this.idb.transaction(table, 'readwrite');
        tx.objectStore(table).put(record);
        tx.oncomplete = () => resolve(record);
        tx.onerror = () => reject(tx.error);
      });
    }
    const pk = record.id || record.key || record.code || record.pack_id;
    this.memory.get(table).set(pk, record);
    return record;
  }

  async remove(table, keyValue) {
    await this.init();
    const keyCol =
      table === 'grades'
        ? 'code'
        : table === 'installed_packs'
        ? 'pack_id'
        : table === 'progress' || table === 'rewards'
        ? 'key'
        : 'id';

    if (this.mode === 'sqlite') {
      await this.sqliteConn.run(`DELETE FROM ${table} WHERE ${keyCol} = ?`, [keyValue]);
      return;
    }
    if (this.mode === 'idb') {
      return new Promise((resolve, reject) => {
        const tx = this.idb.transaction(table, 'readwrite');
        tx.objectStore(table).delete(keyValue);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }
    this.memory.get(table).delete(keyValue);
  }

  // ---- Seeding & Legacy Migration ----
  async _seedReferenceData() {
    const existingProfiles = await this.getAll('profiles');
    if (existingProfiles.length === 0) {
      for (const p of DEFAULT_PROFILES) {
        await this.put('profiles', p);
      }
      if (typeof window !== 'undefined') {
        window.localStorage?.setItem('madrasat_seeded_brothers_v4', '1');
      }
    } else if (
      typeof window !== 'undefined' &&
      window.localStorage?.getItem('madrasat_seeded_brothers_v4') !== '1'
    ) {
      if (!existingProfiles.some((p) => p.id === 'profile_adam' || p.name === 'آدم')) {
        await this.put('profiles', DEFAULT_PROFILES[0]);
      }
      window.localStorage?.setItem('madrasat_seeded_brothers_v4', '1');
    }

    const existingGrades = await this.getAll('grades');
    if (existingGrades.length === 0) {
      for (const g of GRADES_REGISTRY) {
        await this.put('grades', {
          code: g.code,
          title: g.title,
          status: g.status,
          pack_id: g.packId,
        });
      }
    }

    const existingSubjects = await this.getAll('subjects');
    const hasFrench = existingSubjects.some((s) => s.id === 'french');
    if (hasFrench) {
      await this.remove('subjects', 'french');
    }
    if (existingSubjects.length === 0 || hasFrench || !existingSubjects.some((s) => s.id === 'civic')) {
      for (const s of G3_SUBJECT_BUILDINGS) {
        await this.put('subjects', {
          id: s.id,
          grade_code: 'G3',
          title: s.title,
          color: s.color,
        });
      }
    }
  }

  async _migrateLegacyProgress() {
    if (typeof window === 'undefined') return;
    try {
      if (window.localStorage?.getItem(MIGRATION_FLAG_KEY) === '1') return;

      // 1. Migrate legacy v1 localStorage (madrasat_adam_abdelrahman_v1)
      const rawV1 = window.localStorage?.getItem('madrasat_adam_abdelrahman_v1');
      if (rawV1) {
        const parsed = JSON.parse(rawV1);
        const completed = parsed?.completedLessons || parsed?.progress || {};
        for (const [k, v] of Object.entries(completed)) {
          const [bookId, lessonId] = k.includes(':') ? k.split(':') : ['arabic', k];
          const subjectId = this._bookToBuilding(bookId);
          await this.put('progress', {
            key: `profile_abdelrahman:${bookId}:${lessonId}`,
            profile_id: 'profile_abdelrahman',
            subject_id: subjectId,
            book_id: bookId,
            lesson_id: lessonId,
            completed: 1,
            stars: Number(v?.stars || 3),
            xp: Number(v?.stars || 3) * 15,
            best_score: Number(v?.score || 100),
            time_spent_sec: Number(v?.timeSec || 120),
            updated_at: new Date().toISOString(),
          });
        }
      }

      // 2. Migrate legacy v2 IndexedDB (madrasat_smart_db_v1)
      if (typeof indexedDB !== 'undefined') {
        await this._migrateFromV2Idb();
      }

      await this.recomputeProfileTotals('profile_abdelrahman');
      window.localStorage?.setItem(MIGRATION_FLAG_KEY, '1');
    } catch (err) {
      console.warn('[DB] Legacy migration skipped:', err);
    }
  }

  _bookToBuilding(bookId) {
    if (bookId === 'activity') return 'arabic';
    if (bookId === 'math_activity') return 'math';
    return bookId || 'arabic';
  }

  async _migrateFromV2Idb() {
    const legacyDb = await new Promise((resolve) => {
      try {
        const req = indexedDB.open('madrasat_smart_db_v1');
        req.onupgradeneeded = () => {
          // Did not exist before — abort so we don't leave an empty legacy DB
          req.transaction.abort();
          resolve(null);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
    if (!legacyDb) return;

    const readStore = (name) =>
      new Promise((resolve) => {
        if (!legacyDb.objectStoreNames.contains(name)) return resolve([]);
        const tx = legacyDb.transaction(name, 'readonly');
        const r = tx.objectStore(name).getAll();
        r.onsuccess = () => resolve(r.result || []);
        r.onerror = () => resolve([]);
      });

    try {
      const students = await readStore('Students');
      const lessonProgress = await readStore('LessonProgress');

      const idMap = new Map();
      for (const s of students) {
        const isAbdel = /عبد\s*الرحم|abdel/i.test(s.name || s.id || '');
        const targetId = isAbdel ? 'profile_abdelrahman' : `profile_${s.id}`;
        idMap.set(s.id, targetId);
        if (!isAbdel && s.name) {
          await this.put('profiles', {
            id: targetId,
            name: s.name,
            gender: 'boy',
            avatar: './assets/art/avatar-boy.webp',
            grade_code: 'G3',
            stars: Number(s.stars || 0),
            xp: Number(s.stars || 0) * 15,
            study_seconds: 0,
            created_at: s.createdAt || new Date().toISOString(),
          });
        }
      }

      for (const lp of lessonProgress) {
        const profileId = idMap.get(lp.studentId) || 'profile_abdelrahman';
        const bookId = lp.bookId || 'arabic';
        const lessonId = lp.lessonId || 'u1-l1';
        const stars = Number(lp.stars || (lp.completed ? 3 : 0));
        await this.put('progress', {
          key: `${profileId}:${bookId}:${lessonId}`,
          profile_id: profileId,
          subject_id: this._bookToBuilding(bookId),
          book_id: bookId,
          lesson_id: lessonId,
          completed: lp.completed ? 1 : 0,
          stars,
          xp: stars * 15,
          best_score: Number(lp.bestScore || (lp.completed ? 100 : 0)),
          time_spent_sec: Number(lp.timeSpentSec || 90),
          updated_at: lp.updatedAt || new Date().toISOString(),
        });
      }
    } finally {
      legacyDb.close();
    }
  }

  // ---- High-Level Domain Operations ----
  async getProfiles() {
    return this.getAll('profiles');
  }

  async createProfile({ name, gender = 'boy' }) {
    const cleanName = (name || '').trim() || 'تلميذ جديد';
    const profile = {
      id: `profile_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      gender,
      avatar: gender === 'girl' ? './assets/art/avatar-girl.webp' : './assets/art/avatar-boy.webp',
      grade_code: 'G3',
      stars: 0,
      xp: 0,
      study_seconds: 0,
      created_at: new Date().toISOString(),
    };
    await this.put('profiles', profile);
    return profile;
  }

  async deleteProfile(profileId) {
    if (profileId === 'profile_abdelrahman') return false;
    await this.remove('profiles', profileId);
    return true;
  }

  async getProfileProgress(profileId) {
    const all = await this.getAll('progress');
    return all.filter((r) => r.profile_id === profileId);
  }

  async saveLessonResult({
    profileId,
    subjectId,
    bookId,
    lessonId,
    stars = 3,
    xpEarned = 45,
    score = 100,
    timeSpentSec = 60,
  }) {
    const key = `${profileId}:${bookId}:${lessonId}`;
    const existingList = await this.getProfileProgress(profileId);
    const prev = existingList.find((r) => r.key === key);

    const record = {
      key,
      profile_id: profileId,
      subject_id: subjectId,
      book_id: bookId,
      lesson_id: lessonId,
      completed: 1,
      stars: Math.max(prev?.stars || 0, stars),
      xp: Math.max(prev?.xp || 0, xpEarned),
      best_score: Math.max(prev?.best_score || 0, score),
      time_spent_sec: (prev?.time_spent_sec || 0) + Math.max(5, Math.round(timeSpentSec)),
      updated_at: new Date().toISOString(),
    };
    await this.put('progress', record);

    const updatedProfile = await this.recomputeProfileTotals(profileId);
    const newlyUnlocked = await this.checkAndUnlockRewards(profileId);
    return { record, profile: updatedProfile, newlyUnlocked };
  }

  async recomputeProfileTotals(profileId) {
    const profiles = await this.getProfiles();
    const profile = profiles.find((p) => p.id === profileId);
    if (!profile) return null;

    const progress = await this.getProfileProgress(profileId);
    const totalStars = progress.reduce((sum, r) => sum + Number(r.stars || 0), 0);
    const totalXp = progress.reduce((sum, r) => sum + Number(r.xp || 0), 0);
    const totalSec = progress.reduce((sum, r) => sum + Number(r.time_spent_sec || 0), 0);

    const updated = {
      ...profile,
      stars: totalStars,
      xp: totalXp,
      study_seconds: totalSec,
    };
    await this.put('profiles', updated);
    return updated;
  }

  async getProfileRewards(profileId) {
    const all = await this.getAll('rewards');
    return all.filter((r) => r.profile_id === profileId);
  }

  async checkAndUnlockRewards(profileId) {
    const progress = await this.getProfileProgress(profileId);
    const existing = await this.getProfileRewards(profileId);
    const ownedIds = new Set(existing.map((r) => r.sticker_id));

    const bySubject = {};
    let totalStars = 0;
    let totalXp = 0;
    let completedLessons = 0;

    for (const r of progress) {
      if (r.completed) {
        completedLessons++;
        bySubject[r.subject_id] = (bySubject[r.subject_id] || 0) + 1;
      }
      totalStars += Number(r.stars || 0);
      totalXp += Number(r.xp || 0);
    }

    const stats = { completedLessons, totalStars, totalXp, bySubject };
    const newlyUnlocked = [];

    for (const sticker of STICKERS_CATALOG) {
      if (!ownedIds.has(sticker.id) && sticker.condition(stats)) {
        const rec = {
          key: `${profileId}:${sticker.id}`,
          profile_id: profileId,
          sticker_id: sticker.id,
          unlocked_at: new Date().toISOString(),
        };
        await this.put('rewards', rec);
        newlyUnlocked.push(sticker);
      }
    }
    return newlyUnlocked;
  }

  async logMistake({ profileId, subjectId, lessonId, concept }) {
    const cleanConcept = (concept || '').trim().slice(0, 180);
    if (!cleanConcept) return;
    const all = await this.getAll('mistakes_log');
    const existing = all.find(
      (m) =>
        m.profile_id === profileId &&
        m.subject_id === subjectId &&
        m.lesson_id === lessonId &&
        m.concept === cleanConcept
    );
    const now = new Date().toISOString();
    if (existing) {
      await this.put('mistakes_log', {
        ...existing,
        attempts: Number(existing.attempts || 1) + 1,
        resolved: 0,
        updated_at: now,
      });
    } else {
      await this.put('mistakes_log', {
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        profile_id: profileId,
        subject_id: subjectId,
        lesson_id: lessonId,
        concept: cleanConcept,
        attempts: 1,
        resolved: 0,
        created_at: now,
        updated_at: now,
      });
    }
  }

  async getMistakes(profileId) {
    const all = await this.getAll('mistakes_log');
    return all
      .filter((m) => m.profile_id === profileId && !m.resolved)
      .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
  }

  async resolveMistake(mistakeId) {
    const all = await this.getAll('mistakes_log');
    const found = all.find((m) => m.id === mistakeId);
    if (!found) return;
    await this.put('mistakes_log', {
      ...found,
      resolved: 1,
      updated_at: new Date().toISOString(),
    });
  }

  // ---- Installed Packs Table ----
  async getInstalledPack(packId) {
    const all = await this.getAll('installed_packs');
    return all.find((p) => p.pack_id === packId) || null;
  }

  async getAllInstalledPacks() {
    return this.getAll('installed_packs');
  }

  async saveInstalledPack(packRecord) {
    return this.put('installed_packs', packRecord);
  }

  async deleteInstalledPack(packId) {
    return this.remove('installed_packs', packId);
  }

  // ---- App Settings Table (voice profile, etc.) ----
  async getSetting(key, defaultValue = null) {
    const all = await this.getAll('app_settings');
    const found = all.find((s) => s.key === key);
    return found ? found.value : defaultValue;
  }

  async setSetting(key, value) {
    return this.put('app_settings', {
      key,
      value: String(value ?? ''),
      updated_at: new Date().toISOString(),
    });
  }
}

export const db = new SchoolDatabase();
