import React, { useRef, useState } from 'react';
import { CheckCircle2, Download, HardDrive, Upload } from 'lucide-react';
import { offlineStore } from '../../db/offlineStore';
import { voiceGuide } from '../../services/voiceGuide';

/**
 * One-Tap Offline JSON Backup & Restore Panel
 * Exports/imports all student profiles, lesson progress, spaced review queue,
 * study sessions, writing evaluations, certificates, and app settings.
 */
export default function BackupRestorePanel({ onRestored }) {
  const fileInputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null); // { ok, msg }

  const handleExport = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const payload = await offlineStore.exportFullBackup();
      const jsonStr = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const a = document.createElement('a');
      a.href = url;
      a.download = `madrasat-al-ikhwa-backup-${dateStamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      voiceGuide.playSfx('success');
      setStatus({
        ok: true,
        msg: `تم تصدير النسخة الاحتياطية بنجاح (${payload.coreData.profiles?.length || 0} تلاميذ، ${
          payload.coreData.progress?.length || 0
        } سجل درس) ✓`,
      });
    } catch (err) {
      setStatus({ ok: false, msg: err?.message || 'تعذّر تصدير النسخة الاحتياطية.' });
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatus(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await offlineStore.importFullBackup(parsed);
      voiceGuide.playSfx('success');
      setStatus({
        ok: true,
        msg: `تمت الاستعادة بنجاح! استُرجع ${res.importedRecords} سجلاً و${res.profilesCount} ملف تلميذ ✓`,
      });
      if (onRestored) await onRestored();
    } catch (err) {
      setStatus({
        ok: false,
        msg: err?.message || 'الملف المختار ليس نسخة احتياطية صالحة بصيغة JSON.',
      });
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <section
      data-testid="backup-restore-panel"
      className="blind-card rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700"
    >
      <div className="mb-2 flex items-center gap-2">
        <HardDrive className="h-5 w-5 text-blue-600 dark:text-blue-400" />
        <h2 className="font-display text-base font-black text-slate-900 dark:text-white">
          النسخ الاحتياطي والاستعادة (JSON) 💾
        </h2>
      </div>
      <p className="mb-4 text-xs font-bold leading-relaxed text-slate-600 dark:text-slate-300">
        احفظ نسخة من تقدّم آدم وعبد الرحمان وكل النجوم والتقييمات قبل تحديث التطبيق أو تغيير الهاتف، ثم استعدها بضغطة واحدة.
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          data-testid="export-backup-btn"
          disabled={busy}
          onClick={handleExport}
          className="touch-target flex items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3.5 text-sm font-black text-white shadow-sm active:scale-95 disabled:opacity-50"
        >
          <Download className="h-5 w-5" />
          <span>تصدير نسخة احتياطية JSON</span>
        </button>

        <button
          type="button"
          data-testid="import-backup-btn"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
          className="touch-target flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3.5 text-sm font-black text-white shadow-sm active:scale-95 disabled:opacity-50"
        >
          <Upload className="h-5 w-5" />
          <span>استعادة نسخة احتياطية JSON</span>
        </button>

        <input
          ref={fileInputRef}
          data-testid="import-backup-file-input"
          type="file"
          accept="application/json,.json"
          onChange={handleImportFile}
          className="hidden"
        />
      </div>

      {status && (
        <div
          data-testid="backup-status-msg"
          className={`mt-3 flex items-center gap-2 rounded-2xl p-3 text-xs font-extrabold ${
            status.ok
              ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
              : 'bg-red-50 text-red-800 dark:bg-red-950/60 dark:text-red-200'
          }`}
        >
          {status.ok && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
          <span>{status.msg}</span>
        </div>
      )}
    </section>
  );
}
