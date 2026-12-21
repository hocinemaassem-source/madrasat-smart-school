import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  RotateCcw,
  Sparkles,
  Star,
  Volume2,
} from 'lucide-react';
import TeacherMascot from '../components/TeacherMascot';
import InteractiveQuestion from '../components/InteractiveQuestion';
import { voiceGuide } from '../services/voiceGuide';

const STAGES = ['welcome', 'explain', 'quick_check', 'practice', 'quiz', 'rewards'];
const STAGE_LABELS = {
  welcome: 'الترحيب والهدف',
  explain: 'الشرح الصوتي',
  quick_check: 'تحقق سريع',
  practice: 'تطبيق تفاعلي',
  quiz: 'اختبار قصير',
  rewards: 'النتيجة والمكافآت',
};

/**
 * Synthesizes a guaranteed interactive practice activity from the lesson's own
 * vocabulary, bilingual phrases, or key points so every lesson showcases rich
 * multi-modal practice (tap_place / order / voice_reading) in addition to its original quiz.
 */
function buildLessonActivities(lesson, book) {
  const originalQuiz = Array.isArray(lesson.quiz) ? [...lesson.quiz] : [];
  const vocab = lesson.explanation?.vocabulary || [];
  const bilingual = lesson.explanation?.bilingual || [];
  const points = lesson.explanation?.points || [];

  // Quick Check: first MCQ/TF from lesson or synthesized from summary
  const quickCheck =
    originalQuiz[0] || {
      type: 'tf',
      question: `هل فهمت فكرة درس «${lesson.title}»؟`,
      answer: true,
      explanation: 'رائع جداً! هيا ننتقل للتطبيق التفاعلي!',
    };

  // Interactive Practice: Tap-to-Place or Voice Reading or Ordering
  let practiceQuestion = null;
  if (vocab.length >= 2) {
    const target = vocab[0];
    const distractors = vocab.slice(1, 3).map((v) => v.word);
    practiceQuestion = {
      type: 'tap_place',
      question: `اختر الكلمة التي تعني «${target.meaning}»: ___`,
      options: [target.word, ...distractors].sort((a, b) => a.length - b.length),
      answer: target.word,
      hint: `تذكّر مفردات الدرس! الكلمة تبدأ بحرف «${target.word[0]}»`,
      explanation: `ممتاز! «${target.word}» معناها: ${target.meaning}.`,
    };
  } else if (bilingual.length >= 2) {
    const target = bilingual[0];
    const distractors = bilingual.slice(1, 3).map((b) => b.en);
    practiceQuestion = {
      type: 'tap_place',
      question: `ضع العبارة المناسبة لمعنى «${target.ar}»: ___`,
      options: [target.en, ...distractors].sort((a, b) => a.length - b.length),
      answer: target.en,
      hint: `النطق الصوتي يساعدك: ${target.phonics || target.en}`,
      explanation: `أحسنت! «${target.en}» معناها «${target.ar}».`,
    };
  } else {
    const sampleText = lesson.audioEnText || lesson.audioFrText || points[0] || lesson.title;
    practiceQuestion = {
      type: 'voice_reading',
      question: '🎤 اقرأ هذه الجملة من الدرس بصوت واضح:',
      text: sampleText,
      lang: lesson.audioLang || (book?.language === 'en' ? 'en-US' : book?.language === 'fr' ? 'fr-FR' : 'ar-SA'),
      explanation: 'قراءة رائعة ومتميزة يا بطل!',
    };
  }

  // Short Quiz (3–5 questions preserving original quiz items + voice reading finale)
  const quizQuestions = [];
  const remainingOriginal = originalQuiz.slice(1, 5);
  if (remainingOriginal.length > 0) {
    quizQuestions.push(...remainingOriginal);
  } else if (originalQuiz.length > 0) {
    quizQuestions.push(originalQuiz[0]);
  }
  // Ensure at least 3 questions in the short quiz by adding a voice reading check
  if (quizQuestions.length < 3) {
    const readText = lesson.audioEnText || lesson.audioFrText || lesson.explanation?.tip || lesson.title;
    quizQuestions.push({
      type: 'voice_reading',
      question: '🎤 تدريب النطق والقراءة من الدرس:',
      text: readText,
      lang: lesson.audioLang || 'ar-SA',
      explanation: 'أحسنت في القراءة والنطق!',
    });
  }

  return { quickCheck, practiceQuestion, quizQuestions: quizQuestions.slice(0, 5) };
}

