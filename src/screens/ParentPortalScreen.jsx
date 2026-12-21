import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  LogOut,
  ShieldCheck,
  Star,
  Trash2,
  UserPlus,
  Users,
  Volume2,
} from 'lucide-react';
import {
  G3_BUILDING_LESSON_COUNTS,
  G3_SUBJECT_BUILDINGS,
  GRADES_REGISTRY,
} from '../data/gradesRegistry';
import { db } from '../services/db';
import { packManager } from '../services/packManager';
import { VOICE_PROFILES, voiceGuide } from '../services/voiceGuide';
import { exitLock } from '../services/exitLock';

const PIN_STORAGE_KEY = 'madrasat_parent_pin';

/**
 * Parent Portal (بوابة الولي):
 * - Protected by a simple Math Gate (e.g. 7 × 4 = ?) OR customizable 4-digit PIN
 * - Per-child progress across the 8 subjects, total study time, stars & XP
 * - "المفاهيم التي تحتاج مراجعة" from mistakes_log
 * - Parent-Controlled Voice Selector (رسوم كرتونية / طفل / امرأة) + Preview
 * - Child Exit Lock ("قفل خروج الطفل — وضع التركيز") with 4-digit PIN + Android Screen Pinning
 * - Pack Manager UI: download, verify, or delete grade packs (G3 now, others later)
 * - Profile Management
 */
