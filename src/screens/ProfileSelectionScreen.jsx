import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Lock, Plus, Sparkles, Star, X } from 'lucide-react';
import { ART_ASSETS, BACKGROUND_ASSETS, MASCOT_ASSETS } from '../data/gradesRegistry';
import { voiceGuide } from '../services/voiceGuide';
import AccessibilityQuickBar from '../components/accessibility/AccessibilityQuickBar';
import { useAccessibility } from '../components/accessibility/AccessibilityContext';
import SafeImage from '../components/SafeImage';
import { resolveProfileIdentity } from '../utils/visualEngine';

/**
 * Screen 1: Profile Selection (اختيار التلميذ)
 * - Default pre-seeded profiles: آدم and عبد الرحمان, plus "+ إضافة تلميذ"
 * - Dark Mode + Eye-Rest + Voice Changer quick toggles
 * - Discreet corner lock button for PIN-protected Parent Space (فضاء الأولياء)
 */
export default function ProfileSelectionScreen({
  profiles = [],
  onSelectProfile,
  onCreateProfile,
  onOpenParentPortal,
}) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newGender, setNewGender] = useState('boy');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      voiceGuide.speakText('مرحباً بكم في مدرسة أم عبد الرحمان! اختر صورتك لنبدأ المغامرة!', {
        lang: 'ar-SA',
      });
    }, 350);
    return () => clearTimeout(timer);
  }, []);

  const handleTapProfile = (profile) => {
    voiceGuide.playSfx('success');
    voiceGuide.speakText(`أهلاً بك يا ${profile.name}! هيا ندخل إلى ساحة المدرسة!`, {
      lang: 'ar-SA',
    });
    onSelectProfile(profile);
  };

  const handleSubmitNew = async (e) => {
    e.preventDefault();
    if (!newName.trim() || creating) return;
    setCreating(true);
    try {
      const created = await onCreateProfile({ name: newName.trim(), gender: newGender });
      voiceGuide.playSfx('success');
      voiceGuide.speakText(`مرحباً بك يا ${created.name} في مدرسة أم عبد الرحمان!`, { lang: 'ar-SA' });
      setNewName('');
      setShowAddModal(false);
    } finally {
      setCreating(false);
    }
  };

  const { autismMode } = useAccessibility();

  return (
    <div
      className={`relative flex min-h-dvh w-full max-w-full flex-col items-center justify-between overflow-x-hidden px-4 py-5 ${
        autismMode
          ? 'bg-[#FAF6F0]'
          : 'bg-gradient-to-b from-blue-50 via-[#F8FAFC] to-emerald-50 dark:from-[#0F172A] dark:via-[#0F172A] dark:to-slate-900'
      }`}
    >
      {/* Soft Pixar background campus backdrop */}
      {!autismMode && (
        <SafeImage
          src={BACKGROUND_ASSETS.homeBg}
          alt=""
          ariaHidden={true}
          className="motion-bg-layer pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20 blur-[1px] dark:opacity-10"
        />
      )}

      {/* Top Bar: Accessibility Controls + Parent Space Button */}
      <div className="relative z-20 flex w-full max-w-2xl flex-wrap items-center justify-between gap-2">
        <AccessibilityQuickBar />

        <button
          type="button"
          data-testid="open-parent-portal-btn"
          onClick={() => {
            voiceGuide.playSfx('tap');
            onOpenParentPortal();
          }}
          aria-label="فضاء الأولياء"
          title="فضاء الأولياء"
          className="touch-target flex items-center gap-1.5 rounded-2xl bg-slate-900/90 px-3.5 py-2 text-xs font-black text-white shadow-lg backdrop-blur-sm transition hover:bg-slate-800 active:scale-95 dark:bg-blue-600"
        >
          <Lock className="h-4 w-4 text-amber-300" />
          <span>فضاء الأولياء</span>
        </button>
      </div>

      {/* Main Content */}
      <main className="relative z-20 my-auto flex w-full max-w-2xl flex-col items-center py-4 text-center">
        {/* School Crest & Welcome Teacher */}
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-4 flex flex-col items-center"
        >
          <img
            src="./icons/app-icon.png"
            alt="شعار مدرسة أم عبد الرحمان"
            className="mb-3 h-24 w-24 rounded-3xl object-cover shadow-xl ring-4 ring-white/90 dark:ring-slate-700 sm:h-28 sm:w-28"
          />
          <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-gradient-to-l from-amber-500 to-orange-500 px-4 py-1.5 text-[11px] font-black text-white shadow-lg ring-4 ring-white/80 dark:ring-slate-800 sm:text-sm">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>أوفلاين 100% • بدون إعلانات • السنة الثالثة ابتدائي 🇩🇿</span>
          </div>
          <h1 className="font-display text-2xl font-black tracking-tight text-slate-900 dark:text-white sm:text-4xl">
            مدرسة أم عبد الرحمان
          </h1>
          <p className="mt-2 text-sm font-bold text-slate-600 dark:text-slate-300 sm:text-lg">
            من سيدرس معنا اليوم؟ اضغط على صورتك!
          </p>
        </motion.div>

        {/* Teacher Greeting Bubble */}
        <div className="mb-6 flex items-center justify-center gap-3">
          <SafeImage
            src={MASCOT_ASSETS.starTeacher}
            fallbackSources={[MASCOT_ASSETS.starTeacherFallback, ART_ASSETS.teacherExplaining]}
            alt="المعلمة أم عبد الرحمان"
            className="h-24 w-24 shrink-0 animate-float-gentle rounded-full object-contain drop-shadow-xl sm:h-28 sm:w-28"
          />
          <div className="rounded-3xl bg-white/95 px-4 py-3 text-right shadow-card ring-2 ring-blue-200 dark:bg-slate-800 dark:ring-slate-700">
            <p className="text-sm font-extrabold text-blue-800 dark:text-blue-300 sm:text-base">
              أهلاً بأبطال الجزائر! 🌟
            </p>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 sm:text-sm">
              4 مراحل ممتعة في كل درس + 8 كتب PDF + بطاقة استحسان ذهبية!
            </p>
          </div>
        </div>

        {/* Circular Profile Cards Grid */}
        <div className="grid w-full grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6">
          {profiles.map((profile, idx) => {
            const identity = resolveProfileIdentity(profile);
            return (
              <motion.button
                key={profile.id}
                type="button"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: idx * 0.08 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => handleTapProfile(profile)}
                className="group flex flex-col items-center rounded-[2rem] bg-white/95 p-4 shadow-glossy ring-4 ring-white/90 transition hover:-translate-y-1 hover:ring-amber-300"
              >
                <div className="relative mb-3 flex h-32 w-32 items-center justify-center overflow-hidden rounded-full bg-gradient-to-b from-sky-100 via-amber-50 to-emerald-100 shadow-inner ring-4 ring-amber-400 transition group-hover:scale-105 sm:h-36 sm:w-36">
                  <SafeImage
                    src={identity.src}
                    fallbackSources={identity.fallbacks}
                    alt={profile.name}
                    className="h-full w-full object-contain pt-1"
                  />
                </div>
                <span className="font-display text-xl font-black text-slate-800">{profile.name}</span>
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-900">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                  <span>{profile.stars || 0} نجمة</span>
                </span>
              </motion.button>
            );
          })}

          {/* Add New Student Button */}
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: profiles.length * 0.08 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              voiceGuide.playSfx('tap');
              setShowAddModal(true);
            }}
            className="flex flex-col items-center justify-center rounded-[2rem] border-4 border-dashed border-teal-400/80 bg-white/75 p-4 shadow-md backdrop-blur-sm transition hover:border-teal-600 hover:bg-white/95"
          >
            <div className="mb-3 flex h-28 w-28 items-center justify-center rounded-full bg-teal-100 text-teal-700 shadow-inner sm:h-32 sm:w-32">
              <Plus className="h-14 w-14 stroke-[2.5]" />
            </div>
            <span className="font-display text-lg font-black text-teal-900">+ إضافة تلميذ</span>
            <span className="mt-1 text-xs font-bold text-teal-700">ولد أو بنت</span>
          </motion.button>
        </div>
      </main>

      {/* Bottom Child-Safety Footer */}
      <footer className="relative z-20 mt-4 text-center text-xs font-bold text-teal-950/75">
        بيئة تعليمية آمنة 100% للأطفال — جميع البيانات محفوظة داخل جهازك فقط
      </footer>

      {/* Add Student Modal */}
      <AnimatePresence>
        {showAddModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-sm"
          >
            <motion.form
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              onSubmit={handleSubmitNew}
              className="relative w-full max-w-md rounded-[2rem] bg-white p-6 shadow-2xl ring-4 ring-amber-200"
            >
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="إغلاق"
                className="absolute left-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <X className="h-5 w-5" />
              </button>

              <h2 className="mb-1 text-center font-display text-2xl font-black text-teal-900">
                إضافة تلميذ جديد 🌟
              </h2>
              <p className="mb-5 text-center text-sm font-bold text-slate-500">
                اختر الشخصية واكتب اسم البطل الصغير
              </p>

              {/* Boy / Girl Avatar Picker */}
              <div className="mb-5 grid grid-cols-2 gap-4">
                {[
                  { id: 'boy', label: 'ولد', src: ART_ASSETS.avatarBoy, ring: 'ring-sky-500 bg-sky-50' },
                  { id: 'girl', label: 'بنت', src: ART_ASSETS.avatarGirl, ring: 'ring-pink-500 bg-pink-50' },
                ].map((opt) => {
                  const selected = newGender === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        voiceGuide.playSfx('tap');
                        setNewGender(opt.id);
                      }}
                      className={`flex flex-col items-center rounded-3xl border-2 p-3 transition ${
                        selected
                          ? `border-transparent ring-4 ${opt.ring} scale-[1.03]`
                          : 'border-slate-200 bg-slate-50 opacity-80'
                      }`}
                    >
                      <img src={opt.src} alt={opt.label} className="h-28 w-28 object-contain" />
                      <span className="mt-1 text-base font-black text-slate-800">{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <label className="mb-2 block text-sm font-extrabold text-slate-700" htmlFor="student-name-input">
                اسم التلميذ:
              </label>
              <input
                id="student-name-input"
                type="text"
                required
                maxLength={24}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="مثال: آدم أو سارة..."
                className="mb-5 w-full rounded-2xl border-2 border-teal-200 bg-teal-50/40 px-4 py-3.5 text-lg font-bold text-slate-800 outline-none focus:border-teal-500 focus:bg-white"
              />

              <button
                type="submit"
                disabled={!newName.trim() || creating}
                className="glossy-btn-3d touch-target w-full rounded-2xl bg-gradient-to-l from-teal-500 to-emerald-600 py-4 text-lg font-black text-white disabled:opacity-50"
              >
                {creating ? 'جاري الحفظ...' : 'حفظ والدخول للمدرسة 🎒'}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
