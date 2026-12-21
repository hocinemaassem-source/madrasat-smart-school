// Independent Child Voice Guidance & Gentle SFX Engine
// - Supports 3 Parent-Controlled Voice Modes:
//     1. 'cartoon' (رسوم كرتونية): playful, high-energy cartoon pitch & rate
//     2. 'child'   (طفل): friendly child-like voice profile
//     3. 'woman'   (امرأة): clear, warm female teacher voice (default)
// - Persists selection in both localStorage & SQLite (app_settings)
// - Applies the selected voice globally to BOTH pre-recorded MP3s (using Web Audio API /
//   HTMLAudio preservesPitch pitch-shifting) AND SpeechSynthesis TTS narrations.

import { resolvePackAssetUrl } from './packManager';
import { db } from './db';

export const VOICE_STORAGE_KEY = 'madrasat_voice_profile';

export const VOICE_PROFILES = [
  {
    id: 'cartoon',
    label: 'رسوم كرتونية',
    subtitle: 'صوت مرح وحيوي يحبه الأطفال',
    emoji: '🎬',
    ttsPitch: 1.72,
    ttsRateMult: 1.12,
    mp3PitchRate: 1.26,
    preservesPitch: false,
    preferFemale: true,
    previewText: 'مرحباً يا بطل! أنا صوت الرسوم الكرتونية المرح، هيا نتعلّم ونلعب معاً!',
  },
  {
    id: 'child',
    label: 'طفل',
    subtitle: 'صوت طفل ودود وقريب من التلميذ',
    emoji: '🧒',
    ttsPitch: 1.42,
    ttsRateMult: 1.03,
    mp3PitchRate: 1.14,
    preservesPitch: false,
    preferFemale: true,
    previewText: 'أهلاً يا صديقي! أنا صديقك في مدرسة عبد الرحمان، هيا نقرأ درس اليوم معاً!',
  },
  {
    id: 'woman',
    label: 'امرأة',
    subtitle: 'صوت معلمة دافئ وواضح للشرح',
    emoji: '👩‍🏫',
    ttsPitch: 1.08,
    ttsRateMult: 0.96,
    mp3PitchRate: 1.0,
    preservesPitch: true,
    preferFemale: true,
    previewText: 'السلام عليكم يا بطل! أنا معلّمتك، سأشرح لك الدرس بصوت واضح وهادئ.',
  },
];

export function getVoiceProfileById(id) {
  return VOICE_PROFILES.find((v) => v.id === id) || VOICE_PROFILES[2]; // default 'woman'
}

class VoiceGuideEngine {
  constructor() {
    this.audio = null;
    this.rate = 1.0; // 1.0 normal, 0.8 slow-learner friendly
    this.muted = false;
    this.isPlaying = false;
    this.audioCtx = null;
    this.listeners = new Set();
    this.voiceProfileId = this._readSyncVoiceProfile();
  }

  _readSyncVoiceProfile() {
    if (typeof window === 'undefined') return 'woman';
    const saved = window.localStorage?.getItem(VOICE_STORAGE_KEY);
    if (VOICE_PROFILES.some((v) => v.id === saved)) return saved;
    return 'woman';
  }

  async loadSavedVoiceProfile() {
    try {
      const fromDb = await db.getSetting('voice_profile', null);
      if (fromDb && VOICE_PROFILES.some((v) => v.id === fromDb)) {
        this.voiceProfileId = fromDb;
        if (typeof window !== 'undefined') {
          window.localStorage?.setItem(VOICE_STORAGE_KEY, fromDb);
        }
        this.emit();
        return fromDb;
      }
    } catch (_) {}
    return this.voiceProfileId;
  }

  getVoiceProfileId() {
    return this.voiceProfileId;
  }

  getVoiceProfile() {
    return getVoiceProfileById(this.voiceProfileId);
  }

  async setVoiceProfile(profileId) {
    const valid = getVoiceProfileById(profileId).id;
    this.voiceProfileId = valid;
    if (typeof window !== 'undefined') {
      window.localStorage?.setItem(VOICE_STORAGE_KEY, valid);
    }
    if (this.audio) {
      this._applyVoiceProfileToAudioElement(this.audio, this.rate);
    }
    this.emit();
    try {
      await db.setSetting('voice_profile', valid);
    } catch (_) {}
    return valid;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    const state = {
      isPlaying: this.isPlaying,
      rate: this.rate,
      muted: this.muted,
      voiceProfileId: this.voiceProfileId,
    };
    this.listeners.forEach((fn) => fn(state));
  }

