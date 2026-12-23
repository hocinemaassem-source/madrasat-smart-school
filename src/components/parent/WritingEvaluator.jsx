import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, PenTool, Sparkles } from 'lucide-react';
import { offlineStore } from '../../db/offlineStore';
import { voiceGuide } from '../../services/voiceGuide';

const CRITERIA = [
  {
    key: 'relevance',
    label: 'الملاءمة للموضوع',
    desc: 'فهم المطلوب والالتزام بعناصر الموضوع المطلوبة في التعليمة.',
    tip: 'درّب التلميذ على قراءة التعليمة مرتين وتسطير الكلمات المفتاحية قبل البدء بالكتابة.',
  },
  {
    key: 'language',
    label: 'سلامة اللغة والإملاء',
    desc: 'خلو النص من الأخطاء الإملائية والنحوية واستعمال جمل مفيدة.',
    tip: 'خصّص 5 دقائق يومياً لإملاء 5 كلمات من دروس الأسبوع لتثبيت الرسم الصحيح.',
  },
  {
    key: 'coherence',
    label: 'التسلسل والربط بين الأفكار',
    desc: 'ترتيب المقدمة والعرض والخاتمة واستعمال أدوات الربط (و، ف، ثم، لكن).',
    tip: 'استعملوا مخطط (البداية ← الوسط ← النهاية) قبل تحرير الفقرة.',
  },
  {
    key: 'neatness',
    label: 'النظافة وتنظيم الخط',
    desc: 'وضوح الخط، ترك البياض في بداية الفقرة، وعدم التشطيب.',
    tip: 'شجّعه على الكتابة بهدوء وترك مسافة واضحة بين الكلمات وعلامات الوقف.',
  },
];

const SCORE_STEPS = [0, 0.5, 1, 1.5, 2, 2.5];

/**
 * Writing Expression Evaluator (مصحح التعبير الكتابي)
 * Scores a child's written composition across 4 Algerian curriculum criteria (/2.5 each = /10),
 * computes grade automatically, generates tailored encouragement feedback, and saves history offline.
 */
