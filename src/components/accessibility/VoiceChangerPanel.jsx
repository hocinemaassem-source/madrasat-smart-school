import React, { useEffect, useState } from 'react';
import { Minus, Plus, RotateCcw, Sliders, Volume2 } from 'lucide-react';
import { voiceGuide, VOICE_PROFILES } from '../../services/voiceGuide';

function describePitch(p) {
  if (p <= 0.8) return 'عميق جداً';
  if (p <= 0.96) return 'عميق';
  if (p <= 1.15) return 'طبيعي متوازن';
  if (p <= 1.48) return 'مرح ولطيف';
  return 'كرتوني حاد';
}

function describeSpeed(s) {
  if (s <= 0.86) return 'بطيء للتدريب';
  if (s <= 1.06) return 'متوازن';
  return 'سريع ونشيط';
}

/**
 * Reusable Voice Changer & Pitch/Speed Controller ("مغيّر الأصوات والتحكم في النبرة")
 * Works standalone inside Parent Space AND inside the quick-access VoiceChangerModal.
 */
export default function VoiceChangerPanel({ compact = false }) {
  const [voiceProfileId, setVoiceProfileId] = useState(() => voiceGuide.getVoiceProfileId());
  const [pitch, setPitch] = useState(() => voiceGuide.getVoicePitch());
  const [speed, setSpeed] = useState(() => voiceGuide.getVoiceSpeed());
  const [previewing, setPreviewing] = useState(false);

  useEffect(() => {
    const unsub = voiceGuide.subscribe((st) => {
      if (st.voiceProfileId) setVoiceProfileId(st.voiceProfileId);
      if (typeof st.voicePitch === 'number') setPitch(st.voicePitch);
      if (typeof st.voiceSpeed === 'number') setSpeed(st.voiceSpeed);
    });
    return unsub;
  }, []);

  const handleSelectPreset = async (id) => {
    await voiceGuide.setVoiceProfile(id);
    setVoiceProfileId(voiceGuide.getVoiceProfileId());
    setPitch(voiceGuide.getVoicePitch());
    setSpeed(voiceGuide.getVoiceSpeed());
    voiceGuide.playSfx('tap');
  };

  const handlePitchChange = async (nextVal) => {
    const clamped = Math.min(1.9, Math.max(0.6, Number(Number(nextVal).toFixed(2))));
    setPitch(clamped);
    await voiceGuide.setVoicePitch(clamped);
  };

  const handleSpeedChange = async (nextVal) => {
    const clamped = Math.min(1.35, Math.max(0.75, Number(Number(nextVal).toFixed(2))));
    setSpeed(clamped);
    await voiceGuide.setVoiceSpeed(clamped);
  };

  const handlePreview = async () => {
    setPreviewing(true);
    try {
      await voiceGuide.previewVoice(voiceProfileId);
    } finally {
      setTimeout(() => setPreviewing(false), 1200);
    }
  };

  const handleReset = async () => {
    voiceGuide.playSfx('tap');
    await voiceGuide.resetVoiceDefaults();
    setVoiceProfileId(voiceGuide.getVoiceProfileId());
    setPitch(voiceGuide.getVoicePitch());
    setSpeed(voiceGuide.getVoiceSpeed());
  };

  return (
    <div data-testid="voice-changer-panel" className="space-y-4">
      {/* Header + Preview Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sliders className="h-5 w-5 text-violet-600 dark:text-violet-400" />
          <h2 className="font-display text-base font-black text-slate-900 dark:text-white">
            مغيّر الأصوات والتحكم في النبرة 🎙️
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="voice-reset-btn"
            onClick={handleReset}
            title="إعادة للافتراضي"
            aria-label="إعادة الصوت للافتراضي"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition active:scale-95 dark:bg-slate-700 dark:text-slate-200"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <button
            type="button"
            data-testid="voice-preview-btn"
            onClick={handlePreview}
            className="touch-target flex items-center gap-1.5 rounded-2xl bg-violet-600 px-4 py-2 text-xs font-black text-white shadow-sm transition hover:bg-violet-700 active:scale-95"
          >
            <Volume2 className="h-4 w-4" />
            <span>{previewing ? 'جاري التجربة...' : 'تجربة الصوت'}</span>
          </button>
        </div>
      </div>

      {/* 5 Voice Presets Grid */}
      <div className={`grid gap-2.5 ${compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}>
        {VOICE_PROFILES.map((vp) => {
          const selected = voiceProfileId === vp.id;
          return (
            <button
              key={vp.id}
              type="button"
              data-testid={`voice-preset-${vp.id}`}
              onClick={() => handleSelectPreset(vp.id)}
              className={`touch-target flex flex-col items-center rounded-2xl border-2 p-3 text-center transition active:scale-95 ${
                selected
                  ? 'border-violet-500 bg-violet-50 ring-2 ring-violet-200 dark:bg-violet-950/60 dark:ring-violet-700'
                  : 'border-slate-200 bg-slate-50 hover:border-violet-300 dark:border-slate-700 dark:bg-slate-900'
              }`}
            >
              <span className="text-3xl">{vp.emoji}</span>
              <span className="mt-1 text-xs font-black text-slate-900 dark:text-white sm:text-sm">
                {vp.label}
              </span>
              <span className="mt-0.5 line-clamp-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                {vp.subtitle}
              </span>
            </button>
          );
        })}
      </div>

      {/* Pitch Control Slider (التحكم في نبرة الصوت) */}
      <div className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200/80 dark:bg-slate-900/70 dark:ring-slate-700">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs font-black text-slate-800 dark:text-slate-100">
            🎚️ نبرة الصوت (غليظ ← عادي → حاد)
          </span>
          <span
            data-testid="voice-pitch-value"
            className="rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-black text-violet-800 dark:bg-violet-900/60 dark:text-violet-200"
          >
            {describePitch(pitch)} ({pitch.toFixed(2)})
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="pitch-minus-btn"
            aria-label="تخفيض نبرة الصوت"
            onClick={() => handlePitchChange(pitch - 0.1)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-slate-700 shadow-sm ring-1 ring-slate-200 active:scale-95 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
          >
            <Minus className="h-4 w-4" />
          </button>

          <input
            type="range"
            data-testid="voice-pitch-slider"
            min={0.6}
            max={1.9}
            step={0.05}
            value={pitch}
            aria-label="التحكم في نبرة الصوت"
            onChange={(e) => handlePitchChange(e.target.value)}
            className="h-3 flex-1 cursor-pointer accent-violet-600"
          />

          <button
            type="button"
            data-testid="pitch-plus-btn"
            aria-label="رفع نبرة الصوت"
            onClick={() => handlePitchChange(pitch + 0.1)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-slate-700 shadow-sm ring-1 ring-slate-200 active:scale-95 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-1 flex justify-between text-[10px] font-bold text-slate-400">
          <span>عميق (0.60)</span>
          <span>متوازن (1.05)</span>
          <span>كرتوني حاد (1.90)</span>
        </div>
      </div>

      {/* Speed Control Slider (التحكم في سرعة الصوت) */}
      <div className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200/80 dark:bg-slate-900/70 dark:ring-slate-700">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs font-black text-slate-800 dark:text-slate-100">
            ⚡ سرعة القراءة والنطق
          </span>
          <span
            data-testid="voice-speed-value"
            className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-black text-blue-800 dark:bg-blue-900/60 dark:text-blue-200"
          >
            {describeSpeed(speed)} ({speed.toFixed(2)}x)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="speed-minus-btn"
            aria-label="تبطيء الصوت"
            onClick={() => handleSpeedChange(speed - 0.05)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-slate-700 shadow-sm ring-1 ring-slate-200 active:scale-95 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
          >
            <Minus className="h-4 w-4" />
          </button>

          <input
            type="range"
            data-testid="voice-speed-slider"
            min={0.75}
            max={1.35}
            step={0.05}
            value={speed}
            aria-label="التحكم في سرعة الصوت"
            onChange={(e) => handleSpeedChange(e.target.value)}
            className="h-3 flex-1 cursor-pointer accent-blue-600"
          />

          <button
            type="button"
            data-testid="speed-plus-btn"
            aria-label="تسريع الصوت"
            onClick={() => handleSpeedChange(speed + 0.05)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-slate-700 shadow-sm ring-1 ring-slate-200 active:scale-95 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-1 flex justify-between text-[10px] font-bold text-slate-400">
          <span>بطيء (0.75x)</span>
          <span>عادي (1.00x)</span>
          <span>سريع (1.35x)</span>
        </div>
      </div>
    </div>
  );
}
