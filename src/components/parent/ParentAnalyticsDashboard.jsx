import React from 'react';
import { AlertTriangle, Award, BarChart3, CheckCircle2, Clock, Star } from 'lucide-react';
import { G3_BUILDING_LESSON_COUNTS, G3_SUBJECT_BUILDINGS } from '../../data/gradesRegistry';

/**
 * Parent Analytics Dashboard:
 * - Overall Average Score, Total Stars, Weekly Study Minutes
 * - Lightweight Pure SVG/CSS 7-Day Weekly Study Time Bar Chart
 * - Per-Subject Mastery Progress across all 8 subjects
 * - Weak-Topic Alerts from mistakes_log & Smart Review Queue
 */
export default function ParentAnalyticsDashboard({
  profile,
  progress = [],
  mistakes = [],
  reviewQueue = [],
  weeklyStats = null,
  onResolveMistake,
}) {
  const completedRows = progress.filter((r) => r.completed);
  const completedCount = completedRows.length;

  // Overall average score across completed lessons or study sessions
  const avgScoreFromProgress =
    completedRows.length > 0
      ? Math.round(
          completedRows.reduce((sum, r) => sum + Number(r.best_score || 100), 0) /
            completedRows.length
        )
      : null;

  const overallAverage = weeklyStats?.avgScore ?? avgScoreFromProgress ?? 0;
  const totalMinutes = Math.max(
    Math.round(Number(profile?.study_seconds || 0) / 60),
    weeklyStats?.totalWeekMinutes || 0
  );

  // Per-subject breakdown
  const subjectStats = G3_SUBJECT_BUILDINGS.map((b) => {
    const done = completedRows.filter((r) => r.subject_id === b.id).length;
    const total = G3_BUILDING_LESSON_COUNTS[b.id] || 10;
    const pct = Math.min(100, Math.round((done / total) * 100));
    return { ...b, done, total, pct };
  });

  // Weekly chart data
  const days = weeklyStats?.days || [];
  const maxMin = Math.max(20, ...days.map((d) => d.minutes || 0));

  return (
    <div className="space-y-5">
      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="blind-card rounded-3xl bg-white p-4 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
          <Award className="mx-auto h-6 w-6 text-blue-600 dark:text-blue-400" />
          <div className="mt-1.5 font-display text-2xl font-black text-slate-900 dark:text-white">
            {overallAverage}%
          </div>
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            المعدّل العام
          </div>
        </div>

        <div className="blind-card rounded-3xl bg-white p-4 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
          <Clock className="mx-auto h-6 w-6 text-teal-600 dark:text-teal-400" />
          <div className="mt-1.5 font-display text-2xl font-black text-slate-900 dark:text-white">
            {totalMinutes} د
          </div>
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            إجمالي وقت الدراسة
          </div>
        </div>

        <div className="blind-card rounded-3xl bg-white p-4 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
          <Star className="mx-auto h-6 w-6 fill-amber-400 text-amber-500" />
          <div className="mt-1.5 font-display text-2xl font-black text-slate-900 dark:text-white">
            {profile?.stars || 0}
          </div>
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            مجموع النجوم
          </div>
        </div>

        <div className="blind-card rounded-3xl bg-white p-4 text-center shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
          <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-600 dark:text-emerald-400" />
          <div className="mt-1.5 font-display text-2xl font-black text-slate-900 dark:text-white">
            {completedCount}
          </div>
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            دروس مكتملة
          </div>
        </div>
      </div>

      {/* Pure CSS / SVG Lightweight Weekly Study Time Bar Chart */}
      <section
        data-testid="weekly-study-chart"
        className="blind-card rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h2 className="font-display text-base font-black text-slate-900 dark:text-white">
              وقت الدراسة خلال آخر 7 أيام (بالدقائق)
            </h2>
          </div>
          <span className="rounded-full bg-blue-100 px-3 py-0.5 text-xs font-black text-blue-800 dark:bg-blue-900/60 dark:text-blue-200">
            {weeklyStats?.totalWeekMinutes || 0} د هذا الأسبوع
          </span>
        </div>

        <div className="flex h-40 items-end justify-between gap-2 pt-4">
          {days.map((day) => {
            const heightPct = day.minutes > 0 ? Math.max(12, Math.round((day.minutes / maxMin) * 100)) : 6;
            return (
              <div key={day.dateKey} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="text-[10px] font-black text-slate-600 dark:text-slate-300">
                  {day.minutes > 0 ? `${day.minutes}د` : '0'}
                </span>
                <div className="flex h-28 w-full max-w-[36px] items-end rounded-t-xl bg-slate-100 p-0.5 dark:bg-slate-900">
                  <div
                    className={`w-full rounded-t-lg transition-all duration-500 ${
                      day.isToday
                        ? 'bg-gradient-to-t from-blue-600 to-cyan-400'
                        : day.minutes > 0
                        ? 'bg-gradient-to-t from-emerald-600 to-teal-400'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span
                  className={`text-[10px] font-extrabold ${
                    day.isToday
                      ? 'text-blue-700 dark:text-blue-300'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {day.shortLabel}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Per-Subject Mastery Bars (All 8 Subjects) */}
      <section className="blind-card rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
        <h2 className="mb-4 font-display text-base font-black text-slate-900 dark:text-white">
          📊 إتقان المواد الثمانية — {profile?.name}
        </h2>
        <div className="space-y-3">
          {subjectStats.map((s) => (
            <div
              key={s.id}
              className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900/60"
            >
              <div className="mb-1.5 flex items-center justify-between text-xs font-black">
                <span className="text-slate-800 dark:text-slate-100">{s.title}</span>
                <span className="text-blue-700 dark:text-blue-300">
                  {s.done} / {s.total} ({s.pct}%)
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${s.pct}%`, backgroundColor: s.color }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Weak-Topic Alerts (mistakes_log + Smart Review Queue) */}
      <section className="blind-card rounded-3xl bg-white p-5 shadow-sm ring-1 ring-amber-200 dark:bg-slate-800 dark:ring-amber-900/70">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-500" />
            <h2 className="font-display text-base font-black text-slate-900 dark:text-white">
              تنبيهات النقاط التي تحتاج مراجعة
            </h2>
          </div>
          <span className="rounded-full bg-amber-100 px-3 py-0.5 text-xs font-black text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">
            {mistakes.length + reviewQueue.length} نقطة
          </span>
        </div>

        {mistakes.length === 0 && reviewQueue.length === 0 ? (
          <p className="rounded-2xl bg-emerald-50 p-4 text-center text-sm font-bold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
            ممتاز! لا توجد نقاط ضعف مسجلة حالياً لـ {profile?.name} 🌟
          </p>
        ) : (
          <div className="space-y-2.5">
            {mistakes.slice(0, 8).map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-amber-50/70 p-3 dark:bg-amber-950/30"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {m.concept}
                  </p>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    تكرّر الخطأ {m.attempts || 1} مرة
                  </p>
                </div>
                {onResolveMistake && (
                  <button
                    type="button"
                    onClick={() => onResolveMistake(m.id)}
                    className="shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-black text-white active:scale-95"
                  >
                    تمت المراجعة ✓
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
