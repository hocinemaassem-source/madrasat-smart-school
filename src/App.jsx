import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { AnimatePresence } from 'framer-motion';

import { db } from './services/db';
import { offlineStore } from './db/offlineStore';
import { packManager } from './services/packManager';
import { voiceGuide } from './services/voiceGuide';
import { exitLock } from './services/exitLock';
import {
  checkRemoteControl,
  dismissBroadcastMessage,
  dismissOptionalUpdate,
  getPersistedLockState,
  openUpdateUrl,
} from './services/remoteControl';
import {
  isRegistrationDone,
  syncPendingRegistration,
} from './services/registrationService';
import { hydrateStorage } from './utils/storage';

import FirstTimeRegistrationScreen from './screens/FirstTimeRegistrationScreen';
import ProfileSelectionScreen from './screens/ProfileSelectionScreen';
import GradesHubScreen from './screens/GradesHubScreen';
import PackDownloadScreen from './screens/PackDownloadScreen';
import G3CourtyardScreen from './screens/G3CourtyardScreen';
import VoiceReadingCoachScreen from './screens/VoiceReadingCoachScreen';
import ParentPortalScreen from './screens/ParentPortalScreen';
import AutismSupportScreen from './screens/AutismSupportScreen';
import ParentPinGate from './components/parent/ParentPinGate';
import ChantKaraokePlayer from './components/ChantKaraokePlayer';

import SubjectPathMap from './components/map/SubjectPathMap';
import SmartReviewBagScreen from './components/map/SmartReviewBagScreen';
import OfflinePdfLibraryScreen from './components/map/OfflinePdfLibraryScreen';
import BottomNavBar from './components/map/BottomNavBar';
import FourStageLessonEngine from './components/lesson/FourStageLessonEngine';

import {
  AccessibilityProvider,
  useAccessibility,
} from './components/accessibility/AccessibilityContext';
import EyeRestModal from './components/accessibility/EyeRestModal';
import VoiceChangerModal from './components/accessibility/VoiceChangerModal';

import StickerAlbumModal from './components/StickerAlbumModal';
import PdfBookViewer from './components/PdfBookViewer';
import ExitPinModal from './components/ExitPinModal';
import ForceUpdateLockScreen from './components/ForceUpdateLockScreen';

/**
 * مدرسة أم عبد الرحمان — Offline-First Gamified 4-Stage School World
 * Navigation Stack & Android Hardware Back Button hierarchy:
 * Remote Force Update Lock (unbypassable) → Modal (VoiceChanger / EyeRest / ExitPin / PDF / Sticker Album)
 * → 4-Stage Lesson → Subject Path Map / Voice Coach / Smart Review / PDF Library
 * → G3 Courtyard → Grades Hub → Profile Select
 */
