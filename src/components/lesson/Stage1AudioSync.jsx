import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import { resolvePackAssetUrl } from '../../services/packManager';
import { voiceGuide } from '../../services/voiceGuide';
import { buildSyncedSegments } from './lessonDataBuilder';
import { ART_ASSETS } from '../../data/gradesRegistry';

const SPEED_OPTIONS = [
  { value: 0.85, label: '0.85x بطيء' },
  { value: 1.0, label: '1x عادي' },
  { value: 1.15, label: '1.15x سريع' },
];

/**
 * Stage 1 — الاستماع والمتابعة (Audio-Text Sync)
 * - Plays local bundled MP3 with play/pause/restart and 0.85x / 1x / 1.15x speed controls.
 * - Highlights sentences in real-time using JSON timestamps or duration-based fallback.
 * - Falls back cleanly to Arabic TTS with timed sentence highlighting if MP3 is unavailable.
 */
export default function Stage1AudioSync({ lesson, building, onCompleteStage }) {
  const segments = useMemo(() => buildSyncedSegments(lesson), [lesson]);
  const audioRef = useRef(null);
  const ttsTimerRef = useRef(null);

  const [speed, setSpeed] = useState(1.0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [mode, setMode] = useState('mp3'); // 'mp3' | 'tts'
  const [hasListened, setHasListened] = useState(false);
  const [statusNote, setStatusNote] = useState('');

  // Resolve local offline MP3 URL cleanly
  useEffect(() => {
    let cancelled = false;
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setActiveIndex(0);
    setStatusNote('');
    voiceGuide.stop();

    async function setupAudio() {
      const audioEl = audioRef.current;
      if (!audioEl) return;

      if (lesson?.audioFile) {
        const resolved = await resolvePackAssetUrl(lesson.audioFile, 'g3');
        if (cancelled) return;
        if (resolved) {
          setMode('mp3');
          audioEl.src = resolved;
          audioEl.load();
          return;
        }
      }
      if (!cancelled) {
        setMode('tts');
      }
    }

    setupAudio();

    return () => {
      cancelled = true;
      if (ttsTimerRef.current) clearInterval(ttsTimerRef.current);
      if (audioRef.current) {
        try {
          audioRef.current.pause();
        } catch (_) {}
      }
      voiceGuide.stop();
    };
  }, [lesson?.id, lesson?.audioFile]);

  // Apply chosen speed + Parent Portal voice profile to HTMLAudioElement
  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    const prof = voiceGuide.getVoiceProfile();
    const preserve = Boolean(prof.preservesPitch);
    try {
      audioEl.preservesPitch = preserve;
      audioEl.mozPreservesPitch = preserve;
      audioEl.webkitPreservesPitch = preserve;
    } catch (_) {}
    audioEl.playbackRate = Number(
      Math.min(1.5, Math.max(0.7, speed * (prof.mp3PitchRate || 1.0))).toFixed(3)
    );
  }, [speed, isPlaying]);

  // Synchronize highlighted segment from currentTime & duration
  useEffect(() => {
    if (mode !== 'mp3' || duration <= 0) return;
    const idx = segments.findIndex((seg) => {
      if (seg.start !== null && seg.end !== null) {
        return currentTime >= seg.start && currentTime < seg.end;
      }
      const ratio = currentTime / duration;
      return ratio >= seg.ratioStart && ratio < seg.ratioEnd;
    });
    if (idx >= 0) {
      setActiveIndex(idx);
    } else if (currentTime >= duration * 0.98) {
      setActiveIndex(segments.length - 1);
    }
  }, [currentTime, duration, segments, mode]);

  const startTtsFallback = () => {
    setMode('tts');
    setIsPlaying(true);
    setHasListened(true);
    setActiveIndex(0);
    setStatusNote('يُقرأ النص عبر القارئ الصوتي المدمج 🎙️');

    const fullText = segments.map((s) => s.text).join(' ');
    voiceGuide.unlockAudio();
    voiceGuide.setRate(speed < 1 ? 0.8 : 1.0);
    voiceGuide.speakText(fullText, {
      lang: lesson?.audioLang || 'ar-SA',
      onEnd: () => {
        setIsPlaying(false);
        if (ttsTimerRef.current) clearInterval(ttsTimerRef.current);
      },
    });

    // Proportional timer highlight fallback for TTS
    const estDurationMs = Math.max(4000, (fullText.length * 68) / speed);
    const startedAt = Date.now();
    if (ttsTimerRef.current) clearInterval(ttsTimerRef.current);
    ttsTimerRef.current = setInterval(() => {
      const ratio = Math.min(1, (Date.now() - startedAt) / estDurationMs);
      const found = segments.findIndex((s) => ratio >= (s.ratioStart ?? 0) && ratio < (s.ratioEnd ?? 1));
      if (found >= 0) setActiveIndex(found);
      if (ratio >= 1) {
        clearInterval(ttsTimerRef.current);
        setIsPlaying(false);
      }
    }, 220);
  };

  const handleTogglePlay = async () => {
    voiceGuide.unlockAudio();
    if (mode === 'tts') {
      if (isPlaying) {
        voiceGuide.stop();
        if (ttsTimerRef.current) clearInterval(ttsTimerRef.current);
        setIsPlaying(false);
      } else {
        startTtsFallback();
      }
      return;
    }

    const audioEl = audioRef.current;
    if (!audioEl) return;

    if (isPlaying) {
      audioEl.pause();
      setIsPlaying(false);
    } else {
      voiceGuide.stop();
      setStatusNote('');
      try {
        await audioEl.play();
        setIsPlaying(true);
        setHasListened(true);
      } catch (err) {
        console.warn('[Stage1AudioSync] MP3 play failed, falling back to TTS:', err);
        startTtsFallback();
      }
    }
  };

  const handleRestart = async () => {
    voiceGuide.unlockAudio();
    setActiveIndex(0);
    if (mode === 'tts') {
      voiceGuide.stop();
      if (ttsTimerRef.current) clearInterval(ttsTimerRef.current);
      startTtsFallback();
      return;
    }
    const audioEl = audioRef.current;
    if (!audioEl) return;
    audioEl.currentTime = 0;
    setCurrentTime(0);
    try {
      await audioEl.play();
      setIsPlaying(true);
      setHasListened(true);
    } catch (_) {
      startTtsFallback();
    }
  };

  const handleTapSegment = (seg, idx) => {
    setActiveIndex(idx);
    const audioEl = audioRef.current;
    if (mode === 'mp3' && audioEl && duration > 0) {
      const targetSec = seg.start !== null ? seg.start : (seg.ratioStart ?? 0) * duration;
      audioEl.currentTime = Math.max(0, Math.min(duration - 0.1, targetSec));
      setCurrentTime(audioEl.currentTime);
      if (!isPlaying) {
        audioEl.play().then(() => {
          setIsPlaying(true);
          setHasListened(true);
        }).catch(() => {});
      }
    } else {
      voiceGuide.speakText(seg.text, { lang: lesson?.audioLang || 'ar-SA' });
    }
  };

  const fmtTime = (sec) => {
    if (!sec || !Number.isFinite(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Hidden Real Audio Element */}
      <audio
        ref={audioRef}
        preload="metadata"
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
        onEnded={() => {
          setIsPlaying(false);
          setHasListened(true);
          setActiveIndex(segments.length - 1);
        }}
        onError={() => {
          if (isPlaying) startTtsFallback();
        }}
      />

      {/* Teacher Audio Player Header Card */}
      <div className="blind-card rounded-3xl bg-white p-5 shadow-card ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
        <div className="flex items-center gap-3">
          <img
            src={ART_ASSETS.teacherExplaining}
            alt="المعلم يشرح"
            className={`h-20 w-20 shrink-0 object-contain drop-shadow-md ${
              isPlaying ? 'animate-float-slow' : ''
            }`}
          />
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-3 py-0.5 text-xs font-black text-blue-800 dark:bg-blue-900/60 dark:text-blue-200">
              <Volume2 className="h-3.5 w-3.5" />
              <span>المرحلة 1 • الاستماع والمتابعة</span>
            </span>
            <h2 className="mt-1.5 font-display text-lg font-black leading-snug text-slate-900 dark:text-white sm:text-xl">
              {lesson?.title}
            </h2>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {building?.title} • اضغط على زر التشغيل وتابع الجملة المظلّلة باللون الذهبي
            </p>
          </div>
        </div>

        {/* Main Audio Controls */}
        <div className="mt-4 rounded-2xl bg-slate-50 p-3.5 dark:bg-slate-900/70">
          <div className="flex items-center gap-3">
            <button
              type="button"
              data-testid="stage1-play-btn"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'إيقاف الصوت مؤقتاً' : 'تشغيل الشرح الصوتي'}
              className="touch-target flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md transition hover:bg-blue-700 active:scale-95"
            >
              {isPlaying ? <Pause className="h-7 w-7" /> : <Play className="h-7 w-7 fill-current" />}
            </button>

            <div className="flex-1">
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.2}
                value={duration > 0 ? currentTime : 0}
                disabled={duration <= 0}
                aria-label="شريط تقدم الصوت"
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (audioRef.current) audioRef.current.currentTime = val;
                  setCurrentTime(val);
                }}
                className="h-2.5 w-full cursor-pointer accent-blue-600"
              />
              <div className="mt-1 flex items-center justify-between text-[11px] font-black text-slate-500 dark:text-slate-400">
                <span>{fmtTime(currentTime)}</span>
                <span>{duration > 0 ? fmtTime(duration) : `${Math.round(progressPct)}%`}</span>
              </div>
            </div>

            <button
              type="button"
              data-testid="stage1-replay-btn"
              onClick={handleRestart}
              aria-label="إعادة الصوت من البداية"
              className="touch-target flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-slate-700 shadow-sm ring-1 ring-slate-200 transition active:scale-95 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
            >
              <RotateCcw className="h-5 w-5" />
            </button>
          </div>

          {/* Exact Speed Selector: 0.85x, 1x, 1.15x */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-600 dark:text-slate-300">
              سرعة القراءة:
            </span>
            <div className="flex items-center gap-1.5">
              {SPEED_OPTIONS.map((opt) => {
                const active = speed === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    data-testid={`speed-${opt.value}`}
                    onClick={() => {
                      voiceGuide.playSfx('tap');
                      setSpeed(opt.value);
                    }}
                    className={`min-h-[44px] rounded-xl px-3 py-1.5 text-xs font-black transition active:scale-95 ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-blue-50 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {statusNote && (
            <p className="mt-2 text-center text-xs font-extrabold text-blue-700 dark:text-blue-300">
              {statusNote}
            </p>
          )}
        </div>
      </div>

      {/* Synchronized Highlighted Lesson Script */}
      <div className="blind-card rounded-3xl bg-white p-5 shadow-card ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-black text-slate-800 dark:text-slate-100">
            📖 النص المتزامن مع الصوت (اضغط على أي جملة للاستماع لها):
          </h3>
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-black text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
            {activeIndex + 1} / {segments.length}
          </span>
        </div>

        <div className="space-y-2.5 leading-loose">
          {segments.map((seg, idx) => {
            const isCurrent = idx === activeIndex;
            return (
              <button
                key={seg.id}
                type="button"
                onClick={() => handleTapSegment(seg, idx)}
                className={`block w-full rounded-2xl px-4 py-3 text-right text-base font-bold transition sm:text-lg ${
                  isCurrent
                    ? 'bg-amber-100 text-slate-950 ring-2 ring-amber-400 shadow-sm dark:bg-amber-500/25 dark:text-amber-100 dark:ring-amber-400'
                    : 'bg-slate-50/80 text-slate-700 hover:bg-blue-50 dark:bg-slate-900/50 dark:text-slate-300 dark:hover:bg-slate-700/70'
                }`}
              >
                {seg.text}
              </button>
            );
          })}
        </div>
      </div>

      {/* Continue to Stage 2 */}
      <button
        type="button"
        data-testid="stage1-next-btn"
        onClick={() => {
          if (audioRef.current) audioRef.current.pause();
          if (ttsTimerRef.current) clearInterval(ttsTimerRef.current);
          voiceGuide.stop();
          voiceGuide.playSfx('step');
          onCompleteStage();
        }}
        className="glossy-btn-3d touch-target flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-blue-600 to-indigo-600 py-4 text-base font-black text-white"
      >
        <span>{hasListened ? 'أكملت الاستماع — انتقل للشرح المبسط' : 'انتقل إلى المرحلة 2: الشرح المبسط'}</span>
        <ArrowLeft className="h-5 w-5" />
      </button>
    </div>
  );
}
