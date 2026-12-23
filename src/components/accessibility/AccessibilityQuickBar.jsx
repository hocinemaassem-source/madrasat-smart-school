import React from 'react';
import { Eye, Moon, Sliders, Sun } from 'lucide-react';
import { useAccessibility } from './AccessibilityContext';

/**
 * Compact mobile-first quick bar: Dark Mode + Voice Changer & Pitch Control + Eye-Rest status.
 */
export default function AccessibilityQuickBar({ compact = false }) {
  const {
    darkMode,
    toggleDarkMode,
    eyeRestEnabled,
    eyeRestSecondsLeft,
    openVoiceChanger,
  } = useAccessibility();

  const minsLeft = Math.ceil(eyeRestSecondsLeft / 60);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        data-testid="toggle-dark-mode-btn"
        onClick={toggleDarkMode}
        aria-label={darkMode ? 'تفعيل الوضع النهاري' : 'تفعيل الوضع الليلي'}
        title={darkMode ? 'الوضع النهاري' : 'الوضع الليلي'}
        className="flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-2xl bg-white/90 px-3 text-xs font-black text-slate-800 shadow-sm ring-1 ring-slate-200 transition active:scale-95 dark:bg-slate-800 dark:text-amber-300 dark:ring-slate-700"
      >
        {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4 text-blue-600" />}
        {!compact && <span>{darkMode ? 'نهاري' : 'ليلي'}</span>}
      </button>

      <button
        type="button"
        data-testid="open-voice-changer-btn"
        onClick={openVoiceChanger}
        aria-label="مغيّر الأصوات والتحكم في النبرة"
        title="مغيّر الأصوات والتحكم في النبرة"
        className="flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-2xl bg-violet-100 px-3 text-xs font-black text-violet-900 shadow-sm ring-1 ring-violet-200 transition hover:bg-violet-200 active:scale-95 dark:bg-violet-950/70 dark:text-violet-200 dark:ring-violet-800"
      >
        <Sliders className="h-4 w-4" />
        {!compact && <span>مغيّر الصوت</span>}
      </button>

      {eyeRestEnabled && (
        <span
          title="مؤقت راحة العين نشط"
          className="inline-flex h-12 items-center gap-1 rounded-2xl bg-emerald-100 px-2.5 text-[11px] font-black text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>{minsLeft} د</span>
        </span>
      )}
    </div>
  );
}
