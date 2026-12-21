import React from 'react';
import { motion } from 'framer-motion';
import { Award, Lock, X } from 'lucide-react';
import { STICKERS_CATALOG } from '../data/stickers';
import { voiceGuide } from '../services/voiceGuide';

/**
 * Unlockable Sticker / Badge Album Modal
 */
export default function StickerAlbumModal({ profile, unlockedIds = new Set(), onClose }) {
  const count = STICKERS_CATALOG.filter((s) => unlockedIds.has(s.id)).length;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.92, y: 18 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.92, y: 18 }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[2.2rem] bg-[#FFF9F0] shadow-2xl ring-4 ring-amber-300"
      >
        {/* Header */}
        <div className="flex items-center justify-between bg-gradient-to-l from-purple-600 to-fuchsia-600 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Award className="h-7 w-7 text-amber-300" />
            <div>
              <h2 className="font-display text-xl font-black">
                ألبوم ملصقات {profile?.name || 'عبد الرحمان'} 🏆
              </h2>
              <p className="text-xs font-bold text-purple-100">
                جمعت {count} من {STICKERS_CATALOG.length} وساماً ذهبياً
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الألبوم"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/20 text-white active:scale-95"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Stickers Grid */}
        <div className="grid grid-cols-2 gap-3.5 overflow-y-auto p-5 sm:grid-cols-3">
          {STICKERS_CATALOG.map((st) => {
            const owned = unlockedIds.has(st.id);
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  voiceGuide.playSfx(owned ? 'success' : 'tap');
                  voiceGuide.speakText(
                    owned ? `وسام ${st.title}! ${st.desc}` : `لفتح وسام ${st.title}: ${st.desc}`,
                    { lang: 'ar-SA' }
                  );
                }}
                className={`flex flex-col items-center rounded-3xl border-2 p-4 text-center transition active:scale-95 ${
                  owned
                    ? 'border-amber-300 bg-white shadow-card'
                    : 'border-slate-200 bg-slate-100/80 opacity-75'
                }`}
              >
                <div
                  className={`mb-2.5 flex h-16 w-16 items-center justify-center rounded-full text-3xl shadow-inner ${
                    owned
                      ? `bg-gradient-to-b ${st.color} ring-4 ring-amber-200`
                      : 'bg-slate-200 grayscale'
                  }`}
                >
                  {owned ? st.emoji : <Lock className="h-7 w-7 text-slate-400" />}
                </div>
                <span className="text-sm font-black text-slate-800">{st.title}</span>
                <span className="mt-1 text-[11px] font-bold leading-snug text-slate-500">
                  {st.desc}
                </span>
              </button>
            );
          })}
        </div>
      </motion.div>
    </motion.div>
  );
}
