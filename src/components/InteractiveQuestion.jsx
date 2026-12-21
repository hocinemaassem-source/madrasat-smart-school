import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Mic, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import { voiceGuide } from '../services/voiceGuide';

/**
 * Supports all 6 interactive question types with No-Punishment Smart Correction:
 * 1. mcq / tf (Multiple Choice & True/False large visual cards)
 * 2. tap_place (Drag & Drop / Tap-to-Place tiles into blank slots)
 * 3. match (Matching Pairs linker)
 * 4. order (Ordering / Sorting tiles)
 * 5. fill_blank (Fill-in-the-blank with word chips or Arabic input)
 * 6. voice_reading (Voice Reading Practice with mic or self-practice mode)
 *
 * Smart Correction:
 * - 1st wrong answer: gentle chime + soft shake + teacher encouraging hint + log mistake
 * - 2nd wrong answer: simpler example + highlight the exact clue so the child succeeds!
 */
export default function InteractiveQuestion({
  question,
  onSolved,
  onMistake,
  onTeacherState,
}) {
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Type-specific state
  const [selectedIdx, setSelectedIdx] = useState(null);
  const [placedValue, setPlacedValue] = useState('');
  const [typedValue, setTypedValue] = useState('');
  const [matchRightSel, setMatchRightSel] = useState(null);
  const [matchedPairs, setMatchedPairs] = useState({});
  const [orderPicked, setOrderPicked] = useState([]);
  const [readingDoneWords, setReadingDoneWords] = useState(new Set());
  const [listening, setListening] = useState(false);

  // Shuffled items for match & order
  const shuffledLefts = useMemo(() => {
    if (question.type !== 'match' || !question.pairs) return [];
    const arr = question.pairs.map((p, idx) => ({ text: p.left, origIdx: idx }));
    return arr.sort((a, b) => (a.text.length % 3) - (b.text.length % 3) || a.text.localeCompare(b.text));
  }, [question]);

  const shuffledOrderItems = useMemo(() => {
    if (question.type !== 'order' || !question.items) return [];
    const arr = [...question.items];
    // Deterministic shuffle different from answer
    if (arr.length >= 2) {
      return [...arr.slice(1), arr[0]];
    }
    return arr;
  }, [question]);

  const readingWords = useMemo(() => {
    if (question.type !== 'voice_reading') return [];
    return String(question.text || '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 14);
  }, [question]);

  // Reset state whenever question changes
  useEffect(() => {
    setAttempts(0);
    setSolved(false);
    setShaking(false);
    setFeedback(null);
    setSelectedIdx(null);
    setPlacedValue('');
    setTypedValue('');
    setMatchRightSel(null);
    setMatchedPairs({});
    setOrderPicked([]);
    setReadingDoneWords(new Set());
    setListening(false);
    if (onTeacherState) {
      onTeacherState({
        mood: 'explaining',
        text: question.question || 'هيا نحل هذا السؤال معاً يا بطل!',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question]);

  const handleCorrect = (msg) => {
    setSolved(true);
    voiceGuide.playSfx('success');
    const praise = msg || question.explanation || 'أحسنت يا بطل! إجابة صحيحة وممتازة! 🌟';
    setFeedback({ type: 'success', text: praise });
    if (onTeacherState) {
      onTeacherState({ mood: 'cheering', text: praise });
    }
    voiceGuide.speakText('أحسنت يا بطل! إجابة رائعة!', { lang: 'ar-SA' });
    setTimeout(() => {
      onSolved({ firstTry: attempts === 0, attempts: attempts + 1 });
    }, 1150);
  };

  const handleWrong = (clueText) => {
    const nextAttempt = attempts + 1;
    setAttempts(nextAttempt);
    setShaking(true);
    setTimeout(() => setShaking(false), 480);
    voiceGuide.playSfx('gentle_hint');

    if (onMistake) {
      onMistake(question.question || question.concept || 'مفهوم من الدرس');
    }

    if (nextAttempt === 1) {
      const hint =
        question.hint ||
        'لا بأس يا بطل! فكّر قليلاً وجرّب مرة أخرى، أنت قريب جداً من الإجابة الصحيحة!';
      setFeedback({ type: 'hint', text: `💡 تلميح المعلّم: ${hint}` });
      if (onTeacherState) {
        onTeacherState({ mood: 'encouraging', text: hint });
      }
      voiceGuide.speakText(hint, { lang: 'ar-SA' });
    } else {
      const exampleClue =
        clueText ||
        question.explanation ||
        'انظر إلى الإجابة المضيئة باللون الذهبي واضغط عليها لتكمل بنجاح!';
      setFeedback({
        type: 'clue',
        text: `✨ مثال مبسّط وإشارة مساعدة: ${exampleClue}`,
      });
      if (onTeacherState) {
        onTeacherState({
          mood: 'encouraging',
          text: `لا تقلق! لقد أضأت لك الدليل باللون الذهبي، اضغط عليه لننجح معاً!`,
        });
      }
      voiceGuide.speakText('لا تقلق! لقد أضأت لك الإجابة الصحيحة باللون الذهبي، اخترها الآن!', {
        lang: 'ar-SA',
      });
    }
  };

  const showGoldenClue = attempts >= 2 && !solved;

  // ---- Renderers for all 6 Question Types ----

  // 1. Multiple Choice & True/False
  if (question.type === 'mcq' || question.type === 'tf') {
    const options =
      question.type === 'tf'
        ? ['صحيح ✓', 'خطأ ✕']
        : question.options || [];
    const correctIdx =
      question.type === 'tf'
        ? question.answer === true
          ? 0
          : 1
        : typeof question.answer === 'number'
        ? question.answer
        : options.findIndex((o) => o === question.answer);

    return (
      <div className={shaking ? 'animate-soft-shake' : ''}>
        <div className="mb-4 flex items-start justify-between gap-2">
          <h3 className="text-lg font-black leading-relaxed text-slate-800 sm:text-xl">
            {question.question}
          </h3>
          <button
            type="button"
            onClick={() => voiceGuide.speakText(question.question, { lang: 'ar-SA' })}
            aria-label="استمع للسؤال"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-700 active:scale-95"
          >
            <Volume2 className="h-6 w-6" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {options.map((opt, idx) => {
            const isCorrectOpt = idx === correctIdx;
            const isPicked = selectedIdx === idx;
            const isClueHighlight = showGoldenClue && isCorrectOpt;

            let style = 'border-slate-200 bg-white text-slate-800 hover:border-teal-400';
            if (solved && isCorrectOpt) {
              style = 'border-emerald-500 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-300';
            } else if (isClueHighlight) {
              style = 'border-amber-400 bg-amber-50 text-amber-950 shadow-glowGold animate-pulse-glow';
            } else if (isPicked && !isCorrectOpt) {
              style = 'border-amber-300 bg-amber-50/70 text-amber-900';
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={solved}
                onClick={() => {
                  setSelectedIdx(idx);
                  if (isCorrectOpt) handleCorrect();
                  else handleWrong(`الإجابة الصحيحة هي: «${options[correctIdx]}»`);
                }}
                className={`touch-target flex items-center gap-3 rounded-3xl border-2 px-5 py-4 text-right text-base font-extrabold shadow-sm transition active:scale-98 ${style}`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-100 text-sm font-black text-teal-800">
                  {idx + 1}
                </span>
                <span className="flex-1 leading-snug">{opt}</span>
                {isClueHighlight && <Sparkles className="h-5 w-5 text-amber-500" />}
                {solved && isCorrectOpt && <CheckCircle2 className="h-6 w-6 text-emerald-600" />}
              </button>
            );
          })}
        </div>

        {feedback && <FeedbackBanner feedback={feedback} />}
      </div>
    );
  }

  // 2. Drag & Drop / Tap-to-Place
  if (question.type === 'tap_place') {
    const parts = String(question.question || '').split('___');
    const options = question.options || [];
    const checkPlaced = (val) => {
      setPlacedValue(val);
      if (val === question.answer) handleCorrect();
      else handleWrong(`الكلمة المناسبة في الفراغ هي: «${question.answer}»`);
    };

    return (
      <div className={shaking ? 'animate-soft-shake' : ''}>
        <p className="mb-2 text-xs font-black text-teal-700">🎯 اضغط على البطاقة أو اسحبها لملء الفراغ:</p>
        <div className="mb-5 rounded-3xl border-2 border-teal-200 bg-teal-50/60 p-5 text-lg font-black leading-loose text-slate-800">
          <span>{parts[0]}</span>
          <span
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = e.dataTransfer.getData('text/plain');
              if (dropped && !solved) checkPlaced(dropped);
            }}
            className={`mx-2 inline-flex min-w-[110px] items-center justify-center rounded-2xl border-2 border-dashed px-4 py-1 align-middle ${
              solved
                ? 'border-emerald-500 bg-emerald-100 text-emerald-900'
                : 'border-amber-400 bg-white text-amber-800'
            }`}
          >
            {placedValue || '.......'}
          </span>
          <span>{parts[1] || ''}</span>
        </div>

        <div className="flex flex-wrap gap-3">
          {options.map((opt, idx) => {
            const isClue = showGoldenClue && opt === question.answer;
            return (
              <button
                key={idx}
                type="button"
                draggable={!solved}
                onDragStart={(e) => e.dataTransfer.setData('text/plain', opt)}
                disabled={solved}
                onClick={() => checkPlaced(opt)}
                className={`glossy-btn-3d touch-target rounded-2xl border-2 px-6 py-3.5 text-base font-black transition ${
                  isClue
                    ? 'border-amber-400 bg-amber-100 text-amber-950 animate-pulse-glow'
                    : 'border-sky-200 bg-white text-slate-800 hover:border-sky-400'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>

        {feedback && <FeedbackBanner feedback={feedback} />}
      </div>
    );
  }

  // 3. Matching Pairs
  if (question.type === 'match') {
    const pairs = question.pairs || [];
    const total = pairs.length;
    const matchedCount = Object.keys(matchedPairs).length;
    const pairColors = [
      'bg-teal-100 border-teal-400 text-teal-900',
      'bg-amber-100 border-amber-400 text-amber-900',
      'bg-sky-100 border-sky-400 text-sky-900',
      'bg-purple-100 border-purple-400 text-purple-900',
    ];

    const handleLeftTap = (origIdx) => {
      if (solved || matchRightSel === null) return;
      if (matchRightSel === origIdx) {
        const next = { ...matchedPairs, [origIdx]: true };
        setMatchedPairs(next);
        setMatchRightSel(null);
        voiceGuide.playSfx('step');
        if (Object.keys(next).length === total) {
          handleCorrect();
        }
      } else {
        handleWrong(`اربط «${pairs[matchRightSel]?.right}» مع «${pairs[matchRightSel]?.left}»`);
      }
    };

    return (
      <div className={shaking ? 'animate-soft-shake' : ''}>
        <h3 className="mb-2 text-lg font-black text-slate-800">{question.question}</h3>
        <p className="mb-4 text-xs font-bold text-slate-500">
          اضغط على بطاقة من اليمين ثم اضغط على ما يناسبها من اليسار ({matchedCount} / {total})
        </p>

        <div className="grid grid-cols-2 gap-3">
          {/* Right column */}
          <div className="space-y-2.5">
            {pairs.map((p, idx) => {
              const done = Boolean(matchedPairs[idx]);
              const selected = matchRightSel === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={done || solved}
                  onClick={() => {
                    voiceGuide.playSfx('tap');
                    setMatchRightSel(idx);
                  }}
                  className={`touch-target w-full rounded-2xl border-2 px-3 py-3 text-sm font-black transition sm:text-base ${
                    done
                      ? pairColors[idx % pairColors.length]
                      : selected
                      ? 'border-amber-500 bg-amber-50 text-amber-950 ring-2 ring-amber-300'
                      : 'border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  {p.right} {done && '✓'}
                </button>
              );
            })}
          </div>

          {/* Left column (shuffled) */}
          <div className="space-y-2.5">
            {shuffledLefts.map((item) => {
              const done = Boolean(matchedPairs[item.origIdx]);
              const isClue = showGoldenClue && matchRightSel === item.origIdx;
              return (
                <button
                  key={item.origIdx}
                  type="button"
                  disabled={done || solved}
                  onClick={() => handleLeftTap(item.origIdx)}
                  className={`touch-target w-full rounded-2xl border-2 px-3 py-3 text-sm font-black transition sm:text-base ${
                    done
                      ? pairColors[item.origIdx % pairColors.length]
                      : isClue
                      ? 'border-amber-400 bg-amber-100 text-amber-950 animate-pulse-glow'
                      : 'border-sky-200 bg-sky-50/50 text-slate-800 hover:border-sky-400'
                  }`}
                >
                  {item.text} {done && '✓'}
                </button>
              );
            })}
          </div>
        </div>

        {feedback && <FeedbackBanner feedback={feedback} />}
      </div>
    );
  }

  // 4. Ordering / Sorting
  if (question.type === 'order') {
    const answer = question.answer || question.items || [];
    const remaining = shuffledOrderItems.filter((item) => !orderPicked.includes(item));

    const handlePick = (item) => {
      if (solved) return;
      voiceGuide.playSfx('tap');
      const next = [...orderPicked, item];
      setOrderPicked(next);
      if (next.length === answer.length) {
        const isOk = next.every((v, i) => v === answer[i]);
        if (isOk) {
          handleCorrect();
        } else {
          setOrderPicked([]);
          handleWrong(`الترتيب الصحيح هو: ${answer.join(' ← ')}`);
        }
      }
    };

    const nextExpected = answer[orderPicked.length];

    return (
      <div className={shaking ? 'animate-soft-shake' : ''}>
        <h3 className="mb-3 text-lg font-black text-slate-800">{question.question}</h3>

        {/* Ordered Tray */}
        <div className="mb-4 flex min-h-[68px] flex-wrap items-center gap-2 rounded-3xl border-2 border-dashed border-teal-300 bg-teal-50/50 p-3">
          {orderPicked.length === 0 ? (
            <span className="text-sm font-bold text-slate-400">
              اضغط على البطاقات بالترتيب الصحيح لتظهر هنا...
            </span>
          ) : (
            orderPicked.map((item, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1 rounded-2xl bg-teal-600 px-4 py-2 text-base font-black text-white shadow-sm"
              >
                <span className="text-xs opacity-80">{idx + 1}.</span>
                <span>{item}</span>
              </span>
            ))
          )}
          {orderPicked.length > 0 && !solved && (
            <button
              type="button"
              onClick={() => setOrderPicked([])}
              className="mr-auto flex h-10 items-center gap-1 rounded-xl bg-white px-3 text-xs font-extrabold text-slate-600 shadow-sm"
            >
              <RotateCcw className="h-4 w-4" />
              <span>إعادة</span>
            </button>
          )}
        </div>

        {/* Available Chips */}
        <div className="flex flex-wrap gap-3">
          {remaining.map((item, idx) => {
            const isClue = showGoldenClue && item === nextExpected;
            return (
              <button
                key={idx}
                type="button"
                disabled={solved}
                onClick={() => handlePick(item)}
                className={`glossy-btn-3d touch-target rounded-2xl border-2 px-5 py-3 text-base font-black ${
                  isClue
                    ? 'border-amber-400 bg-amber-100 text-amber-950 animate-pulse-glow'
                    : 'border-indigo-200 bg-white text-slate-800'
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>

        {feedback && <FeedbackBanner feedback={feedback} />}
      </div>
    );
  }

  // 5. Fill-in-the-blank
  if (question.type === 'fill_blank') {
    const checkAnswer = (val) => {
      const norm = (s) =>
        String(s || '')
          .trim()
          .replace(/[\u064B-\u065F\u0670]/g, '')
          .toLowerCase();
      if (norm(val) === norm(question.answer)) {
        handleCorrect();
      } else {
        handleWrong(`الكلمة الصحيحة هي: «${question.answer}»`);
      }
    };

    return (
      <div className={shaking ? 'animate-soft-shake' : ''}>
        <h3 className="mb-4 text-lg font-black leading-relaxed text-slate-800">
          {question.question}
        </h3>

        {Array.isArray(question.options) && question.options.length > 0 ? (
          <div className="mb-4 flex flex-wrap gap-3">
            {question.options.map((opt, idx) => {
              const isClue = showGoldenClue && opt === question.answer;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={solved}
                  onClick={() => {
                    setTypedValue(opt);
                    checkAnswer(opt);
                  }}
                  className={`glossy-btn-3d touch-target rounded-2xl border-2 px-5 py-3.5 text-base font-black ${
                    isClue
                      ? 'border-amber-400 bg-amber-100 text-amber-950 animate-pulse-glow'
                      : 'border-teal-200 bg-white text-slate-800'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="flex gap-2">
          <input
            type="text"
            disabled={solved}
            value={typedValue}
            onChange={(e) => setTypedValue(e.target.value)}
            placeholder="أو اكتب الإجابة هنا..."
            className="flex-1 rounded-2xl border-2 border-teal-200 bg-white px-4 py-3 text-base font-bold text-slate-800 outline-none focus:border-teal-500"
          />
          <button
            type="button"
            disabled={solved || !typedValue.trim()}
            onClick={() => checkAnswer(typedValue)}
            className="glossy-btn-3d touch-target rounded-2xl bg-teal-600 px-6 py-3 text-base font-black text-white disabled:opacity-50"
          >
            تحقّق ✓
          </button>
        </div>

        {feedback && <FeedbackBanner feedback={feedback} />}
      </div>
    );
  }

  // 6. Voice Reading Practice
  if (question.type === 'voice_reading') {
    const startMic = () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) {
        // Offline / unsupported mic fallback: smoothly guide child to tap-and-read each word!
        voiceGuide.speakText('اضغط على كل كلمة لتسمع نطقها ثم كرّرها بصوتك الجميل!', {
          lang: 'ar-SA',
        });
        setFeedback({
          type: 'hint',
          text: '🎤 اضغط على كل كلمة أدناه لسماعها وتكرارها بصوتك حتى تتحوّل كلها للأخضر!',
        });
        return;
      }
      try {
        const rec = new SR();
        rec.lang = question.lang || 'ar-SA';
        rec.interimResults = false;
        setListening(true);
        rec.onresult = (ev) => {
          const transcript = ev.results?.[0]?.[0]?.transcript || '';
          setListening(false);
          if (transcript.trim().length > 0) {
            setReadingDoneWords(new Set(readingWords.map((_, i) => i)));
            handleCorrect(`قراءة رائعة! سمعتك تقول: «${transcript}» 🌟`);
          }
        };
        rec.onerror = () => {
          setListening(false);
          setFeedback({
            type: 'hint',
            text: 'اضغط على الكلمات أدناه لسماعها وتكرارها ذاتياً بكل سهولة!',
          });
        };
        rec.onend = () => setListening(false);
        rec.start();
      } catch (_) {
        setListening(false);
      }
    };

    const handleWordTap = (word, idx) => {
      voiceGuide.speakText(word, { lang: question.lang || 'ar-SA', rate: 0.8 });
      const next = new Set(readingDoneWords);
      next.add(idx);
      setReadingDoneWords(next);
      if (next.size >= Math.min(3, readingWords.length) && !solved) {
        handleCorrect('ممتاز! قرأت الجملة بوضوح وثقة كبيرة! 🎤🌟');
      }
    };

    return (
      <div>
        <h3 className="mb-2 text-lg font-black text-slate-800">
          {question.question || '🎤 اقرأ الكلمات التالية بصوت واضح وجميل:'}
        </h3>
        <p className="mb-4 text-xs font-bold text-slate-500">
          اضغط على أي كلمة لسماع نطقها البطيء ثم كرّرها، أو اضغط زر الميكروفون!
        </p>

        <div className="mb-4 flex flex-wrap gap-2.5 rounded-3xl border-2 border-purple-200 bg-purple-50/50 p-4">
          {readingWords.map((w, idx) => {
            const done = readingDoneWords.has(idx);
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleWordTap(w, idx)}
                className={`rounded-2xl border-2 px-4 py-2.5 text-lg font-black transition active:scale-95 ${
                  done
                    ? 'border-emerald-400 bg-emerald-100 text-emerald-900'
                    : 'border-purple-200 bg-white text-slate-800 hover:border-purple-400'
                }`}
              >
                {w}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={solved}
            onClick={startMic}
            className={`glossy-btn-3d touch-target flex flex-1 items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-base font-black text-white ${
              listening ? 'bg-rose-500 animate-pulse' : 'bg-gradient-to-l from-purple-600 to-fuchsia-600'
            }`}
          >
            <Mic className="h-5 w-5" />
            <span>{listening ? 'جارٍ الاستماع لصوتك...' : 'اقرأ بالميكروفون 🎤'}</span>
          </button>

          <button
            type="button"
            disabled={solved}
            onClick={() => {
              voiceGuide.speakText(question.text, { lang: question.lang || 'ar-SA', rate: 0.8 });
            }}
            className="touch-target flex items-center gap-2 rounded-2xl bg-sky-100 px-5 py-3.5 text-sm font-black text-sky-900"
          >
            <Volume2 className="h-5 w-5" />
            <span>اسمع ببطء 🐢</span>
          </button>

          <button
            type="button"
            disabled={solved}
            onClick={() => handleCorrect('أحسنت! قرأت الجملة بنجاح!')}
            className="touch-target rounded-2xl bg-emerald-100 px-5 py-3.5 text-sm font-black text-emerald-900"
          >
            قرأتها بنجاح ✓
          </button>
        </div>

        {feedback && <FeedbackBanner feedback={feedback} />}
      </div>
    );
  }

  return null;
}

function FeedbackBanner({ feedback }) {
  const styles = {
    success: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    hint: 'border-amber-300 bg-amber-50 text-amber-900',
    clue: 'border-orange-300 bg-orange-50 text-orange-950',
  };
  return (
    <div
      role="status"
      className={`mt-4 rounded-2xl border-2 px-4 py-3 text-sm font-extrabold leading-relaxed ${
        styles[feedback.type] || styles.hint
      }`}
    >
      {feedback.text}
    </div>
  );
}
