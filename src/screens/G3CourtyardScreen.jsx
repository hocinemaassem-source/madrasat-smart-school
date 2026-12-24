import React, { useEffect, useMemo, useState } from 'react';
import { Brain, Castle, LayoutGrid } from 'lucide-react';
import {
  ART_ASSETS,
  G3_BUILDING_LESSON_COUNTS,
  G3_COURTYARD_AVATAR_START,
  G3_SUBJECT_BUILDINGS,
} from '../data/gradesRegistry';
import TopHudBar from '../components/TopHudBar';
import WalkingAvatar from '../components/WalkingAvatar';
import CandyDashboardPanel from '../components/CandyDashboardPanel';
import { voiceGuide } from '../services/voiceGuide';

/**
 * Circular SVG progress ring shown on every building badge in the Grade 3 Courtyard.
 */
function ProgressRing({ percent = 0, color = '#0F766E' }) {
  const radius = 12;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, percent)) / 100) * circumference;

  return (
    <div className="relative flex h-8 w-8 shrink-0 items-center justify-center">
      <svg className="h-8 w-8 -rotate-90" viewBox="0 0 30 30" aria-hidden="true">
        <circle cx="15" cy="15" r={radius} fill="none" stroke="#E2E8F0" strokeWidth="3.5" />
        <circle
          cx="15"
          cy="15"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute text-[9px] font-black text-slate-800">{percent}%</span>
    </div>
  );
}

/**
 * Screen 3: Grade 3 Courtyard (ساحة السنة الثالثة — لوحة 3D للمواد + الساحة التفاعلية)
 */
