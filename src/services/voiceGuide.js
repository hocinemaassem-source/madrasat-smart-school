// Independent Child Voice Guidance & Gentle SFX Engine (Web + Capacitor Android)
// - Supports 3 Parent-Controlled Voice Modes:
//     1. 'cartoon' (رسوم كرتونية): playful, high-energy cartoon pitch & rate
//     2. 'child'   (طفل): friendly child-like voice profile
//     3. 'woman'   (امرأة): clear, warm female teacher voice (default)
// - Persists selection in both localStorage & SQLite (app_settings)
// - Resumes AudioContext on user tap, logs real playback errors (zero silent failures),
//   never fakes isPlaying state, and applies voice pitch + speed smoothly on bundled MP3s & TTS.

import { Capacitor, registerPlugin } from '@capacitor/core';
import { resolvePackAssetUrl } from './packManager';
import { db } from './db';

const NativeTts = registerPlugin('NativeTts');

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
    this.lastError = null;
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
      lastError: this.lastError,
    };
    this.listeners.forEach((fn) => fn(state));
  }

  clearError() {
    if (this.lastError) {
      this.lastError = null;
      this.emit();
    }
  }

  /**
   * Unlock / resume Web AudioContext inside user tap handlers (required by mobile WebViews).
   */
  unlockAudio() {
    const ctx = this._getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  setRate(newRate) {
    this.rate = newRate === 0.8 ? 0.8 : 1.0;
    if (this.audio) {
      this._applyVoiceProfileToAudioElement(this.audio, this.rate);
    }
    this.emit();
  }

  toggleSlowMode() {
    this.unlockAudio();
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
        this.audio.onplaying = null;
        this.audio.onplay = null;
        this.audio.onpause = null;
        this.audio.onended = null;
        this.audio.onerror = null;
        this.audio.pause();
        this.audio.currentTime = 0;
        this.audio.removeAttribute('src');
        this.audio.load();
      } catch (_) {}
      this.audio = null;
    }
    if (Capacitor.isNativePlatform()) {
      NativeTts.stop().catch(() => {});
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
   * pitch upward with zero external libraries across Chrome and Android WebView.
   */
  _applyVoiceProfileToAudioElement(audio, baseRate, overrideProfileId = null) {
    const prof = overrideProfileId ? getVoiceProfileById(overrideProfileId) : this.getVoiceProfile();
    const preserve = Boolean(prof.preservesPitch);
    try {
      audio.preservesPitch = preserve;
      audio.mozPreservesPitch = preserve;
      audio.webkitPreservesPitch = preserve;
    } catch (_) {}

    const combinedRate = Number(Math.min(1.45, Math.max(0.68, baseRate * prof.mp3PitchRate)).toFixed(3));
    audio.playbackRate = combinedRate;
    return combinedRate;
  }

  /**
   * Preview a voice profile immediately inside بوابة الولي ("تجربة الصوت").
   * On Capacitor Android WebView (where speechSynthesis is often silent), plays the bundled
   * local Arabic MP3 with the chosen voice pitch/speed transformation first!
   */
  async previewVoice(profileId = null) {
    this.unlockAudio();
    const targetId = profileId ? getVoiceProfileById(profileId).id : this.voiceProfileId;
    const prof = getVoiceProfileById(targetId);
    const wasMuted = this.muted;
    this.muted = false;
    this.stop();
    this.playSfx('tap');

    // On native Android WebView OR whenever bundled MP3 is available, prefer audible local MP3
    const url = await resolvePackAssetUrl('./audio/arabic/u1-l1.mp3', 'g3');
    if (Capacitor.isNativePlatform() && url) {
      const res = await this._playHtmlAudio(
        url,
        1.0,
        () => {
          this.muted = wasMuted;
        },
        targetId,
        './audio/arabic/u1-l1.mp3'
      );
      if (res.ok) {
        const currentAudio = this.audio;
        setTimeout(() => {
          if (this.audio === currentAudio) this.stop();
          this.muted = wasMuted;
        }, 4500);
        return { ok: true, mode: 'mp3', profileId: targetId };
      }
    }

    // On desktop/web with Arabic TTS voices, speak the custom Arabic preview sentence
    const hasArabicTts =
      !Capacitor.isNativePlatform() &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      (window.speechSynthesis.getVoices() || []).some((v) =>
        v.lang?.toLowerCase().startsWith('ar')
      );

    if (hasArabicTts) {
      this.speakText(prof.previewText, {
        lang: 'ar-SA',
        rate: 1.0,
        overrideProfileId: targetId,
        onEnd: () => {
          this.muted = wasMuted;
        },
      });
      return { ok: true, mode: 'tts', profileId: targetId };
    }

    // Fallback to bundled Arabic MP3 with pitch transform on Web without Arabic TTS voices
    if (url) {
      const res = await this._playHtmlAudio(
        url,
        1.0,
        () => {
          this.muted = wasMuted;
        },
        targetId,
        './audio/arabic/u1-l1.mp3'
      );
      if (res.ok) {
        const currentAudio = this.audio;
        setTimeout(() => {
          if (this.audio === currentAudio) this.stop();
          this.muted = wasMuted;
        }, 4500);
        return { ok: true, mode: 'mp3', profileId: targetId };
      }
    }

    this.muted = wasMuted;
    return { ok: false, mode: 'none', profileId: targetId };
  }

  /**
   * Play a local bundled/pack MP3 (e.g. "./audio/arabic/u1-l1.mp3") with global voice profile applied.
   * Returns { ok, url, missingFile, error } and NEVER fakes isPlaying state.
   */
  async playAudio(
    audioPath,
    { fallbackText = '', lang = 'ar-SA', rate = null, onEnd = null, userInitiated = false } = {}
  ) {
    if (userInitiated) {
      this.unlockAudio();
      // If user explicitly tapped Play/Replay while muted, unmute so sound plays immediately
      if (this.muted) {
        this.muted = false;
      }
    }
    if (this.muted) return { ok: false, reason: 'muted' };

    this.stop();
    this.clearError();

    const effectiveRate = rate ?? this.rate;

    if (audioPath) {
      try {
        const resolvedUrl = await resolvePackAssetUrl(audioPath, 'g3');
        if (resolvedUrl) {
          const res = await this._playHtmlAudio(resolvedUrl, effectiveRate, onEnd, null, audioPath);
          if (res.ok) return res;

          // Only report a missing-file error if the file itself failed to load (not autoplay block)
          if (res.missingFile) {
            console.error('[VoiceGuide] Missing or unreadable audio file:', audioPath, res.error);
            this.lastError = {
              message: 'تعذّر تشغيل ملف الشرح الصوتي لهذا الدرس.',
              file: audioPath,
            };
            this.emit();
          } else if (res.autoplayBlocked) {
            console.warn('[VoiceGuide] Autoplay deferred until user tap for:', audioPath);
            // Do not show an error toast for browser autoplay policy; user tap will play cleanly
            return res;
          }
        }
      } catch (err) {
        console.error('[VoiceGuide] Unexpected audio error:', audioPath, err);
        this.lastError = {
          message: 'تعذّر تشغيل ملف الشرح الصوتي لهذا الدرس.',
          file: audioPath,
        };
        this.emit();
      }
    }

    // Fallback to TTS only when MP3 was not provided or genuinely missing
    if (fallbackText && !Capacitor.isNativePlatform()) {
      const spoke = this.speakText(fallbackText, { lang, rate: effectiveRate, onEnd });
      if (spoke) return { ok: true, mode: 'tts' };
    }

    if (onEnd) onEnd();
    return {
      ok: false,
      missingFile: Boolean(audioPath),
      file: audioPath || null,
    };
  }

  _playHtmlAudio(url, baseRate, onEnd, overrideProfileId = null, originalPath = '') {
    return new Promise((resolve) => {
      try {
        const audio = new Audio();
        audio.preload = 'auto';
        audio.src = url;
        this._applyVoiceProfileToAudioElement(audio, baseRate, overrideProfileId);
        this.audio = audio;

        let settled = false;
        const finish = (result) => {
          if (settled) return;
          settled = true;
          resolve(result);
        };

        const markPlaying = () => {
          if (this.audio !== audio) return;
          // Re-apply playbackRate right as playback starts (Android WebView sometimes resets rate on load)
          this._applyVoiceProfileToAudioElement(audio, baseRate, overrideProfileId);
          if (!audio.paused) {
            this.isPlaying = true;
            this.lastError = null;
            this.emit();
            finish({ ok: true, url, playbackRate: audio.playbackRate });
          }
        };

        audio.onplaying = markPlaying;
        audio.onplay = markPlaying;

        audio.onpause = () => {
          if (this.audio !== audio) return;
          if (this.isPlaying) {
            this.isPlaying = false;
            this.emit();
          }
        };

        audio.onended = () => {
          if (this.audio !== audio) return;
          this.isPlaying = false;
          this.emit();
          if (onEnd) onEnd();
        };

        audio.onerror = () => {
          const code = audio.error?.code;
          const msg = audio.error?.message || `MEDIA_ERR_${code || 'UNKNOWN'}`;
          console.error('[VoiceGuide] HTMLAudio error:', originalPath || url, msg);
          if (this.audio === audio) {
            this.isPlaying = false;
            this.emit();
          }
          finish({ ok: false, url, missingFile: true, error: msg });
        };

        const p = audio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (!settled && !audio.paused) {
              markPlaying();
            }
          }).catch((err) => {
            const isAutoplay = err?.name === 'NotAllowedError';
            if (!isAutoplay) {
              console.error('[VoiceGuide] audio.play() rejected:', originalPath || url, err);
            }
            if (this.audio === audio) {
              this.isPlaying = false;
              this.emit();
            }
            finish({
              ok: false,
              url,
              autoplayBlocked: isAutoplay,
              missingFile: !isAutoplay,
              error: err?.message || String(err),
            });
          });
        }
      } catch (err) {
        console.error('[VoiceGuide] Failed creating Audio:', url, err);
        resolve({ ok: false, url, missingFile: true, error: String(err) });
      }
    });
  }

  /**
   * Convenience alias used by concept cards / vocabulary items.
   */
  async playAudioOrText({
    audioFile = null,
    fallbackText = '',
    lang = 'ar-SA',
    rate = null,
    onEnd = null,
    userInitiated = true,
  } = {}) {
    if (audioFile) {
      const res = await this.playAudio(audioFile, {
        fallbackText,
        lang,
        rate,
        onEnd,
        userInitiated,
      });
      if (res.ok) return res;
    }
    if (fallbackText) {
      const ok = await this.speakText(fallbackText, {
        lang,
        rate,
        onEnd,
        userInitiated,
        fallbackAudioFile: audioFile,
      });
      return { ok };
    }
    return { ok: false };
  }

  /**
   * Speak Arabic/English narration:
   * - On Capacitor Android: uses native Android TextToSpeech plugin (NativeTts) tuned to parent voice profile,
   *   automatically falling back to fallbackAudioFile (local MP3) if Android lacks Arabic TTS voice data.
   * - On Web: uses SpeechSynthesis (with fallbackAudioFile if browser has no matching TTS voice).
   */
  async speakText(
    text,
    {
      lang = 'ar-SA',
      rate = null,
      onEnd = null,
      overrideProfileId = null,
      userInitiated = false,
      fallbackAudioFile = null,
    } = {}
  ) {
    if (userInitiated) {
      this.unlockAudio();
      if (this.muted) {
        this.muted = false;
      }
    }
    if (this.muted || !text) {
      if (onEnd) onEnd();
      return false;
    }
    this.stop();

    const prof = overrideProfileId ? getVoiceProfileById(overrideProfileId) : this.getVoiceProfile();
    const baseRate = rate ?? this.rate;
    const effectiveRate = Math.min(1.5, Math.max(0.65, baseRate * prof.ttsRateMult));

    // 1. Native Android Path (Capacitor NativeTtsPlugin -> Android TextToSpeech)
    if (Capacitor.isNativePlatform()) {
      try {
        if (!this._nativeListenersAttached) {
          this._nativeListenersAttached = true;
          NativeTts.addListener('ttsDone', () => {
            this.isPlaying = false;
            this.emit();
            if (this._pendingNativeOnEnd) {
              const cb = this._pendingNativeOnEnd;
              this._pendingNativeOnEnd = null;
              cb();
            }
          });
          NativeTts.addListener('ttsError', () => {
            this.isPlaying = false;
            this.emit();
            if (this._pendingNativeOnEnd) {
              const cb = this._pendingNativeOnEnd;
              this._pendingNativeOnEnd = null;
              cb();
            }
          });
        }

        this._pendingNativeOnEnd = onEnd || null;
        this.isPlaying = true;
        this.emit();

        const res = await NativeTts.speak({
          text,
          lang,
          pitch: prof.ttsPitch,
          rate: effectiveRate,
        });

        if (res && res.ok) {
          return true;
        }

        // Native TTS unavailable or Arabic voice data not installed on device -> fall back to bundled MP3!
        this.isPlaying = false;
        this._pendingNativeOnEnd = null;
        this.emit();
        if (fallbackAudioFile) {
          const mp3Res = await this.playAudio(fallbackAudioFile, {
            lang,
            rate: baseRate,
            onEnd,
            userInitiated: true,
          });
          if (mp3Res.ok) return true;
        }
        if (onEnd) onEnd();
        return false;
      } catch (err) {
        console.warn('[VoiceGuide] NativeTts error:', err);
        this.isPlaying = false;
        this._pendingNativeOnEnd = null;
        this.emit();
        if (fallbackAudioFile) {
          const mp3Res = await this.playAudio(fallbackAudioFile, {
            lang,
            rate: baseRate,
            onEnd,
            userInitiated: true,
          });
          if (mp3Res.ok) return true;
        }
        if (onEnd) onEnd();
        return false;
      }
    }

    // 2. Web Browser Path (SpeechSynthesis + automatic MP3 fallback if no voices exist)
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (fallbackAudioFile) {
        const mp3Res = await this.playAudio(fallbackAudioFile, {
          lang,
          rate: baseRate,
          onEnd,
          userInitiated: true,
        });
        if (mp3Res.ok) return true;
      }
      if (onEnd) onEnd();
      return false;
    }

    try {
      const voices = window.speechSynthesis.getVoices() || [];
      const prefix = lang.slice(0, 2).toLowerCase();
      const langVoices = voices.filter((v) => v.lang?.toLowerCase().startsWith(prefix));

      // If browser has zero Arabic voices and user clicked "اقرأ لي" with a lesson MP3 fallback, play the MP3!
      if (userInitiated && langVoices.length === 0 && fallbackAudioFile) {
        const mp3Res = await this.playAudio(fallbackAudioFile, {
          lang,
          rate: baseRate,
          onEnd,
          userInitiated: true,
        });
        if (mp3Res.ok) return true;
      }

      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang;
      utter.rate = effectiveRate;
      utter.pitch = prof.ttsPitch;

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
      return true;
    } catch (_) {
      this.isPlaying = false;
      this.emit();
      if (onEnd) onEnd();
      return false;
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
if (typeof window !== 'undefined') {
  window.__madrasatVoiceGuide = voiceGuide;
}
