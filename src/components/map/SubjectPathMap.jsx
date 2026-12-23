import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, BookOpen, Calendar, Check, Lock, Play, Star } from 'lucide-react';
import { loadBuildingBooks } from '../../data/gradesRegistry';
import { voiceGuide } from '../../services/voiceGuide';
import TeacherMascot from '../TeacherMascot';
import AccessibilityQuickBar from '../accessibility/AccessibilityQuickBar';

/**
 * Compute current Algerian school-year curriculum unit index (1..8) from today's month.
 * Sept=1, Oct=2, Nov=3, Dec=4, Jan=5, Feb=6, Mar=7, Apr..Aug=8
 */
function getCurrentSchoolMonthUnitNumber(totalUnits) {
  const month = new Date().getMonth() + 1; // 1..12
  const schoolMonthMap = {
    9: 1,
    10: 2,
    11: 3,
    12: 4,
    1: 5,
    2: 6,
    3: 7,
    4: 8,
    5: 8,
    6: 8,
    7: 8,
    8: 1,
  };
  const target = schoolMonthMap[month] || 1;
  return Math.min(Math.max(1, totalUnits), target);
}

/**
 * Gamified Duolingo-Style Subject Path Map
 * - Winding S-curve interactive path nodes with unlock states, 0-3 star ratings,
 *   glowing "هذا الشهر" badge marking the current curriculum month, and direct PDF button.
 */
