import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, Check, Lock, Play, Star } from 'lucide-react';
import { loadBuildingBooks } from '../data/gradesRegistry';
import TopHudBar from '../components/TopHudBar';
import TeacherMascot from '../components/TeacherMascot';
import { voiceGuide } from '../services/voiceGuide';

/**
 * Subject Lesson Map (خريطة الدروس):
 * - Winding trail showing Completed (✓), Current Unlocked (▶), and Locked (🔒) lessons
 * - Book switcher for multi-book buildings (Arabic + Activity, Math + Math Activity)
 * - Button to open the subject's offline PDF textbook
 */
export default function SubjectMapScreen({
  building,
  profile,
  progressList = [],
  unlockedRewardsCount = 0,
  muted = false,
  onToggleMute,
  onStartLesson,
  onOpenPdf,
  onOpenAlbum,
  onBack,
}) {
  const [books, setBooks] = useState([]);
  const [activeBookIdx, setActiveBookIdx] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    loadBuildingBooks(building.id)
      .then((loaded) => {
        if (!mounted) return;
        setBooks(loaded);
        setActiveBookIdx(0);
        setLoading(false);
        voiceGuide.speakText(
          `أهلاً بك في ${building.title}! اضغط على الدرس المضيء لتبدأ التعلّم معي.`,
          { lang: 'ar-SA' }
        );
      })
      .catch((err) => {
        console.error('Failed loading books:', err);
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [building.id, building.title]);

  const activeBook = books[activeBookIdx] || null;

  // Build map of completed lesson IDs for the active book
  const progressByLesson = useMemo(() => {
    const map = new Map();
    if (!activeBook) return map;
    for (const p of progressList) {
      if (p.book_id === activeBook.id) {
        map.set(p.lesson_id, p);
      }
    }
    return map;
  }, [progressList, activeBook]);

  // Flatten lessons to determine which lesson is the next unlocked frontier
  const { flatLessons, nextUnlockedId, completedCount } = useMemo(() => {
    if (!activeBook) return { flatLessons: [], nextUnlockedId: null, completedCount: 0 };
    const flat = [];
    for (const u of activeBook.units || []) {
      for (const l of u.lessons || []) {
        flat.push({ ...l, unitId: u.id, unitTitle: u.title });
      }
    }
    let done = 0;
    let firstIncomplete = null;
    for (const l of flat) {
      if (progressByLesson.get(l.id)?.completed) {
        done++;
      } else if (!firstIncomplete) {
        firstIncomplete = l.id;
      }
    }
    return { flatLessons: flat, nextUnlockedId: firstIncomplete, completedCount: done };
  }, [activeBook, progressByLesson]);

  // Unlock rule: first lesson of every unit + all completed + next sequential lesson are unlocked
  // so children follow a clear guided path while also being able to start any unit!
  const isLessonUnlocked = (lesson, unitFirstLessonId) => {
    if (progressByLesson.get(lesson.id)?.completed) return true;
    if (lesson.id === nextUnlockedId) return true;
    if (lesson.id === unitFirstLessonId) return true;
    const idx = flatLessons.findIndex((x) => x.id === lesson.id);
    if (idx > 0 && progressByLesson.get(flatLessons[idx - 1].id)?.completed) return true;
    return false;
  };

  return (
    <div className="min-h-dvh bg-gradient-to-b from-[#FFF9F0] via-amber-50/40 to-emerald-50/60 pb-16">
      <TopHudBar
        profile={profile}
        onBack={() => {
          voiceGuide.stop();
          voiceGuide.playSfx('tap');
          onBack();
        }}
        backLabel="ساحة الثالثة"
        onOpenAlbum={onOpenAlbum}
        unlockedCount={unlockedRewardsCount}
        muted={muted}
        onToggleMute={onToggleMute}
        floating={false}
      />

      <div className="mx-auto max-w-3xl px-4 pt-4">
        {/* Subject Hero Banner */}
        <div
          className={`relative overflow-hidden rounded-[2rem] bg-gradient-to-l ${building.badgeBg} p-5 text-white shadow-xl`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-extrabold backdrop-blur-sm">
                {building.buildingDesc}
              </span>
              <h1 className="mt-1 font-display text-2xl font-black sm:text-3xl">
                {building.title}
              </h1>
              <p className="mt-1 text-sm font-bold text-white/90">
                أكملت {completedCount} من {flatLessons.length} درس
              </p>
            </div>

            {activeBook?.pdf && (
              <button
                type="button"
                onClick={() => {
                  voiceGuide.playSfx('tap');
                  onOpenPdf(activeBook, 1);
                }}
                className="glossy-btn-3d touch-target flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-black text-teal-900"
              >
                <BookOpen className="h-5 w-5 text-amber-500" />
                <span>افتح الكتاب المدرسي PDF</span>
              </button>
            )}
          </div>

          {/* Book Switcher Tabs (e.g. كتاب التلميذ vs كراس النشاطات) */}
          {books.length > 1 && (
            <div className="mt-4 flex gap-2">
              {books.map((bk, idx) => (
                <button
                  key={bk.id}
                  type="button"
                  onClick={() => {
                    voiceGuide.playSfx('tap');
                    setActiveBookIdx(idx);
                  }}
                  className={`flex-1 rounded-2xl px-4 py-2.5 text-sm font-black transition ${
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

        {/* Teacher Encouragement */}
        <div className="my-5">
          <TeacherMascot
            mood="explaining"
            size="sm"
            speechText={
              nextUnlockedId
                ? `هيا نتابع رحلتنا في ${building.title}! اضغط على الدرس التالي (▶) وسأشرحه لك بالصوت.`
                : `ما شاء الله! أكملت كل دروس هذا الكتاب! يمكنك إعادة أي درس للمراجعة.`
            }
          />
        </div>

        {loading ? (
          <div className="py-16 text-center text-lg font-extrabold text-teal-800">
            جاري فتح خريطة الدروس... ✨
          </div>
        ) : (
          <div className="space-y-8">
            {(activeBook?.units || []).map((unit) => {
              const firstId = unit.lessons?.[0]?.id;
              return (
                <section key={unit.id} className="rounded-[2rem] bg-white/90 p-5 shadow-card ring-1 ring-amber-200/70">
                  <div className="mb-5 flex items-center justify-between gap-2 border-b border-amber-100 pb-3">
                    <div>
                      <span className="inline-block rounded-full bg-amber-100 px-3 py-0.5 text-xs font-black text-amber-800">
                        المقطع {unit.number} • ص {unit.pageRange}
                      </span>
                      <h2 className="mt-1 font-display text-lg font-black text-slate-800">
                        {unit.title}
                      </h2>
                    </div>
                  </div>

                  {/* Winding Path Lesson Trail */}
                  <div className="relative flex flex-col items-center gap-4">
                    {/* Decorative dotted vertical path spine */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-4 left-1/2 -z-0 w-1.5 -translate-x-1/2 rounded-full border-r-4 border-dashed border-amber-300/80"
                    />

                    {(unit.lessons || []).map((lesson, idx) => {
                      const rec = progressByLesson.get(lesson.id);
                      const completed = Boolean(rec?.completed);
                      const isCurrent = lesson.id === nextUnlockedId;
                      const unlocked = isLessonUnlocked(lesson, firstId);
                      // Winding horizontal offset (alternating gentle S-curve)
                      const offsetClass =
                        idx % 3 === 1
                          ? 'sm:translate-x-8'
                          : idx % 3 === 2
                          ? 'sm:-translate-x-8'
                          : '';

                      return (
                        <motion.button
                          key={lesson.id}
                          type="button"
                          whileTap={unlocked ? { scale: 0.97 } : undefined}
                          onClick={() => {
                            if (!unlocked) {
                              voiceGuide.playSfx('gentle_hint');
                              voiceGuide.speakText('أكمل الدرس السابق أولاً ليفتح هذا الدرس يا بطل!', {
                                lang: 'ar-SA',
                              });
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
                          className={`relative z-10 flex w-full max-w-xl items-center gap-3.5 rounded-3xl border-2 p-3.5 text-right transition ${offsetClass} ${
                            completed
                              ? 'border-emerald-300 bg-emerald-50/90 shadow-sm hover:border-emerald-400'
                              : isCurrent
                              ? 'border-amber-400 bg-gradient-to-l from-amber-50 to-white shadow-glowGold ring-2 ring-amber-300'
                              : unlocked
                              ? 'border-sky-200 bg-white shadow-sm hover:border-sky-400'
                              : 'border-slate-200 bg-slate-100/80 opacity-75'
                          }`}
                        >
                          {/* Status Circle Node (min 56x56px) */}
                          <div
                            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white shadow-md ${
                              completed
                                ? 'bg-gradient-to-b from-emerald-500 to-teal-600'
                                : isCurrent
                                ? 'bg-gradient-to-b from-amber-400 to-orange-500 animate-pulse-glow'
                                : unlocked
                                ? 'bg-gradient-to-b from-sky-500 to-blue-600'
                                : 'bg-slate-400'
                            }`}
                          >
                            {completed ? (
                              <Check className="h-7 w-7 stroke-[3]" />
                            ) : unlocked ? (
                              <Play className="h-7 w-7 fill-white" />
                            ) : (
                              <Lock className="h-6 w-6" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold text-slate-500">
                              <span>{lesson.category || 'درس تفاعلي'}</span>
                              {lesson.page && <span>• ص {lesson.page}</span>}
                            </div>
                            <h3 className="mt-0.5 text-base font-black leading-snug text-slate-800">
                              {lesson.title}
                            </h3>
                          </div>

                          {/* Stars earned or Start badge */}
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            {completed ? (
                              <div className="flex items-center gap-0.5">
                                {[1, 2, 3].map((s) => (
                                  <Star
                                    key={s}
                                    className={`h-4 w-4 ${
                                      s <= (rec?.stars || 3)
                                        ? 'fill-amber-400 text-amber-500'
                                        : 'text-slate-300'
                                    }`}
                                  />
                                ))}
                              </div>
                            ) : isCurrent ? (
                              <span className="rounded-full bg-orange-500 px-3 py-1 text-xs font-black text-white">
                                ابدأ ▶
                              </span>
                            ) : unlocked ? (
                              <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-extrabold text-sky-800">
                                مفتوح
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-bold text-slate-500">
                                مغلق 🔒
                              </span>
                            )}
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
