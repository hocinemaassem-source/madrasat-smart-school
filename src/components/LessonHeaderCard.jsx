import React, { useState } from 'react';

/**
 * Reusable LessonHeaderCard
 * Overlays the Arabic lesson title in a glossy 3D golden-white CSS sticker style
 * on top of the lesson .webp illustration (zero Arabic font artifacts in images).
 * Mobile-safe at 360px with zero horizontal overflow.
 */
export default function LessonHeaderCard({
  title,
  subtitle,
  imageSrc,
  fallbackSrc = './assets/lessons/lesson_letters_reading.webp',
  badgeText,
  className = '',
}) {
  const [imgError, setImgError] = useState(false);
  const resolvedSrc = !imgError && imageSrc ? imageSrc : fallbackSrc;

  return (
    <div
      dir="rtl"
      className={`relative w-full max-w-full overflow-hidden rounded-3xl border-2 border-amber-200/80 bg-gradient-to-br from-amber-50 via-white to-sky-50 shadow-[0_10px_30px_rgba(15,23,42,0.12)] dark:border-amber-700/50 dark:from-slate-800 dark:to-slate-900 ${className}`}
    >
      {/* 16:9 / Compact responsive visual container */}
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-100 sm:aspect-[21/9]">
        <img
          src={resolvedSrc}
          alt={title || 'صورة الدرس'}
          loading="lazy"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover object-center transition-transform duration-500"
        />

        {/* Soft bottom gradient for sticker readability */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-slate-900/15 to-transparent"
        />

        {/* Optional top-right subject/unit badge */}
        {badgeText && (
          <div className="absolute right-3 top-3 max-w-[calc(100%-1.5rem)] truncate rounded-full border border-white/70 bg-white/90 px-3 py-1 text-[11px] font-black text-amber-800 shadow-md backdrop-blur-sm">
            {badgeText}
          </div>
        )}

        {/* Glossy 3D Golden-White CSS Sticker Title Overlay */}
        <div className="absolute inset-x-3 bottom-3 flex flex-col items-start gap-1">
          <div
            className="max-w-full rounded-2xl border-2 border-white/95 bg-gradient-to-b from-white via-amber-50 to-amber-100 px-3.5 py-2 shadow-[0_4px_0_#d97706,0_8px_20px_rgba(0,0,0,0.28)]"
          >
            <h2 className="break-words font-display text-base font-black leading-snug text-slate-900 drop-shadow-[0_1px_0_rgba(255,255,255,0.9)] sm:text-xl">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 break-words text-[11px] font-bold text-amber-900/80 sm:text-xs">
                {subtitle}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