export default function SubjectPathMap({
  building,
  profile,
  progressList = [],
  onStartLesson,
  onOpenPdf,
  onBack,
}) {
  const [books, setBooks] = useState([]);
  const [activeBookIdx, setActiveBookIdx] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setActiveBookIdx(0);
    loadBuildingBooks(building.id)
      .then((loaded) => {
        if (mounted) {
          setBooks(loaded);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error('[SubjectPathMap] failed loading books:', err);
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [building.id]);

  const activeBook = books[activeBookIdx] || null;

  const progressByLesson = useMemo(() => {
    const map = new Map();
    for (const rec of progressList) {
      if (rec.subject_id === building.id || rec.book_id === activeBook?.id) {
        map.set(rec.lesson_id, rec);
      }
    }
    return map;
  }, [progressList, building.id, activeBook?.id]);

  const flatLessons = useMemo(() => {
    if (!activeBook?.units) return [];
    const list = [];
    for (const u of activeBook.units) {
      for (const l of u.lessons || []) {
        list.push({ ...l, _unit: u });
      }
    }
    return list;
  }, [activeBook]);

  const nextUnlockedId = useMemo(() => {
    for (const l of flatLessons) {
      const rec = progressByLesson.get(l.id);
      if (!rec?.completed) return l.id;
    }
    return flatLessons[flatLessons.length - 1]?.id || null;
  }, [flatLessons, progressByLesson]);

  const currentMonthUnitNumber = useMemo(
    () => getCurrentSchoolMonthUnitNumber(activeBook?.units?.length || 1),
    [activeBook?.units?.length]
  );

  const isLessonUnlocked = (lesson, unitFirstId, isCurrentMonthUnit) => {
    // Always unlock completed lessons, the current progression pointer,
    // the first lesson of every unit, AND the first lesson of "هذا الشهر" so kids can jump to today's curriculum!
    if (progressByLesson.get(lesson.id)?.completed) return true;
    if (lesson.id === nextUnlockedId) return true;
    if (lesson.id === unitFirstId) return true;
    if (isCurrentMonthUnit && lesson.id === unitFirstId) return true;
    return false;
  };

  const completedCount = flatLessons.filter((l) => progressByLesson.get(l.id)?.completed).length;

  return (
    <div
      dir="rtl"
      className="min-h-dvh bg-[#F8FAFC] pb-28 text-slate-900 dark:bg-[#0F172A] dark:text-slate-100"
    >
      {/* Top Subject Banner */}
      <header
        className={`bg-gradient-to-l ${building.badgeBg || 'from-blue-600 to-indigo-700'} px-4 pb-6 pt-4 text-white shadow-lg`}
      >
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                voiceGuide.stop();
                voiceGuide.playSfx('tap');
                onBack();
              }}
              aria-label="العودة إلى ساحة القرية"
              className="touch-target flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 text-white backdrop-blur-sm active:scale-95"
            >
              <ArrowRight className="h-5 w-5" />
            </button>

            <div className="min-w-0 flex-1 text-center">
              <h1 className="truncate font-display text-xl font-black sm:text-2xl">
                {building.title}
              </h1>
              <p className="text-xs font-bold text-white/85">
                {completedCount} / {flatLessons.length} درس مكتمل • بطلنا {profile?.name || 'آدم'}
              </p>
            </div>

            <AccessibilityQuickBar compact />
          </div>

          {/* Direct Offline PDF Button */}
          {activeBook?.pdf && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                data-testid="subject-open-pdf-btn"
                onClick={() => {
                  voiceGuide.playSfx('tap');
                  onOpenPdf(activeBook, 1);
                }}
                className="touch-target flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-black text-slate-900 shadow-md transition active:scale-98"
              >
                <BookOpen className="h-5 w-5 text-blue-600" />
                <span>افتح الكتاب المدرسي PDF ({activeBook.totalPages || ''} ص)</span>
              </button>
            </div>
          )}

          {/* Book Switcher Tabs (e.g. كتاب القراءة vs كراس النشاطات) */}
          {books.length > 1 && (
            <div className="mt-3 flex gap-2">
              {books.map((bk, idx) => (
                <button
                  key={bk.id}
                  type="button"
                  onClick={() => {
                    voiceGuide.playSfx('tap');
                    setActiveBookIdx(idx);
                  }}
                  className={`min-h-[48px] flex-1 rounded-2xl px-3 py-2 text-sm font-black transition ${
                    activeBookIdx === idx
                      ? 'bg-white text-slate-900 shadow-md'
                      : 'bg-white/20 text-white hover:bg-white/30'
                  }`}
                >
                  {building.bookLabels?.[bk.id] || bk.title}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-5">
        {/* Virtual Teacher Guidance */}
        <div className="mb-5">
          <TeacherMascot
            mood="explaining"
            size="sm"
            speechText={`اختر أي درس مفتوح على المسار لنبدأ معاً المراحل الـ 4 الممتعة في ${building.title}!`}
          />
        </div>

        {loading ? (
          <div className="py-16 text-center text-base font-black text-blue-700 dark:text-blue-300">
            جاري تجهيز خريطة الدروس... ✨
          </div>
        ) : (
          <div className="space-y-6">
            {(activeBook?.units || []).map((unit, uIdx) => {
              const unitNum = unit.number || uIdx + 1;
              const isThisMonth = unitNum === currentMonthUnitNumber;
              const firstId = unit.lessons?.[0]?.id;

              return (
                <section
                  key={unit.id}
                  className={`blind-card rounded-[2rem] bg-white p-5 shadow-card ring-2 dark:bg-slate-800 ${
                    isThisMonth
                      ? 'ring-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.22)]'
                      : 'ring-slate-200/80 dark:ring-slate-700'
                  }`}
                >
                  {/* Unit Header + Glowing "هذا الشهر" Badge */}
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-700">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-block rounded-full bg-blue-100 px-3 py-0.5 text-xs font-black text-blue-800 dark:bg-blue-900/60 dark:text-blue-200">
                          المقطع {unitNum} {unit.pageRange ? `• ص ${unit.pageRange}` : ''}
                        </span>

                        {isThisMonth && (
                          <span
                            data-testid="this-month-badge"
                            className="unlocked-gold-pulse inline-flex items-center gap-1 rounded-full bg-gradient-to-l from-amber-500 to-orange-500 px-3 py-0.5 text-xs font-black text-white shadow-md"
                          >
                            <Calendar className="h-3.5 w-3.5" />
                            <span>هذا الشهر ✨</span>
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1.5 font-display text-lg font-black text-slate-900 dark:text-white">
                        {unit.title}
                      </h2>
                    </div>
                  </div>

                  {/* Duolingo-Style Winding Path Nodes */}
                  <div className="relative flex flex-col items-center gap-5 py-2">
                    {/* Winding vertical dashed spine */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-6 left-1/2 w-1.5 -translate-x-1/2 rounded-full border-r-4 border-dashed border-blue-200 dark:border-slate-600"
                    />

                    {(unit.lessons || []).map((lesson, idx) => {
                      const rec = progressByLesson.get(lesson.id);
                      const completed = Boolean(rec?.completed);
                      const earnedStars = Number(rec?.stars || 0);
                      const isCurrent = lesson.id === nextUnlockedId;
                      const unlocked = isLessonUnlocked(lesson, firstId, isThisMonth);

                      // Smooth S-curve horizontal wave
                      const waveOffsets = ['translate-x-0', 'translate-x-10', 'translate-x-0', '-translate-x-10'];
                      const offsetClass = waveOffsets[idx % waveOffsets.length];

                      return (
                        <div
                          key={lesson.id}
                          className={`relative z-10 flex w-full max-w-md flex-col items-center transition ${offsetClass}`}
                        >
                          <motion.button
                            type="button"
                            data-testid={`path-node-${lesson.id}`}
                            whileTap={unlocked ? { scale: 0.94 } : undefined}
                            onClick={() => {
                              if (!unlocked) {
                                voiceGuide.playSfx('gentle_hint');
                                voiceGuide.speakText(
                                  'أكمل الدرس السابق أولاً ليفتح هذا الدرس يا بطل!',
                                  { lang: 'ar-SA' }
                                );
                                return;
                              }
                              voiceGuide.playSfx('tap');
                              onStartLesson({
                                building,
                                book: activeBook,
                                unit,
                                lesson,
                                flatLessons,
                              });
                            }}
                            className={`flex w-full items-center gap-3.5 rounded-3xl border-2 p-3 text-right transition ${
                              completed
                                ? 'border-emerald-400 bg-emerald-50/90 shadow-sm dark:bg-emerald-950/40 dark:border-emerald-700'
                                : isCurrent
                                ? 'border-blue-500 bg-blue-50 shadow-md ring-4 ring-blue-200/70 dark:bg-blue-950/50 dark:ring-blue-900'
                                : unlocked
                                ? 'border-slate-200 bg-white shadow-sm hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900'
                                : 'border-slate-200 bg-slate-100/80 opacity-65 dark:border-slate-700 dark:bg-slate-900/50'
                            }`}
                          >
                            {/* Circular Medallion Node */}
                            <div
                              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full shadow-md ${
                                completed
                                  ? 'bg-emerald-500 text-white'
                                  : isCurrent
                                  ? 'bg-blue-600 text-white animate-pulse'
                                  : unlocked
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-slate-300 text-slate-600 dark:bg-slate-700 dark:text-slate-400'
                              }`}
                            >
                              {completed ? (
                                <Check className="h-7 w-7 stroke-[3]" />
                              ) : unlocked ? (
                                <Play className="h-6 w-6 fill-current" />
                              ) : (
                                <Lock className="h-6 w-6" />
                              )}
                            </div>

                            {/* Lesson Info + Star Rating */}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-black text-blue-700 dark:text-blue-300">
                                  درس {idx + 1}
                                </span>
                                {isCurrent && (
                                  <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-black text-white">
                                    ابدأ هنا ▶
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 line-clamp-2 text-sm font-black leading-snug text-slate-900 dark:text-white">
                                {lesson.title}
                              </div>

                              {/* 0–3 Star Rating */}
                              <div className="mt-1.5 flex items-center gap-1">
                                {[1, 2, 3].map((s) => (
                                  <Star
                                    key={s}
                                    className={`h-4 w-4 ${
                                      s <= earnedStars
                                        ? 'fill-amber-400 text-amber-500'
                                        : 'text-slate-300 dark:text-slate-600'
                                    }`}
                                  />
                                ))}
                                <span className="mr-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                  {completed ? `${rec?.best_score || 100}%` : unlocked ? 'متاح' : 'مغلق'}
                                </span>
                              </div>
                            </div>
                          </motion.button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