export default function G3CourtyardScreen({
  profile,
  progressList = [],
  unlockedRewardsCount = 0,
  dueReviewCount = 0,
  muted = false,
  onToggleMute,
  onOpenBuilding,
  onOpenAlbum,
  onOpenSmartReview,
  onOpenSection,
  onOpenAutismMode,
  onBackToGradesHub,
}) {
  const [viewMode, setViewMode] = useState('candy');
  const [walkPath, setWalkPath] = useState(null);
  const [targetBuilding, setTargetBuilding] = useState(null);
  const [isWalking, setIsWalking] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      voiceGuide.speakText(
        `مرحباً بك يا ${profile?.name || 'بطل'} في ساحة السنة الثالثة ابتدائي! اختر المبنى الذي تحب أن تدرس فيه اليوم!`,
        { lang: 'ar-SA' }
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [profile?.name]);

  // Compute completion percentage for each of the 8 buildings
  const completionMap = useMemo(() => {
    const counts = {};
    for (const r of progressList) {
      if (r.completed) {
        counts[r.subject_id] = (counts[r.subject_id] || 0) + 1;
      }
    }
    const percents = {};
    for (const b of G3_SUBJECT_BUILDINGS) {
      const done = counts[b.id] || 0;
      const total = G3_BUILDING_LESSON_COUNTS[b.id] || 10;
      percents[b.id] = Math.min(100, Math.round((done / total) * 100));
    }
    return percents;
  }, [progressList]);

  const handleTapBuilding = (building) => {
    if (isWalking) return;
    voiceGuide.playSfx('step');
    voiceGuide.speakText(building.voiceIntro, { lang: 'ar-SA' });
    setIsWalking(true);
    setTargetBuilding(building);
    setWalkPath([...building.walkPath]);
  };

  const handleWalkComplete = () => {
    setIsWalking(false);
    if (!targetBuilding) return;
    voiceGuide.playSfx('success');
    onOpenBuilding(targetBuilding);
  };

  if (viewMode === 'candy') {
    return (
      <div className="min-h-dvh w-full max-w-full overflow-x-hidden">
        <TopHudBar
          profile={profile}
          onBack={() => {
            voiceGuide.playSfx('tap');
            onBackToGradesHub();
          }}
          backLabel="ساحة السنوات"
          onOpenAlbum={() => {
            voiceGuide.playSfx('tap');
            onOpenAlbum();
          }}
          unlockedCount={unlockedRewardsCount}
          muted={muted}
          onToggleMute={onToggleMute}
        />
        <div className="relative z-20 mx-auto flex max-w-2xl justify-center gap-2 px-3 pt-2">
          <button
            type="button"
            onClick={() => setViewMode('candy')}
            className="flex items-center gap-1.5 rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-black text-white shadow-md"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>لوحة المواد 3D</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('courtyard')}
            className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-black text-slate-700 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
          >
            <Castle className="h-3.5 w-3.5" />
            <span>الساحة التفاعلية</span>
          </button>
        </div>
        <CandyDashboardPanel
          profile={profile}
          progressList={progressList}
          dueReviewCount={dueReviewCount}
          onOpenBuilding={onOpenBuilding}
          onOpenSection={onOpenSection}
          onOpenAutismMode={onOpenAutismMode}
        />
      </div>
    );
  }

  return (
    <div className="map-stage-wrapper pb-16">
      <div className="map-stage-canvas">
        {/* Background Pixar Grade 3 Courtyard */}
        <img
          src={ART_ASSETS.g3CourtyardBg}
          alt="ساحة السنة الثالثة ابتدائي — 8 مباني للمواد"
          draggable={false}
          className="h-full w-full object-cover"
        />

        {/* Top HUD Bar */}
        <TopHudBar
          profile={profile}
          onBack={() => {
            voiceGuide.playSfx('tap');
            onBackToGradesHub();
          }}
          backLabel="ساحة السنوات"
          onOpenAlbum={() => {
            voiceGuide.playSfx('tap');
            onOpenAlbum();
          }}
          unlockedCount={unlockedRewardsCount}
          muted={muted}
          onToggleMute={onToggleMute}
          floating
        />

        {/* Floating "حقيبة المراجعة الذكية" Home Card */}
        {onOpenSmartReview && (
          <button
            type="button"
            data-testid="courtyard-smart-review-card"
            onClick={() => {
              voiceGuide.playSfx('tap');
              onOpenSmartReview();
            }}
            className="glossy-sign absolute bottom-20 left-3 right-3 z-30 mx-auto flex max-w-xs items-center justify-between gap-2 rounded-2xl px-3.5 py-2 text-right transition hover:scale-[1.02] active:scale-95"
          >
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600 text-white shadow-sm">
                <Brain className="h-5 w-5" />
              </span>
              <div>
                <div className="text-xs font-black text-slate-900">حقيبة المراجعة الذكية 🎒</div>
                <div className="text-[10px] font-bold text-slate-600">
                  {dueReviewCount > 0
                    ? `لديك ${dueReviewCount} سؤال جاهز للمراجعة (+1/+3 يوم)`
                    : 'كل دروسك متقنة • اضغط لعرض الحقيبة'}
                </div>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-black ${
                dueReviewCount > 0
                  ? 'bg-red-500 text-white'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {dueReviewCount > 0 ? `${dueReviewCount} 🔥` : 'ممتاز ✓'}
            </span>
          </button>
        )}

        {/* 8 Interactive Subject Building Hotspots */}
        {G3_SUBJECT_BUILDINGS.map((b) => {
          const pct = completionMap[b.id] || 0;
          const isTarget = targetBuilding?.id === b.id && isWalking;
          return (
            <React.Fragment key={b.id}>
              {/* Clickable Building Hitbox */}
              <button
                type="button"
                onClick={() => handleTapBuilding(b)}
                aria-label={`${b.title} — مكتمل ${pct}%`}
                style={{
                  left: `${b.hotspot.x}%`,
                  top: `${b.hotspot.y}%`,
                  width: `${b.hotspot.width}%`,
                  height: `${b.hotspot.height}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className={`absolute z-20 rounded-3xl transition focus:outline-none ${
                  isTarget
                    ? 'ring-4 ring-amber-300 bg-amber-200/20'
                    : 'hover:bg-white/10 active:bg-amber-200/20'
                }`}
              />

              {/* Glossy Arabic Floating Badge + Circular Completion Progress Ring */}
              <button
                type="button"
                onClick={() => handleTapBuilding(b)}
                style={{
                  left: `${b.labelPos.x}%`,
                  top: `${b.labelPos.y}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className="glossy-sign absolute z-30 flex items-center gap-1.5 rounded-full py-1 pl-2.5 pr-1.5 transition hover:scale-105 active:scale-95"
              >
                <ProgressRing percent={pct} color={b.color} />
                <div className="text-right">
                  <div className="whitespace-nowrap text-[11px] font-black leading-tight text-slate-900 sm:text-xs">
                    {b.title}
                  </div>
                </div>
              </button>
            </React.Fragment>
          );
        })}

        {/* Animated Student Avatar Walking Around the Central Fountain */}
        <WalkingAvatar
          avatarSrc={profile?.avatar || ART_ASSETS.avatarBoy}
          name={profile?.name || 'آدم'}
          startPos={G3_COURTYARD_AVATAR_START}
          walkPath={walkPath}
          onWalkComplete={handleWalkComplete}
        />
      </div>
    </div>
  );
}
