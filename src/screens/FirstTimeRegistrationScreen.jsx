import React, { useState } from 'react';
import { CheckCircle2, Mail, Sparkles, User, Users, GraduationCap } from 'lucide-react';
import {
  saveRegistrationLocally,
  syncPendingRegistration,
} from '../services/registrationService';
import { voiceGuide } from '../services/voiceGuide';

const GRADE_OPTIONS = [
  'السنة الأولى ابتدائي',
  'السنة الثانية ابتدائي',
  'السنة الثالثة ابتدائي',
  'السنة الرابعة ابتدائي',
  'السنة الخامسة ابتدائي',
];

/**
 * Simple, fast First-Time Registration Screen (shown once on first install).
 * Contains ONLY the 5 approved fields:
 *  - parentName (اسم الولي)
 *  - childrenCount (1..4)
 *  - childrenNames (dynamic inputs based on count)
 *  - grade (defaults to السنة الثالثة ابتدائي)
 *  - email (الإيميل فقط)
 * Strictly offline-first: saves locally immediately & never blocks entry when offline.
 */
export default function FirstTimeRegistrationScreen({
  existingProfiles = [],
  onComplete,
  onCreateChildProfile,
}) {
  const [parentName, setParentName] = useState('');
  const [childrenCount, setChildrenCount] = useState(1);
  const [childrenNames, setChildrenNames] = useState(['', '', '', '']);
  const [grade, setGrade] = useState('السنة الثالثة ابتدائي');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleCountChange = (count) => {
    setChildrenCount(count);
    setError('');
  };

  const handleChildNameChange = (index, value) => {
    setChildrenNames((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const cleanParent = parentName.trim();
    const activeNames = childrenNames
      .slice(0, childrenCount)
      .map((n) => n.trim())
      .filter(Boolean);
    const cleanEmail = email.trim();

    if (!cleanParent) {
      setError('يرجى إدخال اسم الولي.');
      return;
    }
    if (activeNames.length < childrenCount) {
      setError('يرجى إدخال اسم كل طفل حسب العدد المختار.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      // 1. Save registration locally as `pendingRegistration` (100% offline-safe)
      const record = saveRegistrationLocally({
        parentName: cleanParent,
        childrenCount,
        childrenNames: activeNames,
        grade,
        email: cleanEmail,
      });

      // 2. Link registered children's names directly to child profiles in DB (skip duplicates)
      const existingNames = new Set(
        (existingProfiles || []).map((p) => String(p.name || '').trim().toLowerCase())
      );
      if (typeof onCreateChildProfile === 'function') {
        for (const name of activeNames) {
          if (!existingNames.has(name.toLowerCase())) {
            try {
              await onCreateChildProfile({ name, gender: 'boy' });
              existingNames.add(name.toLowerCase());
            } catch (_) {}
          }
        }
      }

      // 3. Fire-and-forget background sync (never blocks app entry!)
      void syncPendingRegistration();

      voiceGuide.playSfx('success');
      if (typeof onComplete === 'function') {
        await onComplete(record);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      dir="rtl"
      data-testid="first-time-registration-screen"
      className="flex min-h-dvh w-full max-w-full flex-col items-center justify-center overflow-x-hidden bg-gradient-to-b from-amber-50 via-[#FFF9F0] to-teal-50 px-4 py-6 text-slate-900 dark:from-slate-950 dark:via-slate-900 dark:to-teal-950 dark:text-slate-100"
    >
      <div className="w-full max-w-md rounded-[2rem] bg-white/95 p-5 shadow-2xl ring-1 ring-slate-200 dark:bg-slate-800/95 dark:ring-slate-700 sm:p-6">
        {/* Header */}
        <div className="mb-4 flex flex-col items-center text-center">
          <img
            src="./icons/app-icon.png"
            alt="شعار مدرسة أم عبد الرحمان"
            className="mb-2.5 h-20 w-20 rounded-3xl object-cover shadow-lg ring-4 ring-amber-200/70 dark:ring-slate-600"
          />
          <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-[11px] font-black text-teal-800 dark:bg-teal-900/50 dark:text-teal-200">
            <Sparkles className="h-3.5 w-3.5" />
            <span>تسجيل سريع لمرة واحدة فقط</span>
          </div>
          <h1 className="font-display text-2xl font-black text-slate-900 dark:text-white">
            مرحباً بكم في مدرسة أم عبد الرحمان
          </h1>
          <p className="mt-1 text-xs font-bold text-slate-500 dark:text-slate-300">
            أدخل بياناتك البسيطة لإنشاء ملفات الأطفال تلقائياً — يعمل حتى بدون إنترنت
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 1. Parent Name */}
          <div>
            <label
              htmlFor="reg-parent-name"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-200"
            >
              <User className="h-4 w-4 text-teal-600" />
              <span>اسم الولي</span>
            </label>
            <input
              id="reg-parent-name"
              type="text"
              value={parentName}
              onChange={(e) => {
                setParentName(e.target.value);
                setError('');
              }}
              placeholder="مثال: أم عبد الرحمان"
              className="min-h-[48px] w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-sm font-bold text-slate-900 outline-none transition focus:border-teal-500 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white"
            />
          </div>

          {/* 2. Number of Children (1..4) */}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-200">
              <Users className="h-4 w-4 text-amber-600" />
              <span>عدد الأطفال</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((num) => {
                const active = childrenCount === num;
                return (
                  <button
                    key={num}
                    type="button"
                    data-testid={`reg-count-${num}`}
                    onClick={() => handleCountChange(num)}
                    className={`min-h-[46px] rounded-2xl border-2 text-base font-black transition ${
                      active
                        ? 'border-teal-600 bg-teal-600 text-white shadow-md'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-300 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    {num}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Dynamic Children Names */}
          <div className="space-y-2.5">
            <div className="text-xs font-black text-slate-700 dark:text-slate-200">
              أسماء الأطفال
            </div>
            {Array.from({ length: childrenCount }).map((_, idx) => (
              <input
                key={idx}
                type="text"
                data-testid={`reg-child-name-${idx}`}
                value={childrenNames[idx]}
                onChange={(e) => handleChildNameChange(idx, e.target.value)}
                placeholder={`اسم الطفل ${idx + 1}`}
                className="min-h-[46px] w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-sm font-bold text-slate-900 outline-none transition focus:border-amber-500 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white"
              />
            ))}
          </div>

          {/* 4. School Year */}
          <div>
            <label
              htmlFor="reg-grade"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-200"
            >
              <GraduationCap className="h-4 w-4 text-blue-600" />
              <span>سنة الدراسة</span>
            </label>
            <select
              id="reg-grade"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-sm font-bold text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white"
            >
              {GRADE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {/* 5. Email Only */}
          <div>
            <label
              htmlFor="reg-email"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-200"
            >
              <Mail className="h-4 w-4 text-rose-500" />
              <span>البريد الإلكتروني (للاستفادة منه في استرجاع رمز الـ PIN)</span>
            </label>
            <input
              id="reg-email"
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError('');
              }}
              placeholder="name@example.com"
              className="min-h-[48px] w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-left text-sm font-bold text-slate-900 outline-none transition focus:border-rose-400 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-center text-xs font-black text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            data-testid="reg-submit-btn"
            className="glossy-btn-3d touch-target flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-teal-600 to-emerald-600 px-5 py-4 text-base font-black text-white shadow-lg disabled:opacity-70"
          >
            <CheckCircle2 className="h-5 w-5" />
            <span>{submitting ? 'جارٍ الحفظ...' : 'حفظ والدخول إلى المدرسة'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
