import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Mic, MicOff, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import { loadWordsIndex } from '../data/gradesRegistry';
import TopHudBar from '../components/TopHudBar';
import TeacherMascot from '../components/TeacherMascot';
import { voiceGuide } from '../services/voiceGuide';

const ARABIC_LETTERS_DRILL = [
  { char: 'أَ  إِ  أُ', name: 'حرف الألف', sample: 'أَسَدٌ' },
  { char: 'بَ  بِ  بُ', name: 'حرف الباء', sample: 'بَيْتٌ' },
  { char: 'تَ  تِ  تُ', name: 'حرف التاء', sample: 'تُفّاحٌ' },
  { char: 'جَ  جِ  جُ', name: 'حرف الجيم', sample: 'جَزائِرُ' },
  { char: 'دَ  دِ  دُ', name: 'حرف الدال', sample: 'دَرْسٌ' },
  { char: 'رَ  رِ  رُ', name: 'حرف الراء', sample: 'رَبيعٌ' },
  { char: 'سَ  سِ  سُ', name: 'حرف السين', sample: 'سَلامٌ' },
  { char: 'شَ  شِ  شُ', name: 'حرف الشين', sample: 'شَمْسٌ' },
  { char: 'عَ  عِ  عُ', name: 'حرف العين', sample: 'عِلْمٌ' },
  { char: 'قَ  قِ  قُ', name: 'حرف القاف', sample: 'قَلَمٌ' },
  { char: 'مَ  مِ  مُ', name: 'حرف الميم', sample: 'مَدْرَسَةٌ' },
  { char: 'نَ  نِ  نُ', name: 'حرف النون', sample: 'نُورٌ' },
];

const READING_PASSAGES = [
  {
    id: 'p1',
    title: 'مدرستي الجميلة',
    lang: 'ar-SA',
    text: 'أُحِبُّ مَدْرَسَتي الكَبيرَةَ، أَذْهَبُ إِلَيْها كُلَّ صَباحٍ مَعَ أَصْدِقائي لِنَتَعَلَّمَ القِراءَةَ وَالحِسابَ.',
  },
  {
    id: 'p2',
    title: 'وطني الجزائر',
    lang: 'ar-SA',
    text: 'الجَزائِرُ وَطَني الحَبيبُ، أَرْضُها واسِعَةٌ وَجَميلَةٌ، وَشَعْبُها كَريمٌ وَمُتَعاوِنٌ.',
  },
  {
    id: 'p3',
    title: 'آداب المائدة',
    lang: 'ar-SA',
    text: 'أَغْسِلُ يَدَيَّ قَبْلَ الطَّعامِ، وَأَقولُ بِسْمِ اللَّهِ، وَآكُلُ بِيَدي اليُمْنى مِمّا يَليني.',
  },
  {
    id: 'p4',
    title: 'My English Greeting',
    lang: 'en-US',
    text: 'Hello my friend! My name is Abderrahmane. I am eight years old and I love my school.',
  },
];

