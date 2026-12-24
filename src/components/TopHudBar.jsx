import React from 'react';
import { ArrowRight, Award, Star, Volume2, VolumeX } from 'lucide-react';
import { computeLevelFromXp } from '../data/stickers';

/**
 * Top HUD Bar for Grade 3 Courtyard and Subject Screens:
 * Student Avatar & Name, Stars count, XP & Level, Sticker Album button, and Back button.
 */
export default function TopHudBar({
  profile,
  onBack,
  backLabel = 'ساحة السنوات',
  onOpenAlbum,
  unlockedCount = 0,
  muted = false,
  onToggleMute,
  floating = true,
}) {
  const { level, xpInLevel, xpForNext } = computeLevelFromXp(profile?.xp || 0);
  const xpPercent = Math.min(100, Math.round((xpInLevel / xpForNext) * 100));

  return (
    <header
      className={`${
        floating
          ? 'absolute inset-x-0 top-0 z-40 px-2.5 pt-2.5'
          : 'sticky top-0 z-40 bg-[#FFF9F0]/95 px-3 py-2.5 backdrop-blur-md border-b border-amber-200/70'
      }`}
    >
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 rounded-3xl bg-white/92 px-2.5 py-1.5 shadow-glossy ring-2 ring-white/80 backdrop-blur-md">
        {/* Back button */}
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          className="flex h-12 min-w-[48px] items-center justify-center gap-1 rounded-2xl bg-teal-600 px-3 text-xs font-extrabold text-white shadow-md active:scale-95 transition sm:text-sm"
        >
          <ArrowRight className="h-5 w-5" />
          <span className="hidden sm:inline">{backLabel}</span>
        </button>

        {/* Student Avatar, Name & XP Level */}
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-gradient-to-b from-sky-100 to-amber-100 ring-2 ring-amber-400">
            <img
              src={profile?.avatar || './assets/art/avatar-boy.webp'}
              alt={profile?.name || 'عبد الرحمان'}
              className="h-full w-full object-contain pt-0.5"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-black leading-tight text-slate-800 sm:text-sm">
              {profile?.name || 'عبد الرحمان'}
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="shrink-0 rounded-full bg-indigo-100 px-1.5 py-0.5 text-[9px] font-black text-indigo-800">
                م{level}
              </span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-amber-400 to-emerald-500 transition-all duration-500"
                  style={{ width: `${xpPercent}%` }}
                />
              </div>
              <span className="text-[9px] font-extrabold text-slate-600">{profile?.xp || 0}</span>
            </div>
          </div>
        </div>

        {/* Stars + Sticker Album + Sound */}
        <div className="flex items-center gap-1.5">
          <div
            className="flex h-11 items-center gap-1 rounded-2xl bg-amber-100 px-2.5 font-extrabold text-amber-900 ring-1 ring-amber-300"
            title="النجوم الذهبية"
          >
            <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
            <span className="text-sm">{profile?.stars || 0}</span>
          </div>

          <button
            type="button"
            onClick={onOpenAlbum}
            aria-label="ألبوم الملصقات والأوسمة"
            className="relative flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-2xl bg-gradient-to-b from-purple-500 to-fuchsia-600 px-2.5 text-white shadow-md active:scale-95 transition"
          >
            <Award className="h-5 w-5" />
            <span className="hidden text-xs font-extrabold sm:inline">الألبوم</span>
            {unlockedCount > 0 && (
              <span className="absolute -left-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-black text-amber-950 ring-2 ring-white">
                {unlockedCount}
              </span>
            )}
          </button>

          {onToggleMute && (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-700 active:scale-95 transition"
            >
              {muted ? <VolumeX className="h-5 w-5 text-rose-500" /> : <Volume2 className="h-5 w-5 text-teal-700" />}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
