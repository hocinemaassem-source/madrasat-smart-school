import React from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import VoiceChangerPanel from './VoiceChangerPanel';

/**
 * Quick-access mobile modal for Voice Changer & Pitch Control ("مغيّر الأصوات والتحكم في النبرة").
 */
export default function VoiceChangerModal({ onClose }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="مغيّر الأصوات والتحكم في النبرة"
      data-testid="voice-changer-modal"
      className="fixed inset-0 z-[75] flex items-end justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-[2rem] bg-white p-5 shadow-2xl ring-2 ring-violet-300 dark:bg-slate-800 dark:ring-violet-700"
      >
        <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-700">
          <span className="text-xs font-black text-violet-700 dark:text-violet-300">
            اختر الصوت واضبط النبرة والسرعة كما تحب ✨
          </span>
          <button
            type="button"
            data-testid="close-voice-changer-btn"
            onClick={onClose}
            aria-label="إغلاق مغيّر الأصوات"
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-700 active:scale-95 dark:bg-slate-700 dark:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <VoiceChangerPanel compact />
      </motion.div>
    </div>
  );
}
