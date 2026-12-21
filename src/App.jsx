import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { AnimatePresence } from 'framer-motion';

import { db } from './services/db';
import { packManager } from './services/packManager';
import { voiceGuide } from './services/voiceGuide';
import { exitLock } from './services/exitLock';
import { checkRemoteControl, getPersistedLockState } from './services/remoteControl';

import ProfileSelectionScreen from './screens/ProfileSelectionScreen';
import GradesHubScreen from './screens/GradesHubScreen';
import PackDownloadScreen from './screens/PackDownloadScreen';
import G3CourtyardScreen from './screens/G3CourtyardScreen';
import SubjectMapScreen from './screens/SubjectMapScreen';
import LessonRoomScreen from './screens/LessonRoomScreen';
import VoiceReadingCoachScreen from './screens/VoiceReadingCoachScreen';
import ParentPortalScreen from './screens/ParentPortalScreen';
import StickerAlbumModal from './components/StickerAlbumModal';
import PdfBookViewer from './components/PdfBookViewer';
import ExitPinModal from './components/ExitPinModal';
import ForceUpdateLockScreen from './components/ForceUpdateLockScreen';

/**
 * مدرسة عبد الرحمان — Complete Offline-First 2.5D Interactive School World
 * Navigation Stack & Android Hardware Back Button hierarchy:
 * Remote Force Update Lock (unbypassable) → Modal (ExitPin / PDF / Sticker Album) → Lesson → Subject Map / Voice Coach → G3 Courtyard → Grades Hub → Profile Select
 * On Profile Select (root): if Child Exit Lock is enabled, opens ExitPinModal instead of exiting.
 */
