// Independent Child Voice Guidance & Gentle SFX Engine
// - Plays local offline MP3 audio files resolved via packManager (with 0.8x / 1.0x speed)
// - Gracefully falls back to offline SpeechSynthesis (Arabic/English/French) for UI narration
// - Synthesizes warm, child-safe Web Audio API sound effects (zero harsh buzzers)

import { resolvePackAssetUrl } from './packManager';

class VoiceGuideEngine {
  constructor() {
    this.audio = null;
    this.rate = 1.0; // 1.0 normal, 0.8 slow-learner friendly
    this.muted = false;
    this.isPlaying = false;
    this.audioCtx = null;
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    const state = { isPlaying: this.isPlaying, rate: this.rate, muted: this.muted };
    this.listeners.forEach((fn) => fn(state));
  }

  setRate(newRate) {
    this.rate = newRate === 0.8 ? 0.8 : 1.0;
    if (this.audio) {
      this.audio.playbackRate = this.rate;
    }
    this.emit();
  }

  toggleSlowMode() {
    this.setRate(this.rate === 0.8 ? 1.0 : 0.8);
    return this.rate;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted) this.stop();
    this.emit();
  }

  stop() {
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.currentTime = 0;
      } catch (_) {}
      this.audio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {}
    }
    if (this.isPlaying) {
      this.isPlaying = false;
      this.emit();
    }
  }

  /**
   * Play a local pack MP3 (e.g. "./audio/arabic/u1-l1.mp3") with optional fallback text.
   */
  async playAudio(audioPath, { fallbackText = '', lang = 'ar-SA', rate = null, onEnd = null } = {}) {
    if (this.muted) return;
    this.stop();

    const effectiveRate = rate ?? this.rate;

    if (audioPath) {
      try {
        const resolvedUrl = await resolvePackAssetUrl(audioPath, 'g3');
        if (resolvedUrl) {
          const played = await this._playHtmlAudio(resolvedUrl, effectiveRate, onEnd);
          if (played) return;
        }
      } catch (_) {
        // Fall through to TTS gracefully
      }
    }

    if (fallbackText) {
      this.speakText(fallbackText, { lang, rate: effectiveRate, onEnd });
    } else if (onEnd) {
      onEnd();
    }
  }

  _playHtmlAudio(url, playbackRate, onEnd) {
    return new Promise((resolve) => {
      try {
        const audio = new Audio(url);
        audio.playbackRate = playbackRate;
        this.audio = audio;

        let settled = false;
        const finish = (ok) => {
          if (settled) return;
          settled = true;
          resolve(ok);
        };

        audio.onplay = () => {
          this.isPlaying = true;
          this.emit();
          finish(true);
        };
        audio.onended = () => {
          this.isPlaying = false;
          this.emit();
          if (onEnd) onEnd();
        };
        audio.onerror = () => {
          this.isPlaying = false;
          this.emit();
          finish(false);
        };

        const p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            this.isPlaying = false;
            this.emit();
            finish(false);
          });
        }
      } catch (_) {
        resolve(false);
      }
    });
  }

  /**
   * Speak short child-friendly Arabic/English/French guidance via device TTS.
   */
  speakText(text, { lang = 'ar-SA', rate = null, onEnd = null } = {}) {
    if (this.muted || !text) {
      if (onEnd) onEnd();
      return;
    }
    this.stop();

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (onEnd) onEnd();
      return;
    }

    try {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang;
      utter.rate = rate ?? this.rate;
      utter.pitch = 1.05;

      const voices = window.speechSynthesis.getVoices() || [];
      const prefix = lang.slice(0, 2).toLowerCase();
      const matched = voices.find((v) => v.lang?.toLowerCase().startsWith(prefix));
      if (matched) utter.voice = matched;

      utter.onstart = () => {
        this.isPlaying = true;
        this.emit();
      };
      utter.onend = () => {
        this.isPlaying = false;
        this.emit();
        if (onEnd) onEnd();
      };
      utter.onerror = () => {
        this.isPlaying = false;
        this.emit();
        if (onEnd) onEnd();
      };
      window.speechSynthesis.speak(utter);
    } catch (_) {
      this.isPlaying = false;
      this.emit();
      if (onEnd) onEnd();
    }
  }

  // ---- Gentle Child-Safe Sound Effects (Web Audio API, zero external files) ----
  _getAudioContext() {
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!this.audioCtx) {
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  playSfx(type = 'tap') {
    if (this.muted) return;
    const ctx = this._getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const playNote = (freq, start, dur, gainVal = 0.12, wave = 'sine') => {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(0.001, now + start);
        gain.gain.exponentialRampToValueAtTime(gainVal, now + start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.02);
      } catch (_) {}
    };

    if (type === 'tap') {
      playNote(520, 0, 0.09, 0.08, 'sine');
    } else if (type === 'step') {
      playNote(440, 0, 0.07, 0.06, 'triangle');
      playNote(560, 0.08, 0.07, 0.06, 'triangle');
    } else if (type === 'success') {
      playNote(523.25, 0, 0.16, 0.12, 'triangle');
      playNote(659.25, 0.1, 0.16, 0.12, 'triangle');
      playNote(783.99, 0.2, 0.28, 0.14, 'triangle');
    } else if (type === 'gentle_hint') {
      // Soft marimba-like gentle nudge (never a scary buzzer!)
      playNote(392, 0, 0.14, 0.09, 'sine');
      playNote(349.23, 0.12, 0.18, 0.08, 'sine');
    } else if (type === 'fanfare') {
      playNote(523.25, 0, 0.14, 0.13, 'triangle');
      playNote(659.25, 0.11, 0.14, 0.13, 'triangle');
      playNote(783.99, 0.22, 0.14, 0.13, 'triangle');
      playNote(1046.5, 0.34, 0.42, 0.16, 'triangle');
    }
  }
}

export const voiceGuide = new VoiceGuideEngine();
