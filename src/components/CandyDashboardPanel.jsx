import React from 'react';
import SafeImage from './SafeImage';
import { Lock, Puzzle, Sparkles } from 'lucide-react';
import {
  AUTISM_ASSETS,
  BACKGROUND_ASSETS,
  CANDY_SUBJECT_CARDS,
  G3_BUILDING_LESSON_COUNTS,
  G3_SUBJECT_BUILDINGS,
  MASCOT_ASSETS,
  SECTION_CARDS,
} from '../data/gradesRegistry';
import { voiceGuide } from '../services/voiceGuide';

/**
 * Glossy 3D Candy UI Home Dashboard (360px safe, zero horizontal overflow)
 * Showcases:
 * - المعلمة أم عبد الرحمان (mascot-star.webp / teacher-classroom.webp) with gentle floating animation
 * - 8 approved subject cards with tactile 3D Candy styling
 * - 7 section cards (أنا أكتب، النقائص، المكتبة، المتجر، الشهادات، الأولياء، ملخص الجلسة)
 * - PIN-locked Autism-Support Mode (وضع دعم التوحّد 🧩)
 */
export default function CandyDashboardPanel({
  profile,
  progressList = [],
  dueReviewCount = 0,
  onOpenBuilding,
  onOpenSection,
  onOpenAutismMode,
}) {
  const completionMap = React.useMemo(() => {
    const counts = {};
    for (const r of progressList) {
      if (r.completed) {
        counts[r.subject_id] = (counts[r.subject_id] || 0) + 1;
      }
    }
    const map = {};
    for (const b of G3_SUBJECT_BUILDINGS) {
      const done = counts[b.id] || 0;
      const total = G3_BUILDING_LESSON_COUNTS[b.id] || 10;
      map[b.id] = Math.min(100, Math.round((done / total) * 100));
    }
    return map;
  }, [progressList]);

  const handleSubjectClick = (card) => {
    voiceGuide.playSfx('tap');
    if (card.id === 'music_art' && onOpenSection) {
      voiceGuide.speakText('أهلاً بك في ركن الأناشيد والموسيقى والكاريوكي!', { lang: 'ar-SA' });
      onOpenSection('chants');
      return;
    }
    const targetId = card.buildingId || card.id;
    const building = G3_SUBJECT_BUILDINGS.find((b) => b.id === targetId) || G3_SUBJECT_BUILDINGS[0];
    if (building) {
      voiceGuide.speakText(building.voiceIntro, { lang: 'ar-SA' });
      onOpenBuilding(building);
    }
  };

  return (
    <div
      dir="rtl"
      className="relative min-h-dvh w-full max-w-full overflow-x-hidden bg-gradient-to-b from-sky-50 via-[#FFFDF7] to-amber-50 pb-24 pt-3 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950"
    >
      {/* Soft WebP Home Background */}
      <img
        src={BACKGROUND_ASSETS.homeBg}
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-20 dark:opacity-10"
      />

      <div className="relative z-10 mx-auto w-full max-w-2xl px-3">
        {/* Teacher Umm Abdul Rahman Hero Banner */}
        <section className="candy-card-3d mb-4 overflow-hidden rounded-3xl border-2 border-white/90 bg-gradient-to-br from-sky-100/95 via-white/95 to-amber-100/95 p-3.5 dark:border-slate-700 dark:from-slate-800 dark:via-slate-800 dark:to-slate-900">
          <div className="flex items-center gap-3">
            <img
              src={MASCOT_ASSETS.starTeacher}
              alt="المعلمة أم عبد الرحمان"
              className="h-24 w-24 shrink-0 animate-float-gentle object-contain drop-shadow-lg sm:h-28 sm:w-28"
            />
            <div className="min-w-0 flex-1">
              <div className="inline-flex max-w-full items-center gap-1 rounded-full bg-amber-400/90 px-2.5 py-0.5 text-[10px] font-black text-slate-900 shadow-sm">
                <Sparkles className="h-3 w-3 shrink-0" />
                <span className="truncate">المعلمة أم عبد الرحمان</span>
              </div>
              <h2 className="mt-1 break-words font-display text-base font-black leading-snug text-slate-900 dark:text-white sm:text-lg">
                أهلاً بك يا {profile?.name || 'بطل'}! 🌟
              </h2>
              <p className="mt-0.5 break-words text-xs font-bold leading-relaxed text-slate-600 dark:text-slate-300">
                اختر مادتك المفضلة اليوم، واجمع النجوم الذهبية لتحصل على بطاقة الاستحسان!
              </p>
            </div>
          </div>

          {/* Mini Classroom Preview Strip */}
          <div className="mt-3 flex items-center gap-2.5 rounded-2xl bg-white/80 p-2 ring-1 ring-amber-200/80 dark:bg-slate-900/60 dark:ring-slate-700">
            <img
              src={MASCOT_ASSETS.classroomTeacher}
              alt="قسم المعلمة أم عبد الرحمان"
              className="h-11 w-14 shrink-0 rounded-xl object-cover shadow-sm"
            />
            <p className="min-w-0 flex-1 text-[11px] font-extrabold leading-snug text-slate-700 dark:text-slate-200">
              «كل خطوة صغيرة تقرّبك من التفوق — هيا نبدأ درساً ممتعاً معاً!»
            </p>
          </div>
        </section>

        {/* 8 Approved Subjects Grid (360px safe: 2 cols on mobile, 4 cols on sm+) */}
        <section className="mb-5">
          <div className="mb-2.5 flex items-center justify-between px-1">
            <h3 className="font-display text-base font-black text-slate-900 dark:text-white">
              📚 المواد الدراسية (8 مواد)
            </h3>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-black text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
              السنة الثالثة
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {CANDY_SUBJECT_CARDS.map((card) => {
              const targetId = card.buildingId || card.id;
              const pct = completionMap[targetId] || 0;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => handleSubjectClick(card)}
                  className={`candy-card-3d group flex min-w-0 flex-col overflow-hidden rounded-3xl border-2 ${card.border} bg-white text-right dark:border-slate-700 dark:bg-slate-800`}
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
                    <img
                      src={card.image}
                      alt={card.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span
                      className={`absolute left-1.5 top-1.5 rounded-full bg-gradient-to-l ${card.gradient} px-2 py-0.5 text-[10px] font-black text-white shadow`}
                    >
                      {pct}%
                    </span>
                  </div>
                  <div className="flex w-full items-center justify-between gap-1 px-2.5 py-2">
                    <span className="truncate text-xs font-black text-slate-900 dark:text-white">
                      {card.title}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 7 Section Cards */}
        <section className="mb-5">
          <h3 className="mb-2.5 px-1 font-display text-base font-black text-slate-900 dark:text-white">
            ✨ أقسام المدرسة الذكية
          </h3>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {SECTION_CARDS.map((sec) => {
              const showBadge = sec.id === 'review_mistakes' && dueReviewCount > 0;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => {
                    voiceGuide.playSfx('tap');
                    onOpenSection(sec.id);
                  }}
                  className="candy-card-3d group flex min-w-0 items-center gap-2.5 rounded-3xl border-2 border-white/90 bg-white/95 p-2 text-right dark:border-slate-700 dark:bg-slate-800"
                >
                  <img
                    src={sec.image}
                    alt={sec.title}
                    loading="lazy"
                    className="h-14 w-14 shrink-0 rounded-2xl object-cover shadow-sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-black text-slate-900 dark:text-white">
                      {sec.title}
                    </div>
                    <span
                      className={`mt-1 inline-block max-w-full truncate rounded-full bg-gradient-to-l ${sec.color} px-2 py-0.5 text-[10px] font-bold text-white`}
                    >
                      {showBadge ? `${dueReviewCount} للمراجعة` : sec.badge}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* PIN-Locked Autism-Support Mode Card */}
        <section>
          <button
            type="button"
            data-testid="open-autism-mode-btn"
            onClick={() => {
              voiceGuide.playSfx('tap');
              onOpenAutismMode();
            }}
            className="candy-card-3d flex w-full items-center gap-3 rounded-3xl border-2 border-teal-200 bg-gradient-to-l from-[#F3FBF8] via-white to-[#EEF6FA] p-3 text-right dark:border-teal-800 dark:from-slate-800 dark:to-slate-900"
          >
            <SafeImage
              src={AUTISM_ASSETS.cover}
              fallbackSrc={AUTISM_ASSETS.coverFallback}
              alt="وضع دعم التوحّد"
              className="h-16 w-16 shrink-0 rounded-2xl object-cover shadow-sm"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <Puzzle className="h-4 w-4 shrink-0 text-teal-600" />
                <span className="text-sm font-black text-slate-900 dark:text-white">
                  وضع دعم التوحّد
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-black text-amber-300">
                  <Lock className="h-3 w-3" />
                  بكود الأولياء
                </span>
              </div>
              <p className="mt-1 break-words text-[11px] font-bold text-slate-600 dark:text-slate-300">
                بيئة بصرية هادئة بألوان باستيل مريحة: التواصل PECS، الروتين، المشاعر، والتركيز.
              </p>
            </div>
          </button>
        </section>
      </div>
    </div>
  );
}
