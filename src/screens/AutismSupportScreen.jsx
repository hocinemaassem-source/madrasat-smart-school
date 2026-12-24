import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Heart, MessageCircle, Puzzle, Sparkles, Volume2 } from 'lucide-react';
import { AUTISM_ASSETS } from '../data/gradesRegistry';
import { voiceGuide } from '../services/voiceGuide';
import SafeImage from '../components/SafeImage';

const PECS_CARDS = [
  { id: 'pecs_food', label: 'طعام', phrase: 'أريد أن آكل الطعام', image: './assets/autism/cards/pecs_food.webp', emoji: '🍎', bg: 'bg-[#FFF3E6] border-[#F2D5B8]' },
  { id: 'pecs_water', label: 'ماء', phrase: 'أريد أن أشرب الماء', image: './assets/autism/cards/pecs_water.webp', emoji: '💧', bg: 'bg-[#EAF5FB] border-[#C3E0F2]' },
  { id: 'pecs_study', label: 'دراسة', phrase: 'أريد أن أدرس الآن', image: './assets/autism/cards/pecs_study.webp', emoji: '📖', bg: 'bg-[#F0F7F2] border-[#C5E2CE]' },
  { id: 'pecs_break', label: 'استراحة', phrase: 'أحتاج إلى استراحة قصيرة', image: './assets/autism/cards/pecs_break.webp', emoji: '🛋️', bg: 'bg-[#F4F0FA] border-[#D8CCF0]' },
  { id: 'pecs_help', label: 'مساعدة', phrase: 'أحتاج إلى مساعدة من فضلك', image: './assets/autism/cards/pecs_help.webp', emoji: '🤝', bg: 'bg-[#FDF1F5] border-[#F2C9D8]' },
  { id: 'pecs_sleep', label: 'نوم', phrase: 'أشعر بالنعاس وأريد النوم', image: './assets/autism/cards/pecs_sleep.webp', emoji: '🌙', bg: 'bg-[#EEF2FA] border-[#CAD5EE]' },
  { id: 'pecs_toilet', label: 'دورة المياه', phrase: 'أحتاج الذهاب إلى دورة المياه', image: './assets/autism/cards/pecs_toilet.webp', emoji: '🧼', bg: 'bg-[#EDF7F6] border-[#C3E4E0]' },
  { id: 'pecs_play', label: 'لعب', phrase: 'أريد أن ألعب بهدوء', image: './assets/autism/cards/pecs_play.webp', emoji: '🧸', bg: 'bg-[#FFF9E6] border-[#EFE0B0]' },
];

const ROUTINE_STEPS = [
  { id: 'routine_wake_up', label: 'أستيقظ', image: './assets/autism/cards/routine_wake_up.webp', emoji: '☀️' },
  { id: 'routine_wash_face', label: 'أغسل وجهي', image: './assets/autism/cards/routine_wash_face.webp', emoji: '💦' },
  { id: 'routine_brush_teeth', label: 'أنظف أسناني', image: './assets/autism/cards/routine_brush_teeth.webp', emoji: '🪥' },
  { id: 'routine_breakfast', label: 'أتناول فطوري', image: './assets/autism/cards/routine_breakfast.webp', emoji: '🥣' },
  { id: 'routine_backpack', label: 'أحضر حقيبتي', image: './assets/autism/cards/routine_backpack.webp', emoji: '🎒' },
  { id: 'routine_school', label: 'أذهب إلى المدرسة', image: './assets/autism/cards/routine_school.webp', emoji: '🚌' },
  { id: 'routine_homework', label: 'أراجع دروسي', image: './assets/autism/cards/routine_homework.webp', emoji: '📝' },
  { id: 'routine_bedtime', label: 'أنام باكراً', image: './assets/autism/cards/routine_bedtime.webp', emoji: '🛌' },
];