export default function WritingEvaluator({ profile }) {
  const [topic, setTopic] = useState('');
  const [scores, setScores] = useState({
    relevance: 2.0,
    language: 2.0,
    coherence: 1.5,
    neatness: 2.0,
  });
  const [savedHistory, setSavedHistory] = useState([]);
  const [savedMsg, setSavedMsg] = useState('');

  const loadHistory = useCallback(async () => {
    if (!profile?.id) return;
    const list = await offlineStore.getWritingEvaluations(profile.id);
    setSavedHistory(list);
  }, [profile?.id]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const totalOutOf10 = useMemo(() => {
    const sum = Object.values(scores).reduce((acc, v) => acc + Number(v || 0), 0);
    return Number(sum.toFixed(1));
  }, [scores]);

  const generatedFeedback = useMemo(() => {
    const name = profile?.name || 'بطلنا';
    // Find lowest scoring criterion to give actionable advice
    let weakest = CRITERIA[0];
    for (const c of CRITERIA) {
      if (scores[c.key] < scores[weakest.key]) weakest = c;
    }

    let praise = '';
    let gradeBadge = '';
    if (totalOutOf10 >= 9) {
      gradeBadge = 'ممتاز جداً 🏆';
      praise = `ما شاء الله يا ${name}! تعبير رائع ومنظم يدل على تميّزك وإبداعك الكبير!`;
    } else if (totalOutOf10 >= 7.5) {
      gradeBadge = 'جيد جداً 🌟';
      praise = `أحسنت يا ${name}! عمل جميل جداً وأفكارك واضحة، استمر هكذا لتبلغ العلامة الكاملة!`;
    } else if (totalOutOf10 >= 5.5) {
      gradeBadge = 'حسن 👍';
      praise = `بداية موفّقة يا ${name}! لديك أفكار طيبة، ومع قليل من التدريب ستصبح كاتباً مبدعاً!`;
    } else {
      gradeBadge = 'يحتاج تشجيعاً ومراجعة 💪';
      praise = `بارك الله في محاولتك يا ${name}! كل كاتب عظيم يبدأ بخطوات صغيرة، سنحسّن معاً نقطة واحدة كل مرة.`;
    }

    const advice =
      totalOutOf10 >= 9.5
        ? 'نصيحة للاستمرار: شجّعه على قراءة قصة قصيرة أسبوعياً لإثراء رصيده اللغوي.'
        : `نصيحة التحسين (${weakest.label}): ${weakest.tip}`;

    return { gradeBadge, praise, advice, full: `${praise} ${advice}` };
  }, [scores, totalOutOf10, profile?.name]);

  const handleSave = async () => {
    if (!profile?.id) return;
    voiceGuide.playSfx('success');
    await offlineStore.saveWritingEvaluation({
      profileId: profile.id,
      topic: topic.trim() || 'تعبير كتابي — السنة الثالثة',
      criteria: { ...scores },
      totalOutOf10,
      feedback: generatedFeedback.full,
    });
    setTopic('');
    setSavedMsg('تم حفظ تقييم التعبير الكتابي في سجل التلميذ ✓');
    await loadHistory();
    setTimeout(() => setSavedMsg(''), 3500);
  };

  return (
    <div data-testid="writing-evaluator" className="space-y-5">
      <section className="blind-card rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PenTool className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h2 className="font-display text-lg font-black text-slate-900 dark:text-white">
              مصحح التعبير الكتابي ✍️
            </h2>
          </div>
          <span
            data-testid="writing-total-score"
            className="rounded-2xl bg-blue-600 px-3.5 py-1.5 font-display text-lg font-black text-white shadow-sm"
          >
            {totalOutOf10} / 10
          </span>
        </div>

        <label className="mb-1.5 block text-xs font-extrabold text-slate-600 dark:text-slate-300">
          عنوان موضوع التعبير (اختياري):
        </label>
        <input
          type="text"
          data-testid="writing-topic-input"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="مثال: رحلة عائلية، آداب المائدة، حماية البيئة..."
          className="mb-4 min-h-[48px] w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-sm font-bold text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        />

        {/* 4 Algerian Curriculum Criteria */}
        <div className="space-y-4">
          {CRITERIA.map((c) => (
            <div
              key={c.key}
              className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200/70 dark:bg-slate-900/60 dark:ring-slate-700"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-black text-slate-900 dark:text-white">{c.label}</span>
                <span className="rounded-xl bg-blue-100 px-2.5 py-0.5 text-xs font-black text-blue-800 dark:bg-blue-900/60 dark:text-blue-200">
                  {scores[c.key]} / 2.5
                </span>
              </div>
              <p className="mt-0.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {c.desc}
              </p>

              <div className="mt-2.5 grid grid-cols-6 gap-1.5">
                {SCORE_STEPS.map((val) => {
                  const active = scores[c.key] === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      data-testid={`rubric-${c.key}-${val}`}
                      onClick={() => {
                        voiceGuide.playSfx('tap');
                        setScores((prev) => ({ ...prev, [c.key]: val }));
                      }}
                      className={`min-h-[44px] rounded-xl text-xs font-black transition active:scale-95 ${
                        active
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-blue-50 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700'
                      }`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Auto-Generated Tailored Feedback Preview */}
        <div className="mt-5 rounded-3xl bg-gradient-to-l from-emerald-50 to-blue-50 p-4 ring-2 ring-emerald-200 dark:from-emerald-950/50 dark:to-blue-950/50 dark:ring-emerald-800">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-black text-emerald-800 dark:text-emerald-300">
              <Sparkles className="h-4 w-4" />
              <span>التقييم التلقائي والملاحظة التشجيعية:</span>
            </span>
            <span className="rounded-full bg-amber-400 px-3 py-0.5 text-xs font-black text-slate-900">
              {generatedFeedback.gradeBadge}
            </span>
          </div>
          <p className="mt-1.5 text-sm font-black text-slate-900 dark:text-white">
            {generatedFeedback.praise}
          </p>
          <p className="mt-1 text-xs font-bold leading-relaxed text-slate-700 dark:text-slate-300">
            {generatedFeedback.advice}
          </p>
        </div>

        <button
          type="button"
          data-testid="save-writing-eval-btn"
          onClick={handleSave}
          className="glossy-btn-3d touch-target mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-blue-600 to-indigo-600 py-3.5 text-sm font-black text-white"
        >
          <CheckCircle2 className="h-5 w-5" />
          <span>حفظ النتيجة ({totalOutOf10}/10) في سجل {profile?.name}</span>
        </button>

        {savedMsg && (
          <p className="mt-2 text-center text-xs font-black text-emerald-700 dark:text-emerald-300">
            {savedMsg}
          </p>
        )}
      </section>

      {/* Previous Evaluations History */}
      {savedHistory.length > 0 && (
        <section className="blind-card rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
          <h3 className="mb-3 font-display text-sm font-black text-slate-900 dark:text-white">
            سجل تقييمات التعبير السابقة ({savedHistory.length})
          </h3>
          <div className="space-y-2.5">
            {savedHistory.slice(0, 6).map((ev) => (
              <div
                key={ev.id}
                className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-black text-slate-900 dark:text-white">
                    {ev.topic}
                  </span>
                  <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-black text-blue-800 dark:bg-blue-900/60 dark:text-blue-200">
                    {ev.totalOutOf10} / 10
                  </span>
                </div>
                <p className="mt-1 text-xs font-bold text-slate-600 dark:text-slate-300">
                  {ev.feedback}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