/**
 * Interactive Lesson Room (قاعة الدرس):
 * - Virtual Teacher (explaining / encouraging / cheering) synced to local MP3 audio
 * - Slow-learner persistent controls: [إعادة الصوت 🔁], [إبطاء الصوت 0.8x / 1.0x 🐢], [التالي ⬅]
 * - Zero countdown timers, unlimited replays, no-punishment smart correction
 */
export default function LessonRoomScreen({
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
  const [stageIdx, setStageIdx] = useState(0);
  const [slideIdx, setSlideIdx] = useState(0);
  const [quizIdx, setQuizIdx] = useState(0);
  const [slowMode, setSlowMode] = useState(voiceGuide.rate === 0.8);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioToast, setAudioToast] = useState(null);
  const [teacherState, setTeacherState] = useState({
    mood: 'explaining',
    text: `مرحباً يا ${profile?.name || 'بطل'}! اليوم سنتعلّم معاً درس «${lesson.title}».`,
  });

  // Scoring & Rewards tracking
  const [firstTryCount, setFirstTryCount] = useState(0);
  const [totalAnswered, setTotalAnswered] = useState(0);
  const [rewardResult, setRewardResult] = useState(null);
  const startTimeRef = useRef(Date.now());

  const stage = STAGES[stageIdx];

  const { quickCheck, practiceQuestion, quizQuestions } = useMemo(
    () => buildLessonActivities(lesson, book),
    [lesson, book]
  );

  // Build concise micro-slides from the lesson's explanation
  const slides = useMemo(() => {
    const arr = [];
    if (lesson.explanation?.summary) {
      arr.push({
        badge: 'ملخص الدرس',
        title: lesson.title,
        body: lesson.explanation.summary,
        audioFile: lesson.audioFile,
        fallbackText: lesson.audioText || lesson.explanation.summary,
        extraAudioFile: book?.id === 'english' ? `./audio/english/${lesson.id}-en.mp3` : null,
        extraText: lesson.audioEnText || null,
        extraLang: book?.id === 'english' ? 'en-US' : null,
      });
    }
    const pts = lesson.explanation?.points || [];
    for (let i = 0; i < pts.length; i += 2) {
      const chunk = pts.slice(i, i + 2);
      arr.push({
        badge: `نقطة مهمّة ${Math.floor(i / 2) + 1}`,
        title: 'أفهم وأتعلّم 💡',
        points: chunk,
        audioFile: lesson.audioFile,
        fallbackText: chunk.join('. '),
      });
    }
    const vocab = lesson.explanation?.vocabulary || [];
    const bilingual = lesson.explanation?.bilingual || [];
    if (vocab.length > 0 || bilingual.length > 0) {
      arr.push({
        badge: 'مفردات صوتية 🔊',
        title: 'اضغط على أي كلمة لتسمع نطقها!',
        vocab,
        bilingual,
        tip: lesson.explanation?.tip,
        audioFile: lesson.audioFile,
        fallbackText: 'اضغط على أي بطاقة كلمة لتسمع نطقها الواضح وتكررها معي!',
      });
    }
    if (arr.length === 0) {
      arr.push({
        badge: 'الشرح المبسط',
        title: lesson.title,
        body: lesson.audioText || lesson.title,
        audioFile: lesson.audioFile,
        fallbackText: lesson.audioText || lesson.title,
      });
    }
    return arr;
  }, [lesson, book]);

  // Subscribe to real VoiceGuide playback status & missing-file errors
  useEffect(() => {
    return voiceGuide.subscribe((s) => {
      setIsSpeaking(Boolean(s.isPlaying));
      setSlowMode(s.rate === 0.8);
      if (s.lastError) {
        setAudioToast(s.lastError);
      }
    });
  }, []);

  // Auto-dismiss audio error toast after 4.5s
  useEffect(() => {
    if (!audioToast) return;
    const t = setTimeout(() => {
      setAudioToast(null);
      voiceGuide.clearError();
    }, 4500);
    return () => clearTimeout(t);
  }, [audioToast]);

  const playLessonAudio = async (userInitiated = false) => {
    setAudioToast(null);
    const fallback = lesson.audioText || lesson.explanation?.summary || lesson.title;
    if (lesson.audioFile) {
      return voiceGuide.playAudio(lesson.audioFile, {
        fallbackText: fallback,
        lang: 'ar-SA',
        userInitiated,
      });
    }
    voiceGuide.speakText(fallback, { lang: 'ar-SA' });
    return { ok: true };
  };

  // Reset when lesson changes & start bundled lesson MP3 immediately
  useEffect(() => {
    setStageIdx(0);
    setSlideIdx(0);
    setQuizIdx(0);
    setFirstTryCount(0);
    setTotalAnswered(0);
    setRewardResult(null);
    setAudioToast(null);
    startTimeRef.current = Date.now();
    const intro = `مرحباً يا ${profile?.name || 'بطل'}! هدفنا اليوم في ${building.title} أن نتعلّم درس «${lesson.title}». استمع للشرح الصوتي أو اضغط «شرح صوتي»!`;
    setTeacherState({ mood: 'explaining', text: intro });
    playLessonAudio(false);
    return () => voiceGuide.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id]);

  const playCurrentStageAudio = (userInitiated = true) => {
    if (userInitiated) {
      voiceGuide.unlockAudio();
    }
    if (stage === 'welcome') {
      playLessonAudio(userInitiated);
    } else if (stage === 'explain') {
      const s = slides[slideIdx];
      const audioTarget = s?.audioFile || lesson.audioFile;
      if (audioTarget) {
        voiceGuide.playAudio(audioTarget, {
          fallbackText: s?.fallbackText || lesson.audioText || lesson.title,
          lang: 'ar-SA',
          userInitiated,
        });
      } else {
        voiceGuide.speakText(s?.fallbackText || s?.body || lesson.title, { lang: 'ar-SA' });
      }
    } else if (stage === 'quick_check') {
      if (lesson.audioFile && userInitiated && !('speechSynthesis' in window)) {
        playLessonAudio(true);
      } else {
        voiceGuide.speakText(quickCheck.question, { lang: 'ar-SA' });
      }
    } else if (stage === 'practice') {
      voiceGuide.speakText(practiceQuestion.question, { lang: 'ar-SA' });
    } else if (stage === 'quiz') {
      const q = quizQuestions[quizIdx];
      if (q) voiceGuide.speakText(q.question, { lang: 'ar-SA' });
    } else if (stage === 'rewards') {
      voiceGuide.speakText(`أحسنت يا ${profile?.name || 'بطل'}! أنهيت الدرس بتفوق وفتحت الدرس التالي!`, {
        lang: 'ar-SA',
      });
    }
  };

  // Auto-play bundled lesson MP3 when entering explain slide 0
  useEffect(() => {
    if (stage === 'explain') {
      const s = slides[slideIdx];
      if (s) {
        setTeacherState({
          mood: 'explaining',
          text:
            s.badge === 'ملخص الدرس'
              ? 'استمع جيداً لشرح الدرس، ويمكنك الإعادة أو الإبطاء متى شئت!'
              : s.title,
        });
        if (slideIdx === 0 && (s.audioFile || lesson.audioFile)) {
          voiceGuide.playAudio(s.audioFile || lesson.audioFile, {
            fallbackText: s.fallbackText,
            lang: 'ar-SA',
            userInitiated: false,
          });
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, slideIdx]);

  const finishLessonAndReward = async (finalFirstTry, finalTotal) => {
    const ratio = finalTotal > 0 ? finalFirstTry / finalTotal : 1;
    const stars = ratio >= 0.75 ? 3 : ratio >= 0.45 ? 2 : 1;
    const xpEarned = stars * 15 + 10;
    const score = Math.max(60, Math.round(ratio * 100));
    const timeSpentSec = Math.round((Date.now() - startTimeRef.current) / 1000);

    setStageIdx(STAGES.indexOf('rewards'));
    setTeacherState({
      mood: 'cheering',
      text: `مبروك يا ${profile?.name || 'بطل'}! لقد أنهيت الدرس بنجاح وحصلت على ${stars} نجوم ذهبية! 🎉`,
    });
    voiceGuide.playSfx('fanfare');
    voiceGuide.speakText(
      `مبروك يا ${profile?.name || 'بطل'}! أحسنت عملاً رائعاً وحصلت على ${stars} نجوم ذهبية!`,
      { lang: 'ar-SA' }
    );

    const saved = await onCompleteLesson({
      subjectId: building.id,
      bookId: book.id,
      lessonId: lesson.id,
      stars,
      xpEarned,
      score,
      timeSpentSec,
    });
    setRewardResult({ stars, xpEarned, score, newlyUnlocked: saved?.newlyUnlocked || [] });
  };

  const handleNextButton = () => {
    voiceGuide.stop();
    voiceGuide.playSfx('step');
    if (stage === 'welcome') {
      setStageIdx(1);
      setSlideIdx(0);
    } else if (stage === 'explain') {
      if (slideIdx < slides.length - 1) {
        setSlideIdx(slideIdx + 1);
      } else {
        setStageIdx(2); // quick_check
      }
    } else if (stage === 'quick_check') {
      setStageIdx(3); // practice
    } else if (stage === 'practice') {
      setStageIdx(4); // quiz
      setQuizIdx(0);
    } else if (stage === 'quiz') {
      if (quizIdx < quizQuestions.length - 1) {
        setQuizIdx(quizIdx + 1);
      } else {
        finishLessonAndReward(firstTryCount, totalAnswered);
      }
    }
  };

  const nextLessonObj = useMemo(() => {
    const idx = flatLessons.findIndex((x) => x.id === lesson.id);
    return idx >= 0 && idx < flatLessons.length - 1 ? flatLessons[idx + 1] : null;
  }, [flatLessons, lesson.id]);

  const progressPercent = Math.round(((stageIdx + 1) / STAGES.length) * 100);

  return (
    <div className="flex min-h-dvh flex-col bg-gradient-to-b from-[#FFF9F0] via-sky-50/40 to-amber-50/60">
      {/* Top Lesson Progress Header */}
      <header className="sticky top-0 z-40 border-b border-amber-200/70 bg-white/92 px-3 py-2.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <button
            type="button"
            onClick={() => {
              voiceGuide.stop();
              voiceGuide.playSfx('tap');
              onBack();
            }}
            aria-label="العودة لخريطة الدروس"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-700 active:scale-95"
          >
            <ArrowRight className="h-6 w-6" />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between text-xs font-extrabold text-slate-500">
              <span className="truncate">{lesson.title}</span>
              <span className="shrink-0 text-teal-700">{STAGE_LABELS[stage]}</span>
            </div>
            <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-gradient-to-l from-emerald-500 to-amber-400 transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {book?.pdf && (
            <button
              type="button"
              onClick={() => {
                voiceGuide.stop();
                onOpenPdf(book, lesson.page || 1);
              }}
              aria-label="صفحة الكتاب المدرسي"
              title="صفحة الكتاب المدرسي"
              className="flex h-12 items-center gap-1 rounded-2xl bg-amber-100 px-3 text-xs font-black text-amber-900 active:scale-95"
            >
              <BookOpen className="h-5 w-5" />
              <span className="hidden sm:inline">ص {lesson.page || 1}</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Interactive Stage Area */}
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pb-32 pt-4">
        {/* Virtual Pixar Teacher synced to audio & mood */}
        <div className="mb-4">
          <TeacherMascot
            mood={teacherState.mood}
            speechText={teacherState.text}
            isSpeaking={isSpeaking}
            size={stage === 'rewards' ? 'lg' : 'md'}
            onTap={() => playCurrentStageAudio(true)}
          />
        </div>

        {/* Brief Arabic Error Toast — shown ONLY if an audio file is genuinely missing */}
        {audioToast && (
          <div
            role="alert"
            className="mb-4 rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-extrabold text-rose-800 shadow-sm"
          >
            <div>⚠️ {audioToast.message}</div>
            {import.meta.env.DEV && audioToast.file && (
              <div dir="ltr" className="mt-1 text-left font-mono text-xs text-rose-600">
                Missing: {audioToast.file}
              </div>
            )}
          </div>
        )}

        {/* STAGE 1: WELCOME & OBJECTIVE */}
        {stage === 'welcome' && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-[2rem] bg-white p-6 shadow-card ring-2 ring-teal-100"
          >
            <span className="inline-block rounded-full bg-teal-100 px-4 py-1 text-xs font-black text-teal-800">
              🎯 هدف الدرس • {lesson.category || building.title}
            </span>
            <h1 className="mt-3 font-display text-2xl font-black leading-snug text-slate-900 sm:text-3xl">
              {lesson.title}
            </h1>
            <p className="mt-3 text-base font-bold leading-relaxed text-slate-600">
              {lesson.explanation?.summary ||
                'سنستمع معاً إلى شرح المعلّم بالصوت، ثم نتدرّب بألعاب ممتعة لنجمع 3 نجوم ذهبية!'}
            </p>
            <div className="mt-5 grid grid-cols-3 gap-2.5 text-center">
              <button
                type="button"
                data-testid="lesson-audio-btn"
                onClick={() => {
                  voiceGuide.unlockAudio();
                  playLessonAudio(true);
                }}
                className={`touch-target flex flex-col items-center justify-center rounded-2xl border-2 p-3 transition active:scale-95 ${
                  isSpeaking
                    ? 'border-sky-500 bg-sky-100 ring-2 ring-sky-300 shadow-sm'
                    : 'border-sky-200 bg-sky-50 hover:border-sky-400'
                }`}
              >
                <div className="text-xl">{isSpeaking ? '🔊' : '🎧'}</div>
                <div className="mt-1 text-xs font-extrabold text-sky-900">
                  {isSpeaking ? 'جاري الشرح...' : 'شرح صوتي'}
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  voiceGuide.stop();
                  voiceGuide.playSfx('step');
                  setStageIdx(2);
                }}
                className="touch-target flex flex-col items-center justify-center rounded-2xl border-2 border-amber-200 bg-amber-50 p-3 transition hover:border-amber-400 active:scale-95"
              >
                <div className="text-xl">🎮</div>
                <div className="mt-1 text-xs font-extrabold text-amber-900">تدريب ممتع</div>
              </button>
              <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-emerald-100 bg-emerald-50 p-3">
                <div className="text-xl">⭐</div>
                <div className="mt-1 text-xs font-extrabold text-emerald-900">3 نجوم وملصق</div>
              </div>
            </div>
          </motion.div>
        )}

        {/* STAGE 2: MICRO-SLIDES + VOCABULARY AUDIO */}
        {stage === 'explain' && slides[slideIdx] && (
          <motion.div
            key={slideIdx}
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            className="rounded-[2rem] bg-white p-6 shadow-card ring-2 ring-sky-100"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-sky-100 px-3.5 py-1 text-xs font-black text-sky-800">
                {slides[slideIdx].badge}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="explain-audio-btn"
                  onClick={() => playCurrentStageAudio(true)}
                  className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition active:scale-95 ${
                    isSpeaking
                      ? 'bg-teal-600 text-white shadow-sm'
                      : 'bg-sky-100 text-sky-900 hover:bg-sky-200'
                  }`}
                >
                  <Volume2 className="h-4 w-4" />
                  <span>{isSpeaking ? 'جاري التشغيل...' : 'شرح صوتي'}</span>
                </button>
                <span className="text-xs font-extrabold text-slate-400">
                  {slideIdx + 1} / {slides.length}
                </span>
              </div>
            </div>

            <h2 className="mb-3 font-display text-xl font-black text-slate-900">
              {slides[slideIdx].title}
            </h2>

            {slides[slideIdx].body && (
              <p className="text-base font-bold leading-loose text-slate-700 sm:text-lg">
                {slides[slideIdx].body}
              </p>
            )}

            {/* Extra English / French pronunciation audio button */}
            {slides[slideIdx].extraText && (
              <div className="mt-4 rounded-2xl bg-indigo-50 p-4 ring-1 ring-indigo-200">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-indigo-800">🔊 استمع للنطق الأجنبي:</span>
                  <button
                    type="button"
                    onClick={() =>
                      voiceGuide.playAudio(slides[slideIdx].extraAudioFile, {
                        fallbackText: slides[slideIdx].extraText,
                        lang: slides[slideIdx].extraLang || 'en-US',
                      })
                    }
                    className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-black text-white shadow-sm active:scale-95"
                  >
                    <Volume2 className="h-4 w-4" />
                    <span>تشغيل النطق</span>
                  </button>
                </div>
                <p dir="ltr" className="text-left text-base font-extrabold text-indigo-950">
                  {slides[slideIdx].extraText}
                </p>
              </div>
            )}

            {slides[slideIdx].points && (
              <ul className="space-y-3">
                {slides[slideIdx].points.map((pt, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2.5 rounded-2xl bg-amber-50/70 p-3.5 text-base font-bold leading-relaxed text-slate-800"
                  >
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-400 text-xs font-black text-amber-950">
                      {i + 1}
                    </span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            )}

            {/* Arabic Vocabulary Audio Cards */}
            {slides[slideIdx].vocab?.length > 0 && (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {slides[slideIdx].vocab.map((v, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() =>
                      voiceGuide.playAudio(v.audioFile, { fallbackText: v.word, lang: 'ar-SA' })
                    }
                    className="flex items-center justify-between gap-3 rounded-2xl border-2 border-teal-200 bg-teal-50/60 p-3.5 text-right transition hover:border-teal-400 active:scale-95"
                  >
                    <div>
                      <div className="text-lg font-black text-teal-950">{v.word}</div>
                      <div className="text-xs font-bold text-slate-600">{v.meaning}</div>
                    </div>
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white">
                      <Volume2 className="h-5 w-5" />
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Bilingual (English / French) Audio Cards */}
            {slides[slideIdx].bilingual?.length > 0 && (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {slides[slideIdx].bilingual.map((b, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() =>
                      voiceGuide.playAudio(b.audioFile, {
                        fallbackText: b.en,
                        lang: 'en-US',
                      })
                    }
                    className="flex items-center justify-between gap-3 rounded-2xl border-2 border-blue-200 bg-blue-50/60 p-3.5 text-right transition hover:border-blue-400 active:scale-95"
                  >
                    <div>
                      <div dir="ltr" className="text-right text-lg font-black text-blue-950">
                        {b.en}
                      </div>
                      <div className="text-xs font-bold text-slate-700">{b.ar}</div>
                      {b.phonics && <div className="text-[11px] font-semibold text-blue-700">{b.phonics}</div>}
                    </div>
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                      <Volume2 className="h-5 w-5" />
                    </span>
                  </button>
                ))}
              </div>
            )}

            {slides[slideIdx].tip && (
              <div className="mt-4 rounded-2xl bg-emerald-50 p-3.5 text-sm font-extrabold text-emerald-900 ring-1 ring-emerald-200">
                💡 نصيحة المعلّم: {slides[slideIdx].tip}
              </div>
            )}
          </motion.div>
        )}

        {/* STAGE 3: QUICK CHECK */}
        {stage === 'quick_check' && (
          <div className="rounded-[2rem] bg-white p-6 shadow-card ring-2 ring-amber-200">
            <span className="mb-3 inline-block rounded-full bg-amber-100 px-3.5 py-1 text-xs font-black text-amber-800">
              ⚡ تحقق سريع من الفهم
            </span>
            <InteractiveQuestion
              question={quickCheck}
              onTeacherState={setTeacherState}
              onMistake={(concept) =>
                onLogMistake({ subjectId: building.id, lessonId: lesson.id, concept })
              }
              onSolved={({ firstTry }) => {
                setTotalAnswered((n) => n + 1);
                if (firstTry) setFirstTryCount((n) => n + 1);
                setStageIdx(3);
              }}
            />
          </div>
        )}

        {/* STAGE 4: INTERACTIVE PRACTICE */}
        {stage === 'practice' && (
          <div className="rounded-[2rem] bg-white p-6 shadow-card ring-2 ring-purple-200">
            <span className="mb-3 inline-block rounded-full bg-purple-100 px-3.5 py-1 text-xs font-black text-purple-800">
              🧩 تطبيق تفاعلي ممتع
            </span>
            <InteractiveQuestion
              question={practiceQuestion}
              onTeacherState={setTeacherState}
              onMistake={(concept) =>
                onLogMistake({ subjectId: building.id, lessonId: lesson.id, concept })
              }
              onSolved={({ firstTry }) => {
                setTotalAnswered((n) => n + 1);
                if (firstTry) setFirstTryCount((n) => n + 1);
                setStageIdx(4);
                setQuizIdx(0);
              }}
            />
          </div>
        )}

        {/* STAGE 5: SHORT QUIZ (3–5 QUESTIONS) */}
        {stage === 'quiz' && quizQuestions[quizIdx] && (
          <div className="rounded-[2rem] bg-white p-6 shadow-card ring-2 ring-teal-200">
            <div className="mb-3 flex items-center justify-between">
              <span className="rounded-full bg-teal-100 px-3.5 py-1 text-xs font-black text-teal-800">
                🏆 اختبار قصير — سؤال {quizIdx + 1} من {quizQuestions.length}
              </span>
              <span className="text-xs font-bold text-slate-400">بلا وقت محدد • خذ راحتك</span>
            </div>
            <InteractiveQuestion
              question={quizQuestions[quizIdx]}
              onTeacherState={setTeacherState}
              onMistake={(concept) =>
                onLogMistake({ subjectId: building.id, lessonId: lesson.id, concept })
              }
              onSolved={({ firstTry }) => {
                const nextTotal = totalAnswered + 1;
                const nextFirst = firstTryCount + (firstTry ? 1 : 0);
                setTotalAnswered(nextTotal);
                setFirstTryCount(nextFirst);
                if (quizIdx < quizQuestions.length - 1) {
                  setQuizIdx(quizIdx + 1);
                } else {
                  finishLessonAndReward(nextFirst, nextTotal);
                }
              }}
            />
          </div>
        )}

        {/* STAGE 6: REWARDS SCREEN WITH CONFETTI BURST */}
        {stage === 'rewards' && (
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="relative overflow-hidden rounded-[2.2rem] bg-white p-6 text-center shadow-2xl ring-4 ring-amber-300"
          >
            {/* Lightweight CSS Confetti Burst */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-64 overflow-hidden">
              {['🎉', '⭐', '✨', '🌟', '🏅', '🎊', '⭐', '✨', '🎉', '🌟'].map((em, i) => (
                <span
                  key={i}
                  className="animate-confetti-fall absolute top-0 text-2xl"
                  style={{
                    left: `${8 + i * 9}%`,
                    animationDelay: `${(i % 4) * 0.18}s`,
                  }}
                >
                  {em}
                </span>
              ))}
            </div>

            <div className="relative z-10">
              <h2 className="font-display text-3xl font-black text-teal-900">
                أحسنت يا {profile?.name || 'بطل'}! 🎉
              </h2>
              <p className="mt-1 text-sm font-bold text-slate-600">
                أكملت درس «{lesson.title}» بنجاح!
              </p>

              {/* Stars Row */}
              <div className="my-5 flex items-center justify-center gap-3">
                {[1, 2, 3].map((s) => (
                  <motion.div
                    key={s}
                    initial={{ scale: 0, rotate: -30 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ delay: s * 0.16, type: 'spring' }}
                  >
                    <Star
                      className={`h-14 w-14 ${
                        s <= (rewardResult?.stars || 3)
                          ? 'fill-amber-400 text-amber-500 drop-shadow-md'
                          : 'text-slate-200'
                      }`}
                    />
                  </motion.div>
                ))}
              </div>

              <div className="inline-flex items-center gap-3 rounded-2xl bg-amber-100 px-5 py-2.5 text-base font-black text-amber-950">
                <Sparkles className="h-5 w-5 text-amber-600" />
                <span>+{rewardResult?.xpEarned || 55} نقطة خبرة (XP)</span>
              </div>

              {/* Newly Unlocked Stickers */}
              {rewardResult?.newlyUnlocked?.length > 0 && (
                <div className="mt-5 rounded-3xl bg-purple-50 p-4 ring-2 ring-purple-200">
                  <div className="mb-2 flex items-center justify-center gap-1.5 text-sm font-black text-purple-900">
                    <Award className="h-5 w-5 text-purple-600" />
                    <span>فتحت ملصقاً جديداً في الألبوم!</span>
                  </div>
                  <div className="flex flex-wrap justify-center gap-3">
                    {rewardResult.newlyUnlocked.map((st) => (
                      <div
                        key={st.id}
                        className="flex items-center gap-2 rounded-2xl bg-white px-4 py-2 shadow-sm ring-1 ring-purple-200"
                      >
                        <span className="text-2xl">{st.emoji}</span>
                        <span className="text-sm font-black text-slate-800">{st.title}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-6 flex flex-wrap gap-3">
                {nextLessonObj && (
                  <button
                    type="button"
                    onClick={() => {
                      voiceGuide.stop();
                      voiceGuide.playSfx('success');
                      onOpenNextLesson(nextLessonObj);
                    }}
                    className="glossy-btn-3d touch-target flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-emerald-500 to-teal-600 px-6 py-4 text-lg font-black text-white"
                  >
                    <span>الدرس التالي المفتوح ⬅</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    voiceGuide.stop();
                    onBack();
                  }}
                  className="touch-target flex-1 rounded-2xl bg-amber-100 px-6 py-4 text-base font-black text-amber-950"
                >
                  العودة لخريطة الدروس
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </main>

      {/* Persistent Slow-Learner Friendly Bottom Control Bar (min 56x56px buttons) */}
      {stage !== 'rewards' && (
        <footer className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-amber-200 bg-white/95 px-3 py-3 shadow-2xl backdrop-blur-md">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-2.5">
            {/* Replay Audio */}
            <button
              type="button"
              data-testid="replay-audio-btn"
              onClick={() => {
                voiceGuide.unlockAudio();
                playCurrentStageAudio(true);
              }}
              className="touch-target flex items-center justify-center gap-1.5 rounded-2xl bg-sky-100 px-4 py-3 text-sm font-black text-sky-900 active:scale-95 transition"
            >
              <RotateCcw className="h-5 w-5" />
              <span>إعادة الصوت 🔁</span>
            </button>

            {/* Slow-Mode Toggle (0.8x / 1.0x) */}
            <button
              type="button"
              onClick={() => {
                voiceGuide.playSfx('tap');
                const r = voiceGuide.toggleSlowMode();
                setSlowMode(r === 0.8);
              }}
              className={`touch-target flex items-center justify-center gap-1.5 rounded-2xl px-4 py-3 text-sm font-black active:scale-95 transition ${
                slowMode
                  ? 'bg-amber-400 text-amber-950 ring-2 ring-amber-500'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              <span>🐢</span>
              <span>{slowMode ? 'بطيء 0.8x' : 'عادي 1.0x'}</span>
            </button>

            {/* Next Button */}
            <button
              type="button"
              onClick={handleNextButton}
              className="glossy-btn-3d touch-target flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-teal-500 to-emerald-600 px-5 py-3 text-base font-black text-white"
            >
              <span>التالي</span>
              <ArrowLeft className="h-5 w-5" />
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
