import React from 'react';
import { Eye, Moon, Sun, Volume2 } from 'lucide-react';
import { useAccessibility } from './AccessibilityContext';

/**
 * Compact mobile-first accessibility controls (Dark Mode + Blind Mode + Eye-Rest indicator).
 */
export default function AccessibilityQuickBar({ compact = false }) {
  const {
    darkMode,
    toggleDarkMode,
    blindMode,
    toggleBlindMode,
    eyeRestEnabled,
    eyeRestSecondsLeft,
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
        data-testid="toggle-blind-mode-btn"
        onClick={toggleBlindMode}
        aria-label={blindMode ? 'إيقاف وضع الكفيف وضعاف البصر' : 'تفعيل وضع الكفيف وضعاف البصر'}
        title="وضع الكفيف (قراءة صوتية وتباين عالٍ)"
        className={`flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-black shadow-sm transition active:scale-95 ${
          blindMode
            ? 'bg-amber-400 text-black ring-2 ring-yellow-200'
            : 'bg-white/90 text-slate-800 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700'
        }`}
      >
        <Volume2 className="h-4 w-4" />
        {!compact && <span>وضع الكفيف</span>}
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
