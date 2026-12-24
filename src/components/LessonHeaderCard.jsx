import React from 'react';
import LessonAnimatedScene from './LessonAnimatedScene';
import { useAccessibility } from './accessibility/AccessibilityContext';
import { AVAILABLE_LESSON_BGS } from '../utils/visualEngine';

/**
 * Reusable LessonHeaderCard (3D Golden CSS Sticker over Animated Pixar Scene)
 * - Displays the Arabic lesson title above the lesson illustration with zero font artifacts.
 * - Uses LessonAnimatedScene for GPU Ken Burns + lightweight ambient particles.
 * - Automatically reverts to calm #FAF6F0 card in Autism Mode.
 * - Mobile-safe at 360px with zero horizontal overflow.
 */
export default function LessonHeaderCard({
  title,
  subtitle,
  imageSrc,
  fallbackSrc = AVAILABLE_LESSON_BGS[0],
  effect = 'stars',
  badgeText,
  className = '',
}) {
  const { autismMode } = useAccessibility();

  return (
    <LessonAnimatedScene
      imageSrc={imageSrc}
      fallbackSrc={fallbackSrc}
      effect={effect}
      alt={title || 'صورة الدرس'}
      className={className}
    >
      {/* Optional top-right subject/unit badge */}
      {badgeText && (
        <div
          className={`max-w-[calc(100%-1.5rem)] truncate rounded-full px-3 py-1 text-[11px] font-black shadow-md ${
            autismMode
              ? 'mb-2 inline-block border border-[#DCE4DE] bg-white text-[#2F5D50]'
              : 'absolute right-3 top-3 border border-white/80 bg-white/92 text-amber-800 backdrop-blur-sm'
          }`}
        >
          {badgeText}
        </div>
      )}

      {/* Glossy 3D Golden-White CSS Sticker Title Overlay */}
      <div
        className={
          autismMode
            ? 'flex flex-col items-start gap-1'
            : 'absolute inset-x-3 bottom-3 flex flex-col items-start gap-1'
        }
      >
        <div
          className={`max-w-full rounded-2xl px-3.5 py-2 ${
            autismMode
              ? 'border border-[#E2DBD0] bg-white text-slate-800'
              : 'lesson-title-gold-3d'
          }`}
        >
          <h2 className="break-words font-display text-base font-black leading-snug sm:text-xl">
            {title}
          </h2>
          {subtitle && (
            <p
              className={`mt-0.5 break-words text-[11px] font-bold sm:text-xs ${
                autismMode ? 'text-slate-600' : 'text-amber-900/85'
              }`}
            >
              {subtitle}
            </p>
          )}
        </div>
      </div>
    </LessonAnimatedScene>
  );
}
