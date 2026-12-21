import React, { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { resolvePackAssetUrl } from '../services/packManager';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Offline PDF Textbook Viewer (powered by pdfjs-dist)
 * - Uses bundled Arabic cmaps (./cmaps/) and standard_fonts (./standard_fonts/)
 * - Works 100% offline on both Web and Capacitor Android APK without Range-request failures
 */
export default function PdfBookViewer({ book, initialPage = 1, onClose }) {
  const canvasRef = useRef(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [pageNum, setPageNum] = useState(Math.max(1, Number(initialPage) || 1));
  const [totalPages, setTotalPages] = useState(book?.totalPages || 1);
  const [scale, setScale] = useState(1.2);
  const [loading, setLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState(0);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    let loadedDoc = null;

    async function load() {
      setLoading(true);
      setLoadProgress(0);
      setError(null);

      try {
        const url = await resolvePackAssetUrl(book.pdf, 'g3');
        if (!url) throw new Error('Missing PDF path');

        const commonOpts = {
          cMapUrl: './cmaps/',
          cMapPacked: true,
          standardFontDataUrl: './standard_fonts/',
          disableAutoFetch: false,
          disableStream: Capacitor.isNativePlatform(),
          disableRange: Capacitor.isNativePlatform(),
        };

        try {
          const loadingTask = pdfjsLib.getDocument({
            url,
            ...commonOpts,
          });
          loadingTask.onProgress = ({ loaded, total }) => {
            if (active && total > 0) {
              setLoadProgress(Math.min(99, Math.round((loaded / total) * 100)));
            }
          };
          loadedDoc = await loadingTask.promise;
        } catch (_) {
          // Direct ArrayBuffer fallback (rock-solid inside Android WebViewLocalServer)
          const resp = await fetch(url);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const buf = await resp.arrayBuffer();
          if (!active) return;
          const fallbackTask = pdfjsLib.getDocument({
            data: new Uint8Array(buf),
            ...commonOpts,
          });
          loadedDoc = await fallbackTask.promise;
        }

        if (!active) {
          loadedDoc.destroy();
          return;
        }
        setLoadProgress(100);
        setPdfDoc(loadedDoc);
        setTotalPages(loadedDoc.numPages);
        setPageNum((p) => Math.min(Math.max(1, p), loadedDoc.numPages));
      } catch (err) {
        console.error('[PdfBookViewer] Failed to load PDF:', err);
        if (active) {
          setError(
            'تعذّر فتح ملف الكتاب المدرسي PDF. يرجى التحقق من سلامة حزمة السنة الثالثة من بوابة الولي.'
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
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الكتاب"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-800 text-white active:scale-95"
          >
            <X className="h-6 w-6" />
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-black sm:text-base">{book?.title}</h2>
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
          <div className="my-auto w-full max-w-xs text-center">
            <div className="text-base font-extrabold text-amber-300">
              جاري فتح الكتاب المدرسي... 📖 {loadProgress > 0 ? `${loadProgress}%` : ''}
            </div>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-700">
              <div
                className="h-full rounded-full bg-amber-400 transition-all duration-200"
                style={{ width: `${Math.max(8, loadProgress)}%` }}
              />
            </div>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="my-auto max-w-md rounded-3xl bg-slate-900 p-6 text-center text-sm font-bold text-amber-200 ring-1 ring-amber-400/40"
          >
            {error}
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            data-testid="pdf-page-canvas"
            className="max-w-full rounded-xl bg-white shadow-2xl"
          />
        )}
      </div>

      {/* Bottom Page Navigation */}
      <div className="flex items-center justify-center gap-3 border-t border-slate-700 bg-slate-900 px-3 py-3">
        <button
          type="button"
          disabled={pageNum <= 1}
          onClick={() => setPageNum((p) => Math.max(1, p - 1))}
          className="touch-target flex items-center gap-1 rounded-2xl bg-teal-600 px-4 py-2.5 text-sm font-black text-white disabled:opacity-40"
        >
          <ChevronRight className="h-5 w-5" />
          <span>السابقة</span>
        </button>

        <span className="text-sm font-extrabold text-amber-300">
          {pageNum} / {totalPages}
        </span>

        <button
          type="button"
          disabled={pageNum >= totalPages}
          onClick={() => setPageNum((p) => Math.min(totalPages, p + 1))}
          className="touch-target flex items-center gap-1 rounded-2xl bg-teal-600 px-4 py-2.5 text-sm font-black text-white disabled:opacity-40"
        >
          <span>التالية</span>
          <ChevronLeft className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