function normalizeArabic(str) {
  return String(str || '')
    .replace(/[\u064B-\u065F\u0670\u0640.,!؟،؛:"'()]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim()
    .toLowerCase();
}

/**
 * Dedicated Voice Reading Coach Studio Building (مدرب القراءة الصوتي)
 * Preserves and upgrades the existing Grade 3 Voice Reading Coach with:
 * - All 799 Arabic & English recorded word MP3s (audio/words/ar/*.mp3 & en/*.mp3)
 * - Letters & Diacritics trainer
 * - Word-by-word green/red reading passages with Microphone SpeechRecognition + Self-Practice Mode
 * - Slow 0.8x playback + Mistakes logging for Parent Portal review
 */
export default function VoiceReadingCoachScreen({
  profile,
  mistakes = [],
  unlockedRewardsCount = 0,
  muted = false,
  onToggleMute,
  onSaveSession,
  onLogMistake,
  onOpenAlbum,
  onBack,
}) {
  const [tab, setTab] = useState('passages'); // 'letters' | 'words' | 'passages' | 'hard'
  const [wordsData, setWordsData] = useState({ ar: [], en: [] });
  const [wordLang, setWordLang] = useState('ar');
  const [wordSearch, setWordSearch] = useState('');
  const [slowMode, setSlowMode] = useState(voiceGuide.rate === 0.8);

  // Active passage reading coach state
  const [passageIdx, setPassageIdx] = useState(0);
  const [mode, setMode] = useState('idle'); // 'idle' | 'listening' | 'manual' | 'done'
  const [wordStatuses, setWordStatuses] = useState({});
  const [transcript, setTranscript] = useState('');
  const [teacherMood, setTeacherMood] = useState('explaining');
  const [teacherMsg, setTeacherMsg] = useState(
    'أهلاً بك في أستوديو مدرب القراءة الصوتي! اضغط «اقرأ بصوتك» أو «تدرّب ذاتي» واضغط أي كلمة لسماع نطقها البطيء.'
  );
  const [recInstance, setRecInstance] = useState(null);

  useEffect(() => {
    loadWordsIndex()
      .then((idx) => setWordsData(idx))
      .catch(() => {});
    return () => {
      voiceGuide.stop();
      try {
        recInstance?.stop();
      } catch (_) {}
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activePassage = READING_PASSAGES[passageIdx];
  const passageWords = useMemo(
    () => activePassage.text.split(/\s+/).filter(Boolean),
    [activePassage]
  );

  const filteredWords = useMemo(() => {
    const list = wordsData[wordLang] || [];
    if (!wordSearch.trim()) return list.slice(0, 60);
    const q = normalizeArabic(wordSearch);
    return list
      .filter((w) => normalizeArabic(w.word).includes(q) || normalizeArabic(w.meaning).includes(q))
      .slice(0, 60);
  }, [wordsData, wordLang, wordSearch]);

  const startVoiceReading = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setMode('manual');
      setTeacherMood('encouraging');
      setTeacherMsg(
        'التدرّب الذاتي جاهز بدون إنترنت! اضغط على كل كلمة لسماع نطقها الواضح وكرّرها بصوتك.'
      );
      return;
    }

    try {
      const rec = new SR();
      rec.lang = activePassage.lang;
      rec.continuous = true;
      rec.interimResults = true;
      setWordStatuses({});
      setTranscript('');
      setMode('listening');
      setTeacherMood('explaining');
      setTeacherMsg('أنا أستمع إليك الآن! اقرأ الكلمات بصوت واضح وهادئ...');

      rec.onresult = (event) => {
        let full = '';
        for (let i = 0; i < event.results.length; i++) {
          full += ' ' + event.results[i][0].transcript;
        }
        setTranscript(full.trim());
        const spokenSet = new Set(full.split(/\s+/).map(normalizeArabic).filter(Boolean));
        const nextStatuses = {};
        passageWords.forEach((w, idx) => {
          if (spokenSet.has(normalizeArabic(w))) {
            nextStatuses[idx] = 'correct';
          }
        });
        setWordStatuses(nextStatuses);
      };

      rec.onerror = () => {
        setMode('manual');
        setTeacherMood('encouraging');
        setTeacherMsg('يمكنك إكمال القراءة بالتدرّب الذاتي بالضغط على الكلمات لتسمع نطقها!');
      };

      rec.start();
      setRecInstance(rec);
    } catch (_) {
      setMode('manual');
    }
  };

  const finishReading = async () => {
    try {
      recInstance?.stop();
    } catch (_) {}
    setRecInstance(null);

    let correctCount = 0;
    const hardWords = [];
    passageWords.forEach((w, idx) => {
      if (wordStatuses[idx] === 'correct') {
        correctCount++;
      } else {
        hardWords.push(w);
      }
    });

    // In manual mode, unmarked words default to correct unless tapped as hard
    if (mode === 'manual') {
      correctCount = passageWords.filter((_, idx) => wordStatuses[idx] !== 'hard').length;
    }

    const accuracy = Math.round((correctCount / Math.max(1, passageWords.length)) * 100);
    const stars = accuracy >= 80 ? 3 : accuracy >= 50 ? 2 : 1;
    setMode('done');
    setTeacherMood('cheering');
    setTeacherMsg(
      `ممتاز يا ${profile?.name || 'بطل'}! نسبة إتقان القراءة ${accuracy}% وحصلت على ${stars} نجوم! 🌟`
    );
    voiceGuide.playSfx('fanfare');
    voiceGuide.speakText(`ممتاز يا ${profile?.name || 'بطل'}! قراءة جميلة بنسبة ${accuracy} بالمئة!`, {
      lang: 'ar-SA',
    });

    // Log up to 3 hard words for parent portal review
    for (const hw of hardWords.slice(0, 3)) {
      if (onLogMistake) {
        await onLogMistake({
          subjectId: 'voice_coach',
          lessonId: activePassage.id,
          concept: `كلمة للتدريب على النطق: ${hw}`,
        });
      }
    }

    if (onSaveSession) {
      await onSaveSession({
        subjectId: 'voice_coach',
        bookId: 'voice_coach',
        lessonId: activePassage.id,
        stars,
        xpEarned: stars * 15,
        score: accuracy,
        timeSpentSec: 60,
      });
    }
  };

  return (
    <div className="min-h-dvh bg-gradient-to-b from-purple-50 via-[#FFF9F0] to-fuchsia-50/50 pb-12">
      <TopHudBar
        profile={profile}
        onBack={() => {
          voiceGuide.stop();
          onBack();
        }}
        backLabel="ساحة الثالثة"
        onOpenAlbum={onOpenAlbum}
        unlockedCount={unlockedRewardsCount}
        muted={muted}
        onToggleMute={onToggleMute}
        floating={false}
      />

      <div className="mx-auto max-w-3xl px-4 pt-4">
        {/* Studio Banner */}
        <div className="rounded-[2rem] bg-gradient-to-l from-purple-600 via-fuchsia-600 to-pink-500 p-5 text-white shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-extrabold">
                🎙️ أستوديو النطق والقراءة
              </span>
              <h1 className="mt-1 font-display text-2xl font-black sm:text-3xl">
                مدرب القراءة الصوتي
              </h1>
              <p className="mt-0.5 text-xs font-bold text-white/90 sm:text-sm">
                799 كلمة مسجّلة بصوت واضح + قراءة تفاعلية بالميكروفون أو ذاتياً بدون إنترنت
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                const r = voiceGuide.toggleSlowMode();
                setSlowMode(r === 0.8);
              }}
              className={`touch-target rounded-2xl px-4 py-2.5 text-sm font-black shadow-md ${
                slowMode ? 'bg-amber-400 text-amber-950' : 'bg-white/20 text-white'
              }`}
            >
              🐢 {slowMode ? 'نطق بطيء 0.8x' : 'نطق عادي 1.0x'}
            </button>
          </div>

          {/* 4 Mode Tabs */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { id: 'passages', label: '📖 الجمل والفقرات' },
              { id: 'words', label: '🔊 بنك الكلمات' },
              { id: 'letters', label: '🔤 الحروف والحركات' },
              { id: 'hard', label: `💡 للمراجعة (${mistakes.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  voiceGuide.playSfx('tap');
                  setTab(t.id);
                }}
                className={`rounded-2xl px-3 py-2.5 text-xs font-black transition sm:text-sm ${
                  tab === t.id ? 'bg-white text-purple-900 shadow-md' : 'bg-white/20 text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Virtual Teacher */}
        <div className="my-4">
          <TeacherMascot mood={teacherMood} size="sm" speechText={teacherMsg} />
        </div>

        {/* TAB 1: READING PASSAGES */}
        {tab === 'passages' && (
          <div className="rounded-[2rem] bg-white p-5 shadow-card ring-2 ring-purple-100">
            <div className="mb-4 flex flex-wrap gap-2">
              {READING_PASSAGES.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPassageIdx(idx);
                    setMode('idle');
                    setWordStatuses({});
                    setTranscript('');
                  }}
                  className={`rounded-2xl px-4 py-2 text-xs font-black transition ${
                    passageIdx === idx
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'bg-purple-50 text-purple-800'
                  }`}
                >
                  {p.title}
                </button>
              ))}
            </div>

            <div
              dir={activePassage.lang === 'en-US' ? 'ltr' : 'rtl'}
              className="mb-4 flex flex-wrap gap-2 rounded-3xl border-2 border-purple-200 bg-purple-50/50 p-4"
            >
              {passageWords.map((w, idx) => {
                const st = wordStatuses[idx];
                const cls =
                  st === 'correct'
                    ? 'border-emerald-400 bg-emerald-100 text-emerald-950'
                    : st === 'hard'
                    ? 'border-rose-400 bg-rose-100 text-rose-900'
                    : 'border-purple-200 bg-white text-slate-800 hover:border-purple-400';
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      voiceGuide.speakText(w, { lang: activePassage.lang, rate: 0.8 });
                      if (mode === 'manual') {
                        setWordStatuses((prev) => ({
                          ...prev,
                          [idx]: prev[idx] === 'hard' ? 'correct' : 'hard',
                        }));
                      } else {
                        setWordStatuses((prev) => ({ ...prev, [idx]: 'correct' }));
                      }
                    }}
                    className={`rounded-2xl border-2 px-3.5 py-2 text-lg font-black transition active:scale-95 ${cls}`}
                  >
                    {w}
                  </button>
                );
              })}
            </div>

            {transcript && (
              <div className="mb-4 rounded-2xl bg-slate-50 p-3 text-xs font-bold text-slate-600">
                ما سمعه التطبيق: <span className="text-purple-900">{transcript}</span>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              {mode === 'listening' ? (
                <button
                  type="button"
                  onClick={finishReading}
                  className="glossy-btn-3d touch-target flex flex-1 items-center justify-center gap-2 rounded-2xl bg-rose-500 px-5 py-3.5 text-base font-black text-white"
                >
                  <MicOff className="h-5 w-5" />
                  <span>إنهاء القراءة وعرض النتيجة</span>
                </button>
              ) : mode === 'manual' ? (
                <button
                  type="button"
                  onClick={finishReading}
                  className="glossy-btn-3d touch-target flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-base font-black text-white"
                >
                  <CheckCircle2 className="h-5 w-5" />
                  <span>أنهيت التدرّب الذاتي ✓</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={startVoiceReading}
                    className="glossy-btn-3d touch-target flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-purple-600 to-fuchsia-600 px-5 py-3.5 text-base font-black text-white"
                  >
                    <Mic className="h-5 w-5" />
                    <span>اقرأ بصوتك 🎤</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('manual');
                      setWordStatuses({});
                      setTeacherMsg(
                        'اضغط على أي كلمة صعبة لتتلوّن بالأحمر وتسمع نطقها البطيء، ثم اضغط «أنهيت التدرّب الذاتي»!'
                      );
                    }}
                    className="touch-target rounded-2xl bg-amber-100 px-5 py-3.5 text-sm font-black text-amber-900"
                  >
                    📝 تدرّب ذاتي
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() =>
                  voiceGuide.speakText(activePassage.text, {
                    lang: activePassage.lang,
                    rate: slowMode ? 0.8 : 1.0,
                  })
                }
                className="touch-target flex items-center gap-1.5 rounded-2xl bg-sky-100 px-4 py-3.5 text-sm font-black text-sky-900"
              >
                <Volume2 className="h-5 w-5" />
                <span>اسمع النص</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: 799 RECORDED MP3 WORDS BANK */}
        {tab === 'words' && (
          <div className="rounded-[2rem] bg-white p-5 shadow-card ring-2 ring-purple-100">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setWordLang('ar')}
                className={`rounded-2xl px-4 py-2.5 text-sm font-black ${
                  wordLang === 'ar' ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                كلمات عربية ({wordsData.ar.length})
              </button>
              <button
                type="button"
                onClick={() => setWordLang('en')}
                className={`rounded-2xl px-4 py-2.5 text-sm font-black ${
                  wordLang === 'en' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                كلمات إنجليزية ({wordsData.en.length})
              </button>
              <input
                type="search"
                value={wordSearch}
                onChange={(e) => setWordSearch(e.target.value)}
                placeholder="ابحث عن كلمة..."
                className="flex-1 rounded-2xl border-2 border-purple-100 bg-purple-50/40 px-4 py-2 text-sm font-bold outline-none focus:border-purple-400"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filteredWords.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    voiceGuide.playAudio(item.audioFile, {
                      fallbackText: item.word,
                      lang: wordLang === 'en' ? 'en-US' : 'ar-SA',
                    })
                  }
                  className="flex items-center justify-between gap-3 rounded-2xl border-2 border-purple-100 bg-purple-50/40 p-3.5 text-right transition hover:border-purple-400 active:scale-95"
                >
                  <div className="min-w-0">
                    <div
                      dir={wordLang === 'en' ? 'ltr' : 'rtl'}
                      className="truncate text-lg font-black text-purple-950"
                    >
                      {item.word}
                    </div>
                    <div className="truncate text-xs font-bold text-slate-600">{item.meaning}</div>
                  </div>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-600 text-white">
                    <Volume2 className="h-5 w-5" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: ARABIC LETTERS & DIACRITICS */}
        {tab === 'letters' && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {ARABIC_LETTERS_DRILL.map((item, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  voiceGuide.playSfx('tap');
                  voiceGuide.speakText(`${item.name}، ${item.sample}`, {
                    lang: 'ar-SA',
                    rate: 0.8,
                  });
                }}
                className="flex flex-col items-center rounded-3xl border-2 border-amber-200 bg-white p-4 shadow-sm transition hover:border-amber-400 active:scale-95"
              >
                <span className="text-2xl font-black text-teal-800">{item.char}</span>
                <span className="mt-1 text-sm font-extrabold text-slate-700">{item.name}</span>
                <span className="mt-1 rounded-full bg-amber-100 px-3 py-0.5 text-xs font-black text-amber-900">
                  {item.sample} 🔊
                </span>
              </button>
            ))}
          </div>
        )}

        {/* TAB 4: HARD WORDS REVIEW */}
        {tab === 'hard' && (
          <div className="rounded-[2rem] bg-white p-5 shadow-card ring-2 ring-amber-200">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-black text-slate-800">
              <Sparkles className="h-5 w-5 text-amber-500" />
              <span>الكلمات والمفاهيم التي تحتاج مراجعة</span>
            </h2>
            {mistakes.length === 0 ? (
              <p className="py-8 text-center text-sm font-bold text-emerald-700">
                رائع جداً! لا توجد كلمات صعبة حالياً، استمر في التألق! 🌟
              </p>
            ) : (
              <div className="space-y-2.5">
                {mistakes.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => voiceGuide.speakText(m.concept, { lang: 'ar-SA', rate: 0.8 })}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl bg-amber-50 p-3.5 text-right ring-1 ring-amber-200 active:scale-98"
                  >
                    <span className="text-sm font-extrabold text-amber-950">{m.concept}</span>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-amber-950">
                      <RotateCcw className="h-5 w-5" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
