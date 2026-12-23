import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, CheckCircle2, HelpCircle, Link2, Sparkles, XCircle } from 'lucide-react';
import { voiceGuide } from '../../services/voiceGuide';
import { offlineStore } from '../../db/offlineStore';
import { buildTieredQuiz } from './lessonDataBuilder';
import { ART_ASSETS } from '../../data/gradesRegistry';

const TIERS = [
  { id: 'easy', label: 'سهل', badge: '🟢', desc: 'اختيار من متعدد' },
  { id: 'medium', label: 'متوسط', badge: '🟡', desc: 'ربط بسهم وصح/خطأ' },
  { id: 'hard', label: 'صعب', badge: '🔴', desc: 'أكمل الفراغ وتحدّي الدرس' },
];

function normalizeArabic(s) {
  return String(s || '')
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip tashkeel
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Interactive Tap-to-Match (ربط بسهم) subcomponent
 */
function MatchQuestion({ question, onSolved, onWrong }) {
  const pairs = question.pairs || [];
  const shuffledLeft = useMemo(() => {
    const arr = pairs.map((p, i) => ({ idx: i, text: p.left }));
    // Deterministic shuffle so pairs aren't identically aligned
    return arr.sort((a, b) => ((a.idx * 7 + 3) % pairs.length) - ((b.idx * 7 + 3) % pairs.length));
  }, [pairs]);

  const [selectedRight, setSelectedRight] = useState(null);
  const [matchedIds, setMatchedIds] = useState([]);
  const [wrongFlash, setWrongFlash] = useState(null);

  const handleTapLeft = (leftItem) => {
    if (selectedRight === null || matchedIds.includes(leftItem.idx)) return;
    if (leftItem.idx === selectedRight) {
      voiceGuide.playSfx('success');
      const next = [...matchedIds, leftItem.idx];
      setMatchedIds(next);
      setSelectedRight(null);
      if (next.length === pairs.length) {
        onSolved();
      }
    } else {
      voiceGuide.playSfx('gentle_hint');
      setWrongFlash(leftItem.idx);
      onWrong();
      setTimeout(() => setWrongFlash(null), 550);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1.5 text-xs font-extrabold text-blue-700 dark:text-blue-300">
        <Link2 className="h-4 w-4" />
        <span>اضغط على البطاقة من العمود الأيمن ثم اضغط على ما يناسبها من العمود الأيسر:</span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {/* Right Column (Prompts) */}
        <div className="space-y-2.5">
          {pairs.map((p, idx) => {
            const done = matchedIds.includes(idx);
            const active = selectedRight === idx;
            return (
              <button
                key={`r-${idx}`}
                type="button"
                disabled={done}
                onClick={() => {
                  voiceGuide.playSfx('tap');
                  setSelectedRight(idx);
                }}
                className={`touch-target w-full rounded-2xl border-2 px-3 py-3 text-right text-sm font-black transition ${
                  done
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-800 opacity-80 dark:bg-emerald-950/50 dark:text-emerald-200'
                    : active
                    ? 'border-blue-600 bg-blue-100 text-blue-950 ring-2 ring-blue-300 dark:bg-blue-900/60 dark:text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                }`}
              >
                {done ? '✓ ' : ''}
                {p.right}
              </button>
            );
          })}
        </div>

        {/* Left Column (Targets) */}
        <div className="space-y-2.5">
          {shuffledLeft.map((item) => {
            const done = matchedIds.includes(item.idx);
            const isFlashing = wrongFlash === item.idx;
            return (
              <button
                key={`l-${item.idx}`}
                type="button"
                disabled={done}
                onClick={() => handleTapLeft(item)}
                className={`touch-target w-full rounded-2xl border-2 px-3 py-3 text-right text-sm font-bold transition ${
                  done
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-800 opacity-80 dark:bg-emerald-950/50 dark:text-emerald-200'
                    : isFlashing
                    ? 'border-red-500 bg-red-50 text-red-900 animate-soft-shake dark:bg-red-950/60 dark:text-red-200'
                    : 'border-slate-200 bg-white text-slate-800 hover:border-amber-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                }`}
              >
                {item.text}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Stage 3 — التمارين المتدرجة (3 Difficulty Levels: سهل / متوسط / صعب)
 * Automatically logs any mistake into IndexedDB Smart Review Queue (+1d, +3d).
 */
export default function Stage3TieredQuiz({
  lesson,
  building,
  book,
  profile,
  onLogMistake,
  onCompleteStage,
}) {
  const tiers = useMemo(() => buildTieredQuiz(lesson), [lesson]);

  const [activeTier, setActiveTier] = useState('easy');
  const [tierProgress, setTierProgress] = useState({ easy: 0, medium: 0, hard: 0 });
  const [tierCompleted, setTierCompleted] = useState({ easy: false, medium: false, hard: false });

  const [selectedAns, setSelectedAns] = useState(null);
  const [fillInput, setFillInput] = useState('');
  const [isSolved, setIsSolved] = useState(false);
  const [wrongAttemptsOnCurrent, setWrongAttemptsOnCurrent] = useState(0);
  const [feedback, setFeedback] = useState('');

  // Stats across all questions
  const [totalAnswered, setTotalAnswered] = useState(0);
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);

  const currentQuestions = tiers[activeTier] || [];
  const qIdx = Math.min(tierProgress[activeTier] || 0, Math.max(0, currentQuestions.length - 1));
  const currentQ = currentQuestions[qIdx];

  const resetQuestionUI = () => {
    setSelectedAns(null);
    setFillInput('');
    setIsSolved(false);
    setWrongAttemptsOnCurrent(0);
    setFeedback('');
  };

  const recordMistakeEverywhere = async (qObj) => {
    if (onLogMistake) {
      onLogMistake({
        subjectId: building?.id || book?.id || 'arabic',
        lessonId: lesson?.id || 'unknown',
        concept: qObj?.question || lesson?.title,
      });
    }
    if (profile?.id) {
      await offlineStore.enqueueMistake({
        profileId: profile.id,
        subjectId: building?.id || book?.id || 'arabic',
        subjectTitle: building?.title || book?.title || 'الدرس',
        bookId: book?.id || building?.id || 'arabic',
        lessonId: lesson?.id,
        lessonTitle: lesson?.title,
        questionObj: qObj,
      });
    }
  };

  const handleCorrect = () => {
    voiceGuide.playSfx('success');
    const cleanExp = currentQ?.explanation || 'أحسنت يا بطل! إجابة صحيحة وممتازة! 🌟';
    setFeedback(cleanExp);
    voiceGuide.speakText(cleanExp, { lang: 'ar-SA' });
    setIsSolved(true);
    setTotalAnswered((t) => t + 1);
    if (wrongAttemptsOnCurrent === 0) {
      setFirstTryCorrect((c) => c + 1);
    }
  };

  const handleWrong = () => {
    voiceGuide.playSfx('gentle_hint');
    const nextWrong = wrongAttemptsOnCurrent + 1;
    setWrongAttemptsOnCurrent(nextWrong);
    if (nextWrong === 1) {
      setFeedback('لا بأس يا بطل! فكّر قليلاً وحاول مرة أخرى، أضفنا السؤال لحقيبة المراجعة الذكية لتتقنه 💡');
      voiceGuide.speakText('لا بأس يا بطل! فكّر قليلاً وحاول مرة أخرى!', { lang: 'ar-SA' });
      recordMistakeEverywhere(currentQ);
    } else {
      setFeedback(
        `تلميح مساعد: ${currentQ?.explanation || 'راجع القاعدة الأساسية وجرّب الإجابة الأدق.'}`
      );
    }
  };

  const handleSelectMcq = (idx) => {
    if (isSolved) return;
    setSelectedAns(idx);
    if (idx === currentQ.answer) {
      handleCorrect();
    } else {
      handleWrong();
    }
  };

  const handleSelectTf = (boolVal) => {
    if (isSolved) return;
    setSelectedAns(boolVal);
    if (Boolean(currentQ.answer) === boolVal) {
      handleCorrect();
    } else {
      handleWrong();
    }
  };

  const handleCheckFill = (candidate) => {
    if (isSolved) return;
    const val = (candidate ?? fillInput).trim();
    if (!val) return;
    setFillInput(val);
    if (normalizeArabic(val) === normalizeArabic(currentQ.answer)) {
      handleCorrect();
    } else {
      handleWrong();
    }
  };

  const handleAdvance = () => {
    voiceGuide.playSfx('step');
    const nextIdx = qIdx + 1;
    if (nextIdx < currentQuestions.length) {
      setTierProgress((p) => ({ ...p, [activeTier]: nextIdx }));
      resetQuestionUI();
      return;
    }

    // Current tier completed!
    const nextCompleted = { ...tierCompleted, [activeTier]: true };
    setTierCompleted(nextCompleted);

    if (activeTier === 'easy') {
      setActiveTier('medium');
      resetQuestionUI();
    } else if (activeTier === 'medium') {
      setActiveTier('hard');
      resetQuestionUI();
    } else {
      // All 3 tiers finished → go to Stage 4!
      const total = Math.max(1, totalAnswered);
      const scorePct = Math.round((firstTryCorrect / total) * 100);
      const stars = scorePct >= 95 ? 3 : scorePct >= 65 ? 2 : 1;
      onCompleteStage({ scorePct, stars, totalAnswered, firstTryCorrect });
    }
  };

  const allDone = tierCompleted.easy && tierCompleted.medium && tierCompleted.hard;

  return (
    <div className="space-y-4">
      {/* 3 Difficulty Level Tabs (سهل / متوسط / صعب) */}
      <div className="grid grid-cols-3 gap-2">
        {TIERS.map((tier) => {
          const isCurrent = activeTier === tier.id;
          const isDone = tierCompleted[tier.id];
          return (
            <button
              key={tier.id}
              type="button"
              data-testid={`tier-tab-${tier.id}`}
              onClick={() => {
                voiceGuide.playSfx('tap');
                setActiveTier(tier.id);
                resetQuestionUI();
              }}
              className={`flex min-h-[56px] flex-col items-center justify-center rounded-2xl border-2 px-2 py-2 text-center transition active:scale-95 ${
                isCurrent
                  ? 'border-blue-600 bg-blue-600 text-white shadow-md'
                  : isDone
                  ? 'border-emerald-400 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
                  : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <span className="text-sm font-black">
                {isDone ? '✅' : tier.badge} {tier.label}
              </span>
              <span
                className={`text-[10px] font-bold ${
                  isCurrent ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {tier.desc}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Question Card */}
      {currentQ && (
        <motion.div
          key={`${activeTier}-${currentQ.id}`}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="blind-card rounded-3xl bg-white p-5 shadow-card ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-3 py-1 text-xs font-black text-blue-800 dark:bg-blue-900/60 dark:text-blue-200">
              <HelpCircle className="h-3.5 w-3.5" />
              <span>
                المستوى: {TIERS.find((t) => t.id === activeTier)?.label} • سؤال {qIdx + 1} /{' '}
                {currentQuestions.length}
              </span>
            </span>
            <img
              src={
                isSolved
                  ? ART_ASSETS.teacherCheering
                  : wrongAttemptsOnCurrent > 0
                  ? ART_ASSETS.teacherEncouraging
                  : ART_ASSETS.teacherExplaining
              }
              alt="المعلم"
              className="h-12 w-12 object-contain"
            />
          </div>

          <h3 className="mb-4 font-display text-lg font-black leading-relaxed text-slate-900 dark:text-white">
            {currentQ.question}
          </h3>

          {/* Type 1: Multiple Choice (سهل) */}
          {currentQ.type === 'mcq' && (
            <div className="space-y-2.5">
              {(currentQ.options || []).map((opt, idx) => {
                const isRight = isSolved && idx === currentQ.answer;
                const isWrong = !isSolved && selectedAns === idx && idx !== currentQ.answer;
                return (
                  <button
                    key={idx}
                    type="button"
                    data-testid={`quiz-mcq-opt-${idx}`}
                    disabled={isSolved}
                    onClick={() => handleSelectMcq(idx)}
                    className={`touch-target flex w-full items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3.5 text-right text-sm font-black transition active:scale-98 ${
                      isRight
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                        : isWrong
                        ? 'border-red-400 bg-red-50 text-red-900 animate-soft-shake dark:bg-red-950/50 dark:text-red-200'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-blue-400 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                    }`}
                  >
                    <span>{opt}</span>
                    {isRight && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />}
                    {isWrong && <XCircle className="h-5 w-5 shrink-0 text-red-500" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* Type 2: True / False (متوسط) */}
          {currentQ.type === 'tf' && (
            <div className="grid grid-cols-2 gap-3">
              {[
                { val: true, label: 'صحيح ✓', color: 'emerald' },
                { val: false, label: 'خطأ ✗', color: 'rose' },
              ].map((opt) => {
                const isRight = isSolved && Boolean(currentQ.answer) === opt.val;
                const isWrong = !isSolved && selectedAns === opt.val && Boolean(currentQ.answer) !== opt.val;
                return (
                  <button
                    key={String(opt.val)}
                    type="button"
                    data-testid={`quiz-tf-${opt.val}`}
                    disabled={isSolved}
                    onClick={() => handleSelectTf(opt.val)}
                    className={`touch-target rounded-2xl border-2 py-5 text-lg font-black transition active:scale-95 ${
                      isRight
                        ? 'border-emerald-500 bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
                        : isWrong
                        ? 'border-red-400 bg-red-50 text-red-900 animate-soft-shake dark:bg-red-950 dark:text-red-200'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Type 3: Tap-to-Match (ربط بسهم — متوسط) */}
          {currentQ.type === 'match' && (
            <MatchQuestion
              question={currentQ}
              onSolved={handleCorrect}
              onWrong={handleWrong}
            />
          )}

          {/* Type 4: Fill-in-the-blank / Mini Exam (صعب) */}
          {currentQ.type === 'fill' && (
            <div className="space-y-3">
              {Array.isArray(currentQ.wordBank) && currentQ.wordBank.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-extrabold text-slate-500 dark:text-slate-400">
                    اختر الكلمة المناسبة أو اكتبها مباشرة:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {currentQ.wordBank.map((w, i) => (
                      <button
                        key={i}
                        type="button"
                        disabled={isSolved}
                        onClick={() => handleCheckFill(w)}
                        className="min-h-[48px] rounded-xl border-2 border-blue-200 bg-blue-50 px-4 py-2 text-sm font-black text-blue-900 transition hover:bg-blue-100 active:scale-95 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-200"
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  data-testid="quiz-fill-input"
                  disabled={isSolved}
                  value={fillInput}
                  onChange={(e) => setFillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCheckFill();
                  }}
                  placeholder="اكتب إجابتك هنا..."
                  className="min-h-[52px] flex-1 rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-base font-bold text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  data-testid="quiz-fill-submit"
                  disabled={isSolved || !fillInput.trim()}
                  onClick={() => handleCheckFill()}
                  className="touch-target rounded-2xl bg-blue-600 px-5 text-sm font-black text-white disabled:opacity-40"
                >
                  تحقق ✓
                </button>
              </div>
            </div>
          )}

          {/* Feedback Banner */}
          {feedback && (
            <div
              className={`mt-4 rounded-2xl p-3.5 text-sm font-extrabold ${
                isSolved
                  ? 'bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:ring-emerald-800'
                  : 'bg-amber-50 text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:ring-amber-800'
              }`}
            >
              {isSolved ? '🎉 ' : '💡 '}
              {feedback}
            </div>
          )}

          {/* Next Question / Next Tier Button */}
          {isSolved && (
            <button
              type="button"
              data-testid="quiz-next-btn"
              onClick={handleAdvance}
              className="glossy-btn-3d touch-target mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-emerald-500 to-teal-600 py-4 text-base font-black text-white"
            >
              <span>
                {qIdx + 1 < currentQuestions.length
                  ? 'السؤال التالي'
                  : activeTier === 'easy'
                  ? 'أحسنت! انتقل للمستوى المتوسط 🟡'
                  : activeTier === 'medium'
                  ? 'رائع! انتقل لمستوى التحدي الصعب 🔴'
                  : 'إنهاء التمارين واستلام النجوم وبطاقة الاستحسان 🏆'}
              </span>
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}
        </motion.div>
      )}

      {/* Allow jumping to Stage 4 if all tiers already solved */}
      {allDone && !isSolved && (
        <button
          type="button"
          onClick={() => {
            const total = Math.max(1, totalAnswered);
            const scorePct = Math.round((firstTryCorrect / total) * 100);
            const stars = scorePct >= 95 ? 3 : scorePct >= 65 ? 2 : 1;
            onCompleteStage({ scorePct, stars, totalAnswered, firstTryCorrect });
          }}
          className="glossy-btn-3d touch-target flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-amber-500 to-orange-500 py-4 text-base font-black text-white"
        >
          <Sparkles className="h-5 w-5" />
          <span>عرض الخلاصة وبطاقة الاستحسان 🏆</span>
        </button>
      )}
    </div>
  );
}
