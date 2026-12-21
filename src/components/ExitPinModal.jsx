import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Delete, Lock, LogOut, X } from 'lucide-react';
import { exitLock } from '../services/exitLock';
import { voiceGuide } from '../services/voiceGuide';

/**
 * Arabic RTL 4-Digit Parent Exit PIN Modal ("أدخل كود الولي للخروج")
 * - Large mobile-friendly numeric keypad (0–9 + delete + clear)
 * - Brief shake animation + "الكود غير صحيح" on wrong code
 * - Calls onVerified() cleanly ONLY when the entered 4-digit PIN matches the saved parent code
 */
export default function ExitPinModal({
  title = 'أدخل كود الولي للخروج',
  subtitle = 'التطبيق محمي بوضع التركيز — أدخل الكود المكوّن من 4 أرقام:',
  onVerified,
  onCancel,
}) {
  const [digits, setDigits] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [shaking, setShaking] = useState(false);

  const submitPin = (pinStr) => {
    if (exitLock.verifyPin(pinStr)) {
      voiceGuide.playSfx('success');
      setErrorMsg('');
      onVerified();
    } else {
      voiceGuide.playSfx('gentle_hint');
      setErrorMsg('الكود غير صحيح');
      setShaking(true);
      setTimeout(() => {
        setShaking(false);
        setDigits('');
      }, 480);
    }
  };

  const handleDigit = (d) => {
    if (digits.length >= 4 || shaking) return;
    voiceGuide.playSfx('tap');
    setErrorMsg('');
    const next = digits + String(d);
    setDigits(next);
    if (next.length === 4) {
      setTimeout(() => submitPin(next), 120);
    }
  };

  const handleBackspace = () => {
    if (!digits.length) return;
    voiceGuide.playSfx('tap');
    setDigits((prev) => prev.slice(0, -1));
    setErrorMsg('');
  };

  const handleClear = () => {
    voiceGuide.playSfx('tap');
    setDigits('');
    setErrorMsg('');
  };

  // Support physical keyboard digits in desktop/Web preview
  useEffect(() => {
    const onKeyDown = (e) => {
      if (/^[0-9]$/.test(e.key)) handleDigit(e.key);
      else if (e.key === 'Backspace') handleBackspace();
      else if (e.key === 'Escape' && onCancel) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digits, shaking]);

  const keypadRows = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      data-testid="exit-pin-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-sm"
      onClick={onCancel}
    >
      <motion.div
        initial={{ scale: 0.92, y: 16 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.92, y: 16 }}
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-sm rounded-[2.2rem] bg-white p-6 text-center shadow-2xl ring-4 ring-amber-300 ${
          shaking ? 'animate-soft-shake' : ''
        }`}
      >
        {/* Close / Cancel button */}
        <button
          type="button"
          onClick={onCancel}
          aria-label="إلغاء والعودة للتطبيق"
          className="absolute left-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-600 active:scale-95"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 shadow-inner">
          <Lock className="h-7 w-7" />
        </div>

        <h2 className="font-display text-xl font-black text-slate-900">{title}</h2>
        <p className="mt-1 text-xs font-bold leading-relaxed text-slate-500">{subtitle}</p>

        {/* 4 PIN Dot Indicators */}
        <div dir="ltr" className="my-5 flex items-center justify-center gap-3.5">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < digits.length;
            return (
              <div
                key={idx}
                className={`flex h-12 w-12 items-center justify-center rounded-2xl border-2 text-2xl font-black transition ${
                  errorMsg
                    ? 'border-rose-400 bg-rose-50 text-rose-600'
                    : filled
                    ? 'border-teal-500 bg-teal-50 text-teal-800 scale-105'
                    : 'border-slate-200 bg-slate-50 text-slate-300'
                }`}
              >
                {filled ? '●' : '○'}
              </div>
            );
          })}
        </div>

        {/* Wrong PIN Error Message */}
        <div className="mb-3 min-h-[24px]">
          {errorMsg && (
            <p
              role="alert"
              data-testid="exit-pin-error"
              className="text-sm font-black text-rose-600"
            >
              ⚠️ {errorMsg}
            </p>
          )}
        </div>

        {/* Numeric Keypad (LTR grid so 1-2-3 reads naturally on phones) */}
        <div dir="ltr" className="grid grid-cols-3 gap-2.5">
          {keypadRows.flat().map((num) => (
            <button
              key={num}
              type="button"
              data-keypad-digit={num}
              onClick={() => handleDigit(num)}
              className="touch-target flex h-14 items-center justify-center rounded-2xl border-2 border-slate-200 bg-slate-50 font-display text-2xl font-black text-slate-800 shadow-sm transition hover:border-teal-400 hover:bg-teal-50 active:scale-95"
            >
              {num}
            </button>
          ))}

          {/* Bottom Row: Clear | 0 | Backspace */}
          <button
            type="button"
            onClick={handleClear}
            className="touch-target flex h-14 items-center justify-center rounded-2xl bg-amber-100 text-xs font-black text-amber-900 active:scale-95"
          >
            مسح
          </button>
          <button
            type="button"
            data-keypad-digit="0"
            onClick={() => handleDigit('0')}
            className="touch-target flex h-14 items-center justify-center rounded-2xl border-2 border-slate-200 bg-slate-50 font-display text-2xl font-black text-slate-800 shadow-sm transition hover:border-teal-400 hover:bg-teal-50 active:scale-95"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="حذف رقم"
            className="touch-target flex h-14 items-center justify-center rounded-2xl bg-slate-200 text-slate-700 active:scale-95"
          >
            <Delete className="h-6 w-6" />
          </button>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-2xl bg-slate-100 py-3 text-sm font-extrabold text-slate-700 active:scale-98"
        >
          <LogOut className="h-4 w-4 rotate-180" />
          <span>إلغاء والبقاء في المدرسة</span>
        </button>
      </motion.div>
    </motion.div>
  );
}
