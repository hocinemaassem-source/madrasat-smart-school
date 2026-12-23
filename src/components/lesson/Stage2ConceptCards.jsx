import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, ArrowRight, CheckCircle2, Sparkles, Square, Volume2, XCircle } from 'lucide-react';
import { voiceGuide } from '../../services/voiceGuide';
import { buildConceptCardsAndCheck } from './lessonDataBuilder';

/**
 * Stage 2 — الشرح المبسط (Swipeable Concept Cards + Mandatory Quick Comprehension Check)
 */
export default function Stage2ConceptCards({ lesson, building, onCompleteStage }) {
  const { cards, quickCheck } = useMemo(
    () => buildConceptCardsAndCheck(lesson, building),
    [lesson, building]
  );

  const [cardIdx, setCardIdx] = useState(0);
  const [showCheck, setShowCheck] = useState(false);
  const [selectedOpt, setSelectedOpt] = useState(null);
  const [checkPassed, setCheckPassed] = useState(false);
  const [wrongMsg, setWrongMsg] = useState('');
  const [isReading, setIsReading] = useState(false);

  useEffect(() => {
    const unsub = voiceGuide.subscribe((st) => {
      setIsReading(Boolean(st.isPlaying));
    });
    return () => {
      unsub();
      voiceGuide.stop();
    };
  }, []);

  const currentCard = cards[cardIdx];

  const handleToggleReadCard = async (e) => {
    e?.stopPropagation?.();
    voiceGuide.unlockAudio();
    if (isReading) {
      voiceGuide.stop();
      setIsReading(false);
      return;
    }
    voiceGuide.playSfx('tap');
    const textToRead =
      currentCard?.audioText ||
      [currentCard?.title, currentCard?.body].filter(Boolean).join('. ') ||
      lesson?.title;

    await voiceGuide.speakText(textToRead, {
      lang: lesson?.audioLang || 'ar-SA',
      userInitiated: true,
      fallbackAudioFile: lesson?.audioFile || null,
    });
  };

  const handleNextCard = () => {
    voiceGuide.stop();
    voiceGuide.playSfx('tap');
    if (cardIdx < cards.length - 1) {
      setCardIdx((i) => i + 1);
    } else {
      setShowCheck(true);
    }
  };

  const handlePrevCard = () => {
    voiceGuide.stop();
    voiceGuide.playSfx('tap');
    if (showCheck) {
      setShowCheck(false);
    } else if (cardIdx > 0) {
      setCardIdx((i) => i - 1);
    }
  };

  const handleAnswerCheck = (optIdx) => {
    setSelectedOpt(optIdx);
    if (optIdx === quickCheck.answer) {
      voiceGuide.playSfx('success');
      voiceGuide.speakText(quickCheck.explanation || 'ممتاز! إجابة صحيحة!', {
        lang: 'ar-SA',
        userInitiated: true,
      });
      setCheckPassed(true);
      setWrongMsg('');
    } else {
      voiceGuide.playSfx('gentle_hint');
      setWrongMsg('حاول مرة أخرى يا بطل! تذكّر ما قرأناه في البطاقات 💡');
      voiceGuide.speakText('حاول مرة أخرى يا بطل! فكّر قليلاً وستجيب بشكل صحيح!', {
        lang: 'ar-SA',
        userInitiated: true,
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Progress Dots */}
      <div className="flex items-center justify-between rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
        <span className="text-xs font-black text-blue-700 dark:text-blue-300">
          {showCheck
            ? '✅ سؤال الفهم السريع (لفتح التمارين)'
            : `البطاقة ${cardIdx + 1} من ${cards.length}`}
        </span>
        <div className="flex items-center gap-1.5">
          {cards.map((c, idx) => (
            <button
              key={c.id}
              type="button"
              aria-label={`البطاقة ${idx + 1}`}
              onClick={() => {
                voiceGuide.stop();
                setShowCheck(false);
                setCardIdx(idx);
              }}
              className={`h-2.5 rounded-full transition-all ${
                !showCheck && idx === cardIdx
                  ? 'w-7 bg-blue-600'
                  : idx < cardIdx || showCheck
                  ? 'w-2.5 bg-emerald-500'
                  : 'w-2.5 bg-slate-300 dark:bg-slate-600'
              }`}
            />
          ))}
          <span
            className={`h-2.5 rounded-full transition-all ${
              showCheck ? 'w-7 bg-amber-500' : 'w-2.5 bg-slate-300 dark:bg-slate-600'
            }`}
          />
        </div>
      </div>

      {/* Swipeable Concept Cards */}
      {!showCheck && currentCard && (
        <AnimatePresence mode="wait">
          <motion.div
            key={currentCard.id}
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.18}
            onDragEnd={(_, info) => {
              if (info.offset.x > 65) handleNextCard();
              else if (info.offset.x < -65) handlePrevCard();
            }}
            className="blind-card overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
          >
            {/* Card Accent Header */}
            <div className={`bg-gradient-to-l ${currentCard.accent} p-5 text-white`}>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-black backdrop-blur-sm">
                  {currentCard.badge}
                </span>
                <button
                  type="button"
                  data-testid="stage2-read-aloud-btn"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={handleToggleReadCard}
                  aria-label={isReading ? 'إيقاف القراءة' : 'استمع لقراءة هذه البطاقة'}
                  className={`flex min-h-[46px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-black transition active:scale-95 ${
                    isReading
                      ? 'bg-amber-400 text-slate-950 shadow-md ring-2 ring-white/70'
                      : 'bg-white/25 text-white hover:bg-white/35'
                  }`}
                >
                  {isReading ? <Square className="h-4 w-4 fill-current" /> : <Volume2 className="h-4 w-4" />}
                  <span>{isReading ? 'إيقاف' : 'اقرأ لي'}</span>
                </button>
              </div>
              <h3 className="mt-3 font-display text-xl font-black leading-snug">
                {currentCard.title}
              </h3>
            </div>

            {/* Card Body */}
            <div className="p-5">
              {currentCard.body && (
                <p className="text-base font-bold leading-loose text-slate-800 dark:text-slate-100 sm:text-lg">
                  {currentCard.body}
                </p>
              )}

              {currentCard.exampleAnswer && (
                <div className="mt-4 rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-200 dark:bg-emerald-950/50 dark:ring-emerald-800">
                  <div className="mb-1 text-xs font-black text-emerald-800 dark:text-emerald-300">
                    ✨ الإجابة النموذجية:
                  </div>
                  <p className="whitespace-pre-line text-sm font-bold leading-relaxed text-emerald-950 dark:text-emerald-100">
                    {currentCard.exampleAnswer}
                  </p>
                </div>
              )}

              {Array.isArray(currentCard.vocabulary) && (
                <div className="mt-2 grid gap-2.5">
                  {currentCard.vocabulary.map((v, i) => (
                    <button
                      key={i}
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        voiceGuide.unlockAudio();
                        if (v.audioFile) {
                          voiceGuide.playAudio(v.audioFile, {
                            fallbackText: `${v.word}. ${v.meaning}`,
                            lang: lesson?.audioLang || 'ar-SA',
                            userInitiated: true,
                          });
                        } else {
                          voiceGuide.speakText(`${v.word}: ${v.meaning}`, {
                            lang: lesson?.audioLang || 'ar-SA',
                            userInitiated: true,
                            fallbackAudioFile: lesson?.audioFile || null,
                          });
                        }
                      }}
                      className="touch-target flex items-center justify-between gap-3 rounded-2xl bg-violet-50 p-3.5 text-right ring-1 ring-violet-200 transition hover:bg-violet-100 active:scale-98 dark:bg-violet-950/40 dark:ring-violet-800"
                    >
                      <div>
                        <div className="text-base font-black text-violet-900 dark:text-violet-200">
                          {v.word}
                        </div>
                        <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                          {v.meaning}
                        </div>
                      </div>
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
                        <Volume2 className="h-5 w-5" />
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <p className="mt-4 text-center text-[11px] font-bold text-slate-400">
                اسحب البطاقة يميناً أو يساراً أو استخدم الأزرار بالأسفل
              </p>
            </div>
          </motion.div>
        </AnimatePresence>
      )}

      {/* Mandatory Quick Comprehension Check before unlocking Stage 3 */}
      {showCheck && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          data-testid="stage2-quick-check"
          className="blind-card rounded-3xl bg-white p-5 shadow-card ring-2 ring-amber-300 dark:bg-slate-800 dark:ring-amber-500/70"
        >
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3.5 py-1 text-xs font-black text-amber-900 dark:bg-amber-900/50 dark:text-amber-200">
            <Sparkles className="h-4 w-4" />
            <span>تحقق سريع من الفهم لفتح التمارين</span>
          </div>

          <h3 className="font-display text-lg font-black leading-relaxed text-slate-900 dark:text-white">
            {quickCheck.question}
          </h3>

          <div className="mt-4 space-y-2.5">
            {quickCheck.options.map((opt, idx) => {
              const isSelected = selectedOpt === idx;
              const isCorrectChoice = checkPassed && idx === quickCheck.answer;
              const isWrongChoice = !checkPassed && isSelected && idx !== quickCheck.answer;
              return (
                <button
                  key={idx}
                  type="button"
                  data-testid={`quick-check-opt-${idx}`}
                  disabled={checkPassed}
                  onClick={() => handleAnswerCheck(idx)}
                  className={`touch-target flex w-full items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3.5 text-right text-sm font-black transition active:scale-98 ${
                    isCorrectChoice
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                      : isWrongChoice
                      ? 'border-red-400 bg-red-50 text-red-900 animate-soft-shake dark:bg-red-950/50 dark:text-red-200'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-blue-400 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                  }`}
                >
                  <span>{opt}</span>
                  {isCorrectChoice && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />}
                  {isWrongChoice && <XCircle className="h-5 w-5 shrink-0 text-red-500" />}
                </button>
              );
            })}
          </div>

          {wrongMsg && (
            <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-extrabold text-red-700 dark:bg-red-950/50 dark:text-red-300">
              {wrongMsg}
            </p>
          )}

          {checkPassed && (
            <div className="mt-4 space-y-3">
              <div className="rounded-2xl bg-emerald-50 p-3.5 text-sm font-extrabold text-emerald-900 ring-1 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:ring-emerald-800">
                🎉 {quickCheck.explanation}
              </div>
              <button
                type="button"
                data-testid="stage2-unlock-stage3-btn"
                onClick={() => {
                  voiceGuide.playSfx('step');
                  onCompleteStage();
                }}
                className="glossy-btn-3d touch-target flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-emerald-500 to-teal-600 py-4 text-base font-black text-white"
              >
                <span>ممتاز! افتح المرحلة 3: التمارين المتدرجة 🎮</span>
                <ArrowLeft className="h-5 w-5" />
              </button>
            </div>
          )}
        </motion.div>
      )}

      {/* Navigation Buttons */}
      {!checkPassed && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={!showCheck && cardIdx === 0}
            onClick={handlePrevCard}
            className="touch-target flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-white py-3.5 text-sm font-black text-slate-700 shadow-sm ring-1 ring-slate-200 disabled:opacity-40 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
          >
            <ArrowRight className="h-4 w-4" />
            <span>البطاقة السابقة</span>
          </button>

          {!showCheck && (
            <button
              type="button"
              data-testid="stage2-next-card-btn"
              onClick={handleNextCard}
              className="glossy-btn-3d touch-target flex flex-[1.4] items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-l from-blue-600 to-indigo-600 py-3.5 text-sm font-black text-white"
            >
              <span>
                {cardIdx < cards.length - 1 ? 'البطاقة التالية' : 'اختبار الفهم السريع ✨'}
              </span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
