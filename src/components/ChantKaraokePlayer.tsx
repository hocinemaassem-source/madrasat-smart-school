import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Music, Pause, Play, RotateCcw, Volume2, AlertCircle } from 'lucide-react';
import chantsData from '../data/chants_timestamps.json';
import { voiceGuide } from '../services/voiceGuide';
import { useAccessibility } from './accessibility/AccessibilityContext';
import SafeImage from './SafeImage';
import { resolveChantScenes } from '../utils/visualEngine';

export interface ChantLine {
  start: number | null;
  end: number | null;
  text: string;
}

export interface ChantItem {
  id: string;
  title: string;
  subject: string;
  audioPath: string;
  lines: ChantLine[];
}

interface ChantKaraokePlayerProps {
  initialSubject?: string;
  initialChantId?: string;
  onBack?: () => void;
}

const SUBJECT_LABELS: Record<string, { label: string; pill: string }> = {
  all: { label: 'الكل', pill: 'from-slate-600 to-slate-800' },
  arabic: { label: 'العربية', pill: 'from-teal-500 to-emerald-600' },
  islamic: { label: 'الإسلامية', pill: 'from-emerald-500 to-teal-700' },
  english: { label: 'الإنجليزية', pill: 'from-blue-500 to-indigo-600' },
  music_art: { label: 'الموسيقى', pill: 'from-fuchsia-500 to-purple-600' },
};

const SPEED_OPTIONS = [
  { value: 0.85, label: '0.85x' },
  { value: 1.0, label: '1.0x' },
];

const FLOATING_NOTES = [
  { symbol: '♪', left: '12%', bottom: '10%', delay: '0s', dur: '4.4s' },
  { symbol: '♫', left: '28%', bottom: '16%', delay: '1.1s', dur: '4.8s' },
  { symbol: '♩', left: '48%', bottom: '8%', delay: '2.0s', dur: '4.2s' },
  { symbol: '♪', left: '66%', bottom: '14%', delay: '0.7s', dur: '5.0s' },
  { symbol: '♫', left: '84%', bottom: '12%', delay: '1.7s', dur: '4.6s' },
];

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

/**
 * Cinematic Karaoke Player (3D Pixar Scenes + 3D Candy UI, 360px RTL safe)
 * - Displays 3 sequential WebP scenes from ./assets/chants/ with smart fallback to theme backgrounds
 * - Smooth crossfade + GPU Ken Burns + gentle music notes (paused on visibilitychange)
 * - Syncs lyric highlighting with audio.currentTime from src/data/chants_timestamps.json
 *   with automatic audio.duration fallback
 * - Clear 3D controls with 0.85x and 1.0x playback speeds wired to central voiceGuide
 * - Disables motion/effects/backgrounds automatically in Autism Calm Mode (#FAF6F0)
 */
