import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Eye,
  HardDrive,
  Lock,
  LogOut,
  Moon,
  Package,
  PenTool,
  RefreshCw,
  Shield,
  Sun,
  Trash2,
  Volume2,
} from 'lucide-react';

import { db } from '../services/db';
import { offlineStore } from '../db/offlineStore';
import { packManager } from '../services/packManager';
import { voiceGuide, VOICE_PROFILES } from '../services/voiceGuide';
import { exitLock } from '../services/exitLock';

import ParentPinGate, {
  getSavedParentPinSync,
  saveParentPin,
} from '../components/parent/ParentPinGate';
import ParentAnalyticsDashboard from '../components/parent/ParentAnalyticsDashboard';
import WritingEvaluator from '../components/parent/WritingEvaluator';
import BackupRestorePanel from '../components/parent/BackupRestorePanel';
import { useAccessibility } from '../components/accessibility/AccessibilityContext';

const TABS = [
  { id: 'analytics', label: 'الإحصائيات', icon: BarChart3 },
  { id: 'writing', label: 'مصحح التعبير', icon: PenTool },
  { id: 'controls', label: 'الصوت والأمان', icon: Shield },
  { id: 'backup', label: 'النسخ والحزم', icon: HardDrive },
];

/**
 * PIN-Protected Parent Space (فضاء الأولياء)
 * - 4-digit PIN gate (default 0000, changeable)
 * - Analytics Dashboard (Average Score, 7-day Study Chart, 8-Subject Mastery, Weak-Topic Alerts)
 * - Writing Expression Evaluator (مصحح التعبير الكتابي /10)
 * - Teacher Voice Selector (رسوم كرتونية / طفل / امرأة + Preview)
 * - Child Exit Lock (PIN + Android Screen Pinning) + Eye-Rest Timer + Dark/Blind Mode
 * - One-Tap JSON Backup & Restore + Offline Pack Manager
 */
