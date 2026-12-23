import React, { useEffect, useState } from 'react';
import { Eye, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';

/**
 * Gentle 20-20-20 Eye-Rest Break Reminder Modal (مؤقت راحة العين — كل 20 دقيقة)
 */
export default function EyeRestModal({ onFinish }) {
  const [countdown, setCountdown] = useState(20);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="استراحة راحة العين"
      data-testid="eye-rest-modal"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/85 p-5 backdrop-blur-md"
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="blind-card w-full max-w-md rounded-[2rem] bg-white p-6 text-center shadow-2xl ring-4 ring-emerald-300 dark:bg-slate-800 dark:text-slate-100"
      >
        <div className="mx-auto mb-3 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
          <Eye className="h-10 w-10" />
        </div>
        <h2 className="font-display text-2xl font-black text-slate-900 dark:text-white">
          وقت راحة العين! 🌿👀
        </h2>
        <p className="mt-2 text-sm font-bold leading-relaxed text-slate-600 dark:text-slate-300">
          أحسنت في الدراسة لمدة 20 دقيقة! انظر الآن إلى شيء بعيد (مثل النافذة أو الحائط) وارمش بعينيك بهدوء لمدة 20 ثانية.
        </p>

        <div className="my-5 flex flex-col items-center justify-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-emerald-500 bg-emerald-50 font-display text-4xl font-black text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            {countdown > 0 ? countdown : '✓'}
          </div>
          <span className="mt-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
            {countdown > 0 ? 'ثانية متبقية للاستراحة...' : 'رائع! ارتاحت عيناك ويمكنك المتابعة!'}
          </span>
        </div>

        <button
          type="button"
          onClick={onFinish}
          className="glossy-btn-3d touch-target flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-emerald-500 to-teal-600 py-3.5 text-base font-black text-white"
        >
          <Sparkles className="h-5 w-5" />
          <span>{countdown > 0 ? 'أكملت الاستراحة — متابعة الدراسة' : 'متابعة الدراسة بنشاط! 🚀'}</span>
        </button>
      </motion.div>
    </div>
  );
}
