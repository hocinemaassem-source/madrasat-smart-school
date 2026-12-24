import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Check } from 'lucide-react';
import Stage1AudioSync from './Stage1AudioSync';
import Stage2ConceptCards from './Stage2ConceptCards';
import Stage3TieredQuiz from './Stage3TieredQuiz';
import Stage4SummaryCertificate from './Stage4SummaryCertificate';
import AccessibilityQuickBar from '../accessibility/AccessibilityQuickBar';
import { useAccessibility } from '../accessibility/AccessibilityContext';
import LessonHeaderCard from '../LessonHeaderCard';
import SafeImage from '../SafeImage';
import { resolveLessonThemeBg } from '../../utils/visualEngine';
import { offlineStore } from '../../db/offlineStore';
import { voiceGuide } from '../../services/voiceGuide';

const STAGES = [
  { id: 1, title: 'الاستماع', icon: '🎧' },
  { id: 2, title: 'الشرح', icon: '💡' },
  { id: 3, title: 'التمارين', icon: '🎮' },
  { id: 4, title: 'الخلاصة', icon: '🏆' },
];

/**
 * 4-Stage Guided Interactive Lesson Engine
 * 1. الاستماع والمتابعة (Audio-Text Sync)
 * 2. الشرح المبسط (Swipeable Concept Cards + Quick Check)
 * 3. التمارين المتدرجة (سهل / متوسط / صعب)
 * 4. الخلاصة وبطاقة الاستحسان (Summary + HTML5 Canvas Certificate)
 */
