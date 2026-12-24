import React from 'react';
import { ART_ASSETS } from '../data/gradesRegistry';
import SafeImage from './SafeImage';
import { IDENTITY_ASSETS } from '../utils/visualEngine';

/**
 * Virtual Pixar-style Teacher Avatar with 3 emotional states:
 * - "explaining" (default)
 * - "encouraging" (gentle hint on mistake)
 * - "cheering" (celebration & rewards)
 */
export default function TeacherMascot({
  mood = 'explaining',
  speechText = '',
  isSpeaking = false,
  size = 'md',
  onTap = null,
}) {
  const srcMap = {
    explaining: IDENTITY_ASSETS.teacherUmmAbdelrahman.src,
    encouraging: ART_ASSETS.teacherEncouraging,
    cheering: ART_ASSETS.teacherCheering,
  };

  const fallbackMap = {
    explaining: IDENTITY_ASSETS.teacherUmmAbdelrahman.fallbacks,
    encouraging: [ART_ASSETS.teacherExplaining],
    cheering: [ART_ASSETS.teacherExplaining],
  };

  const sizeMap = {
    sm: 'h-24 w-24 sm:h-28 sm:w-28',
    md: 'h-32 w-32 sm:h-40 sm:w-40',
    lg: 'h-44 w-44 sm:h-52 sm:w-52',
  };

  const moodAccent = {
    explaining: 'border-teal-200 bg-white/95 text-slate-800',
    encouraging: 'border-amber-300 bg-amber-50/95 text-amber-950',
    cheering: 'border-emerald-300 bg-emerald-50/95 text-emerald-950',
  };

  return (
    <div className="flex items-end gap-3">
      <button
        type="button"
        onClick={onTap || undefined}
        disabled={!onTap}
        aria-label="المعلمة أم عبد الرحمان"
        className="relative shrink-0 focus:outline-none"
      >
        <SafeImage
          src={srcMap[mood] || srcMap.explaining}
          fallbackSources={fallbackMap[mood] || fallbackMap.explaining}
          alt="المعلمة أم عبد الرحمان"
          draggable={false}
          className={`${sizeMap[size] || sizeMap.md} animate-float-slow rounded-full object-contain drop-shadow-[0_10px_16px_rgba(15,23,42,0.22)]`}
        />
        {isSpeaking && (
          <span
            aria-hidden="true"
            className="absolute -top-1 left-1 flex h-7 w-7 items-center justify-center rounded-full bg-teal-600 text-xs text-white shadow-md ring-2 ring-white animate-bounce"
          >
            🔊
          </span>
        )}
      </button>

      {speechText && (
        <div
          className={`relative flex-1 rounded-3xl border-2 px-4 py-3 shadow-card ${moodAccent[mood] || moodAccent.explaining}`}
        >
          <p className="text-sm font-bold leading-relaxed sm:text-base">{speechText}</p>
        </div>
      )}
    </div>
  );
}