const EMOTIONS_CARDS = [
  { id: 'emotion_happy', label: 'سعيد', reply: 'ما أجمل ابتسامتك! أنا سعيد لأنك سعيد.', image: './assets/autism/cards/emotion_happy.webp', emoji: '😊', bg: 'bg-[#FFF8DF]' },
  { id: 'emotion_calm', label: 'هادئ', reply: 'رائع! الهدوء يمنحنا راحة جميلة.', image: './assets/autism/cards/emotion_calm.webp', emoji: '😌', bg: 'bg-[#ECF8F1]' },
  { id: 'emotion_sad', label: 'حزين', reply: 'لا بأس يا بطل، نحن نحبك وندعمك دائماً.', image: './assets/autism/cards/emotion_sad.webp', emoji: '😢', bg: 'bg-[#ECF4FB]' },
  { id: 'emotion_angry', label: 'غاضب', reply: 'لنأخذ نفساً عميقاً وهادئاً معاً: شهيق... زفير.', image: './assets/autism/cards/emotion_angry.webp', emoji: '😠', bg: 'bg-[#FDF0EE]' },
  { id: 'emotion_tired', label: 'متعب', reply: 'يمكنك أخذ استراحة هادئة وشرب قليل من الماء.', image: './assets/autism/cards/emotion_tired.webp', emoji: '😴', bg: 'bg-[#F3EFFA]' },
];

const MATCH_SHAPES = [
  { id: 'match_red_circle', label: 'دائرة حمراء', image: './assets/autism/cards/match_red_circle.webp', emoji: '🔴' },
  { id: 'match_blue_square', label: 'مربع أزرق', image: './assets/autism/cards/match_blue_square.webp', emoji: '🟦' },
  { id: 'match_yellow_triangle', label: 'مثلث أصفر', image: './assets/autism/cards/match_yellow_triangle.webp', emoji: '🔺' },
  { id: 'match_green_star', label: 'نجمة خضراء', image: './assets/autism/cards/match_green_star.webp', emoji: '⭐' },
  { id: 'match_purple_heart', label: 'قلب بنفسجي', image: './assets/autism/cards/match_purple_heart.webp', emoji: '💜' },
];

