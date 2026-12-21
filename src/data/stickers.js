// Unlockable Sticker & Badge Album for مدرسة عبد الرحمان

export const STICKERS_CATALOG = [
  {
    id: 'first_step',
    title: 'نجمة البداية',
    desc: 'أكملت أول درس بنجاح!',
    emoji: '🌟',
    color: 'from-amber-400 to-yellow-500',
    condition: (stats) => stats.completedLessons >= 1,
  },
  {
    id: 'five_lessons',
    title: 'التلميذ المجتهد',
    desc: 'أكملت 5 دروس في المدرسة',
    emoji: '🏅',
    color: 'from-emerald-400 to-teal-500',
    condition: (stats) => stats.completedLessons >= 5,
  },
  {
    id: 'arabic_lover',
    title: 'فارس اللغة العربية',
    desc: 'أكملت درساً في اللغة العربية',
    emoji: '📚',
    color: 'from-teal-500 to-cyan-600',
    condition: (stats) => (stats.bySubject.arabic || 0) >= 1,
  },
  {
    id: 'math_genius',
    title: 'عبقري الأرقام',
    desc: 'أكملت درساً في الرياضيات',
    emoji: '🧮',
    color: 'from-orange-400 to-red-500',
    condition: (stats) => (stats.bySubject.math || 0) >= 1,
  },
  {
    id: 'science_explorer',
    title: 'العالم الصغير',
    desc: 'أكملت درساً في التربية العلمية',
    emoji: '🔬',
    color: 'from-sky-400 to-blue-600',
    condition: (stats) => (stats.bySubject.science || 0) >= 1,
  },
  {
    id: 'english_star',
    title: 'بطل الإنجليزية',
    desc: 'أكملت درساً في اللغة الإنجليزية',
    emoji: '🇬🇧',
    color: 'from-blue-500 to-indigo-600',
    condition: (stats) => (stats.bySubject.english || 0) >= 1,
  },
  {
    id: 'civic_citizen',
    title: 'المواطن الصغير',
    desc: 'أكملت درساً في التربية المدنية',
    emoji: '🏛️',
    color: 'from-green-500 to-emerald-600',
    condition: (stats) => (stats.bySubject.civic || 0) >= 1,
  },
  {
    id: 'islamic_heart',
    title: 'نور الأخلاق',
    desc: 'أكملت درساً في التربية الإسلامية',
    emoji: '🕌',
    color: 'from-emerald-500 to-teal-700',
    condition: (stats) => (stats.bySubject.islamic || 0) >= 1,
  },
  {
    id: 'history_knight',
    title: 'رحّالة الجزائر',
    desc: 'أكملت درساً في التاريخ والجغرافيا',
    emoji: '🏰',
    color: 'from-amber-500 to-orange-600',
    condition: (stats) => (stats.bySubject.history_geo || 0) >= 1,
  },
  {
    id: 'reading_champion',
    title: 'بطل القراءة الصوتية',
    desc: 'تدربت في مدرب القراءة الصوتي',
    emoji: '🎤',
    color: 'from-purple-500 to-fuchsia-600',
    condition: (stats) => (stats.bySubject.voice_coach || 0) >= 1,
  },
  {
    id: 'star_collector',
    title: 'جامع النجوم',
    desc: 'جمعت 15 نجمة ذهبية أو أكثر',
    emoji: '✨',
    color: 'from-yellow-400 to-amber-600',
    condition: (stats) => stats.totalStars >= 15,
  },
  {
    id: 'xp_champion',
    title: 'تاج التفوق',
    desc: 'وصلت إلى 300 نقطة خبرة (XP)',
    emoji: '👑',
    color: 'from-pink-500 to-rose-600',
    condition: (stats) => stats.totalXp >= 300,
  },
];

export function computeLevelFromXp(xp = 0) {
  const level = Math.floor(xp / 100) + 1;
  const xpInLevel = xp % 100;
  const titles = [
    'مكتشف صغير',
    'تلميذ نشيط',
    'نجم القسم',
    'بطل القراءة',
    'عالم المستقبل',
    'رائد المعرفة',
    'تاج التفوق',
  ];
  const title = titles[Math.min(level - 1, titles.length - 1)];
  return { level, xpInLevel, xpForNext: 100, title };
}
