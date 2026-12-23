import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Award, Download, RotateCcw, Share2, Star } from 'lucide-react';
import { ART_ASSETS } from '../../data/gradesRegistry';
import { voiceGuide } from '../../services/voiceGuide';
import { buildMemorizationSummary } from './lessonDataBuilder';

/**
 * Draws a crisp, high-resolution Arabic RTL "بطاقة استحسان" certificate onto HTML5 Canvas.
 */
function drawCertificateOnCanvas(canvas, { studentName, subjectTitle, lessonTitle, scorePct }) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = 1200;
  const H = 850;
  canvas.width = W;
  canvas.height = H;

  // Warm parchment background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#FFFDF5');
  bg.addColorStop(0.5, '#FEF9E7');
  bg.addColorStop(1, '#EFF6FF');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Outer Royal Emerald / Blue Frame
  ctx.strokeStyle = '#1E3A8A';
  ctx.lineWidth = 18;
  ctx.strokeRect(26, 26, W - 52, H - 52);

  // Inner Gold Ornamental Border
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 6;
  ctx.strokeRect(50, 50, W - 100, H - 100);

  // Corner Stars
  ctx.fillStyle = '#F59E0B';
  ctx.font = 'bold 34px Cairo, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦', 82, 92);
  ctx.fillText('✦', W - 82, 92);
  ctx.fillText('✦', 82, H - 70);
  ctx.fillText('✦', W - 82, H - 70);

  // Top School Ribbon
  ctx.fillStyle = '#1E40AF';
  ctx.beginPath();
  ctx.roundRect(W / 2 - 300, 88, 600, 62, 31);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 30px Cairo, sans-serif';
  ctx.fillText('مدرسة الإخوة : آدم وعبد الرحمان 🇩🇿', W / 2, 130);

  // Main Certificate Heading
  ctx.fillStyle = '#B45309';
  ctx.font = '900 66px Cairo, sans-serif';
  ctx.fillText('بطاقة استحسان وتفوّق', W / 2, 240);

  // Golden Divider
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 220, 268);
  ctx.lineTo(W / 2 + 220, 268);
  ctx.stroke();

  // Body Text
  ctx.fillStyle = '#334155';
  ctx.font = '700 32px Cairo, sans-serif';
  ctx.fillText('تُمنح هذه الشهادة بكل فخر واعتزاز للتلميذ النجيب:', W / 2, 336);

  // Student Name Highlight Pill
  ctx.fillStyle = '#DBEAFE';
  ctx.beginPath();
  ctx.roundRect(W / 2 - 270, 368, 540, 92, 24);
  ctx.fill();
  ctx.strokeStyle = '#2563EB';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#1E3A8A';
  ctx.font = '900 54px Cairo, sans-serif';
  ctx.fillText(studentName || 'بطل المدرسة', W / 2, 432);

  // Achievement Details
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 32px Cairo, sans-serif';
  ctx.fillText(`لإتقانه درس: «${String(lessonTitle || '').slice(0, 44)}»`, W / 2, 524);

  ctx.fillStyle = '#0F766E';
  ctx.font = '800 29px Cairo, sans-serif';
  ctx.fillText(`في مادة: ${subjectTitle || 'السنة الثالثة ابتدائي'} • بنسبة نجاح ${scorePct}%`, W / 2, 578);

  // Three Gold Stars
  ctx.fillStyle = '#F59E0B';
  ctx.font = '900 54px Cairo, sans-serif';
  ctx.fillText('⭐  ⭐  ⭐', W / 2, 654);

  // Footer: Date + Excellence Seal
  const dateStr = new Date().toLocaleDateString('ar-DZ', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  ctx.fillStyle = '#475569';
  ctx.font = '700 24px Cairo, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`التاريخ: ${dateStr}`, W - 105, 748);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#059669';
  ctx.font = '900 26px Cairo, sans-serif';
  ctx.fillText('✓ ختم التميّز • السنة الثالثة ابتدائي', 105, 748);
}

