import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Search, AlertCircle } from 'lucide-react';
import { voiceGuide } from '../../services/voiceGuide';
import { packManager } from '../../services/packManager';
import AccessibilityQuickBar from '../accessibility/AccessibilityQuickBar';

// Approved Algerian Ministry (ONPS) Grade 3 PDF Textbooks (8 subjects, NO French / PE)
export const ONPS_PDF_BOOKS = [
  {
    id: 'arabic',
    title: 'كتاب اللغة العربية (القراءة)',
    category: 'اللغة العربية',
    pdf: './books/arabic.pdf',
    pdfFileName: 'arabic.pdf',
    totalPages: 144,
    icon: '📖',
    color: 'from-teal-600 to-emerald-700',
  },
  {
    id: 'activity',
    title: 'كراس النشاطات — اللغة العربية',
    category: 'اللغة العربية',
    pdf: './books/activity.pdf',
    pdfFileName: 'activity.pdf',
    totalPages: 96,
    icon: '✍️',
    color: 'from-emerald-600 to-green-700',
  },
  {
    id: 'math',
    title: 'كتاب الرياضيات',
    category: 'الرياضيات',
    pdf: './books/math.pdf',
    pdfFileName: 'math.pdf',
    totalPages: 128,
    icon: '🔢',
    color: 'from-orange-500 to-amber-600',
  },
  {
    id: 'math_activity',
    title: 'دفتر الأنشطة — الرياضيات',
    category: 'الرياضيات',
    pdf: './books/math_activity.pdf',
    pdfFileName: 'math_activity.pdf',
    totalPages: 96,
    icon: '📐',
    color: 'from-amber-600 to-orange-700',
  },
  {
    id: 'science',
    title: 'كتاب التربية العلمية والتكنولوجية',
    category: 'التربية العلمية',
    pdf: './books/science.pdf',
    pdfFileName: 'science.pdf',
    totalPages: 96,
    icon: '🔬',
    color: 'from-sky-500 to-blue-700',
  },
  {
    id: 'islamic',
    title: 'كتاب التربية الإسلامية',
    category: 'التربية الإسلامية',
    pdf: './books/islamic.pdf',
    pdfFileName: 'islamic.pdf',
    totalPages: 80,
    icon: '🕌',
    color: 'from-emerald-600 to-teal-700',
  },
  {
    id: 'civic',
    title: 'كتاب التربية المدنية',
    category: 'التربية المدنية',
    pdf: './books/civic.pdf',
    pdfFileName: 'civic.pdf',
    totalPages: 64,
    icon: '🏛️',
    color: 'from-green-600 to-emerald-700',
  },
  {
    id: 'history_geo',
    title: 'كتاب التاريخ والجغرافيا',
    category: 'التاريخ والجغرافيا',
    pdf: './books/history_geo.pdf',
    pdfFileName: 'history_geo.pdf',
    totalPages: 112,
    icon: '🗺️',
    color: 'from-amber-700 to-yellow-700',
  },
  {
    id: 'english',
    title: 'كتاب اللغة الإنجليزية (My Book of English)',
    category: 'اللغة الإنجليزية',
    pdf: './books/english.pdf',
    pdfFileName: 'english.pdf',
    totalPages: 64,
    icon: '🇬🇧',
    color: 'from-blue-600 to-indigo-700',
  },
];

/**
 * Integrated Offline PDF Library (مكتبة الكتب المدرسية الرسمية — تحقق فعلي أوفلاين 100%)
 */
export default function OfflinePdfLibraryScreen({ onOpenPdf }) {
  const [query, setQuery] = useState('');
  const [availability, setAvailability] = useState({});

  useEffect(() => {
    let active = true;
    async function checkBooks() {
      const results = await Promise.all(
        ONPS_PDF_BOOKS.map(async (book) => {
          const probe = await packManager._probeBundledFile(book.pdf);
          return [book.id, probe.ok];
        })
      );
      if (active) {
        setAvailability(Object.fromEntries(results));
      }
    }
    checkBooks();
    return () => {
      active = false;
    };
  }, []);

  const readyCount = useMemo(
    () => ONPS_PDF_BOOKS.filter((b) => availability[b.id] === true).length,
    [availability]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ONPS_PDF_BOOKS;
    return ONPS_PDF_BOOKS.filter(
      (b) => b.title.toLowerCase().includes(q) || b.category.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div
      dir="rtl"
      data-testid="pdf-library-screen"
      className="min-h-dvh bg-[#F8FAFC] pb-28 text-slate-900 dark:bg-[#0F172A] dark:text-slate-100"
    >
      {/* Header */}
      <header className="bg-gradient-to-l from-blue-600 to-teal-600 px-4 pb-6 pt-5 text-white shadow-lg">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-xs font-black">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>
                {readyCount === ONPS_PDF_BOOKS.length
                  ? `${ONPS_PDF_BOOKS.length} كتب مدرسية رسمية ONPS • تعمل بدون إنترنت 100%`
                  : `${readyCount} من ${ONPS_PDF_BOOKS.length} كتب جاهزة أوفلاين محلياً`}
              </span>
            </span>
            <h1 className="mt-2 font-display text-2xl font-black">مكتبة الكتب المدرسية PDF 📚</h1>
            <p className="text-xs font-bold text-white/85">
              تصفّح جميع كتب وكراريس السنة الثالثة ابتدائي في أي وقت
            </p>
          </div>
          <AccessibilityQuickBar compact />
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-5">
        {/* Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن كتاب (مثال: الرياضيات، القراءة، المدنية)..."
            className="min-h-[52px] w-full rounded-2xl border-2 border-slate-200 bg-white pr-12 pl-4 text-sm font-bold text-slate-900 shadow-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        {/* Books Grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {filtered.map((book) => {
            const status = availability[book.id];
            const isReady = status === true;
            const isMissing = status === false;
            return (
              <button
                key={book.id}
                type="button"
                data-testid={`library-book-${book.id}`}
                onClick={() => {
                  voiceGuide.playSfx('tap');
                  onOpenPdf(book, 1);
                }}
                className="group flex items-center gap-3.5 rounded-3xl bg-white p-4 text-right shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:ring-blue-400 active:scale-98 dark:bg-slate-800 dark:ring-slate-700"
              >
                <div
                  className={`flex h-16 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b ${book.color} text-3xl text-white shadow-md`}
                >
                  {book.icon}
                </div>

                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-black text-blue-700 dark:text-blue-300">
                    {book.category}
                  </span>
                  <h2 className="mt-0.5 line-clamp-2 text-sm font-black leading-snug text-slate-900 dark:text-white">
                    {book.title}
                  </h2>
                  <div
                    className={`mt-1.5 flex items-center gap-2 text-[11px] font-bold ${
                      isMissing
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {isMissing ? (
                      <AlertCircle className="h-3.5 w-3.5" />
                    ) : (
                      <BookOpen className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {isReady
                        ? `${book.totalPages} صفحة • جاهز أوفلاين`
                        : isMissing
                          ? `${book.totalPages} صفحة • غير متوفر محلياً`
                          : `${book.totalPages} صفحة • جاري التحقق...`}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </main>
    </div>
  );
}
