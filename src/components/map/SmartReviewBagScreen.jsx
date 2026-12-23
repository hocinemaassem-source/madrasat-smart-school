import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Brain, CalendarClock, CheckCircle2, Sparkles, Trash2, XCircle } from 'lucide-react';
import { offlineStore } from '../../db/offlineStore';
import { voiceGuide } from '../../services/voiceGuide';
import AccessibilityQuickBar from '../accessibility/AccessibilityQuickBar';

/**
 * Smart Mistake Review Bag ("حقيبة المراجعة الذكية")
 * Spaced Repetition Queue: +1 day (stage 1) → +3 days (stage 2) → Mastered (stage 3).
 */
export default function SmartReviewBagScreen({ profile, onReviewUpdated }) {
  const [items, setItems] = useState([]);
  const [activeItem, setActiveItem] = useState(null);
  const [selectedAns, setSelectedAns] = useState(null);
  const [fillText, setFillText] = useState('');
  const [feedback, setFeedback] = useState(null); // { ok, msg }
  const [loading, setLoading] = useState(true);

  const loadQueue = useCallback(async () => {
    if (!profile?.id) {
      setItems([]);
      setLoading(false);
      return;
    }
    const list = await offlineStore.getReviewQueue(profile.id);
    setItems(list);
    setLoading(false);
    if (onReviewUpdated) onReviewUpdated(list.length);
  }, [profile?.id, onReviewUpdated]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const startPractice = (item) => {
    voiceGuide.playSfx('tap');
    setActiveItem(item);
    setSelectedAns(null);
    setFillText('');
    setFeedback(null);
    voiceGuide.speakText(item.questionObj?.question || 'هيا نراجع هذا السؤال معاً!', {
      lang: 'ar-SA',
    });
  };

  const submitAnswer = async (isCorrect) => {
    if (!activeItem) return;
    await offlineStore.markReviewAttempt(activeItem.id, isCorrect);
    if (isCorrect) {
      voiceGuide.playSfx('success');
      const msg =
        activeItem.stage === 1
          ? 'أحسنت! أتقنت مراجعة اليوم الأول — سنجدوله تلقائياً بعد 3 أيام لتثبيته في الذاكرة! 🌟'
          : 'ممتاز يا بطل! أتقنت هذا المفهوم نهائياً وتمت إزالته من حقيبة الأخطاء! 🏆';
      setFeedback({ ok: true, msg });
      voiceGuide.speakText(msg, { lang: 'ar-SA' });
    } else {
      voiceGuide.playSfx('gentle_hint');
      const msg = `لا بأس! ${
        activeItem.questionObj?.explanation || 'راجع المعلومة جيداً وسنعيده غداً (+1 يوم).'
      }`;
      setFeedback({ ok: false, msg });
      voiceGuide.speakText('لا بأس يا بطل، سنراجعه غداً مرة أخرى حتى تتقنه!', { lang: 'ar-SA' });
    }
    await loadQueue();
  };

  const formatSchedule = (item) => {
    if (item.dueImmediately) return 'جاهز للمراجعة الآن 🔥';
    const diffMs = (item.nextReviewAt || 0) - Date.now();
    if (diffMs <= 0) return 'مستحق اليوم 🔥';
    const days = Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
    return `المراجعة القادمة بعد ${days} ${days === 1 ? 'يوم' : 'أيام'}`;
  };

  return (
    <div
      dir="rtl"
      data-testid="smart-review-screen"
      className="min-h-dvh bg-[#F8FAFC] pb-28 text-slate-900 dark:bg-[#0F172A] dark:text-slate-100"
    >
      {/* Header */}
      <header className="bg-gradient-to-l from-violet-600 to-blue-600 px-4 pb-6 pt-5 text-white shadow-lg">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-black">
              <Brain className="h-4 w-4" />
              <span>نظام التكرار المتباعد الذكي (+1 يوم / +3 أيام)</span>
            </div>
            <h1 className="mt-2 font-display text-2xl font-black">حقيبة المراجعة الذكية 🎒</h1>
            <p className="text-xs font-bold text-white/85">
              كل خطأ في التمارين يُحفظ هنا تلقائياً لتراجعه وتتقنه 100%
            </p>
          </div>
          <AccessibilityQuickBar compact />
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-5">
        {/* Interactive Practice Card when an item is selected */}
        {activeItem && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="blind-card rounded-3xl bg-white p-5 shadow-card ring-2 ring-violet-400 dark:bg-slate-800"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-black text-violet-800 dark:bg-violet-900/60 dark:text-violet-200">
                {activeItem.subjectTitle} • {activeItem.stage === 1 ? 'مرحلة +1 يوم' : 'مرحلة +3 أيام'}
              </span>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-black text-slate-600 dark:bg-slate-700 dark:text-slate-200"
              >
                إغلاق
              </button>
            </div>

            <h2 className="mb-4 font-display text-lg font-black leading-relaxed text-slate-900 dark:text-white">
              {activeItem.questionObj?.question}
            </h2>

            {/* MCQ review */}
            {activeItem.questionObj?.type === 'mcq' && (
              <div className="space-y-2.5">
                {(activeItem.questionObj.options || []).map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={Boolean(feedback)}
                    onClick={() => {
                      setSelectedAns(idx);
                      submitAnswer(idx === activeItem.questionObj.answer);
                    }}
                    className={`touch-target flex w-full items-center justify-between rounded-2xl border-2 px-4 py-3 text-right text-sm font-black transition ${
                      feedback && idx === activeItem.questionObj.answer
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                        : feedback && selectedAns === idx
                        ? 'border-red-400 bg-red-50 text-red-900 dark:bg-red-950/50 dark:text-red-200'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                    }`}
                  >
                    <span>{opt}</span>
                  </button>
                ))}
              </div>
            )}

            {/* True / False review */}
            {activeItem.questionObj?.type === 'tf' && (
              <div className="grid grid-cols-2 gap-3">
                {[
                  { val: true, label: 'صحيح ✓' },
                  { val: false, label: 'خطأ ✗' },
                ].map((opt) => (
                  <button
                    key={String(opt.val)}
                    type="button"
                    disabled={Boolean(feedback)}
                    onClick={() => submitAnswer(Boolean(activeItem.questionObj.answer) === opt.val)}
                    className="touch-target rounded-2xl border-2 border-slate-200 bg-slate-50 py-4 text-base font-black text-slate-900 hover:border-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {/* Fill / Match / Generic fallback review */}
            {activeItem.questionObj?.type !== 'mcq' && activeItem.questionObj?.type !== 'tf' && (
              <div className="space-y-3">
                {activeItem.questionObj?.type === 'fill' ? (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={fillText}
                      disabled={Boolean(feedback)}
                      onChange={(e) => setFillText(e.target.value)}
                      placeholder="اكتب الإجابة الصحيحة..."
                      className="min-h-[52px] flex-1 rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-base font-bold dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={Boolean(feedback) || !fillText.trim()}
                      onClick={() =>
                        submitAnswer(
                          fillText.trim().toLowerCase() ===
                            String(activeItem.questionObj?.answer || '').trim().toLowerCase()
                        )
                      }
                      className="touch-target rounded-2xl bg-violet-600 px-5 text-sm font-black text-white"
                    >
                      تحقق
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="rounded-2xl bg-slate-50 p-3 text-sm font-bold text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      💡 الإجابة الصحيحة:{' '}
                      {activeItem.questionObj?.explanation ||
                        (activeItem.questionObj?.pairs || [])
                          .map((p) => `${p.right} ← ${p.left}`)
                          .join(' | ')}
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(feedback)}
                      onClick={() => submitAnswer(true)}
                      className="touch-target w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-black text-white"
                    >
                      فهمت المعلومة وأتقنتها ✓
                    </button>
                  </div>
                )}
              </div>
            )}

            {feedback && (
              <div
                className={`mt-4 flex items-center justify-between gap-3 rounded-2xl p-3.5 text-sm font-extrabold ${
                  feedback.ok
                    ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                    : 'bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {feedback.ok ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                  ) : (
                    <XCircle className="h-5 w-5 shrink-0 text-amber-600" />
                  )}
                  <span>{feedback.msg}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveItem(null)}
                  className="shrink-0 rounded-xl bg-slate-900 px-3 py-2 text-xs font-black text-white dark:bg-white dark:text-slate-900"
                >
                  التالي
                </button>
              </div>
            )}
          </motion.div>
        )}

        {/* Queue List */}
        {loading ? (
          <div className="py-12 text-center text-sm font-bold text-slate-500">
            جاري تحميل حقيبة المراجعة...
          </div>
        ) : items.length === 0 ? (
          <div className="blind-card rounded-3xl bg-white p-8 text-center shadow-card ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300">
              <Sparkles className="h-8 w-8" />
            </div>
            <h2 className="font-display text-xl font-black text-slate-900 dark:text-white">
              حقيبتك نظيفة يا {profile?.name || 'بطل'}! 🌟
            </h2>
            <p className="mt-2 text-sm font-bold text-slate-600 dark:text-slate-300">
              لا توجد أخطاء متراكمة حالياً. عندما تخطئ في أي سؤال داخل التمارين، سيُضاف تلقائياً هنا للمراجعة بعد يوم (+1) ثم بعد 3 أيام (+3).
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="blind-card flex items-center justify-between gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-black text-blue-800 dark:bg-blue-900/60 dark:text-blue-200">
                      {item.subjectTitle}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-black text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                      <CalendarClock className="h-3 w-3" />
                      <span>{formatSchedule(item)}</span>
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-sm font-black text-slate-900 dark:text-white">
                    {item.questionObj?.question}
                  </p>
                  <p className="mt-0.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    الدرس: {item.lessonTitle}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    data-testid={`practice-review-${item.id}`}
                    onClick={() => startPractice(item)}
                    className="touch-target rounded-2xl bg-violet-600 px-4 py-2.5 text-xs font-black text-white shadow-sm active:scale-95"
                  >
                    راجع الآن
                  </button>
                  <button
                    type="button"
                    aria-label="حذف من قائمة المراجعة"
                    onClick={async () => {
                      await offlineStore.deleteReviewItem(item.id);
                      await loadQueue();
                    }}
                    className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:bg-slate-700 dark:text-slate-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