/**
 * Stage 4 — الخلاصة وبطاقة الاستحسان
 * Concise memorization summary + animated star reward + HTML5 Canvas downloadable/shareable Certificate.
 */
export default function Stage4SummaryCertificate({
  lesson,
  building,
  profile,
  result,
  nextLesson,
  onRetryQuiz,
  onNextLesson,
  onBackToMap,
}) {
  const summaryPoints = useMemo(() => buildMemorizationSummary(lesson), [lesson]);
  const canvasRef = useRef(null);
  const [shareNote, setShareNote] = useState('');

  const scorePct = result?.scorePct ?? 100;
  const stars = result?.stars ?? 3;
  const earnedCertificate = scorePct >= 100;
  const studentName = profile?.name || 'آدم';
  const subjectTitle = building?.title || 'السنة الثالثة ابتدائي';

  useEffect(() => {
    voiceGuide.playSfx('celebrate');
    voiceGuide.speakText(
      earnedCertificate
        ? `مبروك يا ${studentName}! حصلت على العلامة الكاملة مئة بالمئة وبطاقة الاستحسان الذهبية!`
        : `أحسنت يا ${studentName}! أكملت الدرس بنجاح وحصلت على ${stars} نجوم!`,
      { lang: 'ar-SA' }
    );
  }, [earnedCertificate, studentName, stars]);

  useEffect(() => {
    if (!earnedCertificate) return;
    const draw = () =>
      drawCertificateOnCanvas(canvasRef.current, {
        studentName,
        subjectTitle,
        lessonTitle: lesson?.title,
        scorePct,
      });
    draw();
    if (document.fonts?.ready) {
      document.fonts.ready.then(draw).catch(() => {});
    }
  }, [earnedCertificate, studentName, subjectTitle, lesson?.title, scorePct]);

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    voiceGuide.playSfx('success');
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `بطاقة-استحسان-${studentName}-${lesson?.id || 'lesson'}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setShareNote('تم حفظ بطاقة الاستحسان كصورة عالية الدقة ✓');
  };

  const handleShareCertificate = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    voiceGuide.playSfx('tap');
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob && navigator.share) {
        const file = new File([blob], `certificate-${studentName}.png`, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: 'بطاقة استحسان — مدرسة الإخوة',
            text: `حصل ${studentName} على 100% في درس ${lesson?.title} (${subjectTitle})! 🌟`,
            files: [file],
          });
          setShareNote('تمت مشاركة بطاقة الاستحسان بنجاح 🎉');
          return;
        }
        await navigator.share({
          title: 'بطاقة استحسان — مدرسة الإخوة',
          text: `حصل ${studentName} على 100% في درس «${lesson?.title}» في مادة ${subjectTitle}! 🏆`,
        });
        setShareNote('تمت المشاركة بنجاح 🎉');
        return;
      }
      handleDownloadPng();
    } catch (_) {
      handleDownloadPng();
    }
  };

  return (
    <div className="space-y-4">
      {/* Celebration & Stars Hero */}
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="blind-card rounded-3xl bg-gradient-to-b from-amber-50 to-white p-6 text-center shadow-card ring-2 ring-amber-300 dark:from-slate-800 dark:to-slate-800 dark:ring-amber-500/60"
      >
        <img
          src={ART_ASSETS.teacherCheering}
          alt="المعلم يصفّق"
          className="mx-auto h-28 w-28 animate-float-slow object-contain drop-shadow-lg"
        />

        <div className="my-3 flex items-center justify-center gap-2">
          {[1, 2, 3].map((n) => (
            <motion.div
              key={n}
              initial={{ scale: 0, rotate: -25 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: n * 0.14, type: 'spring' }}
            >
              <Star
                className={`h-11 w-11 ${
                  n <= stars
                    ? 'fill-amber-400 text-amber-500 drop-shadow-md'
                    : 'text-slate-300 dark:text-slate-600'
                }`}
              />
            </motion.div>
          ))}
        </div>

        <h2 className="font-display text-2xl font-black text-slate-900 dark:text-white">
          أحسنت يا {studentName}! 🎉
        </h2>
        <p className="mt-1 text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
          نسبة الإتقان: {scorePct}% • +{stars * 20} نقطة خبرة XP
        </p>
      </motion.div>

      {/* Concise Memorization Summary Card (خلاصة الدرس للحفظ) */}
      <div className="blind-card rounded-3xl bg-white p-5 shadow-card ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
        <h3 className="mb-3 flex items-center gap-2 font-display text-base font-black text-blue-800 dark:text-blue-300">
          <span>📝</span>
          <span>خلاصة الدرس للحفظ السريع</span>
        </h3>
        <ul className="space-y-2.5">
          {summaryPoints.map((pt, i) => (
            <li
              key={i}
              className="flex items-start gap-2.5 rounded-2xl bg-slate-50 p-3 text-sm font-bold leading-relaxed text-slate-800 dark:bg-slate-900/60 dark:text-slate-200"
            >
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-black text-white">
                {i + 1}
              </span>
              <span>{pt}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* HTML5 Canvas "بطاقة استحسان" Certificate (Unlocked at 100%) */}
      {earnedCertificate ? (
        <div
          data-testid="certificate-card"
          className="blind-card rounded-3xl bg-white p-5 shadow-card ring-2 ring-amber-400 dark:bg-slate-800"
        >
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="h-6 w-6 text-amber-500" />
              <h3 className="font-display text-base font-black text-slate-900 dark:text-white">
                بطاقة الاستحسان الذهبية 🏆 (100%)
              </h3>
            </div>
          </div>

          <canvas
            ref={canvasRef}
            data-testid="certificate-canvas"
            className="w-full rounded-2xl border-2 border-amber-200 shadow-md"
          />

          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              data-testid="download-cert-btn"
              onClick={handleDownloadPng}
              className="touch-target flex items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3.5 text-sm font-black text-white shadow-sm active:scale-95"
            >
              <Download className="h-4 w-4" />
              <span>تحميل البطاقة PNG</span>
            </button>
            <button
              type="button"
              data-testid="share-cert-btn"
              onClick={handleShareCertificate}
              className="touch-target flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-black text-white shadow-sm active:scale-95"
            >
              <Share2 className="h-4 w-4" />
              <span>مشاركة مع العائلة</span>
            </button>
          </div>
          {shareNote && (
            <p className="mt-2 text-center text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
              {shareNote}
            </p>
          )}
        </div>
      ) : (
        <div className="rounded-3xl bg-amber-50 p-4 text-center ring-1 ring-amber-200 dark:bg-amber-950/40 dark:ring-amber-800">
          <p className="text-sm font-extrabold text-amber-900 dark:text-amber-200">
            🏆 حقّق نسبة 100% في التمارين المتدرجة لتفتح «بطاقة الاستحسان» باسم {studentName}!
          </p>
          <button
            type="button"
            onClick={onRetryQuiz}
            className="touch-target mt-3 inline-flex items-center gap-2 rounded-2xl bg-amber-500 px-5 py-2.5 text-sm font-black text-white active:scale-95"
          >
            <RotateCcw className="h-4 w-4" />
            <span>أعد التمارين الآن للحصول على 100%</span>
          </button>
        </div>
      )}

      {/* Next Lesson / Back to Subject Map Actions */}
      <div className="flex flex-col gap-3 sm:flex-row">
        {nextLesson && (
          <button
            type="button"
            onClick={() => onNextLesson(nextLesson)}
            className="glossy-btn-3d touch-target flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-blue-600 to-indigo-600 py-4 text-base font-black text-white"
          >
            <span>الدرس التالي: {nextLesson.title.slice(0, 28)}</span>
            <ArrowLeft className="h-5 w-5" />
          </button>
        )}
        <button
          type="button"
          onClick={onBackToMap}
          className="touch-target flex items-center justify-center rounded-2xl bg-white px-6 py-4 text-sm font-black text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700"
        >
          العودة لخريطة المادة
        </button>
      </div>
    </div>
  );
}
