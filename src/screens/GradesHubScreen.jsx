import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Lock, Sparkles, X } from 'lucide-react';
import {
  ART_ASSETS,
  GRADES_HUB_AVATAR_START,
  GRADES_REGISTRY,
} from '../data/gradesRegistry';
import WalkingAvatar from '../components/WalkingAvatar';
import TeacherMascot from '../components/TeacherMascot';
import { voiceGuide } from '../services/voiceGuide';

/**
 * Screen 2: Grades Hub (ساحة مباني السنوات)
 * Full-bleed responsive map using grades-hub-bg.jpg with 6 interactive building hotspots:
 * KG, G1, G2, G3 (unlocked with golden glow & pulsing "ادخل هنا ▶"), G4, G5.
 * Tapping any building walks the child's avatar along the winding path to its door!
 */
export default function GradesHubScreen({
  profile,
  onEnterGrade,
  onBackToProfiles,
  onOpenParentPortal,
}) {
  const [walkPath, setWalkPath] = useState(null);
  const [targetGrade, setTargetGrade] = useState(null);
  const [lockedModalGrade, setLockedModalGrade] = useState(null);
  const [isWalking, setIsWalking] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      voiceGuide.speakText(
        `أهلاً بك يا ${profile?.name || 'بطل'} في ساحة مباني السنوات! اضغط على مبنى السنة الثالثة ابتدائي لندخل معاً!`,
        { lang: 'ar-SA' }
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [profile?.name]);

  const handleBuildingTap = (grade) => {
    if (isWalking) return;
    voiceGuide.playSfx('step');
    setIsWalking(true);
    setTargetGrade(grade);
    setWalkPath([...grade.walkPath]);

    if (grade.status === 'unlocked') {
      voiceGuide.speakText(grade.welcomeVoice, { lang: 'ar-SA' });
    } else {
      voiceGuide.speakText(grade.lockedVoice || 'مبنى هذه السنة قيد التحضير، سيفتح قريباً!', {
        lang: 'ar-SA',
      });
    }
  };

  const handleWalkComplete = () => {
    setIsWalking(false);
    if (!targetGrade) return;
    if (targetGrade.status === 'unlocked') {
      voiceGuide.playSfx('success');
      onEnterGrade(targetGrade.code);
    } else {
      setLockedModalGrade(targetGrade);
    }
  };

  return (
    <div className="map-stage-wrapper">
      <div className="map-stage-canvas">
        {/* Background Pixar Campus Map */}
        <img
          src={ART_ASSETS.gradesHubBg}
          alt="ساحة مباني السنوات — مدرسة عبد الرحمان"
          draggable={false}
          className="h-full w-full object-cover"
        />

        {/* Top Floating Header */}
        <div className="absolute inset-x-0 top-0 z-40 flex items-center justify-between gap-2 px-3 pt-3">
          <button
            type="button"
            onClick={() => {
              voiceGuide.playSfx('tap');
              onBackToProfiles();
            }}
            className="flex h-12 items-center gap-1.5 rounded-2xl bg-white/92 px-3.5 text-sm font-extrabold text-teal-900 shadow-glossy ring-2 ring-white active:scale-95 transition"
          >
            <ArrowRight className="h-5 w-5" />
            <span>التلاميذ</span>
          </button>

          <div className="rounded-3xl bg-white/92 px-4 py-2 text-center shadow-glossy ring-2 ring-amber-300/90 backdrop-blur-sm">
            <h1 className="font-display text-base font-black text-teal-950 sm:text-lg">
              ساحة مباني السنوات 🏫
            </h1>
            <p className="text-[11px] font-bold text-amber-700">
              اضغط على مبنى السنة الثالثة للدخول
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              voiceGuide.playSfx('tap');
              onOpenParentPortal();
            }}
            aria-label="بوابة الولي"
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800/80 text-amber-300 shadow-lg ring-2 ring-white/40 active:scale-95 transition"
          >
            <Lock className="h-5 w-5" />
          </button>
        </div>

        {/* 6 Interactive Building Hotspots */}
        {GRADES_REGISTRY.map((grade) => {
          const isUnlocked = grade.status === 'unlocked';
          return (
            <React.Fragment key={grade.code}>
              {/* Invisible wide touch hotspot covering the entire Pixar building */}
              <button
                type="button"
                onClick={() => handleBuildingTap(grade)}
                aria-label={`${grade.title} — ${grade.badgeText}`}
                style={{
                  left: `${grade.hotspot.x}%`,
                  top: `${grade.hotspot.y}%`,
                  width: `${grade.hotspot.width}%`,
                  height: `${grade.hotspot.height}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className={`absolute z-20 rounded-3xl transition focus:outline-none ${
                  isUnlocked
                    ? 'ring-4 ring-amber-300/80 bg-amber-300/15 unlocked-gold-pulse'
                    : 'hover:bg-white/10 active:bg-white/20'
                }`}
              />

              {/* Glossy Floating Arabic Sign & Badge above each house */}
              <div
                style={{
                  left: `${grade.labelPos.x}%`,
                  top: `${grade.labelPos.y}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className="absolute z-30"
              >
                <button
                  type="button"
                  onClick={() => handleBuildingTap(grade)}
                  className={`flex flex-col items-center rounded-2xl px-2.5 py-1.5 transition active:scale-95 ${
                    isUnlocked
                      ? 'bg-gradient-to-b from-amber-400 via-amber-500 to-orange-500 text-white shadow-glowGold ring-2 ring-white animate-pulse-glow'
                      : 'glossy-sign text-slate-700 opacity-95'
                  }`}
                >
                  <span className="whitespace-nowrap text-[11px] font-black leading-tight sm:text-xs">
                    {grade.title}
                  </span>
                  <span
                    className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      isUnlocked
                        ? 'bg-white text-orange-700 shadow-sm'
                        : 'bg-slate-200/90 text-slate-600'
                    }`}
                  >
                    {isUnlocked ? (
                      <>
                        <Sparkles className="h-3 w-3 text-amber-500" />
                        <span>{grade.badgeText}</span>
                      </>
                    ) : (
                      <span>{grade.badgeText}</span>
                    )}
                  </span>
                </button>
              </div>
            </React.Fragment>
          );
        })}

        {/* Animated Student Avatar Walking on the Winding Path */}
        <WalkingAvatar
          avatarSrc={profile?.avatar || ART_ASSETS.avatarBoy}
          name={profile?.name || 'عبد الرحمان'}
          startPos={GRADES_HUB_AVATAR_START}
          walkPath={walkPath}
          onWalkComplete={handleWalkComplete}
        />

        {/* Quick bottom shortcut pill for small children */}
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex justify-center px-4">
          <button
            type="button"
            onClick={() => {
              const g3 = GRADES_REGISTRY.find((g) => g.code === 'G3');
              if (g3) handleBuildingTap(g3);
            }}
            className="pointer-events-auto glossy-btn-3d flex items-center gap-2 rounded-full bg-gradient-to-l from-orange-500 to-amber-500 px-6 py-3 text-sm font-black text-white ring-2 ring-white"
          >
            <span>🚀 ادخل إلى السنة الثالثة ابتدائي</span>
          </button>
        </div>
      </div>

      {/* Friendly Locked Grade Modal */}
      <AnimatePresence>
        {lockedModalGrade && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-sm"
            onClick={() => setLockedModalGrade(null)}
          >
            <motion.div
              initial={{ scale: 0.88, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.88, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md rounded-[2rem] bg-white p-6 text-center shadow-2xl ring-4 ring-amber-200"
            >
              <button
                type="button"
                onClick={() => setLockedModalGrade(null)}
                aria-label="إغلاق"
                className="absolute left-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>

              <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-4 py-1 text-sm font-black text-amber-800">
                <span>🔒 قريباً في مدرسة عبد الرحمان</span>
              </div>

              <h2 className="mb-3 font-display text-2xl font-black text-slate-800">
                {lockedModalGrade.title}
              </h2>

              <div className="my-4 text-right">
                <TeacherMascot
                  mood="encouraging"
                  size="sm"
                  speechText="مبنى هذه السنة قيد التحضير، سيفتح قريباً! في الوقت الحالي يمكنك الاستمتاع بكل دروس وألعاب مبنى السنة الثالثة ابتدائي!"
                />
              </div>

              <div className="mt-5 flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setLockedModalGrade(null);
                    const g3 = GRADES_REGISTRY.find((g) => g.code === 'G3');
                    if (g3) handleBuildingTap(g3);
                  }}
                  className="glossy-btn-3d touch-target flex-1 rounded-2xl bg-gradient-to-l from-orange-500 to-amber-500 py-3.5 text-base font-black text-white"
                >
                  ادخل السنة الثالثة ▶
                </button>
                <button
                  type="button"
                  onClick={() => setLockedModalGrade(null)}
                  className="touch-target rounded-2xl bg-slate-100 px-5 py-3.5 text-sm font-extrabold text-slate-700"
                >
                  حسناً
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
