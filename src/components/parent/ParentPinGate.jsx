import React, { useEffect, useState } from 'react';
import { ArrowRight, Delete, Lock, ShieldCheck } from 'lucide-react';
import { db } from '../../services/db';
import { voiceGuide } from '../../services/voiceGuide';
import { getRegisteredEmail } from '../../services/registrationService';
import { getItemSync, setItemSync } from '../../utils/storage';

export const PARENT_PIN_STORAGE_KEY = 'madrasat_parent_pin_v4';
export const DEFAULT_PARENT_PIN = '0000';

export function getSavedParentPinSync() {
  if (typeof window === 'undefined') return DEFAULT_PARENT_PIN;
  const val = getItemSync(PARENT_PIN_STORAGE_KEY);
  return val && /^\d{4}$/.test(val) ? val : DEFAULT_PARENT_PIN;
}

export async function saveParentPin(newPin) {
  const clean = String(newPin || '').replace(/\D/g, '').slice(0, 4);
  if (clean.length !== 4) throw new Error('يجب أن يتكون الكود من 4 أرقام.');
  if (typeof window !== 'undefined') {
    setItemSync(PARENT_PIN_STORAGE_KEY, clean);
  }
  try {
    await db.setSetting('parent_space_pin', clean);
  } catch (_) {}
  return clean;
}

/**
 * 4-Digit PIN Protection Gate for فضاء الأولياء (default PIN: 0000, changeable by parent)
 */
export default function ParentPinGate({ onUnlocked, onBack, title = 'فضاء الأولياء المحمي' }) {
  const [expectedPin, setExpectedPin] = useState(() => getSavedParentPinSync());
  const [entered, setEntered] = useState('');
  const [error, setError] = useState('');
  const [shaking, setShaking] = useState(false);
  const [showEmailHint, setShowEmailHint] = useState(false);
  const registeredEmail = getRegisteredEmail();

  useEffect(() => {
    db.getSetting('parent_space_pin', null)
      .then((fromDb) => {
        if (fromDb && /^\d{4}$/.test(fromDb)) {
          setExpectedPin(fromDb);
          setItemSync(PARENT_PIN_STORAGE_KEY, fromDb);
        }
      })
      .catch(() => {});
  }, []);

  const verify = (code) => {
    if (code === expectedPin) {
      voiceGuide.playSfx('success');
      onUnlocked();
    } else {
      voiceGuide.playSfx('gentle_hint');
      setError('الكود غير صحيح، حاول مرة أخرى.');
      setShaking(true);
      setEntered('');
      setTimeout(() => {
        setShaking(false);
      }, 420);
    }
  };

  const handleDigit = (d) => {
    voiceGuide.playSfx('tap');
    setError('');
    setEntered((prev) => {
      if (prev.length >= 4) return prev;
      const next = prev + d;
      if (next.length === 4) {
        setTimeout(() => verify(next), 80);
      }
      return next;
    });
  };

  const handleBackspace = () => {
    voiceGuide.playSfx('tap');
    setEntered((prev) => prev.slice(0, -1));
    setError('');
  };

  const isDefault = expectedPin === DEFAULT_PARENT_PIN;

  return (
    <div
      dir="rtl"
      data-testid="parent-pin-gate"
      className="flex min-h-dvh items-center justify-center bg-[#F8FAFC] p-4 dark:bg-[#0F172A]"
    >
      <div className="w-full max-w-sm rounded-[2rem] bg-white p-6 text-center shadow-2xl ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            aria-label="رجوع"
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-100"
          >
            <ArrowRight className="h-5 w-5" />
          </button>
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300">
            <ShieldCheck className="h-8 w-8" />
          </div>
          <div className="w-12" />
        </div>

        <h1 className="font-display text-xl font-black text-slate-900 dark:text-white sm:text-2xl">
          {title} 🛡️
        </h1>
        <p className="mt-1 text-xs font-bold text-slate-500 dark:text-slate-400">
          أدخل الكود السرّي المكوّن من 4 أرقام للدخول
        </p>

        {isDefault && (
          <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-black text-amber-900 dark:bg-amber-900/50 dark:text-amber-200">
            <Lock className="h-3 w-3" />
            <span>الكود الافتراضي: 0000 (يمكن تغييره من الداخل)</span>
          </div>
        )}

        {/* 4 PIN Dots */}
        <div
          dir="ltr"
          className={`my-5 flex items-center justify-center gap-3.5 ${
            shaking ? 'animate-soft-shake' : ''
          }`}
        >
          {[0, 1, 2, 3].map((i) => {
            const filled = i < entered.length;
            return (
              <div
                key={i}
                className={`flex h-14 w-14 items-center justify-center rounded-2xl border-2 text-2xl font-black transition ${
                  filled
                    ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                    : 'border-slate-200 bg-slate-50 text-slate-300 dark:border-slate-600 dark:bg-slate-900'
                }`}
              >
                {filled ? '●' : ''}
              </div>
            );
          })}
        </div>

        {error && (
          <p
            data-testid="parent-pin-error"
            className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-black text-red-600 dark:bg-red-950/60 dark:text-red-300"
          >
            {error}
          </p>
        )}

        {/* Numeric Keypad */}
        <div dir="ltr" className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              data-testid={`parent-pin-key-${d}`}
              onClick={() => handleDigit(d)}
              className="touch-target flex h-14 items-center justify-center rounded-2xl bg-slate-100 font-display text-xl font-black text-slate-900 transition hover:bg-blue-50 active:scale-95 dark:bg-slate-700 dark:text-white"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setEntered('');
              setError('');
            }}
            className="touch-target flex h-14 items-center justify-center rounded-2xl bg-slate-100 text-xs font-black text-slate-600 active:scale-95 dark:bg-slate-700 dark:text-slate-300"
          >
            مسح
          </button>
          <button
            type="button"
            data-testid="parent-pin-key-0"
            onClick={() => handleDigit('0')}
            className="touch-target flex h-14 items-center justify-center rounded-2xl bg-slate-100 font-display text-xl font-black text-slate-900 transition hover:bg-blue-50 active:scale-95 dark:bg-slate-700 dark:text-white"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="حذف رقم"
            className="touch-target flex h-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-700 active:scale-95 dark:bg-slate-700 dark:text-slate-200"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>

        {registeredEmail && (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setShowEmailHint((v) => !v)}
              className="text-[11px] font-black text-blue-700 underline decoration-dotted dark:text-blue-300"
            >
              نسيت رمز الـ PIN؟
            </button>
            {showEmailHint && (
              <p className="mt-1.5 rounded-xl bg-blue-50 px-3 py-2 text-[11px] font-bold text-blue-900 dark:bg-blue-950/60 dark:text-blue-200">
                الإيميل المسجل لاسترجاع الرمز عند التواصل مع الإدارة:{' '}
                <span dir="ltr" className="font-black">
                  {registeredEmail}
                </span>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