  setRate(newRate) {
    this.rate = newRate === 0.8 ? 0.8 : 1.0;
    if (this.audio) {
      this._applyVoiceProfileToAudioElement(this.audio, this.rate);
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
   * Apply selected voice profile pitch & speed to HTML5 Audio element for pre-recorded MP3s.
   * When preservesPitch is false ('child' or 'cartoon'), playbackRate smoothly shifts
   * pitch upward with zero extra libraries and full Web + Android WebView support.
   */
  _applyVoiceProfileToAudioElement(audio, baseRate, overrideProfileId = null) {
    const prof = overrideProfileId ? getVoiceProfileById(overrideProfileId) : this.getVoiceProfile();
    const preserve = Boolean(prof.preservesPitch);
    try {
      audio.preservesPitch = preserve;
      audio.mozPreservesPitch = preserve;
      audio.webkitPreservesPitch = preserve;
    } catch (_) {}

    const combinedRate = Math.min(1.45, Math.max(0.68, baseRate * prof.mp3PitchRate));
    audio.playbackRate = combinedRate;
  }

  /**
   * Preview a voice profile immediately inside بوابة الولي ("تجربة الصوت").
   * Plays a warm Arabic preview using the selected voice profile (bundled local audio sample
   * + TTS fallback so parents hear it immediately on both Web and Android).
   */
  async previewVoice(profileId = null) {
    const targetId = profileId ? getVoiceProfileById(profileId).id : this.voiceProfileId;
    const prof = getVoiceProfileById(targetId);
    const wasMuted = this.muted;
    this.muted = false;
    this.stop();
    this.playSfx('tap');

    // Speak Arabic preview via TTS when voices are available, or play bundled Arabic MP3 with pitch transform
    const hasTtsVoices =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      (window.speechSynthesis.getVoices() || []).some((v) =>
        v.lang?.toLowerCase().startsWith('ar')
      );

    if (hasTtsVoices) {
      this.speakText(prof.previewText, {
        lang: 'ar-SA',
        rate: 1.0,
        overrideProfileId: targetId,
        onEnd: () => {
          this.muted = wasMuted;
        },
      });
      return { mode: 'tts', profileId: targetId };
    }

    // Fallback to bundled Grade 3 Arabic lesson MP3 transformed with the selected pitch profile
    const url = await resolvePackAssetUrl('./audio/arabic/u1-l1.mp3', 'g3');
    if (url) {
      const played = await this._playHtmlAudio(url, 1.0, () => {
        this.muted = wasMuted;
      }, targetId);
      if (played) {
        // Trim preview cleanly to 4.5 seconds
        const currentAudio = this.audio;
        setTimeout(() => {
          if (this.audio === currentAudio) this.stop();
          this.muted = wasMuted;
        }, 4500);
        return { mode: 'mp3', profileId: targetId };
      }
    }

    this.speakText(prof.previewText, {
      lang: 'ar-SA',
      rate: 1.0,
      overrideProfileId: targetId,
      onEnd: () => {
        this.muted = wasMuted;
      },
    });
    return { mode: 'tts_fallback', profileId: targetId };
  }

  /**
   * Play a local bundled/pack MP3 (e.g. "./audio/arabic/u1-l1.mp3") with global voice profile applied.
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

  _playHtmlAudio(url, baseRate, onEnd, overrideProfileId = null) {
    return new Promise((resolve) => {
      try {
        const audio = new Audio(url);
        this._applyVoiceProfileToAudioElement(audio, baseRate, overrideProfileId);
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
   * Speak Arabic/English/French narration via SpeechSynthesis tuned to the active voice profile.
   */
  speakText(text, { lang = 'ar-SA', rate = null, onEnd = null, overrideProfileId = null } = {}) {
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
      const prof = overrideProfileId ? getVoiceProfileById(overrideProfileId) : this.getVoiceProfile();
      const baseRate = rate ?? this.rate;
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang;
      utter.rate = Math.min(1.5, Math.max(0.65, baseRate * prof.ttsRateMult));
      utter.pitch = prof.ttsPitch;

      const voices = window.speechSynthesis.getVoices() || [];
      const prefix = lang.slice(0, 2).toLowerCase();
      const langVoices = voices.filter((v) => v.lang?.toLowerCase().startsWith(prefix));
      const femaleMatch = langVoices.find((v) =>
        /female|woman|salma|zariyah|amina|hoda|laila|sara|zeina|google/i.test(v.name || '')
      );
      const matched = (prof.preferFemale && femaleMatch) || langVoices[0];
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