export default function ParentPortalScreen({
  profiles = [],
  onRefreshProfiles,
  onStartPackDownload,
  onRequestExitApp,
  onBack,
}) {
  // Math gate challenge
  const [gateChallenge] = useState(() => {
    const a = 6 + Math.floor(Math.random() * 4); // 6..9
    const b = 3 + Math.floor(Math.random() * 5); // 3..7
    return { a, b, answer: a * b };
  });
  const [savedPin, setSavedPin] = useState(
    () => (typeof window !== 'undefined' ? window.localStorage?.getItem(PIN_STORAGE_KEY) || '' : '')
  );
  const [gateInput, setGateInput] = useState('');
  const [gateError, setGateError] = useState('');
  const [unlocked, setUnlocked] = useState(false);

  // Dashboard state
  const [selectedProfileId, setSelectedProfileId] = useState(
    profiles[0]?.id || 'profile_abdelrahman'
  );
  const [progress, setProgress] = useState([]);
  const [mistakes, setMistakes] = useState([]);
  const [packs, setPacks] = useState([]);
  const [verifyMsg, setVerifyMsg] = useState('');
  const [customPackUrl, setCustomPackUrl] = useState(() => packManager.getCustomPackBaseUrl());
  const [newPin, setNewPin] = useState('');
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentGender, setNewStudentGender] = useState('boy');
  const [voiceProfileId, setVoiceProfileId] = useState(() => voiceGuide.getVoiceProfileId());
  const [voiceSavedMsg, setVoiceSavedMsg] = useState('');
  const [previewingVoice, setPreviewingVoice] = useState(false);

  // Child Exit Lock state ("قفل خروج الطفل — وضع التركيز")
  const [exitLockEnabled, setExitLockEnabled] = useState(() => exitLock.isEnabled());
  const [exitPinInput, setExitPinInput] = useState('');
  const [exitLockMsg, setExitLockMsg] = useState('');
  const [isDefaultExitPin, setIsDefaultExitPin] = useState(() => exitLock.isUsingDefaultPin());

  useEffect(() => {
    if (!unlocked) return;
    loadPortalData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked, selectedProfileId]);

  const loadPortalData = async () => {
    const [prog, mist, installedPacks] = await Promise.all([
      db.getProfileProgress(selectedProfileId),
      db.getMistakes(selectedProfileId),
      db.getAllInstalledPacks(),
    ]);
    setProgress(prog);
    setMistakes(mist);
    setPacks(installedPacks);
  };

  const handleGateSubmit = (e) => {
    e.preventDefault();
    const val = gateInput.trim();
    const ok = savedPin ? val === savedPin : Number(val) === gateChallenge.answer;
    if (ok) {
      voiceGuide.playSfx('success');
      setUnlocked(true);
      setGateError('');
    } else {
      voiceGuide.playSfx('gentle_hint');
      setGateError(savedPin ? 'الرمز السري غير صحيح، حاول مرة أخرى.' : 'الناتج غير صحيح، حاول مرة أخرى.');
    }
  };

  const selectedProfile = profiles.find((p) => p.id === selectedProfileId) || profiles[0];

  const subjectStats = useMemo(() => {
    const counts = {};
    for (const r of progress) {
      if (r.completed) {
        counts[r.subject_id] = (counts[r.subject_id] || 0) + 1;
      }
    }
    return G3_SUBJECT_BUILDINGS.map((b) => {
      const done = counts[b.id] || 0;
      const total = G3_BUILDING_LESSON_COUNTS[b.id] || 10;
      const pct = Math.min(100, Math.round((done / total) * 100));
      return { ...b, done, total, pct };
    });
  }, [progress]);

  const studyMinutes = Math.max(1, Math.round((selectedProfile?.study_seconds || 0) / 60));
  const g3Pack = packs.find((p) => p.pack_id === 'g3');

  // ---- LOCKED GATE SCREEN ----
  if (!unlocked) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-900 px-4 py-8 text-white">
        <div className="w-full max-w-md rounded-[2rem] bg-slate-800 p-6 shadow-2xl ring-2 ring-slate-700">
          <div className="mb-4 flex items-center justify-between">
            <button
              type="button"
              onClick={onBack}
              className="flex h-11 items-center gap-1 rounded-2xl bg-slate-700 px-3.5 text-sm font-bold text-white"
            >
              <ArrowRight className="h-5 w-5" />
              <span>رجوع</span>
            </button>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-extrabold text-amber-300">
              <Lock className="h-4 w-4" />
              <span>مساحة الأولياء فقط</span>
            </span>
          </div>

          <h1 className="text-center font-display text-2xl font-black text-white">
            بوابة الولي 🛡️
          </h1>
          <p className="mt-1 text-center text-sm font-semibold text-slate-300">
            {savedPin
              ? 'أدخل الرمز السري المكوّن من 4 أرقام للمتابعة:'
              : 'أجب عن العملية الحسابية التالية للتأكد أنك ولي الأمر:'}
          </p>

          {!savedPin && (
            <div
              dir="ltr"
              className="my-5 rounded-2xl bg-slate-900 py-5 text-center font-display text-3xl font-black text-amber-400"
            >
              {gateChallenge.a} × {gateChallenge.b} = ?
            </div>
          )}

          <form onSubmit={handleGateSubmit} className="mt-4 space-y-4">
            <input
              type="number"
              inputMode="numeric"
              required
              value={gateInput}
              onChange={(e) => setGateInput(e.target.value)}
              placeholder={savedPin ? 'أدخل الرمز (4 أرقام)...' : 'اكتب الناتج هنا...'}
              className="w-full rounded-2xl border-2 border-slate-600 bg-slate-900 px-4 py-3.5 text-center text-2xl font-black text-white outline-none focus:border-amber-400"
            />

            {gateError && (
              <p role="alert" className="text-center text-sm font-bold text-rose-400">
                {gateError}
              </p>
            )}

            <button
              type="submit"
              className="glossy-btn-3d touch-target w-full rounded-2xl bg-gradient-to-l from-amber-500 to-orange-500 py-3.5 text-base font-black text-white"
            >
              دخول بوابة الولي 🔓
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ---- UNLOCKED PARENT DASHBOARD ----
  return (
    <div className="min-h-dvh bg-slate-100 pb-16 text-slate-800">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="flex h-12 items-center gap-1.5 rounded-2xl bg-slate-100 px-3.5 text-sm font-extrabold text-slate-700"
            >
              <ArrowRight className="h-5 w-5" />
              <span>خروج</span>
            </button>
            <div>
              <h1 className="font-display text-xl font-black text-slate-900">بوابة الولي 🛡️</h1>
              <p className="text-xs font-bold text-slate-500">
                متابعة التقدّم الدراسي، المفاهيم الصعبة، وإدارة الحزم
              </p>
            </div>
          </div>

          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-800">
            SQLite محلي • آمن 100%
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 pt-5">
        {/* Student Selector Pills */}
        <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="mb-3 flex items-center gap-2 text-base font-black text-slate-800">
            <Users className="h-5 w-5 text-teal-600" />
            <span>اختر ملف التلميذ للمتابعة:</span>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {profiles.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedProfileId(p.id)}
                className={`flex items-center gap-2 rounded-2xl border-2 px-4 py-2 text-sm font-black transition ${
                  p.id === selectedProfileId
                    ? 'border-teal-500 bg-teal-50 text-teal-900'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <img src={p.avatar} alt={p.name} className="h-8 w-8 rounded-full object-contain" />
                <span>{p.name}</span>
              </button>
            ))}
          </div>

          {/* Summary KPIs */}
          {selectedProfile && (
            <div className="mt-4 grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-amber-50 p-3.5 text-center ring-1 ring-amber-200">
                <Star className="mx-auto h-6 w-6 fill-amber-400 text-amber-500" />
                <div className="mt-1 text-2xl font-black text-amber-950">
                  {selectedProfile.stars || 0}
                </div>
                <div className="text-xs font-bold text-amber-800">مجموع النجوم</div>
              </div>
              <div className="rounded-2xl bg-sky-50 p-3.5 text-center ring-1 ring-sky-200">
                <Clock className="mx-auto h-6 w-6 text-sky-600" />
                <div className="mt-1 text-2xl font-black text-sky-950">{studyMinutes} د</div>
                <div className="text-xs font-bold text-sky-800">وقت الدراسة</div>
              </div>
              <div className="rounded-2xl bg-emerald-50 p-3.5 text-center ring-1 ring-emerald-200">
                <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-600" />
                <div className="mt-1 text-2xl font-black text-emerald-950">
                  {progress.filter((r) => r.completed).length}
                </div>
                <div className="text-xs font-bold text-emerald-800">دروس مكتملة</div>
              </div>
            </div>
          )}
        </section>

        {/* Per-Child Progress across the 8 Subjects */}
        <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <h2 className="mb-4 font-display text-lg font-black text-slate-900">
            📊 تقدّم {selectedProfile?.name} في المواد الثمانية (السنة الثالثة)
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {subjectStats.map((s) => (
              <div key={s.id} className="rounded-2xl border border-slate-200 p-3.5">
                <div className="mb-1.5 flex items-center justify-between text-sm font-black">
                  <span>{s.title}</span>
                  <span className="text-teal-700">
                    {s.done} / {s.total} ({s.pct}%)
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${s.pct}%`, backgroundColor: s.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Concepts Needing Review (from mistakes_log) */}
        <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-black text-slate-900">
            <AlertCircle className="h-5 w-5 text-orange-500" />
            <span>المفاهيم التي تحتاج مراجعة ({mistakes.length})</span>
          </h2>
          {mistakes.length === 0 ? (
            <p className="rounded-2xl bg-emerald-50 p-4 text-sm font-bold text-emerald-800">
              ممتاز! لم يتم تسجيل أي مفاهيم صعبة تحتاج مراجعة حالياً لـ {selectedProfile?.name}.
            </p>
          ) : (
            <div className="space-y-2.5">
              {mistakes.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-orange-50/80 p-3.5 ring-1 ring-orange-200"
                >
                  <div>
                    <div className="text-sm font-extrabold text-slate-800">{m.concept}</div>
                    <div className="text-xs font-bold text-slate-500">
                      المادة: {G3_SUBJECT_BUILDINGS.find((b) => b.id === m.subject_id)?.title || m.subject_id}{' '}
                      • عدد المحاولات: {m.attempts}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await db.resolveMistake(m.id);
                      loadPortalData();
                    }}
                    className="shrink-0 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-black text-white"
                  >
                    تمت المراجعة ✓
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Parent-Controlled Voice Selector (إعدادات صوت المعلم / القارئ) */}
        <section
          aria-label="إعدادات صوت المعلم / القارئ"
          className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200"
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-display text-lg font-black text-slate-900">
                <Volume2 className="h-5 w-5 text-purple-600" />
                <span>إعدادات صوت المعلم / القارئ</span>
              </h2>
              <p className="mt-0.5 text-xs font-bold text-slate-500">
                اختر نبرة الصوت المناسبة لطفلك لتُطبّق على جميع الدروس والقراءة الصوتية:
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                setPreviewingVoice(true);
                try {
                  await voiceGuide.previewVoice(voiceProfileId);
                } finally {
                  setTimeout(() => setPreviewingVoice(false), 1200);
                }
              }}
              className="glossy-btn-3d touch-target flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-purple-600 to-fuchsia-600 px-5 py-3 text-sm font-black text-white"
            >
              <Volume2 className={`h-5 w-5 ${previewingVoice ? 'animate-bounce' : ''}`} />
              <span>تجربة الصوت</span>
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {VOICE_PROFILES.map((vp) => {
              const active = voiceProfileId === vp.id;
              return (
                <button
                  key={vp.id}
                  type="button"
                  data-voice-id={vp.id}
                  aria-pressed={active}
                  onClick={async () => {
                    await voiceGuide.setVoiceProfile(vp.id);
                    setVoiceProfileId(vp.id);
                    setVoiceSavedMsg(`تم حفظ صوت «${vp.label}» وتطبيقه على جميع الدروس ✓`);
                    voiceGuide.playSfx('success');
                  }}
                  className={`flex flex-col items-center rounded-2xl border-2 p-4 text-center transition active:scale-98 ${
                    active
                      ? 'border-purple-500 bg-purple-50/90 text-purple-950 ring-2 ring-purple-300 shadow-sm'
                      : 'border-slate-200 bg-slate-50/50 text-slate-700 hover:border-purple-300'
                  }`}
                >
                  <span className="text-3xl" aria-hidden="true">
                    {vp.emoji}
                  </span>
                  <span className="mt-2 font-display text-base font-black">{vp.label}</span>
                  <span className="mt-1 text-xs font-bold leading-snug text-slate-500">
                    {vp.subtitle}
                  </span>
                  {active && (
                    <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-purple-600 px-3 py-0.5 text-[11px] font-black text-white">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>مُفعّل حالياً</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {voiceSavedMsg && (
            <div
              role="status"
              className="mt-3 rounded-2xl bg-emerald-50 p-3 text-xs font-extrabold text-emerald-800 ring-1 ring-emerald-200"
            >
              {voiceSavedMsg}
            </div>
          )}
        </section>

        {/* Child Exit Lock ("قفل خروج الطفل — وضع التركيز") */}
        <section
          aria-label="قفل خروج الطفل (وضع التركيز)"
          className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="flex items-center gap-2 font-display text-lg font-black text-slate-900">
                <Lock className="h-5 w-5 text-amber-600" />
                <span>قفل خروج الطفل (وضع التركيز)</span>
              </h2>
              <p className="mt-0.5 text-xs font-bold leading-relaxed text-slate-500">
                يمنع الطفل من الخروج من التطبيق عبر زر الرجوع أو تثبيت شاشة أندرويد حتى يُدخل الولي الكود المكوّن من 4 أرقام.
              </p>
            </div>

            {/* Accessible Toggle Switch */}
            <button
              type="button"
              role="switch"
              aria-checked={exitLockEnabled}
              data-testid="exit-lock-toggle"
              onClick={async () => {
                if (exitLockEnabled) {
                  await exitLock.disableLock();
                  setExitLockEnabled(false);
                  setExitLockMsg('تم تعطيل قفل خروج الطفل وفك تثبيت الشاشة ✓');
                } else {
                  await exitLock.enableLock();
                  setExitLockEnabled(true);
                  setExitLockMsg(
                    `تم تفعيل قفل خروج الطفل وتثبيت الشاشة ✓ (الكود الحالي: ${
                      exitLock.isUsingDefaultPin() ? '1234 الافتراضي' : 'كودك المخصص'
                    })`
                  );
                }
                voiceGuide.playSfx('success');
              }}
              className={`touch-target flex items-center gap-2.5 rounded-2xl px-4 py-2.5 text-sm font-black transition active:scale-95 ${
                exitLockEnabled
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full ${
                  exitLockEnabled ? 'bg-amber-300' : 'bg-slate-400'
                }`}
              />
              <span>{exitLockEnabled ? 'مُفعّل 🔒' : 'مُعطّل'}</span>
            </button>
          </div>

          {/* 4-Digit Exit PIN Setter */}
          <div className="mt-4 rounded-2xl bg-amber-50/70 p-4 ring-1 ring-amber-200">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-amber-950">
              <label htmlFor="exit-lock-pin-input">تعيين / تغيير كود الخروج (4 أرقام):</label>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-black text-amber-800 ring-1 ring-amber-200">
                {isDefaultExitPin ? 'الكود الافتراضي: 1234' : 'تم تعيين كود مخصص ✓'}
              </span>
            </div>

            <div className="flex gap-2">
              <input
                id="exit-lock-pin-input"
                data-testid="exit-pin-input"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={exitPinInput}
                onChange={(e) => setExitPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="أدخل 4 أرقام جديدة..."
                className="flex-1 rounded-xl border-2 border-amber-200 bg-white px-3.5 py-2.5 text-center text-base font-black tracking-widest text-slate-800 outline-none focus:border-amber-500"
              />
              <button
                type="button"
                data-testid="save-exit-pin-btn"
                disabled={exitPinInput.length !== 4}
                onClick={async () => {
                  try {
                    await exitLock.setPin(exitPinInput);
                    setIsDefaultExitPin(exitLock.isUsingDefaultPin());
                    setExitPinInput('');
                    setExitLockMsg('تم حفظ كود خروج الطفل الجديد بنجاح ✓');
                    voiceGuide.playSfx('success');
                  } catch (err) {
                    setExitLockMsg(err.message);
                  }
                }}
                className="glossy-btn-3d rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-black text-white disabled:opacity-45"
              >
                حفظ الكود
              </button>
            </div>
          </div>

          {exitLockMsg && (
            <div
              role="status"
              className="mt-3 rounded-2xl bg-emerald-50 p-3 text-xs font-extrabold text-emerald-800 ring-1 ring-emerald-200"
            >
              {exitLockMsg}
            </div>
          )}

          {/* PIN-Protected App Exit Button */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <span className="text-xs font-bold text-slate-500">
              {exitLockEnabled
                ? 'للخروج الآمن من التطبيق وفك تثبيت الشاشة، اضغط الزر وأدخل كود الولي:'
                : 'يمكنك إغلاق التطبيق مباشرةً من هنا:'}
            </span>
            <button
              type="button"
              data-testid="exit-app-btn"
              onClick={() => {
                voiceGuide.playSfx('tap');
                if (onRequestExitApp) onRequestExitApp();
              }}
              className="touch-target flex items-center justify-center gap-2 rounded-2xl bg-rose-600 px-5 py-3 text-sm font-black text-white shadow-sm transition hover:bg-rose-700 active:scale-95"
            >
              <LogOut className="h-4 w-4" />
              <span>خروج من التطبيق</span>
            </button>
          </div>
        </section>

        {/* Pack Manager UI */}
        <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <h2 className="mb-3 font-display text-lg font-black text-slate-900">
            📦 مدير حزم السنوات الدراسية (Offline Pack Manager)
          </h2>

          <div className="space-y-3">
            {GRADES_REGISTRY.map((g) => {
              const isG3 = g.code === 'G3';
              const installed = isG3 && g3Pack?.status === 'installed';
              return (
                <div
                  key={g.code}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-slate-900">{g.title}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${
                          installed
                            ? 'bg-emerald-100 text-emerald-800'
                            : isG3
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {installed ? 'مثبّتة وجاهزة بدون إنترنت ✓' : isG3 ? 'متاحة للتحميل' : 'قريباً'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-bold text-slate-500">
                      {isG3
                        ? `1,267 ملف صوتي MP3 + 9 كتب مدرسية PDF (~295.5 MB)`
                        : 'سيتم إضافتها كحزمة مستقلة قابلة للتحميل مستقبلاً'}
                    </p>
                  </div>

                  {isG3 && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onStartPackDownload('g3')}
                        className="flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-black text-white"
                      >
                        <Download className="h-4 w-4" />
                        <span>{installed ? 'تحديث / إعادة تحميل' : 'تحميل الحزمة'}</span>
                      </button>

                      {installed && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await packManager.verifyPackIntegrity('g3');
                              setVerifyMsg(res.message);
                            }}
                            className="flex items-center gap-1.5 rounded-xl bg-sky-100 px-3.5 py-2 text-xs font-black text-sky-900"
                          >
                            <ShieldCheck className="h-4 w-4" />
                            <span>فحص السلامة</span>
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              await packManager.deletePack('g3');
                              setVerifyMsg('تم حذف ملفات حزمة السنة الثالثة من الجهاز.');
                              loadPortalData();
                            }}
                            className="flex items-center gap-1.5 rounded-xl bg-rose-100 px-3.5 py-2 text-xs font-black text-rose-700"
                          >
                            <Trash2 className="h-4 w-4" />
                            <span>حذف الحزمة</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {verifyMsg && (
            <div className="mt-3 rounded-2xl bg-sky-50 p-3 text-xs font-extrabold text-sky-900 ring-1 ring-sky-200">
              {verifyMsg}
            </div>
          )}

          {/* Optional Custom Mirror URL for HTTPS / LAN Pack Server */}
          <div className="mt-4 rounded-2xl bg-slate-50 p-3.5">
            <label className="mb-1 block text-xs font-black text-slate-600" htmlFor="pack-url-input">
              رابط خادم الحزم (اختياري — GitHub Releases أو HTTPS مباشر):
            </label>
            <div className="flex gap-2">
              <input
                id="pack-url-input"
                type="url"
                dir="ltr"
                value={customPackUrl}
                onChange={(e) => setCustomPackUrl(e.target.value)}
                placeholder="https://github.com/hocinemaassem-source/madrasat-smart-school/releases/download/pack-g3-v3.0.0"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-teal-500"
              />
              <button
                type="button"
                onClick={() => {
                  packManager.setCustomPackBaseUrl(customPackUrl);
                  setVerifyMsg('تم حفظ رابط خادم الحزم بنجاح.');
                }}
                className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-black text-white"
              >
                حفظ
              </button>
            </div>
          </div>
        </section>

        {/* Manage Profiles & Optional 4-Digit PIN */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <h3 className="mb-3 flex items-center gap-2 text-base font-black text-slate-900">
              <UserPlus className="h-5 w-5 text-teal-600" />
              <span>إدارة ملفات التلاميذ</span>
            </h3>
            <div className="space-y-2">
              {profiles.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-2xl bg-slate-50 px-3 py-2"
                >
                  <span className="text-sm font-extrabold">{p.name}</span>
                  {p.id !== 'profile_abdelrahman' ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await db.deleteProfile(p.id);
                        await onRefreshProfiles();
                      }}
                      className="rounded-xl bg-rose-100 px-2.5 py-1 text-xs font-black text-rose-700"
                    >
                      حذف
                    </button>
                  ) : (
                    <span className="text-[11px] font-bold text-teal-700">الملف الأساسي</span>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={newStudentName}
                onChange={(e) => setNewStudentName(e.target.value)}
                placeholder="اسم تلميذ جديد..."
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
              />
              <select
                value={newStudentGender}
                onChange={(e) => setNewStudentGender(e.target.value)}
                className="rounded-xl border border-slate-300 px-2 py-2 text-xs font-bold"
              >
                <option value="boy">ولد</option>
                <option value="girl">بنت</option>
              </select>
              <button
                type="button"
                onClick={async () => {
                  if (!newStudentName.trim()) return;
                  await db.createProfile({ name: newStudentName.trim(), gender: newStudentGender });
                  setNewStudentName('');
                  await onRefreshProfiles();
                }}
                className="rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-black text-white"
              >
                إضافة
              </button>
            </div>
          </div>

          <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <h3 className="mb-3 flex items-center gap-2 text-base font-black text-slate-900">
              <Lock className="h-5 w-5 text-amber-600" />
              <span>حماية بوابة الولي (PIN اختياري)</span>
            </h3>
            <p className="mb-3 text-xs font-bold text-slate-500">
              الوضع الافتراضي: مسألة ضرب سريعة. يمكنك تعيين رمز سري من 4 أرقام أو مسحه للعودة للمسألة الحسابية.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="رمز من 4 أرقام..."
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
              />
              <button
                type="button"
                onClick={() => {
                  if (newPin.length === 4) {
                    window.localStorage?.setItem(PIN_STORAGE_KEY, newPin);
                    setSavedPin(newPin);
                    setNewPin('');
                    setVerifyMsg('تم تفعيل الرمز السري المكون من 4 أرقام.');
                  }
                }}
                className="rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-black text-white"
              >
                تعيين PIN
              </button>
              {savedPin && (
                <button
                  type="button"
                  onClick={() => {
                    window.localStorage?.removeItem(PIN_STORAGE_KEY);
                    setSavedPin('');
                    setVerifyMsg('تم إلغاء الرمز والعودة لسؤال الضرب.');
                  }}
                  className="rounded-xl bg-slate-200 px-3 py-2 text-xs font-black text-slate-700"
                >
                  إلغاء
                </button>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
