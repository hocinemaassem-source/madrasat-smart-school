import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';

/**
 * Interactive 2.5D Student Avatar that smoothly glides/walks along path waypoints
 * on the map toward the tapped building's door before triggering navigation.
 */
export default function WalkingAvatar({
  avatarSrc,
  name,
  startPos = { x: 50, y: 88 },
  walkPath = null, // Array of { x, y } waypoints when walking
  onWalkComplete,
}) {
  const [pos, setPos] = useState(startPos);
  const [isWalking, setIsWalking] = useState(false);
  const [facingLeft, setFacingLeft] = useState(false);

  useEffect(() => {
    setPos(startPos);
    setIsWalking(false);
  }, [startPos.x, startPos.y]);

  useEffect(() => {
    if (!walkPath || walkPath.length === 0) return;
    let cancelled = false;
    setIsWalking(true);

    async function runPath() {
      let prev = pos;
      for (const wp of walkPath) {
        if (cancelled) return;
        if (wp.x < prev.x - 1) setFacingLeft(true);
        else if (wp.x > prev.x + 1) setFacingLeft(false);
        setPos(wp);
        prev = wp;
        await new Promise((r) => setTimeout(r, 270));
      }
      if (!cancelled) {
        setIsWalking(false);
        setTimeout(() => {
          if (!cancelled && onWalkComplete) onWalkComplete();
        }, 120);
      }
    }

    runPath();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walkPath]);

  return (
    <motion.div
      aria-label={`التلميذ ${name}`}
      className="pointer-events-none absolute z-30 flex flex-col items-center"
      animate={{ left: `${pos.x}%`, top: `${pos.y}%` }}
      transition={{ duration: 0.28, ease: 'easeInOut' }}
      style={{ transform: 'translate(-50%, -88%)' }}
    >
      {/* Floating name pill */}
      <div className="mb-0.5 rounded-full bg-amber-400/95 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-950 shadow-md ring-2 ring-white">
        {name}
      </div>

      {/* Character sprite with hop animation when walking */}
      <motion.div
        animate={isWalking ? { y: [0, -10, 0], rotate: [-3, 3, -3] } : { y: [0, -4, 0] }}
        transition={
          isWalking
            ? { duration: 0.28, repeat: Infinity, ease: 'easeInOut' }
            : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }
        }
        className="relative"
      >
        <img
          src={avatarSrc}
          alt={name}
          draggable={false}
          className="h-20 w-20 object-contain drop-shadow-[0_8px_10px_rgba(15,23,42,0.45)] sm:h-24 sm:w-24"
          style={{ transform: facingLeft ? 'scaleX(-1)' : 'scaleX(1)' }}
        />
        {/* Ground shadow ellipse */}
        <div className="mx-auto -mt-2 h-2.5 w-12 rounded-full bg-slate-900/35 blur-[2px]" />
      </motion.div>
    </motion.div>
  );
}
