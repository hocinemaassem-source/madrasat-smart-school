import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Pause, Play, ShieldCheck, WifiOff } from 'lucide-react';
import { packManager } from '../services/packManager';
import TeacherMascot from '../components/TeacherMascot';
import { voiceGuide } from '../services/voiceGuide';

/**
 * First-Launch Offline Pack Verification & Setup Screen:
 * Verifies real availability of all 8 Grade 3 PDF textbooks & 1,248 MP3 audio files
 * before marking the pack ready — zero simulated progress!
 */
export default function PackDownloadScreen({ packId = 'g3', onReady, onBack }) {
  const cfg = packManager.getPackConfig(packId);
  const [progress, setProgress] = useState({
    phase: 'checking',
    percent: 0,
    downloadedBytes: 0,
    totalBytes: Math.round((cfg?.estimatedMb || 60) * 1024 * 1024),
    filesDone: 0,
    totalFiles: (cfg?.audioCount || 1248) + (cfg?.pdfCount || 8),
    paused: false,
    message: 'جاري تجهيز قرية السنة الثالثة ابتدائي والتحقق من المواد الـ 8 والصوتيات...',
  });
  const [error, setError] = useState(null);

  useEffect(() => {
    voiceGuide.speakText(
      'جاري تجهيز قرية السنة الثالثة ابتدائي... مرة واحدة فقط، وبعدها تعمل المدرسة بدون إنترنت!',
      { lang: 'ar-SA' }
    );
    startVerificationOrDownload();
    return () => {
      packManager.cancelDownload();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packId]);

  const startVerificationOrDownload = async () => {
    setError(null);
    try {
      const res = await packManager.downloadPack(packId, (p) => setProgress(p));
      if (res?.status === 'installed') {
        voiceGuide.playSfx('fanfare');
        setTimeout(() => onReady(), res.partial ? 900 : 450);
      }
    } catch (err) {
      setError(
        err?.message ||
          'تعذّر التحقق من بعض الملفات الخارجية. يمكنك الدخول مباشرة والمذاكرة بالمحتوى المتوفر أوفلاين.'
      );
    }
  };

  const handleSkipOffline = async () => {
    voiceGuide.playSfx('tap');
    packManager.cancelDownload();
    await packManager.markOfflineCoreReady(packId, null, progress.filesDone || 0);
    onReady();
  };

  const togglePause = () => {
    voiceGuide.playSfx('tap');
    if (progress.paused) {
      packManager.resumeDownload();
      setProgress((p) => ({ ...p, paused: false, phase: 'verifying' }));
    } else {
      packManager.pauseDownload();
      setProgress((p) => ({ ...p, paused: true, phase: 'paused' }));
    }
  };

  const downloadedMb = (progress.downloadedBytes / (1024 * 1024)).toFixed(1);
  const totalMb = (progress.totalBytes / (1024 * 1024)).toFixed(1);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-sky-100 via-amber-50 to-emerald-100 p-4">
      <div className="w-full max-w-lg rounded-[2.2rem] bg-white p-6 shadow-2xl ring-4 ring-white">
        <div className="mb-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              packManager.cancelDownload();
              onBack();
            }}
            className="flex h-12 items-center gap-1 rounded-2xl bg-slate-100 px-3.5 text-sm font-extrabold text-slate-700"
          >
            <ArrowRight className="h-5 w-5" />
            <span>رجوع</span>
          </button>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
            <WifiOff className="h-3.5 w-3.5" />
            <span>تعمل 100% بدون إنترنت</span>
          </span>
        </div>

        <TeacherMascot
          mood={progress.phase === 'complete' ? 'cheering' : error ? 'encouraging' : 'explaining'}
          size="md"
          speechText="جاري تجهيز قرية السنة الثالثة ابتدائي... مرة واحدة فقط، وبعدها تعمل المدرسة بدون إنترنت!"
        />

        {/* Real Verification Progress Card */}
        <div className="mt-6 rounded-3xl bg-amber-50/90 p-5 ring-2 ring-amber-200">
          <div className="mb-2 flex items-center justify-between gap-2 text-sm font-black text-amber-950">
            <span className="leading-snug">{progress.message}</span>
            <span className="shrink-0 text-lg text-teal-700">{progress.percent}%</span>
          </div>

          <div className="h-5 w-full overflow-hidden rounded-full bg-white p-1 shadow-inner ring-1 ring-amber-200">
            <div
              className="h-full rounded-full bg-gradient-to-l from-emerald-500 via-teal-500 to-sky-500 transition-all duration-200"
              style={{ width: `${Math.max(4, progress.percent)}%` }}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-600">
            <span>
              📦 {downloadedMb} MB / {totalMb} MB
            </span>
            <span className="inline-flex items-center gap-1 text-teal-700">
              <ShieldCheck className="h-4 w-4" />
              <span>فحص فعلي للمواد الـ 8 والصوتيات</span>
            </span>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-2xl bg-rose-50 p-3.5 text-sm font-bold leading-relaxed text-rose-700 ring-1 ring-rose-200"
          >
            {error}
          </div>
        )}

        {/* Controls */}
        <div className="mt-5 flex flex-wrap gap-3">
          {progress.phase !== 'complete' && !error && (
            <>
              <button
                type="button"
                onClick={togglePause}
                className="glossy-btn-3d touch-target flex flex-1 items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 py-3.5 text-sm font-black text-white"
              >
                {progress.paused ? (
                  <>
                    <Play className="h-5 w-5" />
                    <span>استئناف</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-5 w-5" />
                    <span>إيقاف مؤقت</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleSkipOffline}
                className="glossy-btn-3d touch-target flex flex-1 items-center justify-center gap-2 rounded-2xl bg-teal-600 px-4 py-3.5 text-sm font-black text-white"
              >
                <span>دخول مباشر (أوفلاين)</span>
              </button>
            </>
          )}

          {error && (
            <>
              <button
                type="button"
                onClick={startVerificationOrDownload}
                className="glossy-btn-3d touch-target flex-1 rounded-2xl bg-amber-500 px-4 py-3.5 text-sm font-black text-white"
              >
                إعادة المحاولة ↻
              </button>
              <button
                type="button"
                onClick={handleSkipOffline}
                className="glossy-btn-3d touch-target flex-1 rounded-2xl bg-teal-600 px-4 py-3.5 text-sm font-black text-white"
              >
                دخول مباشر (أوفلاين)
              </button>
            </>
          )}

          {progress.phase === 'complete' && (
            <button
              type="button"
              onClick={onReady}
              className="glossy-btn-3d touch-target flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-emerald-500 to-teal-600 py-4 text-lg font-black text-white"
            >
              <CheckCircle2 className="h-6 w-6" />
              <span>ادخل قرية السنة الثالثة الآن! 🎉</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
