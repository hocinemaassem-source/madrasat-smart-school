import React, { useEffect, useMemo, useState } from 'react';

/**
 * SafeImage — Zero broken image icons guaranteed.
 * Cycles through `src` -> `fallbackSrc` -> `fallbackSources[]`.
 * If every candidate fails, renders `renderFallback` or a clean pastel gradient box.
 */
export default function SafeImage({
  src,
  fallbackSrc,
  fallbackSources = [],
  alt = '',
  className = '',
  renderFallback = null,
  draggable = false,
  loading = 'lazy',
  ariaHidden,
}) {
  const candidates = useMemo(() => {
    const list = [src, fallbackSrc, ...(Array.isArray(fallbackSources) ? fallbackSources : [])]
      .filter(Boolean)
      .filter((item, idx, arr) => arr.indexOf(item) === idx);
    return list;
  }, [src, fallbackSrc, fallbackSources]);

  const [attemptIdx, setAttemptIdx] = useState(0);

  useEffect(() => {
    setAttemptIdx(0);
  }, [candidates.join('|')]);

  if (attemptIdx >= candidates.length) {
    if (typeof renderFallback === 'function') return renderFallback();
    if (renderFallback) return renderFallback;
    return (
      <div
        aria-hidden={ariaHidden}
        className={`flex items-center justify-center bg-gradient-to-br from-amber-50 via-[#FFF9F0] to-sky-50 text-amber-700 ${className}`}
      >
        <span className="text-2xl opacity-70">✨</span>
      </div>
    );
  }

  return (
    <img
      src={candidates[attemptIdx]}
      alt={alt}
      loading={loading}
      draggable={draggable}
      aria-hidden={ariaHidden}
      onError={() => setAttemptIdx((prev) => prev + 1)}
      className={className}
    />
  );
}
