import React, { useEffect, useMemo, useState } from 'react';
import SafeImage from './SafeImage';
import { useAccessibility } from './accessibility/AccessibilityContext';

const PARTICLE_PRESETS = {
  nature: [
    { top: '0%', left: '8%', symbol: '🍃', delay: '0s', dur: '7.5s', size: 'text-sm' },
    { top: '0%', left: '24%', symbol: '💧', delay: '1.2s', dur: '5.5s', size: 'text-xs' },
    { top: '0%', left: '42%', symbol: '🍃', delay: '2.4s', dur: '8.2s', size: 'text-base' },
    { top: '0%', left: '61%', symbol: '🌸', delay: '0.7s', dur: '7.8s', size: 'text-xs' },
    { top: '0%', left: '78%', symbol: '🍃', delay: '3.1s', dur: '6.9s', size: 'text-sm' },
    { top: '0%', left: '91%', symbol: '💧', delay: '1.9s', dur: '5.2s', size: 'text-xs' },
    { top: '0%', left: '33%', symbol: '🍂', delay: '4.0s', dur: '8.5s', size: 'text-xs' },
    { top: '0%', left: '53%', symbol: '🍃', delay: '2.8s', dur: '7.1s', size: 'text-sm' },
  ],
  stars: [
    { top: '14%', left: '12%', symbol: '✨', delay: '0s', dur: '3.1s', size: 'text-sm' },
    { top: '26%', left: '28%', symbol: '⭐', delay: '0.9s', dur: '3.8s', size: 'text-xs' },
    { top: '18%', left: '50%', symbol: '✨', delay: '1.6s', dur: '2.9s', size: 'text-base' },
    { top: '34%', left: '68%', symbol: '⭐', delay: '0.4s', dur: '3.6s', size: 'text-xs' },
    { top: '16%', left: '84%', symbol: '✨', delay: '2.2s', dur: '3.4s', size: 'text-sm' },
    { top: '48%', left: '20%', symbol: '✦', delay: '1.3s', dur: '3.9s', size: 'text-xs' },
    { top: '52%', left: '76%', symbol: '✦', delay: '2.7s', dur: '3.3s', size: 'text-sm' },
    { top: '28%', left: '40%', symbol: '·', delay: '0.6s', dur: '2.8s', size: 'text-lg' },
  ],
  water: [
    { top: '58%', left: '18%', ring: true, delay: '0s', dur: '4.2s', size: 'h-10 w-10' },
    { top: '64%', left: '46%', ring: true, delay: '1.4s', dur: '4.6s', size: 'h-12 w-12' },
    { top: '52%', left: '72%', ring: true, delay: '2.6s', dur: '4.0s', size: 'h-10 w-10' },
    { top: '36%', left: '30%', ring: true, delay: '0.8s', dur: '4.8s', size: 'h-8 w-8' },
    { top: '42%', left: '62%', ring: true, delay: '2.0s', dur: '4.4s', size: 'h-8 w-8' },
    { top: '20%', left: '82%', symbol: '💧', delay: '1.0s', dur: '5.2s', size: 'text-xs' },
  ],
  math: [
    { top: '18%', left: '14%', symbol: '△', delay: '0s', dur: '5.2s', size: 'text-sm' },
    { top: '32%', left: '32%', symbol: '○', delay: '1.1s', dur: '6.0s', size: 'text-base' },
    { top: '16%', left: '54%', symbol: '□', delay: '2.0s', dur: '5.6s', size: 'text-sm' },
    { top: '42%', left: '74%', symbol: '+', delay: '0.6s', dur: '4.9s', size: 'text-lg' },
    { top: '22%', left: '86%', symbol: '×', delay: '1.8s', dur: '5.8s', size: 'text-base' },
    { top: '54%', left: '22%', symbol: '◇', delay: '2.5s', dur: '6.2s', size: 'text-sm' },
    { top: '50%', left: '58%', symbol: '÷', delay: '1.4s', dur: '5.3s', size: 'text-base' },
  ],
};

/**
 * LessonAnimatedScene — GPU-accelerated Ken Burns visual stage with lightweight CSS effects.
 * - Zero MP4 files; max 8 CSS particles (strictly under the 15-element budget).
 * - Automatically pauses via `visibilitychange` when app/tab goes to background.
 * - Automatically disables motion, effects, and textured photo when Autism Calm Mode is active.
 */
export default function LessonAnimatedScene({
  imageSrc,
  fallbackSrc,
  effect = 'stars',
  alt = 'مشهد الدرس',
  className = '',
  children,
}) {
  const { autismMode } = useAccessibility();
  const [pageHidden, setPageHidden] = useState(
    typeof document !== 'undefined' ? document.visibilityState !== 'visible' : false
  );

  useEffect(() => {
    const onVisibilityChange = () => {
      setPageHidden(document.visibilityState !== 'visible');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const particles = useMemo(() => {
    const list = PARTICLE_PRESETS[effect] || PARTICLE_PRESETS.stars;
    return list.slice(0, 12);
  }, [effect]);

  const animClassByEffect = {
    nature: 'particle-nature',
    stars: 'particle-star',
    water: 'particle-ripple',
    math: 'particle-math',
  };

  if (autismMode) {
    return (
      <div
        dir="rtl"
        data-testid="lesson-animated-scene-calm"
        className={`relative w-full max-w-full overflow-hidden rounded-3xl border border-[#E6E0D4] bg-[#FAF6F0] ${className}`}
      >
        <div className="relative flex min-h-[120px] w-full flex-col justify-end p-4">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      data-testid="lesson-animated-scene"
      className={`relative w-full max-w-full overflow-hidden rounded-3xl border-2 border-amber-200/80 bg-[#FFF9F0] shadow-[0_10px_28px_rgba(15,23,42,0.12)] ${
        pageHidden ? 'motion-paused' : ''
      } ${className}`}
    >
      <div className="relative aspect-[16/9] w-full overflow-hidden sm:aspect-[21/9]">
        {/* Ken Burns GPU-accelerated image layer */}
        <SafeImage
          src={imageSrc}
          fallbackSrc={fallbackSrc}
          alt={alt}
          className="motion-bg-layer ken-burns-active h-full w-full object-cover object-center"
        />

        {/* Soft creamy vignette for readability */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-slate-900/15 to-amber-50/10"
        />

        {/* Lightweight CSS ambient particle layer (<= 12 elements) */}
        <div aria-hidden="true" className="ambient-effect-layer pointer-events-none absolute inset-0 overflow-hidden">
          {particles.map((p, idx) =>
            p.ring ? (
              <span
                key={`ripple-${idx}`}
                className={`absolute rounded-full border-2 border-white/75 ${p.size} particle-ripple`}
                style={{
                  top: p.top,
                  left: p.left,
                  animationDelay: p.delay,
                  animationDuration: p.dur,
                }}
              />
            ) : (
              <span
                key={`fx-${idx}`}
                className={`absolute select-none font-black text-amber-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)] ${p.size} ${
                  animClassByEffect[effect] || 'particle-star'
                }`}
                style={{
                  top: p.top,
                  left: p.left,
                  animationDelay: p.delay,
                  animationDuration: p.dur,
                }}
              >
                {p.symbol}
              </span>
            )
          )}
        </div>

        {/* Overlay children (e.g. 3D golden title sticker) */}
        {children}
      </div>
    </div>
  );
}
