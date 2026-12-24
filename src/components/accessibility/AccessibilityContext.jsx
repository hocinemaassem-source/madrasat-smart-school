import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { voiceGuide } from '../../services/voiceGuide';
import { getItemSync, removeItemSync, setItemSync } from '../../utils/storage';

const DARK_KEY = 'madrasat_dark_mode';
const EYE_REST_KEY = 'madrasat_eye_rest_enabled';
const AUTISM_KEY = 'madrasat_autism_mode';
const EYE_REST_INTERVAL_SEC = 20 * 60; // 20 minutes

const AccessibilityContext = createContext(null);

export function AccessibilityProvider({ children }) {
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return getItemSync(DARK_KEY) === '1';
  });

  const [autismMode, setAutismMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return getItemSync(AUTISM_KEY) === '1';
  });

  const [eyeRestEnabled, setEyeRestEnabled] = useState(() => {
    if (typeof window === 'undefined') return false;
    return getItemSync(EYE_REST_KEY) === '1';
  });

  const [eyeRestSecondsLeft, setEyeRestSecondsLeft] = useState(EYE_REST_INTERVAL_SEC);
  const [showEyeRestModal, setShowEyeRestModal] = useState(false);
  const [showVoiceChangerModal, setShowVoiceChangerModal] = useState(false);

  // Clean up any legacy blind-mode class/storage permanently
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('blind-mode');
    }
    if (typeof window !== 'undefined') {
      try {
        removeItemSync('madrasat_blind_mode');
      } catch (_) {}
    }
  }, []);

  // Sync HTML class & persistent storage for Dark Mode
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', darkMode);
    setItemSync(DARK_KEY, darkMode ? '1' : '0');
  }, [darkMode]);

  // Sync HTML class & persistent storage for Autism Calm Mode
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('autism-calm-mode', autismMode);
    setItemSync(AUTISM_KEY, autismMode ? '1' : '0');
  }, [autismMode]);

  // Sync Eye-Rest Timer preference & countdown
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setItemSync(EYE_REST_KEY, eyeRestEnabled ? '1' : '0');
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

  const toggleAutismMode = useCallback(() => {
    voiceGuide.playSfx('tap');
    setAutismMode((prev) => !prev);
  }, []);

  const toggleEyeRest = useCallback(() => {
    voiceGuide.playSfx('tap');
    setEyeRestEnabled((prev) => !prev);
  }, []);

  const triggerEyeRestNow = useCallback(() => {
    setShowEyeRestModal(true);
    voiceGuide.speakText(
      'حان وقت راحة العين! انظر إلى شيء بعيد لمدة عشرين ثانية لترتاح عيناك!',
      { lang: 'ar-SA', userInitiated: true }
    );
  }, []);

  const dismissEyeRest = useCallback(() => {
    voiceGuide.playSfx('success');
    setShowEyeRestModal(false);
    setEyeRestSecondsLeft(EYE_REST_INTERVAL_SEC);
  }, []);

  const openVoiceChanger = useCallback(() => {
    voiceGuide.playSfx('tap');
    setShowVoiceChangerModal(true);
  }, []);

  const closeVoiceChanger = useCallback(() => {
    voiceGuide.playSfx('tap');
    setShowVoiceChangerModal(false);
  }, []);

  return (
    <AccessibilityContext.Provider
      value={{
        darkMode,
        setDarkMode,
        toggleDarkMode,
        autismMode,
        setAutismMode,
        toggleAutismMode,
        eyeRestEnabled,
        setEyeRestEnabled,
        toggleEyeRest,
        eyeRestSecondsLeft,
        showEyeRestModal,
        triggerEyeRestNow,
        dismissEyeRest,
        showVoiceChangerModal,
        openVoiceChanger,
        closeVoiceChanger,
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
      autismMode: false,
      eyeRestEnabled: false,
      eyeRestSecondsLeft: EYE_REST_INTERVAL_SEC,
      showEyeRestModal: false,
      showVoiceChangerModal: false,
      toggleDarkMode: () => {},
      setAutismMode: () => {},
      toggleAutismMode: () => {},
      toggleEyeRest: () => {},
      triggerEyeRestNow: () => {},
      dismissEyeRest: () => {},
      openVoiceChanger: () => {},
      closeVoiceChanger: () => {},
    };
  }
  return ctx;
}
