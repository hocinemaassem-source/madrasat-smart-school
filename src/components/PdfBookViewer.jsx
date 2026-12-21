import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { resolvePackAssetUrl } from '../services/packManager';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Offline PDF Textbook Viewer (powered by pdfjs-dist)
 * Resolves PDFs via packManager (Directory.Data/packs/g3/ on Android, local fallback in web preview).
 */
export default function PdfBookViewer({ book, initialPage = 1, onClose }) {
  const canvasRef = useRef(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [pageNum, setPageNum] = useState(Math.max(1, Number(initialPage) || 1));
  const [totalPages, setTotalPages] = useState(book?.totalPages || 1);
  const [scale, setScale] = useState(1.25);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    let loadedDoc = null;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const url = await resolvePackAssetUrl(book.pdf, 'g3');
        const loadingTask = pdfjsLib.getDocument({
          url,
          disableRange: false,
          disableStream: false,
        });
        loadedDoc = await loadingTask.promise;
        if (!active) {
          loadedDoc.destroy();
          return;
        }
        setPdfDoc(loadedDoc);
        setTotalPages(loadedDoc.numPages);
        setPageNum((p) => Math.min(Math.max(1, p), loadedDoc.numPages));
      } catch (err) {
        if (active) {
          setError(
            'لم يتم العثور على ملف الكتاب PDF محلياً. يمكنك تحميل حزمة السنة الثالثة من بوابة الولي للعمل بدون إنترنت.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
      if (loadedDoc) {
        try {
          loadedDoc.destroy();
        } catch (_) {}
      }
    };
  }, [book]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let renderTask = null;
    let cancelled = false;

    async function renderPage() {
      try {
        const page = await pdfDoc.getPage(pageNum);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
      } catch (_) {}
    }

    renderPage();
    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch (_) {}
      }
    };
  }, [pdfDoc, pageNum, scale]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/95 text-white">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 bg-slate-900 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الكتاب"
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800 text-white active:scale-95"
          >
            <X className="h-6 w-6" />
          </button>
          <div>
            <h2 className="text-sm font-black sm:text-base">{book?.title}</h2>
            <p className="text-[11px] font-bold text-slate-400">
              صفحة {pageNum} من {totalPages}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.75, +(s - 0.2).toFixed(2)))}
            aria-label="تصغير"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800"
          >
            <ZoomOut className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.4, +(s + 0.2).toFixed(2)))}
            aria-label="تكبير"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800"
          >
            <ZoomIn className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div className="flex flex-1 items-start justify-center overflow-auto bg-slate-800 p-4">
        {loading ? (
          <div className="my-auto text-center text-base font-extrabold text-amber-300">
            جاري فتح الكتاب المدرسي... 📖
          </div>
        ) : error ? (
          <div role="alert" className="my-auto max-w-md rounded-3xl bg-slate-900 p-6 text-center text-sm font-bold text-amber-200 ring-1 ring-amber-400/40">
            {error}
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            className="max-w-full rounded-xl bg-white shadow-2xl"
          />
        )}
      </div>

      {/* Bottom Page Navigation */}
      <div className="flex items-center justify-center gap-4 border-t border-slate-700 bg-slate-900 px-4 py-3">
        <button
          type="button"
          disabled={pageNum <= 1}
          onClick={() => setPageNum((p) => Math.max(1, p - 1))}
          className="touch-target flex items-center gap-1 rounded-2xl bg-teal-600 px-5 py-2.5 text-sm font-black text-white disabled:opacity-40"
        >
          <ChevronRight className="h-5 w-5" />
          <span>الصفحة السابقة</span>
        </button>

        <span className="text-sm font-extrabold text-amber-300">
          {pageNum} / {totalPages}
        </span>

        <button
          type="button"
          disabled={pageNum >= totalPages}
          onClick={() => setPageNum((p) => Math.min(totalPages, p + 1))}
          className="touch-target flex items-center gap-1 rounded-2xl bg-teal-600 px-5 py-2.5 text-sm font-black text-white disabled:opacity-40"
        >
          <span>الصفحة التالية</span>
          <ChevronLeft className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