export default function FourStageLessonEngine({
  building,
  book,
  lesson,
  flatLessons = [],
  profile,
  onCompleteLesson,
  onLogMistake,
  onOpenNextLesson,
  onOpenPdf,
  onBack,
}) {
  const [stage, setStage] = useState(1);
  const [maxUnlockedStage, setMaxUnlockedStage] = useState(2); // Stage 1 & 2 open; Stage 3 unlocked after Quick Check; Stage 4 after Quiz
  const [quizResult, setQuizResult] = useState(null);
  const startedAtRef = useRef(Date.now());

  // Reset stepper whenever a new lesson opens
  useEffect(() => {
    setStage(1);
    setMaxUnlockedStage(2);
    setQuizResult(null);
    startedAtRef.current = Date.now();
    return () => voiceGuide.stop();
  }, [lesson?.id]);

  const nextLesson = useMemo(() => {
    const idx = flatLessons.findIndex((l) => l.id === lesson?.id);
    return idx >= 0 && idx < flatLessons.length - 1 ? flatLessons[idx + 1] : null;
  }, [flatLessons, lesson?.id]);

  const handleFinishQuiz = async (res) => {
    setQuizResult(res);
    setMaxUnlockedStage(4);
    setStage(4);

    const spentSec = Math.max(20, Math.round((Date.now() - startedAtRef.current) / 1000));

    if (onCompleteLesson) {
      await onCompleteLesson({
        subjectId: building?.id || book?.id || 'arabic',
        bookId: book?.id || building?.id || 'arabic',
        lessonId: lesson?.id,
        stars: res.stars,
        xp: res.stars * 20,
        score: res.scorePct,
        timeSpentSec: spentSec,
      });
    }

    if (profile?.id) {
      await offlineStore.recordStudySession({
        profileId: profile.id,
        subjectId: building?.id || book?.id || 'arabic',
        seconds: spentSec,
        scorePct: res.scorePct,
      });
      if (res.scorePct >= 100) {
        await offlineStore.saveCertificate({
          profileId: profile.id,
          studentName: profile.name,
          subjectTitle: building?.title || book?.title,
          lessonTitle: lesson?.title,
          scorePct: res.scorePct,
        });
      }
    }
  };

  const { autismMode } = useAccessibility();
  const lessonTheme = useMemo(
    () => resolveLessonThemeBg(lesson, building || book),
    [lesson, building, book]
  );

  const progressPercent = (stage / STAGES.length) * 100;

  return (
    <div
      dir="rtl"
      className={`lesson-theme-root relative min-h-dvh w-full max-w-full overflow-x-hidden pb-12 text-slate-900 dark:text-slate-100 ${
        autismMode ? 'bg-[#FAF6F0]' : 'bg-[#FFF9F0] dark:bg-[#0F172A]'
      }`}
    >
      {/* Full-bleed Lesson themeBg with Creamy #FFF9F0 88% Readability Overlay */}
      {!autismMode && (
        <div
          aria-hidden="true"
          className="motion-bg-layer pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          <SafeImage
            src={lessonTheme.src}
            fallbackSrc={lessonTheme.fallbackSrc}
            alt=""
            ariaHidden={true}
            className="h-full w-full object-cover object-center"
          />
          <div
            className="absolute inset-0 dark:bg-slate-950/88"
            style={{ backgroundColor: 'rgba(255, 249, 240, 0.88)' }}
          />
        </div>
      )}

      {/* Sticky Top Header + 4-Stage Stepper */}
      <header
        className={`sticky top-0 z-30 border-b px-3 pb-3 pt-3 ${
          autismMode
            ? 'border-[#E6E0D4] bg-[#FAF6F0]'
            : 'border-amber-200/70 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95'
        }`}
      >
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                voiceGuide.stop();
                onBack();
              }}
              aria-label="العودة إلى خريطة الدروس"
              className="touch-target flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-800 transition active:scale-95 dark:bg-slate-800 dark:text-slate-100"
            >
              <ArrowRight className="h-5 w-5" />
            </button>

            <div className="min-w-0 flex-1 text-center">
              <div className="truncate text-sm font-black text-slate-900 dark:text-white">
                {lesson?.title}
              </div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {building?.title} {lesson?.page ? `• ص ${lesson.page}` : ''}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {book?.pdf && onOpenPdf && (
                <button
                  type="button"
                  onClick={() => onOpenPdf(book, lesson?.page || 1)}
                  aria-label="افتح صفحة الكتاب PDF"
                  title="افتح الكتاب المدرسي PDF"
                  className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 active:scale-95 dark:bg-amber-900/50 dark:text-amber-300"
                >
                  <BookOpen className="h-5 w-5" />
                </button>
              )}
              <AccessibilityQuickBar compact />
            </div>
          </div>

          {/* Progress Bar */}
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-l from-blue-600 to-emerald-500 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* 4-Stage Stepper Pills */}
          <nav aria-label="مراحل الدرس الأربعة" className="mt-2.5 grid grid-cols-4 gap-1.5">
            {STAGES.map((st) => {
              const active = stage === st.id;
              const completed = stage > st.id || (st.id === 4 && Boolean(quizResult));
              const unlocked = st.id <= maxUnlockedStage;
              return (
                <button
                  key={st.id}
                  type="button"
                  data-testid={`lesson-stage-tab-${st.id}`}
                  disabled={!unlocked}
                  onClick={() => {
                    if (!unlocked) return;
                    voiceGuide.stop();
                    voiceGuide.playSfx('tap');
                    setStage(st.id);
                  }}
                  className={`flex min-h-[48px] items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-xs font-black transition ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm'
                      : completed
                      ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200'
                      : unlocked
                      ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      : 'bg-slate-100/60 text-slate-400 opacity-60 dark:bg-slate-800/50 dark:text-slate-500'
                  }`}
                >
                  {completed && !active ? (
                    <Check className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <span>{st.icon}</span>
                  )}
                  <span className="truncate">{st.title}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Active Stage Content */}
      <main className="relative z-10 mx-auto max-w-2xl px-3 pt-4 sm:px-4 sm:pt-5">
        {/* 3D Golden Title + Animated Ken Burns Lesson Scene */}
        <LessonHeaderCard
          title={lesson?.title}
          subtitle={`${building?.title || book?.title || ''}${lesson?.page ? ` • صفحة ${lesson.page}` : ''}`}
          imageSrc={lessonTheme.src}
          fallbackSrc={lessonTheme.fallbackSrc}
          effect={lessonTheme.effect}
          badgeText={building?.title || book?.title}
          className="mb-4"
        />

        {stage === 1 && (
          <Stage1AudioSync
            lesson={lesson}
            building={building}
            onCompleteStage={() => {
              setMaxUnlockedStage((m) => Math.max(m, 2));
              setStage(2);
            }}
          />
        )}

        {stage === 2 && (
          <Stage2ConceptCards
            lesson={lesson}
            building={building}
            onCompleteStage={() => {
              setMaxUnlockedStage((m) => Math.max(m, 3));
              setStage(3);
            }}
          />
        )}

        {stage === 3 && (
          <Stage3TieredQuiz
            lesson={lesson}
            building={building}
            book={book}
            profile={profile}
            onLogMistake={onLogMistake}
            onCompleteStage={handleFinishQuiz}
          />
        )}

        {stage === 4 && (
          <Stage4SummaryCertificate
            lesson={lesson}
            building={building}
            profile={profile}
            result={quizResult}
            nextLesson={nextLesson}
            onRetryQuiz={() => {
              setQuizResult(null);
              setStage(3);
            }}
            onNextLesson={(nl) => {
              voiceGuide.stop();
              onOpenNextLesson(nl);
            }}
            onBackToMap={() => {
              voiceGuide.stop();
              onBack();
            }}
          />
        )}
      </main>
    </div>
  );
}
