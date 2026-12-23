import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { voiceGuide } from '../../services/voiceGuide';

const DARK_KEY = 'madrasat_dark_mode';
const BLIND_KEY = 'madrasat_blind_mode';
const EYE_REST_KEY = 'madrasat_eye_rest_enabled';
const EYE_REST_INTERVAL_SEC = 20 * 60; // 20 minutes

const AccessibilityContext = createContext(null);

export function AccessibilityProvider({ children }) {
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage?.getItem(DARK_KEY) === '1';
  });

  const [blindMode, setBlindMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage?.getItem(BLIND_KEY) === '1';
  });

  const [eyeRestEnabled, setEyeRestEnabled] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage?.getItem(EYE_REST_KEY) === '1';
  });

  const [eyeRestSecondsLeft, setEyeRestSecondsLeft] = useState(EYE_REST_INTERVAL_SEC);
  const [showEyeRestModal, setShowEyeRestModal] = useState(false);
  const [lastAnnouncement, setLastAnnouncement] = useState('');

  // Sync HTML classes & localStorage for Dark Mode
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', darkMode);
    window.localStorage?.setItem(DARK_KEY, darkMode ? '1' : '0');
  }, [darkMode]);

  // Sync HTML classes & localStorage for Blind / Low-Vision Mode (وضع الكفيف)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('blind-mode', blindMode);
    window.localStorage?.setItem(BLIND_KEY, blindMode ? '1' : '0');
  }, [blindMode]);

  // Global tap / focus narrator when Blind Mode is active
  const blindRef = useRef(blindMode);
  blindRef.current = blindMode;

  const speakLabel = useCallback((text, force = false) => {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    if (force || blindRef.current) {
      setLastAnnouncement(clean);
      voiceGuide.unlockAudio();
      voiceGuide.speakText(clean, { lang: 'ar-SA' });
    }
  }, []);

  useEffect(() => {
    if (!blindMode || typeof document === 'undefined') return;

    const extractLabel = (el) => {
      if (!el) return '';
      const target = el.closest('button, [role="button"], a, input, select, [data-speak]');
      if (!target) return '';
      return (
        target.getAttribute('data-speak') ||
        target.getAttribute('aria-label') ||
        target.getAttribute('title') ||
        target.innerText ||
        ''
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 140);
    };

    const handleClickCapture = (ev) => {
      const label = extractLabel(ev.target);
      if (label) {
        setLastAnnouncement(label);
        voiceGuide.unlockAudio();
        voiceGuide.speakText(label, { lang: 'ar-SA' });
      }
    };

    document.addEventListener('click', handleClickCapture, true);
    return () => document.removeEventListener('click', handleClickCapture, true);
  }, [blindMode]);

  // Sync Eye-Rest Timer preference & countdown
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage?.setItem(EYE_REST_KEY, eyeRestEnabled ? '1' : '0');
    }
    if (!eyeRestEnabled) {
      setEyeRestSecondsLeft(EYE_REST_INTERVAL_SEC);
      setShowEyeRestModal(false);
      return;
    }

    const timer = setInterval(() => {
      setEyeRestSecondsLeft((prev) => {
        if (prev <= 1) {
          setShowEyeRestModal(true);
          voiceGuide.playSfx('step');
          voiceGuide.speakText(
            'حان وقت راحة العين! انظر إلى مكان بعيد لمدة عشرين ثانية ثم عد للدراسة يا بطل!',
            { lang: 'ar-SA' }
          );
          return EYE_REST_INTERVAL_SEC;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [eyeRestEnabled]);

  const toggleDarkMode = useCallback(() => {
    voiceGuide.playSfx('tap');
    setDarkMode((d) => !d);
  }, []);

  const toggleBlindMode = useCallback(() => {
    voiceGuide.playSfx('tap');
    setBlindMode((prev) => {
      const next = !prev;
      const msg = next
        ? 'تم تفعيل وضع الكفيف وضعاف البصر. سيتم قراءة كل زر تضغط عليه بصوت واضح.'
        : 'تم إيقاف وضع الكفيف.';
      setLastAnnouncement(msg);
      voiceGuide.speakText(msg, { lang: 'ar-SA' });
      return next;
    });
  }, []);

  const toggleEyeRest = useCallback(() => {
    voiceGuide.playSfx('tap');
    setEyeRestEnabled((prev) => !prev);
  }, []);

  const triggerEyeRestNow = useCallback(() => {
    setShowEyeRestModal(true);
    voiceGuide.speakText(
      'حان وقت راحة العين! انظر إلى شيء بعيد لمدة عشرين ثانية لترتاح عيناك!',
      { lang: 'ar-SA' }
    );
  }, []);

  const dismissEyeRest = useCallback(() => {
    voiceGuide.playSfx('success');
    setShowEyeRestModal(false);
    setEyeRestSecondsLeft(EYE_REST_INTERVAL_SEC);
  }, []);

  return (
    <AccessibilityContext.Provider
      value={{
        darkMode,
        setDarkMode,
        toggleDarkMode,
        blindMode,
        setBlindMode,
        toggleBlindMode,
        eyeRestEnabled,
        setEyeRestEnabled,
        toggleEyeRest,
        eyeRestSecondsLeft,
        showEyeRestModal,
        triggerEyeRestNow,
        dismissEyeRest,
        lastAnnouncement,
        speakLabel,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    return {
      darkMode: false,
      blindMode: false,
      eyeRestEnabled: false,
      eyeRestSecondsLeft: EYE_REST_INTERVAL_SEC,
      showEyeRestModal: false,
      lastAnnouncement: '',
      toggleDarkMode: () => {},
      toggleBlindMode: () => {},
      toggleEyeRest: () => {},
      triggerEyeRestNow: () => {},
      dismissEyeRest: () => {},
      speakLabel: () => {},
    };
  }
  return ctx;
}