function CalmCardImage({ src, emoji, alt }) {
  const [failed, setFailed] = useState(false);
  if (failed || !src) {
    return (
      <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-white/80 text-4xl shadow-inner">
        {emoji}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className="h-20 w-20 rounded-2xl object-cover shadow-sm"
    />
  );
}

/**
 * PIN-Locked Autism-Support Mode (وضع دعم التوحّد)
 * Calm, uncluttered pastel sensory-friendly theme:
 * - Soft cream & pastel colors (#FDFBF7)
 * - Zero flashing effects, zero harsh colors
 * - Large, clear touch targets (min 64px)
 * - 360px safe, zero horizontal overflow
 */
export default function AutismSupportScreen({ onBack }) {
  const [activeTab, setActiveTab] = useState('pecs');
  const [sentenceStrip, setSentenceStrip] = useState([]);
  const [doneRoutine, setDoneRoutine] = useState({});
  const [selectedEmotion, setSelectedEmotion] = useState(null);
  const [matchTargetIdx, setMatchTargetIdx] = useState(0);
  const [matchFeedback, setMatchFeedback] = useState('');

  const mainTabs = [
    { id: 'pecs', title: 'التواصل بالصور', image: AUTISM_ASSETS.pecs, fallback: AUTISM_ASSETS.pecsFallback, icon: MessageCircle, bg: 'bg-[#EAF5FB]' },
    { id: 'routine', title: 'الروتين اليومي', image: AUTISM_ASSETS.routine, fallback: AUTISM_ASSETS.routineFallback, icon: CheckCircle2, bg: 'bg-[#EEF7F1]' },
    { id: 'emotions', title: 'المشاعر والتعبير', image: AUTISM_ASSETS.emotions, fallback: AUTISM_ASSETS.emotionsFallback, icon: Heart, bg: 'bg-[#FDF1F5]' },
    { id: 'focus', title: 'التركيز والمطابقة', image: AUTISM_ASSETS.focus, fallback: AUTISM_ASSETS.focusFallback, icon: Puzzle, bg: 'bg-[#F4F0FA]' },
  ];

  const speakCalm = (text) => {
    voiceGuide.speakText(text, { lang: 'ar-SA', rate: 0.9 });
  };

  const handlePecsTap = (card) => {
    setSentenceStrip((prev) => [...prev.slice(-4), card]);
    speakCalm(card.phrase);
  };

  const toggleRoutine = (step) => {
    setDoneRoutine((prev) => {
      const next = !prev[step.id];
      if (next) speakCalm(`أحسنت! تم إنجاز: ${step.label}`);
      return { ...prev, [step.id]: next };
    });
  };

  const handleMatchTap = (shape, idx) => {
    const target = MATCH_SHAPES[matchTargetIdx];
    if (shape.id === target.id) {
      setMatchFeedback(`أحسنت! هذه ${shape.label} 🌟`);
      speakCalm(`أحسنت! هذه ${shape.label}`);
      setMatchTargetIdx((prev) => (prev + 1) % MATCH_SHAPES.length);
    } else {
      setMatchFeedback(`هذه ${shape.label}، لنبحث بهدوء عن ${target.label}.`);
      speakCalm(`لنبحث بهدوء عن ${target.label}`);
    }
  };

  return (
    <div
      dir="rtl"
      data-testid="autism-support-screen"
      className="min-h-dvh w-full max-w-full overflow-x-hidden bg-[#FAF6F0] px-3 pb-10 pt-4 text-slate-800"
    >
      <div className="mx-auto w-full max-w-2xl">
        {/* Top Calm Header */}
        <header className="mb-4 flex items-center justify-between gap-2 rounded-3xl border border-[#E6E0D4] bg-white p-3 shadow-sm">
          <button
            type="button"
            onClick={() => {
              voiceGuide.stop();
              onBack();
            }}
            className="flex min-h-[48px] items-center gap-1.5 rounded-2xl bg-[#EEF4F0] px-3.5 py-2 text-xs font-black text-[#2F5D50] transition active:scale-95"
          >
            <ArrowRight className="h-4 w-4" />
            <span>العودة</span>
          </button>

          <div className="flex min-w-0 items-center gap-2">
            <SafeImage
              src={AUTISM_ASSETS.cover}
              fallbackSrc={AUTISM_ASSETS.coverFallback}
              alt="وضع دعم التوحّد"
              className="h-10 w-10 shrink-0 rounded-xl object-cover"
            />
            <div className="min-w-0">
              <h1 className="truncate font-display text-sm font-black text-slate-800 sm:text-base">
                وضع دعم التوحّد 🧩
              </h1>
              <p className="truncate text-[11px] font-bold text-slate-500">
                بيئة حسية هادئة ومريحة
              </p>
            </div>
          </div>
        </header>

        {/* 4 Main Autism Mode Cards */}
        <div className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {mainTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  speakCalm(tab.title);
                }}
                className={`flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-3xl border-2 p-2.5 text-center transition ${
                  active
                    ? `border-[#7BAE9F] ${tab.bg} shadow-sm`
                    : 'border-[#EAE4D8] bg-white hover:bg-[#FAF7F0]'
                }`}
              >
                <SafeImage
                  src={tab.image}
                  fallbackSrc={tab.fallback}
                  alt={tab.title}
                  className="h-12 w-12 rounded-2xl object-cover"
                />
                <span className="text-xs font-black leading-tight text-slate-800">
                  {tab.title}
                </span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: PECS Communication */}
        {activeTab === 'pecs' && (
          <section className="space-y-4">
            <div className="rounded-3xl border border-[#DCE7EE] bg-white p-3.5 shadow-sm">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-black text-slate-700">شريط الجملة البصرية:</span>
                {sentenceStrip.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSentenceStrip([])}
                    className="rounded-xl bg-[#F4EFE6] px-2.5 py-1 text-[11px] font-bold text-slate-600"
                  >
                    مسح
                  </button>
                )}
              </div>
              <div className="flex min-h-[56px] flex-wrap items-center gap-2 rounded-2xl bg-[#FAF8F4] p-2.5">
                {sentenceStrip.length === 0 ? (
                  <span className="text-xs font-bold text-slate-400">
                    اضغط على أي بطاقة بالأسفل للتعبير عن حاجتك...
                  </span>
                ) : (
                  sentenceStrip.map((c, i) => (
                    <span
                      key={`${c.id}-${i}`}
                      className="inline-flex items-center gap-1.5 rounded-2xl border border-[#D4E4EE] bg-white px-3 py-1.5 text-xs font-black text-slate-800"
                    >
                      <span>{c.emoji}</span>
                      <span>{c.label}</span>
                    </span>
                  ))
                )}
              </div>
              {sentenceStrip.length > 0 && (
                <button
                  type="button"
                  onClick={() => speakCalm(sentenceStrip.map((c) => c.phrase).join('، ثم '))}
                  className="mt-2.5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#DCEEF8] px-4 py-2 text-xs font-black text-[#26546E]"
                >
                  <Volume2 className="h-4 w-4" />
                  <span>نطق الجملة كاملة</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {PECS_CARDS.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => handlePecsTap(card)}
                  className={`flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-3xl border-2 p-3 transition active:scale-95 ${card.bg}`}
                >
                  <CalmCardImage src={card.image} emoji={card.emoji} alt={card.label} />
                  <span className="text-sm font-black text-slate-800">{card.label}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Tab 2: Daily Routine */}
        {activeTab === 'routine' && (
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {ROUTINE_STEPS.map((step) => {
              const done = Boolean(doneRoutine[step.id]);
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => toggleRoutine(step)}
                  className={`flex min-h-[128px] flex-col items-center justify-center gap-2 rounded-3xl border-2 p-3 transition ${
                    done
                      ? 'border-[#86BFA7] bg-[#E9F6EF]'
                      : 'border-[#E6E0D4] bg-white'
                  }`}
                >
                  <CalmCardImage src={step.image} emoji={step.emoji} alt={step.label} />
                  <span className="text-xs font-black text-slate-800">{step.label}</span>
                  <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-bold text-[#2F6B55]">
                    {done ? '✓ تم بهدوء' : 'اضغط عند الإنجاز'}
                  </span>
                </button>
              );
            })}
          </section>
        )}

        {/* Tab 3: Emotions */}
        {activeTab === 'emotions' && (
          <section className="space-y-4">
            {selectedEmotion && (
              <div className="rounded-3xl border-2 border-[#D9E6DF] bg-[#F2F9F5] p-4 text-center">
                <p className="text-sm font-black text-[#2C5B4B]">{selectedEmotion.reply}</p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {EMOTIONS_CARDS.map((emo) => (
                <button
                  key={emo.id}
                  type="button"
                  onClick={() => {
                    setSelectedEmotion(emo);
                    speakCalm(emo.reply);
                  }}
                  className={`flex min-h-[124px] flex-col items-center justify-center gap-2 rounded-3xl border-2 border-[#E6E0D4] p-3 transition active:scale-95 ${emo.bg}`}
                >
                  <CalmCardImage src={emo.image} emoji={emo.emoji} alt={emo.label} />
                  <span className="text-sm font-black text-slate-800">{emo.label}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Tab 4: Calm Visual Matching */}
        {activeTab === 'focus' && (
          <section className="space-y-4 rounded-3xl border border-[#E6E0D4] bg-white p-4 shadow-sm">
            <div className="flex flex-col items-center gap-2 rounded-2xl bg-[#F8F5EE] p-4 text-center">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600">
                <Sparkles className="h-4 w-4 text-[#7BAE9F]" />
                ابحث بهدوء عن الشكل المطابق:
              </span>
              <CalmCardImage
                src={MATCH_SHAPES[matchTargetIdx].image}
                emoji={MATCH_SHAPES[matchTargetIdx].emoji}
                alt={MATCH_SHAPES[matchTargetIdx].label}
              />
              <span className="text-base font-black text-slate-800">
                {MATCH_SHAPES[matchTargetIdx].label}
              </span>
              {matchFeedback && (
                <p className="mt-1 text-xs font-extrabold text-[#2F6B55]">{matchFeedback}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {MATCH_SHAPES.map((shape, idx) => (
                <button
                  key={shape.id}
                  type="button"
                  onClick={() => handleMatchTap(shape, idx)}
                  className="flex min-h-[116px] flex-col items-center justify-center gap-2 rounded-3xl border-2 border-[#E6E0D4] bg-[#FCFBF8] p-3 transition active:scale-95"
                >
                  <CalmCardImage src={shape.image} emoji={shape.emoji} alt={shape.label} />
                  <span className="text-xs font-black text-slate-700">{shape.label}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