function SchoolAppShell() {
  const [ready, setReady] = useState(false);
  const [profiles, setProfiles] = useState([]);
  const [activeProfile, setActiveProfile] = useState(null);
  const [progressList, setProgressList] = useState([]);
  const [rewards, setRewards] = useState([]);
  const [mistakes, setMistakes] = useState([]);
  const [dueReviewCount, setDueReviewCount] = useState(0);
  const [muted, setMuted] = useState(false);

  const {
    autismMode,
    setAutismMode,
    showEyeRestModal,
    dismissEyeRest,
    showVoiceChangerModal,
    closeVoiceChanger,
  } = useAccessibility();

  // Remote App Control / Force Update Lock State (hydrates synchronously from localStorage)
  const [remoteLock, setRemoteLock] = useState(() => getPersistedLockState());
  const [recheckingRemote, setRecheckingRemote] = useState(false);
  const [recheckNote, setRecheckNote] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [optionalUpdateVersion, setOptionalUpdateVersion] = useState(null);
  const [registrationDone, setRegistrationDone] = useState(true);

  // Screen Router State
  // 'profiles' | 'grades_hub' | 'pack_download' | 'g3_courtyard' | 'subject_map' | 'lesson_room' | 'voice_coach' | 'smart_review' | 'pdf_library' | 'parent_portal'
  const [screen, setScreen] = useState('profiles');
  const [previousScreenBeforeParent, setPreviousScreenBeforeParent] = useState('profiles');
  const [activeBuilding, setActiveBuilding] = useState(null);
  const [activeLessonCtx, setActiveLessonCtx] = useState(null);
  const [showAlbum, setShowAlbum] = useState(false);
  const [pdfModal, setPdfModal] = useState(null);
  const [showExitPinModal, setShowExitPinModal] = useState(false);

  const navRef = useRef({});
  navRef.current = {
    screen,
    showAlbum,
    pdfModal,
    showExitPinModal,
    showEyeRestModal,
    showVoiceChangerModal,
    previousScreenBeforeParent,
    remoteLocked: remoteLock.locked,
  };

  const runRemoteControlCheck = useCallback(async (manual = false) => {
    if (manual) {
      setRecheckingRemote(true);
      setRecheckNote('');
    }
    try {
      const result = await checkRemoteControl();
      setRemoteLock({
        locked: result.locked,
        lockReason: result.lockReason,
        config: result.config,
      });
      if (!result.locked && !result.offline) {
        setBroadcastMessage(result.broadcastMessage || '');
        setOptionalUpdateVersion(result.optionalUpdateVersion || null);
      }
      if (manual) {
        if (result.offline && result.locked) {
          setRecheckNote('لا يوجد اتصال بالإنترنت حالياً — يرجى الاتصال للتحقق من التحديث.');
        } else if (result.locked) {
          setRecheckNote(
            result.lockReason === 'maintenance'
              ? 'التطبيق لا يزال في صيانة مؤقتة، يرجى المحاولة لاحقاً.'
              : 'التحديث لا يزال مطلوباً، يرجى تحميل النسخة الجديدة أولاً.'
          );
        } else {
          setRecheckNote('');
        }
      }
    } finally {
      if (manual) setRecheckingRemote(false);
    }
  }, []);

  const refreshProfileData = useCallback(async (profileId) => {
    const [allProfiles, prog, rew, mist, reviewQueue] = await Promise.all([
      db.getProfiles(),
      profileId ? db.getProfileProgress(profileId) : Promise.resolve([]),
      profileId ? db.getProfileRewards(profileId) : Promise.resolve([]),
      profileId ? db.getMistakes(profileId) : Promise.resolve([]),
      profileId ? offlineStore.getReviewQueue(profileId) : Promise.resolve([]),
    ]);
    setProfiles(allProfiles);
    if (profileId) {
      const updated = allProfiles.find((p) => p.id === profileId) || allProfiles[0];
      setActiveProfile(updated || null);
      setProgressList(prog);
      setRewards(rew);
      setMistakes(mist);
      setDueReviewCount(reviewQueue.length);
    }
  }, []);

  // Boot Persistent Capacitor Preferences + Core SQLite/IndexedDB + Extended Offline Store + Saved Voice Profile + Exit Lock + Remote Check
  useEffect(() => {
    let mounted = true;
    hydrateStorage()
      .then(() => Promise.all([db.init(), offlineStore.init()]))
      .then(() =>
        Promise.all([
          db.getProfiles(),
          voiceGuide.loadSavedVoiceProfile(),
          exitLock.loadState(),
        ])
      )
      .then(([list]) => {
        if (!mounted) return;
        setProfiles(list);
        setRegistrationDone(isRegistrationDone());
        setReady(true);
        void syncPendingRegistration();
      })
      .catch((err) => {
        console.error('Database init error:', err);
        if (mounted) {
          setRegistrationDone(isRegistrationDone());
          setReady(true);
        }
      });

    runRemoteControlCheck(false);
    return () => {
      mounted = false;
    };
  }, [runRemoteControlCheck]);

  // Re-check remote control & retry pending registration whenever app resumes or comes back online
  useEffect(() => {
    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        runRemoteControlCheck(false);
        void syncPendingRegistration();
      }
    };
    const onOnline = () => {
      runRemoteControlCheck(false);
      void syncPendingRegistration();
    };
    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('online', onOnline);

    let appStateHandle = null;
    if (Capacitor.isNativePlatform()) {
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          runRemoteControlCheck(false);
          void syncPendingRegistration();
        }
      }).then((listener) => {
        appStateHandle = listener;
      });
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('online', onOnline);
      if (appStateHandle) appStateHandle.remove();
    };
  }, [runRemoteControlCheck]);

  // Android Hardware Back Button Handling
  useEffect(() => {
    const handleHardwareBack = () => {
      const cur = navRef.current;
      if (cur.remoteLocked) return;
      voiceGuide.stop();
      if (cur.showVoiceChangerModal) {
        closeVoiceChanger();
        return;
      }
      if (cur.showEyeRestModal) {
        dismissEyeRest();
        return;
      }
      if (cur.showExitPinModal) {
        setShowExitPinModal(false);
        return;
      }
      if (cur.pdfModal) {
        setPdfModal(null);
        return;
      }
      if (cur.showAlbum) {
        setShowAlbum(false);
        return;
      }
      if (cur.screen === 'parent_portal') {
        setScreen(cur.previousScreenBeforeParent || 'profiles');
      } else if (cur.screen === 'autism_gate' || cur.screen === 'autism_mode' || cur.screen === 'chants') {
        setScreen('g3_courtyard');
      } else if (cur.screen === 'lesson_room') {
        setScreen('subject_map');
      } else if (
        cur.screen === 'subject_map' ||
        cur.screen === 'voice_coach' ||
        cur.screen === 'smart_review' ||
        cur.screen === 'pdf_library'
      ) {
        setScreen('g3_courtyard');
      } else if (cur.screen === 'g3_courtyard' || cur.screen === 'pack_download') {
        setScreen('grades_hub');
      } else if (cur.screen === 'grades_hub') {
        setScreen('profiles');
      } else {
        if (exitLock.isEnabled()) {
          setShowExitPinModal(true);
        } else if (Capacitor.isNativePlatform()) {
          CapApp.exitApp();
        }
      }
    };

    window.addEventListener('madrasat:hardware-back', handleHardwareBack);
    let handle = null;
    if (Capacitor.isNativePlatform()) {
      CapApp.addListener('backButton', handleHardwareBack).then((listener) => {
        handle = listener;
      });
    }

    return () => {
      window.removeEventListener('madrasat:hardware-back', handleHardwareBack);
      if (handle) handle.remove();
    };
  }, [dismissEyeRest]);

  const unlockedStickerIds = useMemo(
    () => new Set(rewards.map((r) => r.sticker_id)),
    [rewards]
  );

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    voiceGuide.setMuted(next);
  };

  const handleSelectProfile = async (profile) => {
    setActiveProfile(profile);
    await refreshProfileData(profile.id);
    setScreen('grades_hub');
  };

  const handleCreateProfile = async ({ name, gender }) => {
    const created = await db.createProfile({ name, gender });
    await refreshProfileData(created.id);
    return created;
  };

  const handleEnterGrade = async (gradeCode) => {
    if (gradeCode !== 'G3') return;
    const installed = await packManager.isPackInstalled('g3');
    if (installed) {
      setScreen('g3_courtyard');
    } else {
      setScreen('pack_download');
    }
  };

  const handleOpenBuilding = (building) => {
    setActiveBuilding(building);
    if (building.isVoiceCoach) {
      setScreen('voice_coach');
    } else {
      setScreen('subject_map');
    }
  };

  const handleCompleteLesson = async (payload) => {
    if (!activeProfile) return null;
    const res = await db.saveLessonResult({
      profileId: activeProfile.id,
      ...payload,
    });
    await refreshProfileData(activeProfile.id);
    return res;
  };

  const handleLogMistake = async ({ subjectId, lessonId, concept }) => {
    if (!activeProfile) return;
    await db.logMistake({
      profileId: activeProfile.id,
      subjectId,
      lessonId,
      concept,
    });
    const [mist, queue] = await Promise.all([
      db.getMistakes(activeProfile.id),
      offlineStore.getReviewQueue(activeProfile.id),
    ]);
    setMistakes(mist);
    setDueReviewCount(queue.length);
  };

  const handleBottomNavSelect = (tabId) => {
    voiceGuide.stop();
    if (tabId === 'parent_portal') {
      setPreviousScreenBeforeParent(screen);
      setScreen('parent_portal');
    } else {
      setScreen(tabId);
    }
  };

  const showBottomNav = [
    'g3_courtyard',
    'subject_map',
    'smart_review',
    'pdf_library',
    'voice_coach',
  ].includes(screen);

  const activeBottomTab =
    screen === 'subject_map' || screen === 'voice_coach' ? 'g3_courtyard' : screen;

  if (!ready) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F8FAFC] p-6 text-center dark:bg-[#0F172A]">
        <img
          src="./icons/app-icon.png"
          alt="مدرسة أم عبد الرحمان"
          className="h-32 w-32 animate-float-slow rounded-3xl object-cover shadow-xl ring-4 ring-white/80"
        />
        <h1 className="mt-4 font-display text-2xl font-black text-blue-900 dark:text-white">
          مدرسة أم عبد الرحمان
        </h1>
        <p className="mt-1 text-sm font-bold text-slate-500 dark:text-slate-400">
          جاري تجهيز المدرسة...
        </p>
      </div>
    );
  }

  if (!registrationDone && !remoteLock.locked) {
    return (
      <FirstTimeRegistrationScreen
        existingProfiles={profiles}
        onCreateChildProfile={handleCreateProfile}
        onComplete={async () => {
          setRegistrationDone(true);
          await refreshProfileData(null);
        }}
      />
    );
  }

  return (
    <div
      dir="rtl"
      className={`min-h-dvh overflow-x-hidden ${autismMode ? 'bg-[#FAF6F0]' : 'bg-[#F8FAFC] dark:bg-[#0F172A]'}`}
    >
      {/* Dismissible Admin Broadcast Message */}
      {broadcastMessage && !remoteLock.locked && (
        <div
          role="status"
          data-testid="broadcast-message-banner"
          className="relative z-40 mx-auto flex w-full max-w-2xl items-start justify-between gap-2 bg-amber-50 px-3.5 py-2.5 text-xs font-extrabold text-amber-950 shadow-sm ring-1 ring-amber-200 dark:bg-amber-950/80 dark:text-amber-100 dark:ring-amber-800"
        >
          <p className="min-w-0 flex-1 leading-relaxed">📢 {broadcastMessage}</p>
          <button
            type="button"
            aria-label="إغلاق الرسالة"
            onClick={() => {
              dismissBroadcastMessage(broadcastMessage);
              setBroadcastMessage('');
            }}
            className="shrink-0 rounded-lg bg-amber-200/70 px-2 py-1 text-[11px] font-black text-amber-900 hover:bg-amber-300 dark:bg-amber-800 dark:text-amber-100"
          >
            إغلاق ✕
          </button>
        </div>
      )}

      {/* Optional Update Notice (non-blocking) */}
      {optionalUpdateVersion && !remoteLock.locked && (
        <div
          data-testid="optional-update-banner"
          className="relative z-40 mx-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-2 bg-teal-600 px-3.5 py-2 text-xs font-black text-white shadow-sm"
        >
          <span>✨ يتوفر تحديث جديد (v{optionalUpdateVersion})</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openUpdateUrl(remoteLock.config?.updateUrl)}
              className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-black text-teal-800"
            >
              تحميل
            </button>
            <button
              type="button"
              aria-label="إغلاق إشعار التحديث"
              onClick={() => {
                dismissOptionalUpdate(optionalUpdateVersion);
                setOptionalUpdateVersion(null);
              }}
              className="rounded-lg bg-white/20 px-2 py-1 text-[11px] font-black text-white"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {screen === 'profiles' && (
        <ProfileSelectionScreen
          profiles={profiles}
          onSelectProfile={handleSelectProfile}
          onCreateProfile={handleCreateProfile}
          onOpenParentPortal={() => {
            setPreviousScreenBeforeParent('profiles');
            setScreen('parent_portal');
          }}
        />
      )}

      {screen === 'grades_hub' && (
        <GradesHubScreen
          profile={activeProfile}
          onEnterGrade={handleEnterGrade}
          onBackToProfiles={() => {
            voiceGuide.stop();
            setScreen('profiles');
          }}
          onOpenParentPortal={() => {
            voiceGuide.stop();
            setPreviousScreenBeforeParent('grades_hub');
            setScreen('parent_portal');
          }}
        />
      )}

      {screen === 'pack_download' && (
        <PackDownloadScreen
          packId="g3"
          onReady={() => setScreen('g3_courtyard')}
          onBack={() => setScreen('grades_hub')}
        />
      )}

      {screen === 'g3_courtyard' && (
        <G3CourtyardScreen
          profile={activeProfile}
          progressList={progressList}
          unlockedRewardsCount={unlockedStickerIds.size}
          dueReviewCount={dueReviewCount}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenBuilding={handleOpenBuilding}
          onOpenAlbum={() => setShowAlbum(true)}
          onOpenSmartReview={() => setScreen('smart_review')}
          onOpenSection={(sectionId) => {
            if (sectionId === 'writing') {
              setScreen('voice_coach');
            } else if (sectionId === 'chants') {
              setScreen('chants');
            } else if (sectionId === 'review_mistakes') {
              setScreen('smart_review');
            } else if (sectionId === 'library') {
              setScreen('pdf_library');
            } else if (sectionId === 'shop' || sectionId === 'achievements') {
              setShowAlbum(true);
            } else if (sectionId === 'parents_space' || sectionId === 'session_summary') {
              setPreviousScreenBeforeParent('g3_courtyard');
              setScreen('parent_portal');
            }
          }}
          onOpenAutismMode={() => setScreen('autism_gate')}
          onBackToGradesHub={() => {
            voiceGuide.stop();
            setScreen('grades_hub');
          }}
        />
      )}

      {screen === 'chants' && (
        <ChantKaraokePlayer onBack={() => setScreen('g3_courtyard')} />
      )}

      {screen === 'autism_gate' && (
        <ParentPinGate
          title="وضع دعم التوحّد — دخول الأولياء"
          onUnlocked={() => {
            setAutismMode(true);
            setScreen('autism_mode');
          }}
          onBack={() => setScreen('g3_courtyard')}
        />
      )}

      {screen === 'autism_mode' && (
        <AutismSupportScreen onBack={() => setScreen('g3_courtyard')} />
      )}

      {screen === 'subject_map' && activeBuilding && (
        <SubjectPathMap
          building={activeBuilding}
          profile={activeProfile}
          progressList={progressList}
          onStartLesson={(ctx) => {
            setActiveLessonCtx(ctx);
            setScreen('lesson_room');
          }}
          onOpenPdf={(book, page) => setPdfModal({ book, page })}
          onBack={() => setScreen('g3_courtyard')}
        />
      )}

      {screen === 'lesson_room' && activeLessonCtx && (
        <FourStageLessonEngine
          building={activeLessonCtx.building}
          book={activeLessonCtx.book}
          lesson={activeLessonCtx.lesson}
          flatLessons={activeLessonCtx.flatLessons}
          profile={activeProfile}
          onCompleteLesson={handleCompleteLesson}
          onLogMistake={handleLogMistake}
          onOpenNextLesson={(nextLesson) => {
            setActiveLessonCtx((prev) => (prev ? { ...prev, lesson: nextLesson } : prev));
          }}
          onOpenPdf={(book, page) => setPdfModal({ book, page })}
          onBack={() => setScreen('subject_map')}
        />
      )}

      {screen === 'smart_review' && (
        <SmartReviewBagScreen
          profile={activeProfile}
          onReviewUpdated={(count) => setDueReviewCount(count)}
        />
      )}

      {screen === 'pdf_library' && (
        <OfflinePdfLibraryScreen
          onOpenPdf={(book, page) => setPdfModal({ book, page })}
        />
      )}

      {screen === 'voice_coach' && (
        <VoiceReadingCoachScreen
          profile={activeProfile}
          mistakes={mistakes}
          unlockedRewardsCount={unlockedStickerIds.size}
          muted={muted}
          onToggleMute={handleToggleMute}
          onSaveSession={handleCompleteLesson}
          onLogMistake={handleLogMistake}
          onOpenAlbum={() => setShowAlbum(true)}
          onBack={() => setScreen('g3_courtyard')}
        />
      )}

      {screen === 'parent_portal' && (
        <ParentPortalScreen
          profiles={profiles}
          onRefreshProfiles={() => refreshProfileData(activeProfile?.id)}
          onStartPackDownload={() => setScreen('pack_download')}
          onRequestExitApp={() => {
            if (exitLock.isEnabled()) {
              setShowExitPinModal(true);
            } else {
              exitLock.exitAppWithUnlock();
            }
          }}
          onBack={() => setScreen(previousScreenBeforeParent || 'profiles')}
        />
      )}

      {/* Persistent Mobile-First Bottom Nav Bar */}
      {showBottomNav && (
        <BottomNavBar
          activeTab={activeBottomTab}
          dueReviewCount={dueReviewCount}
          onSelectTab={handleBottomNavSelect}
        />
      )}

      {/* Unlockable Sticker & Badge Album Modal */}
      <AnimatePresence>
        {showAlbum && (
          <StickerAlbumModal
            profile={activeProfile}
            unlockedIds={unlockedStickerIds}
            onClose={() => setShowAlbum(false)}
          />
        )}
      </AnimatePresence>

      {/* Offline PDF Textbook Viewer Modal */}
      {pdfModal && (
        <PdfBookViewer
          book={pdfModal.book}
          initialPage={pdfModal.page}
          onClose={() => setPdfModal(null)}
        />
      )}

      {/* Quick-Access Voice Changer & Pitch Control Modal */}
      <AnimatePresence>
        {showVoiceChangerModal && (
          <VoiceChangerModal onClose={closeVoiceChanger} />
        )}
      </AnimatePresence>

      {/* 20-Minute Gentle Eye-Rest Reminder Modal */}
      {showEyeRestModal && <EyeRestModal onFinish={dismissEyeRest} />}

      {/* Child Exit Lock 4-Digit Parent PIN Modal */}
      <AnimatePresence>
        {showExitPinModal && !remoteLock.locked && (
          <ExitPinModal
            onVerified={async () => {
              setShowExitPinModal(false);
              await exitLock.exitAppWithUnlock();
            }}
            onCancel={() => setShowExitPinModal(false)}
          />
        )}
      </AnimatePresence>

      {/* Unbypassable Remote App Control / Force Update Lock Overlay */}
      {remoteLock.locked && (
        <ForceUpdateLockScreen
          config={remoteLock.config}
          lockReason={remoteLock.lockReason}
          rechecking={recheckingRemote}
          recheckNote={recheckNote}
          onRecheck={() => runRemoteControlCheck(true)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AccessibilityProvider>
      <SchoolAppShell />
    </AccessibilityProvider>
  );
}