export default function ChantKaraokePlayer({
  initialSubject = 'all',
  initialChantId,
  onBack,
}: ChantKaraokePlayerProps) {
  const { autismMode } = useAccessibility();
  const chants = chantsData as ChantItem[];
  const [subjectFilter, setSubjectFilter] = useState<string>(initialSubject);
  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialChantId && chants.some((c) => c.id === initialChantId)) return initialChantId;
    return chants[0]?.id || '';
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [audioMissing, setAudioMissing] = useState(false);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [pageHidden, setPageHidden] = useState(
    typeof document !== 'undefined' ? document.visibilityState !== 'visible' : false
  );

  // Pause visuals & animations when tab/app goes to background
  useEffect(() => {
    const onVisibilityChange = () => {
      setPageHidden(document.visibilityState !== 'visible');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (audioRef.current) {
        try {
          audioRef.current.pause();
        } catch {
          // ignore
        }
      }
      voiceGuide.stop();
    };
  }, []);

  const filteredChants = useMemo(() => {
    if (subjectFilter === 'all') return chants;
    return chants.filter((c) => c.subject === subjectFilter);
  }, [chants, subjectFilter]);

  const activeChant = useMemo(() => {
    return (
      filteredChants.find((c) => c.id === selectedId) ||
      filteredChants[0] ||
      chants[0]
    );
  }, [filteredChants, selectedId, chants]);

  const chantVisuals = useMemo(() => resolveChantScenes(activeChant), [activeChant]);

  // Crossfade between 3 scenes every 6.5s when active (disabled in Autism Mode or hidden tab)
  useEffect(() => {
    setSceneIdx(0);
    if (autismMode || pageHidden) return;
    const timer = window.setInterval(() => {
      setSceneIdx((prev) => (prev + 1) % 3);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [activeChant?.id, autismMode, pageHidden]);

  // Resolve relative ./audio/chants/... for Vite/Capacitor offline bundles
  const resolvedAudioSrc = useMemo(() => {
    if (!activeChant?.audioPath) return '';
    return activeChant.audioPath.startsWith('/')
      ? `.${activeChant.audioPath}`
      : activeChant.audioPath;
  }, [activeChant]);

  // Compute effective timestamps: exact if provided, otherwise evenly distributed across audio.duration
  const computedLines = useMemo(() => {
    const lines = activeChant?.lines || [];
    if (lines.length === 0) return [];
    const hasExact = lines.every(
      (l) => typeof l.start === 'number' && typeof l.end === 'number'
    );
    if (hasExact) {
      return lines.map((l) => ({
        text: l.text,
        start: l.start as number,
        end: l.end as number,
      }));
    }
    const effectiveDur = duration > 0 ? duration : lines.length * 4;
    const step = effectiveDur / lines.length;
    return lines.map((l, idx) => ({
      text: l.text,
      start: idx * step,
      end: (idx + 1) * step,
    }));
  }, [activeChant, duration]);

  const activeLineIndex = useMemo(() => {
    if (!isPlaying && currentTime === 0) return -1;
    return computedLines.findIndex(
      (l, idx) =>
        currentTime >= l.start &&
        (currentTime < l.end || idx === computedLines.length - 1)
    );
  }, [computedLines, currentTime, isPlaying]);

  // Apply playbackRate (0.85x / 1.0x) to HTMLAudioElement
  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      try {
        el.playbackRate = playbackRate;
      } catch {
        // ignore
      }
    }
  }, [playbackRate, resolvedAudioSrc]);

  // Reset audio state when switching chants
  useEffect(() => {
    voiceGuide.stop();
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setAudioMissing(false);
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
      el.playbackRate = playbackRate;
      el.load();
    }
  }, [resolvedAudioSrc]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el || audioMissing) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      try {
        // Prevent any audio overlap with central AudioManager (voiceGuide)
        voiceGuide.stop();
        el.playbackRate = playbackRate;
        await el.play();
        setIsPlaying(true);
      } catch {
        setAudioMissing(true);
        setIsPlaying(false);
      }
    }
  };

  const handleRestart = () => {
    const el = audioRef.current;
    if (!el || audioMissing) return;
    el.currentTime = 0;
    setCurrentTime(0);
  };

  const handleSeekToLine = (startSec: number) => {
    const el = audioRef.current;
    if (!el || audioMissing) return;
    voiceGuide.stop();
    el.currentTime = startSec;
    setCurrentTime(startSec);
    if (!isPlaying) {
      el.playbackRate = playbackRate;
      void el.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  };

  const handleSpeakLine = (text: string) => {
    if (audioRef.current && isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
    const isEnglish = activeChant?.subject === 'english';
    voiceGuide.speakText(text, {
      lang: isEnglish ? 'en-US' : 'ar-SA',
      rate: playbackRate,
      userInitiated: true,
    });
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      dir="rtl"
      data-testid="chant-karaoke-player"
      className={`min-h-dvh w-full max-w-full overflow-x-hidden px-3 pb-24 pt-4 ${
        autismMode
          ? 'bg-[#FAF6F0] text-slate-800'
          : 'bg-gradient-to-b from-fuchsia-50 via-[#FFF9F0] to-amber-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950'
      }`}
    >
      <div className="mx-auto w-full max-w-2xl">
        {/* Top Header */}
        <header
          className={`mb-4 flex items-center justify-between gap-2 rounded-3xl p-3 ${
            autismMode
              ? 'border border-[#E6E0D4] bg-white shadow-sm'
              : 'candy-card-3d border-2 border-white/90 bg-white/95 dark:border-slate-700 dark:bg-slate-800'
          }`}
        >
          {onBack ? (
            <button
              type="button"
              onClick={() => {
                audioRef.current?.pause();
                voiceGuide.stop();
                onBack();
              }}
              className="flex min-h-[48px] items-center gap-1.5 rounded-2xl bg-purple-100 px-3.5 py-2 text-xs font-black text-purple-800 transition active:scale-95 dark:bg-purple-900/50 dark:text-purple-200"
            >
              <ArrowRight className="h-4 w-4" />
              <span>رجوع</span>
            </button>
          ) : (
            <div className="w-12" />
          )}

          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-500 to-purple-600 text-white shadow-md">
              <Music className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate font-display text-sm font-black text-slate-900 dark:text-white sm:text-base">
                الأناشيد والكاريوكي 🎵
              </h1>
              <p className="truncate text-[11px] font-bold text-slate-500 dark:text-slate-400">
                استمع وردّد مع تظليل الكلمات
              </p>
            </div>
          </div>
          <div className="w-8 sm:w-12" />
        </header>

        {/* Subject Filter Pills */}
        <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto pb-1">
          {Object.entries(SUBJECT_LABELS).map(([key, info]) => {
            const active = subjectFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSubjectFilter(key)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-black transition ${
                  active
                    ? autismMode
                      ? 'bg-[#2F5D50] text-white'
                      : `bg-gradient-to-l ${info.pill} text-white shadow-md`
                    : 'bg-white text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700'
                }`}
              >
                {info.label}
              </button>
            );
          })}
        </div>

        {/* Chant Selector Strip */}
        <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto pb-1">
          {filteredChants.map((c) => {
            const selected = activeChant?.id === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                className={`shrink-0 rounded-2xl border-2 px-3 py-2 text-xs font-black transition ${
                  autismMode ? '' : 'candy-card-3d'
                } ${
                  selected
                    ? 'border-amber-400 bg-gradient-to-b from-amber-100 to-amber-50 text-slate-900'
                    : 'border-white bg-white/90 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {c.title}
              </button>
            );
          })}
        </div>

        {/* Main Karaoke Card */}
        {activeChant && (
          <section
            className={`rounded-3xl p-3.5 sm:p-4 ${
              autismMode
                ? 'border border-[#E6E0D4] bg-white shadow-sm'
                : 'candy-card-3d border-2 border-white/95 bg-white/95 dark:border-slate-700 dark:bg-slate-800'
            }`}
          >
            {/* Cinematic 3-Scene Crossfade Stage */}
            {!autismMode ? (
              <div
                className={`relative mb-4 aspect-[16/9] w-full overflow-hidden rounded-2xl border-2 border-amber-200/80 bg-[#FFF9F0] shadow-md ${
                  pageHidden ? 'motion-paused' : ''
                }`}
              >
                {chantVisuals.scenes.map((scene, idx) => (
                  <div
                    key={`${activeChant.id}-scene-${idx}`}
                    aria-hidden={idx !== sceneIdx}
                    className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
                      idx === sceneIdx ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    <SafeImage
                      src={scene.src}
                      fallbackSrc={scene.fallbackSrc}
                      alt={activeChant.title}
                      className="motion-bg-layer ken-burns-active h-full w-full object-cover object-center"
                    />
                  </div>
                ))}

                {/* Gradient overlay for readability */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-900/15 to-transparent"
                />

                {/* Soft Floating Musical Notes */}
                <div aria-hidden="true" className="ambient-effect-layer pointer-events-none absolute inset-0 overflow-hidden">
                  {FLOATING_NOTES.map((note, idx) => (
                    <span
                      key={`note-${idx}`}
                      className="chant-note-float absolute select-none text-lg font-black text-amber-200 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]"
                      style={{
                        left: note.left,
                        bottom: note.bottom,
                        animationDelay: note.delay,
                        animationDuration: note.dur,
                      }}
                    >
                      {note.symbol}
                    </span>
                  ))}
                </div>

                {/* Scene indicator dots */}
                <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-slate-900/45 px-2 py-1 backdrop-blur-sm">
                  {[0, 1, 2].map((dot) => (
                    <span
                      key={dot}
                      className={`h-2 w-2 rounded-full transition-all ${
                        dot === sceneIdx ? 'w-4 bg-amber-300' : 'bg-white/60'
                      }`}
                    />
                  ))}
                </div>

                {/* 3D Gold Title Sticker */}
                <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-2">
                  <h2 className="lesson-title-gold-3d max-w-full break-words rounded-2xl px-3 py-1.5 font-display text-sm font-black sm:text-lg">
                    {activeChant.title}
                  </h2>
                  <span className="shrink-0 rounded-full border border-white/80 bg-white/90 px-2.5 py-0.5 text-[11px] font-black text-purple-800 shadow">
                    {SUBJECT_LABELS[activeChant.subject]?.label || activeChant.subject}
                  </span>
                </div>
              </div>
            ) : (
              <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-[#E6E0D4] bg-[#FAF6F0] p-3">
                <h2 className="break-words font-display text-base font-black text-slate-800 sm:text-lg">
                  {activeChant.title}
                </h2>
                <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-black text-[#2F5D50] ring-1 ring-[#DCE4DE]">
                  {SUBJECT_LABELS[activeChant.subject]?.label || activeChant.subject}
                </span>
              </div>
            )}

            {/* Hidden Audio Element */}
            <audio
              ref={audioRef}
              src={resolvedAudioSrc}
              preload="metadata"
              onLoadedMetadata={(e) => {
                setDuration(e.currentTarget.duration || 0);
                e.currentTarget.playbackRate = playbackRate;
                setAudioMissing(false);
              }}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onEnded={() => setIsPlaying(false)}
              onError={() => {
                setAudioMissing(true);
                setIsPlaying(false);
              }}
            />

            {/* Friendly Offline Message when MP3 is not uploaded yet */}
            {audioMissing && (
              <div
                data-testid="chant-missing-audio-notice"
                className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-right dark:border-amber-700/60 dark:bg-amber-950/40"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
                <div className="min-w-0 flex-1 text-xs font-bold leading-relaxed text-amber-900 dark:text-amber-200">
                  ملف الصوت غير مضاف بعد ({activeChant.audioPath}). يمكنك قراءة الأبيات أو الضغط على أي سطر للاستماع بالنطق الصوتي!
                </div>
              </div>
            )}

            {/* 3D Playback Controls with 0.85x / 1.0x Speed Selector */}
            <div className="mb-4 rounded-2xl bg-[#FFF9F0] p-3 ring-1 ring-amber-200/80 dark:bg-slate-900/60 dark:ring-slate-700">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={audioMissing}
                    onClick={togglePlay}
                    className={`glossy-btn-3d flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-2xl px-4 text-xs font-black text-white ${
                      audioMissing
                        ? 'cursor-not-allowed bg-slate-300 dark:bg-slate-700'
                        : 'bg-gradient-to-l from-fuchsia-500 to-purple-600'
                    }`}
                  >
                    {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                    <span>{isPlaying ? 'إيقاف' : 'تشغيل'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={audioMissing}
                    onClick={handleRestart}
                    aria-label="إعادة من البداية"
                    className="glossy-btn-3d flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-700 ring-1 ring-slate-200 active:scale-95 disabled:opacity-40 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                </div>

                {/* Speed 0.85x / 1.0x */}
                <div className="flex items-center gap-1.5">
                  {SPEED_OPTIONS.map((opt) => {
                    const active = playbackRate === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setPlaybackRate(opt.value)}
                        aria-label={`سرعة التشغيل ${opt.label}`}
                        className={`rounded-xl px-2.5 py-1.5 text-xs font-black transition active:scale-95 ${
                          active
                            ? 'bg-amber-500 text-white shadow-sm'
                            : 'bg-white text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                  <span className="mr-1 text-xs font-black tabular-nums text-slate-600 dark:text-slate-300">
                    {formatTime(currentTime)} / {formatTime(duration)}
                  </span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-amber-100 dark:bg-slate-700">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-amber-400 via-fuchsia-500 to-purple-600 transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Synchronized Lyrics Lines */}
            <div
              dir={activeChant.subject === 'english' ? 'ltr' : 'rtl'}
              className="space-y-2.5"
            >
              {computedLines.map((line, idx) => {
                const isActive = idx === activeLineIndex;
                return (
                  <div
                    key={`${activeChant.id}-line-${idx}`}
                    className={`flex items-center justify-between gap-2 rounded-2xl border-2 px-3.5 py-3 transition-all ${
                      isActive
                        ? 'scale-[1.01] border-amber-400 bg-gradient-to-l from-amber-100 via-amber-50 to-white shadow-md dark:border-amber-500 dark:from-amber-900/40 dark:to-slate-800'
                        : 'border-slate-100 bg-slate-50/70 hover:bg-slate-100/80 dark:border-slate-700 dark:bg-slate-900/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        audioMissing
                          ? handleSpeakLine(line.text)
                          : handleSeekToLine(line.start)
                      }
                      className={`min-w-0 flex-1 break-words text-sm font-black leading-relaxed sm:text-base ${
                        activeChant.subject === 'english' ? 'text-left' : 'text-right'
                      } ${
                        isActive
                          ? 'text-amber-950 dark:text-amber-200'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {line.text}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSpeakLine(line.text)}
                      aria-label="استماع للسطر"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-purple-600 shadow-sm ring-1 ring-slate-200 active:scale-95 dark:bg-slate-800 dark:text-purple-300 dark:ring-slate-700"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
