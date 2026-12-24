import React, { useState } from 'react';
import { Download, RefreshCw, ShieldAlert, WifiOff, Wrench } from 'lucide-react';
import { APP_VERSION, openUpdateUrl } from '../services/remoteControl';
import { ART_ASSETS } from '../data/gradesRegistry';

/**
 * Full-Screen Unbypassable Force Update / Remote Maintenance Lock Overlay
 * - Supports maintenanceMode + maintenanceMessage, forceLock, and minVersion update lock
 * - Renders above all routes (z-[100]) in strict Arabic RTL mobile-friendly layout (0px overflow on 360px)
 */
export default function ForceUpdateLockScreen({
  config,
  lockReason = null,
  onRecheck,
  checking = false,
  recheckNote = '',
}) {
  const [opening, setOpening] = useState(false);

  const isMaintenance = lockReason === 'maintenance' || config?.maintenanceMode === true;
  const isManualForce = lockReason === 'force' || config?.forceLock === true;

  const badgeText = isMaintenance
    ? 'التطبيق في صيانة مؤقتة'
    : isManualForce
      ? 'التطبيق متوقف مؤقتاً'
      : 'تحديث إلزامي للتطبيق';

  const title = isMaintenance
    ? 'صيانة مؤقتة للتطبيق'
    : config?.title || 'تحديث جديد متوفر';

  const message = isMaintenance
    ? config?.maintenanceMessage || 'التطبيق في صيانة مؤقتة، سنعود للعمل قريباً إن شاء الله.'
    : config?.message ||
      'يرجى تحميل وتثبيت التحديث الجديد لمواصلة استخدام تطبيق مدرسة أم عبد الرحمان.';

  const requiredVersion = config?.minVersion || config?.latestVersion || APP_VERSION;
  const latestVersion = config?.latestVersion || requiredVersion;
  const updateUrl =
    config?.updateUrl ||
    'https://github.com/hocinemaassem-source/madrasat-smart-school/releases/latest';

  const handleDownload = async () => {
    setOpening(true);
    try {
      await openUpdateUrl(updateUrl);
    } finally {
      setTimeout(() => setOpening(false), 600);
    }
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="force-update-title"
      data-testid="force-update-lock-screen"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-y-auto overflow-x-hidden bg-gradient-to-b from-teal-900 via-slate-900 to-slate-950 p-4 text-white"
    >
      <div className="w-full max-w-md rounded-[2.2rem] bg-white p-6 text-center text-slate-800 shadow-2xl ring-4 ring-amber-400">
        {/* Top Icon + Teacher Mascot */}
        <div className="mb-3 flex flex-col items-center">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-4 py-1 text-xs font-black text-amber-900">
            {isMaintenance ? (
              <Wrench className="h-4 w-4 text-amber-600" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-amber-600" />
            )}
            <span>{badgeText}</span>
          </div>

          <img
            src={ART_ASSETS.teacherEncouraging}
            alt="المعلمة أم عبد الرحمان"
            className="h-28 w-28 animate-float-slow object-contain drop-shadow-lg"
          />
        </div>

        <h1
          id="force-update-title"
          className="font-display text-2xl font-black leading-snug text-teal-950"
        >
          {title}
        </h1>

        <p className="mt-2.5 text-sm font-bold leading-relaxed text-slate-600 sm:text-base">
          {message}
        </p>

        {/* Version Comparison Box */}
        <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200">
          <div className="rounded-xl bg-white p-2.5 shadow-sm">
            <div className="text-[11px] font-bold text-slate-500">الإصدار الحالي</div>
            <div dir="ltr" className="mt-0.5 font-display text-lg font-black text-rose-600">
              v{APP_VERSION}
            </div>
          </div>
          <div className="rounded-xl bg-white p-2.5 shadow-sm">
            <div className="text-[11px] font-bold text-slate-500">
              {isMaintenance || isManualForce ? 'أحدث إصدار' : 'الإصدار المطلوب'}
            </div>
            <div dir="ltr" className="mt-0.5 font-display text-lg font-black text-emerald-600">
              v{isMaintenance || isManualForce ? latestVersion : requiredVersion}
            </div>
          </div>
        </div>

        {recheckNote && (
          <div
            role="status"
            data-testid="force-update-status"
            className="mt-4 flex items-center justify-center gap-1.5 rounded-2xl bg-amber-50 px-3.5 py-2.5 text-xs font-extrabold text-amber-900 ring-1 ring-amber-200"
          >
            <WifiOff className="h-4 w-4 shrink-0 text-amber-600" />
            <span>{recheckNote}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-6 flex flex-col gap-3">
          {!isMaintenance && (
            <button
              type="button"
              data-testid="download-update-btn"
              disabled={opening}
              onClick={handleDownload}
              className="glossy-btn-3d touch-target flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-teal-600 to-emerald-600 px-5 py-4 text-base font-black text-white disabled:opacity-70"
            >
              <Download className="h-5 w-5" />
              <span>تحميل التحديث الآن</span>
            </button>
          )}

          <button
            type="button"
            data-testid="recheck-update-btn"
            disabled={checking}
            onClick={onRecheck}
            className="touch-target flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-slate-200 bg-slate-100 px-5 py-3.5 text-sm font-black text-slate-700 transition hover:bg-slate-200 active:scale-98 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'جارٍ التحقق...' : 'التحقق مرة أخرى'}</span>
          </button>
        </div>

        <p className="mt-4 text-[11px] font-bold text-slate-400">
          مدرسة أم عبد الرحمان • جميع بيانات التلاميذ وتقدمهم محفوظة بأمان
        </p>
      </div>
    </div>
  );
}