export default function App() {
  const [ready, setReady] = useState(false);
  const [profiles, setProfiles] = useState([]);
  const [activeProfile, setActiveProfile] = useState(null);
  const [progressList, setProgressList] = useState([]);
  const [rewards, setRewards] = useState([]);
  const [mistakes, setMistakes] = useState([]);
  const [muted, setMuted] = useState(false);

  // Remote App Control / Force Update Lock State (hydrates synchronously from localStorage)
  const [remoteLock, setRemoteLock] = useState(() => getPersistedLockState());
  const [recheckingRemote, setRecheckingRemote] = useState(false);
  const [recheckNote, setRecheckNote] = useState('');

  // Screen Router State
  // 'profiles' | 'grades_hub' | 'pack_download' | 'g3_courtyard' | 'subject_map' | 'lesson_room' | 'voice_coach' | 'parent_portal'
  const [screen, setScreen] = useState('profiles');
  const [previousScreenBeforeParent, setPreviousScreenBeforeParent] = useState('profiles');
  const [activeBuilding, setActiveBuilding] = useState(null);
  const [activeLessonCtx, setActiveLessonCtx] = useState(null); // { building, book, unit, lesson, flatLessons }
  const [showAlbum, setShowAlbum] = useState(false);
  const [pdfModal, setPdfModal] = useState(null); // { book, page }
  const [showExitPinModal, setShowExitPinModal] = useState(false);

  // Keep refs for Capacitor Android hardware back button listener
  const navRef = useRef({});
  navRef.current = {
    screen,
    showAlbum,
    pdfModal,
    showExitPinModal,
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
      setRemoteLock({ locked: result.locked, config: result.config });
      if (manual) {
        if (result.offline && result.locked) {
          setRecheckNote('لا يوجد اتصال بالإنترنت حالياً — يرجى الاتصال للتحقق من التحديث.');
        } else if (result.locked) {
          setRecheckNote('التحديث لا يزال مطلوباً، يرجى تحميل النسخة الجديدة أولاً.');
        } else {
          setRecheckNote('');
        }
      }
    } finally {
      if (manual) setRecheckingRemote(false);
    }
  }, []);

  const refreshProfileData = useCallback(async (profileId) => {
    const [allProfiles, prog, rew, mist] = await Promise.all([
      db.getProfiles(),
      profileId ? db.getProfileProgress(profileId) : Promise.resolve([]),
      profileId ? db.getProfileRewards(profileId) : Promise.resolve([]),
      profileId ? db.getMistakes(profileId) : Promise.resolve([]),
    ]);
    setProfiles(allProfiles);
    if (profileId) {
      const updated = allProfiles.find((p) => p.id === profileId) || allProfiles[0];
      setActiveProfile(updated || null);
      setProgressList(prog);
      setRewards(rew);
      setMistakes(mist);
    }
  }, []);

  // Boot SQLite / IndexedDB + Legacy Migration + Saved Voice Profile + Exit Lock State + Remote Check
  useEffect(() => {
    let mounted = true;
    db.init()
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
        setReady(true);
      })
      .catch((err) => {
        console.error('Database init error:', err);
        if (mounted) setReady(true);
      });

    // Non-blocking startup remote control check (respects offline-first!)
    runRemoteControlCheck(false);

    return () => {
      mounted = false;
    };
  }, [runRemoteControlCheck]);

  // Re-check remote control whenever app resumes (Capacitor appStateChange + Web visibilitychange)
  useEffect(() => {
    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        runRemoteControlCheck(false);
      }
    };
    document.addEventListener('visibilitychange', onVisChange);

    let appStateHandle = null;
    if (Capacitor.isNativePlatform()) {
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          runRemoteControlCheck(false);
        }
      }).then((listener) => {
        appStateHandle = listener;
      });
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      if (appStateHandle) appStateHandle.remove();
    };
  }, [runRemoteControlCheck]);

  // Android Hardware Back Button Handling (@capacitor/app) + Force Update Block + Child Exit Lock Guard
  useEffect(() => {
    const handleHardwareBack = () => {
      const cur = navRef.current;
      // Block hardware back-button bypass completely while Force Update Lock Screen is active
      if (cur.remoteLocked) {
        return;
      }
      voiceGuide.stop();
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
      } else if (cur.screen === 'lesson_room') {
        setScreen('subject_map');
      } else if (cur.screen === 'subject_map' || cur.screen === 'voice_coach') {
        setScreen('g3_courtyard');
      } else if (cur.screen === 'g3_courtyard' || cur.screen === 'pack_download') {
        setScreen('grades_hub');
      } else if (cur.screen === 'grades_hub') {
        setScreen('profiles');
      } else {
        // Attempting to exit from root screen: enforce Child Exit Lock if active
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
  }, []);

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
    const mist = await db.getMistakes(activeProfile.id);
    setMistakes(mist);
  };

  if (!ready) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#FFF9F0] p-6 text-center">
        <img
          src="./assets/art/teacher-explaining.png"
          alt="مدرسة عبد الرحمان"
          className="h-32 w-32 animate-float-slow object-contain"
        />
        <h1 className="mt-4 font-display text-2xl font-black text-teal-900">
          مدرسة عبد الرحمان
        </h1>
        <p className="mt-1 text-sm font-bold text-slate-500">جاري تجهيز المدرسة...</p>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-dvh">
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
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenBuilding={handleOpenBuilding}
          onOpenAlbum={() => setShowAlbum(true)}
          onBackToGradesHub={() => {
            voiceGuide.stop();
            setScreen('grades_hub');
          }}
        />
      )}

      {screen === 'subject_map' && activeBuilding && (
        <SubjectMapScreen
          building={activeBuilding}
          profile={activeProfile}
          progressList={progressList}
          unlockedRewardsCount={unlockedStickerIds.size}
          muted={muted}
          onToggleMute={handleToggleMute}
          onStartLesson={(ctx) => {
            setActiveLessonCtx(ctx);
            setScreen('lesson_room');
          }}
          onOpenPdf={(book, page) => setPdfModal({ book, page })}
          onOpenAlbum={() => setShowAlbum(true)}
          onBack={() => setScreen('g3_courtyard')}
        />
      )}

      {screen === 'lesson_room' && activeLessonCtx && (
        <LessonRoomScreen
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
          checking={recheckingRemote}
          recheckNote={recheckNote}
          onRecheck={() => runRemoteControlCheck(true)}
        />
      )}
    </div>
  );
}