export default function ParentPortalScreen({
  profiles = [],
  onRefreshProfiles,
  onStartPackDownload,
  onRequestExitApp,
  onBack,
}) {
  const [unlocked, setUnlocked] = useState(false);
  const [activeTab, setActiveTab] = useState('analytics');
  const [selectedProfileId, setSelectedProfileId] = useState(profiles[0]?.id || '');

  const [progress, setProgress] = useState([]);
  const [mistakes, setMistakes] = useState([]);
  const [reviewQueue, setReviewQueue] = useState([]);
  const [weeklyStats, setWeeklyStats] = useState(null);

  // Voice Selector state
  const [voiceProfileId, setVoiceProfileId] = useState(() => voiceGuide.getVoiceProfileId());
  const [previewingVoice, setPreviewingVoice] = useState(false);

  // Child Exit Lock state
  const [exitLockEnabled, setExitLockEnabled] = useState(() => exitLock.isEnabled());
  const [exitPinInput, setExitPinInput] = useState(() => exitLock.getPin());
  const [exitLockMsg, setExitLockMsg] = useState('');

  // Parent Space PIN change state
  const [parentPinInput, setParentPinInput] = useState(() => getSavedParentPinSync());
  const [parentPinMsg, setParentPinMsg] = useState('');

  // Offline Pack state
  const [packStatus, setPackStatus] = useState(null);
  const [packMsg, setPackMsg] = useState('');

  const {
    darkMode,
    toggleDarkMode,
    blindMode,
    toggleBlindMode,
    eyeRestEnabled,
    toggleEyeRest,
    triggerEyeRestNow,
  } = useAccessibility();

  useEffect(() => {
    if (!selectedProfileId && profiles.length > 0) {
      setSelectedProfileId(profiles[0].id);
    }
  }, [profiles, selectedProfileId]);

  const loadStudentStats = useCallback(async (pid) => {
    if (!pid) return;
    const [prog, mist, queue, weekly] = await Promise.all([
      db.getProfileProgress(pid),
      db.getMistakes(pid),
      offlineStore.getReviewQueue(pid),
      offlineStore.getWeeklyStudyStats(pid),
    ]);
    setProgress(prog);
    setMistakes(mist);
    setReviewQueue(queue);
    setWeeklyStats(weekly);
  }, []);

  useEffect(() => {
    if (!unlocked) return;
    loadStudentStats(selectedProfileId);
    packManager
      .isPackInstalled('g3')
      .then((installed) => setPackStatus({ installed }))
      .catch(() => {});
  }, [unlocked, selectedProfileId, loadStudentStats]);

  if (!unlocked) {
    return (
      <ParentPinGate
        onUnlocked={() => setUnlocked(true)}
        onBack={onBack}
      />
    );
  }

  const activeProfile = profiles.find((p) => p.id === selectedProfileId) || profiles[0];

  const handleSelectVoice = async (id) => {
    setVoiceProfileId(id);
    await voiceGuide.setVoiceProfile(id);
    voiceGuide.playSfx('tap');
  };

  const handlePreviewVoice = async () => {
    setPreviewingVoice(true);
    try {
      await voiceGuide.previewVoice(voiceProfileId);
    } finally {
      setTimeout(() => setPreviewingVoice(false), 1200);
    }
  };

  const handleToggleExitLock = async () => {
    const next = !exitLockEnabled;
    const res = await exitLock.setEnabled(next);
    setExitLockEnabled(res.enabled);
    setExitLockMsg(
      res.enabled
        ? `تم تفعيل قفل خروج الطفل وتثبيت الشاشة ✓ (الكود: ${exitLock.getPin()})`
        : 'تم تعطيل قفل خروج الطفل وفك تثبيت الشاشة ✓'
    );
  };

  const handleSaveExitPin = async () => {
    const clean = exitPinInput.replace(/\D/g, '').slice(0, 4);
    if (clean.length !== 4) {
      setExitLockMsg('يرجى إدخال 4 أرقام صحيحة لكود الخروج.');
      return;
    }
    await exitLock.setPin(clean);
    setExitPinInput(clean);
    setExitLockMsg(`تم حفظ كود خروج الطفل الجديد (${clean}) ✓`);
  };

  const handleSaveParentPin = async () => {
    const clean = parentPinInput.replace(/\D/g, '').slice(0, 4);
    if (clean.length !== 4) {
      setParentPinMsg('يجب أن يتكون كود فضاء الأولياء من 4 أرقام.');
      return;
    }
    await saveParentPin(clean);
    setParentPinInput(clean);
    setParentPinMsg(`تم تحديث كود دخول فضاء الأولياء إلى ${clean} ✓`);
  };

  const handleVerifyPack = async () => {
    setPackMsg('جاري فحص سلامة ملفات حزمة السنة الثالثة...');
    const res = await packManager.verifyPackIntegrity('g3');
    setPackMsg(
      res.ok
        ? `جميع الملفات سليمة ومؤكّدة أوفلاين (${res.checked || 1276} ملف) ✓`
        : res.message || 'تحتاج بعض الملفات لإعادة التحميل.'
    );
    const installed = await packManager.isPackInstalled('g3');
    setPackStatus({ installed });
  };

  return (
    <div
      dir="rtl"
      data-testid="parent-portal-dashboard"
      className="min-h-dvh bg-[#F8FAFC] pb-28 text-slate-900 dark:bg-[#0F172A] dark:text-slate-100"
    >
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBack}
              className="touch-target flex items-center gap-1.5 rounded-2xl bg-slate-100 px-3.5 py-2 text-xs font-black text-slate-800 active:scale-95 dark:bg-slate-800 dark:text-slate-100"
            >
              <ArrowRight className="h-4 w-4" />
              <span>خروج</span>
            </button>

            <div className="text-center">
              <h1 className="font-display text-lg font-black text-slate-900 dark:text-white sm:text-xl">
                فضاء الأولياء 🛡️
              </h1>
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                متابعة، تقييم التعبير، الأمان، والنسخ الاحتياطي
              </p>
            </div>

            <span className="rounded-xl bg-emerald-100 px-2.5 py-1.5 text-[10px] font-black text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              محلي 100%
            </span>
          </div>

          {/* Student Profile Selector Pills */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
              التلميذ:
            </span>
            {profiles.map((p) => {
              const active = p.id === activeProfile?.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    voiceGuide.playSfx('tap');
                    setSelectedProfileId(p.id);
                  }}
                  className={`flex min-h-[44px] items-center gap-2 rounded-2xl px-3.5 py-1.5 text-xs font-black transition ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-blue-50 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <img src={p.avatar} alt="" className="h-6 w-6 rounded-full object-contain" />
                  <span>{p.name}</span>
                </button>
              );
            })}
          </div>

          {/* 4 Section Tabs */}
          <nav className="mt-3 grid grid-cols-4 gap-1.5">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`parent-tab-${t.id}`}
                  onClick={() => {
                    voiceGuide.playSfx('tap');
                    setActiveTab(t.id);
                  }}
                  className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-[11px] font-black transition ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-5">
        {/* TAB 1: Analytics Dashboard */}
        {activeTab === 'analytics' && activeProfile && (
          <ParentAnalyticsDashboard
            profile={activeProfile}
            progress={progress}
            mistakes={mistakes}
            reviewQueue={reviewQueue}
            weeklyStats={weeklyStats}
            onResolveMistake={async (id) => {
              await db.resolveMistake(id);
              await loadStudentStats(activeProfile.id);
            }}
          />
        )}

        {/* TAB 2: Writing Expression Evaluator (مصحح التعبير الكتابي) */}
        {activeTab === 'writing' && activeProfile && (
          <WritingEvaluator profile={activeProfile} />
        )}

        {/* TAB 3: Voice Selector, Child Exit Lock, Eye-Rest Timer, Accessibility & Parent PIN */}
        {activeTab === 'controls' && (
          <div className="space-y-5">
            {/* Voice Selector (رسوم كرتونية / طفل / امرأة) */}
            <section
              aria-label="إعدادات صوت المعلم / القارئ"
              className="blind-card rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Volume2 className="h-5 w-5 text-violet-600" />
                  <h2 className="font-display text-base font-black text-slate-900 dark:text-white">
                    إعدادات صوت المعلم / القارئ
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handlePreviewVoice}
                  className="touch-target flex items-center gap-1.5 rounded-2xl bg-violet-600 px-4 py-2 text-xs font-black text-white shadow-sm active:scale-95"
                >
                  <Volume2 className="h-4 w-4" />
                  <span>{previewingVoice ? 'جاري التجربة...' : 'تجربة الصوت'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {VOICE_PROFILES.map((vp) => {
                  const selected = voiceProfileId === vp.id;
                  return (
                    <button
                      key={vp.id}
                      type="button"
                      onClick={() => handleSelectVoice(vp.id)}
                      className={`touch-target flex flex-col items-center rounded-2xl border-2 p-3.5 text-center transition ${
                        selected
                          ? 'border-violet-500 bg-violet-50 ring-2 ring-violet-200 dark:bg-violet-950/60'
                          : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900'
                      }`}
                    >
                      <span className="text-3xl">{vp.emoji}</span>
                      <span className="mt-1 text-sm font-black text-slate-900 dark:text-white">
                        {vp.label}
                      </span>
                      <span className="mt-0.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {vp.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Eye-Rest Timer + Dark Mode + Blind Mode */}
            <section className="blind-card rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
              <h2 className="mb-3 font-display text-base font-black text-slate-900 dark:text-white">
                راحة العين وإمكانية الوصول 👀🌙
              </h2>
              <div className="space-y-3">
                {/* 20-Minute Eye-Rest Timer */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 p-3.5 dark:bg-slate-900/60">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-sm font-black text-slate-900 dark:text-white">
                      <Eye className="h-4 w-4 text-emerald-600" />
                      <span>مؤقت راحة العين (كل 20 دقيقة)</span>
                    </div>
                    <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      يُذكّر الطفل تلقائياً بأخذ استراحة 20 ثانية لحماية البصر.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="eye-rest-toggle"
                      onClick={toggleEyeRest}
                      className={`min-h-[48px] rounded-2xl px-4 py-2 text-xs font-black transition ${
                        eyeRestEnabled
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {eyeRestEnabled ? 'مُفعّل ✓' : 'معطّل'}
                    </button>
                    <button
                      type="button"
                      data-testid="test-eye-rest-btn"
                      onClick={triggerEyeRestNow}
                      className="min-h-[48px] rounded-2xl bg-blue-100 px-3 py-2 text-xs font-black text-blue-800 dark:bg-blue-950 dark:text-blue-200"
                    >
                      تجربة
                    </button>
                  </div>
                </div>

                {/* Dark Mode & Blind Mode */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={toggleDarkMode}
                    className="touch-target flex items-center justify-between rounded-2xl bg-slate-50 p-3.5 text-right dark:bg-slate-900/60"
                  >
                    <div className="flex items-center gap-2">
                      {darkMode ? (
                        <Sun className="h-5 w-5 text-amber-400" />
                      ) : (
                        <Moon className="h-5 w-5 text-blue-600" />
                      )}
                      <span className="text-sm font-black text-slate-900 dark:text-white">
                        الوضع الليلي (Dark Mode)
                      </span>
                    </div>
                    <span className="rounded-xl bg-blue-100 px-2.5 py-1 text-xs font-black text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                      {darkMode ? 'مُفعّل' : 'نهاري'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleBlindMode}
                    className="touch-target flex items-center justify-between rounded-2xl bg-slate-50 p-3.5 text-right dark:bg-slate-900/60"
                  >
                    <div className="flex items-center gap-2">
                      <Volume2 className="h-5 w-5 text-amber-500" />
                      <span className="text-sm font-black text-slate-900 dark:text-white">
                        وضع الكفيف وضعاف البصر
                      </span>
                    </div>
                    <span
                      className={`rounded-xl px-2.5 py-1 text-xs font-black ${
                        blindMode
                          ? 'bg-amber-400 text-black'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {blindMode ? 'مُفعّل' : 'معطّل'}
                    </span>
                  </button>
                </div>
              </div>
            </section>

            {/* Child Exit Lock (قفل خروج الطفل — وضع التركيز) */}
            <section
              aria-label="قفل خروج الطفل (وضع التركيز)"
              className="blind-card rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Lock className="h-5 w-5 text-amber-600" />
                    <h2 className="font-display text-base font-black text-slate-900 dark:text-white">
                      قفل خروج الطفل (وضع التركيز)
                    </h2>
                  </div>
                  <p className="mt-1 text-xs font-bold text-slate-500 dark:text-slate-400">
                    يمنع الطفل من الخروج عبر زر الرجوع أو تثبيت الشاشة دون إدخال كود الولي.
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="exit-lock-toggle"
                  onClick={handleToggleExitLock}
                  className={`min-h-[48px] rounded-2xl px-5 py-2.5 text-xs font-black transition ${
                    exitLockEnabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                  }`}
                >
                  {exitLockEnabled ? 'مُفعّل 🔒' : 'معطّل'}
                </button>
              </div>

              <div className="mt-4 flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  data-testid="exit-pin-input"
                  value={exitPinInput}
                  onChange={(e) => setExitPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="كود الخروج (4 أرقام)"
                  className="min-h-[48px] flex-1 rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-center font-display text-lg font-black tracking-widest dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  data-testid="save-exit-pin-btn"
                  onClick={handleSaveExitPin}
                  className="touch-target rounded-2xl bg-amber-500 px-5 text-xs font-black text-white"
                >
                  حفظ الكود
                </button>
              </div>

              {exitLockMsg && (
                <p className="mt-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                  {exitLockMsg}
                </p>
              )}

              {onRequestExitApp && (
                <button
                  type="button"
                  data-testid="exit-app-btn"
                  onClick={onRequestExitApp}
                  className="touch-target mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-red-50 py-3 text-xs font-black text-red-700 ring-1 ring-red-200 dark:bg-red-950/40 dark:text-red-300 dark:ring-red-900"
                >
                  <LogOut className="h-4 w-4" />
                  <span>خروج من التطبيق {exitLockEnabled ? '(يتطلب الكود)' : ''}</span>
                </button>
              )}
            </section>

            {/* Change Parent Space PIN */}
            <section className="blind-card rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
              <h2 className="mb-2 font-display text-base font-black text-slate-900 dark:text-white">
                تغيير كود دخول فضاء الأولياء (4 أرقام)
              </h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  data-testid="parent-space-pin-input"
                  value={parentPinInput}
                  onChange={(e) => setParentPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="min-h-[48px] flex-1 rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-center font-display text-lg font-black tracking-widest dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  data-testid="save-parent-pin-btn"
                  onClick={handleSaveParentPin}
                  className="touch-target rounded-2xl bg-blue-600 px-5 text-xs font-black text-white"
                >
                  تغيير الكود
                </button>
              </div>
              {parentPinMsg && (
                <p className="mt-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                  {parentPinMsg}
                </p>
              )}
            </section>
          </div>
        )}

        {/* TAB 4: JSON Backup & Restore + Offline Pack Manager + Profiles */}
        {activeTab === 'backup' && (
          <div className="space-y-5">
            <BackupRestorePanel
              onRestored={async () => {
                if (onRefreshProfiles) await onRefreshProfiles();
                if (selectedProfileId) await loadStudentStats(selectedProfileId);
              }}
            />

            {/* Offline Grade 3 Pack Manager */}
            <section className="blind-card rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Package className="h-5 w-5 text-teal-600" />
                  <h2 className="font-display text-base font-black text-slate-900 dark:text-white">
                    مدير حزمة السنة الثالثة (أوفلاين)
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-black text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{packStatus?.installed ? 'مثبّتة وجاهزة' : 'جاهزة للتثبيت'}</span>
                </span>
              </div>

              <p className="mb-3 text-xs font-bold text-slate-600 dark:text-slate-300">
                تشمل 9 كتب مدرسية PDF رسمية + 1,267 ملف صوتي MP3 تعمل 100% بدون إنترنت.
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleVerifyPack}
                  className="touch-target flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-teal-600 px-4 py-3 text-xs font-black text-white active:scale-95"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>فحص سلامة الملفات</span>
                </button>
                {onStartPackDownload && (
                  <button
                    type="button"
                    onClick={onStartPackDownload}
                    className="touch-target flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-slate-100 px-4 py-3 text-xs font-black text-slate-800 dark:bg-slate-700 dark:text-slate-100"
                  >
                    <span>فتح شاشة الحزمة</span>
                  </button>
                )}
              </div>

              {packMsg && (
                <p className="mt-2.5 rounded-xl bg-teal-50 p-2.5 text-xs font-extrabold text-teal-900 dark:bg-teal-950/60 dark:text-teal-200">
                  {packMsg}
                </p>
              )}
            </section>

            {/* Manage Student Profiles */}
            {profiles.length > 1 && (
              <section className="blind-card rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
                <h2 className="mb-3 font-display text-base font-black text-slate-900 dark:text-white">
                  إدارة ملفات التلاميذ ({profiles.length})
                </h2>
                <div className="space-y-2">
                  {profiles.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-2xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-900/60"
                    >
                      <div className="flex items-center gap-2.5">
                        <img src={p.avatar} alt="" className="h-9 w-9 rounded-full object-contain" />
                        <div>
                          <div className="text-sm font-black text-slate-900 dark:text-white">
                            {p.name}
                          </div>
                          <div className="text-[11px] font-bold text-slate-500">
                            ⭐ {p.stars || 0} نجمة
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await db.deleteProfile(p.id);
                          if (onRefreshProfiles) await onRefreshProfiles();
                        }}
                        aria-label={`حذف ملف ${p.name}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-950/50 dark:text-red-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
