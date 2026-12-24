// Modular Multi-Grade Registry for مدرسة عبد الرحمان
// Future grades (KG, G1, G2, G4, G5) can be unlocked simply by adding their
// JSON curriculum + offline media pack and flipping status to "unlocked".

export const ART_ASSETS = {
  gradesHubBg: './assets/art/grades-hub-bg.webp',
  g3CourtyardBg: './assets/art/g3-courtyard-bg.webp',
  teacherExplaining: './assets/art/teacher-explaining.webp',
  teacherCheering: './assets/art/teacher-cheering.webp',
  teacherEncouraging: './assets/art/teacher-encouraging.webp',
  avatarBoy: './assets/art/avatar-boy.webp',
  avatarGirl: './assets/art/avatar-girl.webp',
};

export const BACKGROUND_ASSETS = {
  homeBg: './assets/backgrounds/home-bg.webp',
  pathBg: './assets/backgrounds/path-bg.webp',
  quizBg: './assets/backgrounds/quiz-bg.webp',
};

export const MASCOT_ASSETS = {
  starTeacher: './assets/identity/teacher_umm_abdelrahman.webp',
  starTeacherFallback: './assets/mascots/mascot-star.webp',
  classroomTeacher: './assets/mascots/teacher-classroom.webp',
};

export const AUTISM_ASSETS = {
  cover: './assets/identity/autism_mode.webp',
  coverFallback: './assets/autism/autism_mode.webp',
  pecs: './assets/identity/autism_pecs.webp',
  pecsFallback: './assets/autism/autism_pecs.webp',
  routine: './assets/identity/autism_routine.webp',
  routineFallback: './assets/autism/autism_routine.webp',
  emotions: './assets/identity/autism_emotions.webp',
  emotionsFallback: './assets/autism/autism_emotions.webp',
  focus: './assets/identity/autism_focus.webp',
  focusFallback: './assets/autism/autism_focus.webp',
};

export const CANDY_SUBJECT_CARDS = [
  { id: 'arabic', title: 'اللغة العربية', image: './assets/cards/arabic.webp', gradient: 'from-teal-400 to-emerald-600', border: 'border-emerald-300' },
  { id: 'math', title: 'الرياضيات', image: './assets/cards/math.webp', gradient: 'from-orange-400 to-amber-600', border: 'border-amber-300' },
  { id: 'islamic', title: 'التربية الإسلامية', image: './assets/cards/islamic.webp', gradient: 'from-emerald-400 to-teal-700', border: 'border-teal-300' },
  { id: 'civic', title: 'التربية المدنية', image: './assets/cards/civic.webp', gradient: 'from-green-400 to-emerald-600', border: 'border-green-300' },
  { id: 'science', title: 'التربية العلمية', image: './assets/cards/science.webp', gradient: 'from-sky-400 to-cyan-600', border: 'border-sky-300' },
  { id: 'history_geo', title: 'التاريخ والجغرافيا', image: './assets/cards/history_geo.webp', gradient: 'from-amber-400 to-yellow-600', border: 'border-yellow-300' },
  { id: 'english', title: 'اللغة الإنجليزية', image: './assets/cards/english.webp', gradient: 'from-blue-400 to-indigo-600', border: 'border-blue-300' },
  { id: 'music_art', title: 'الموسيقى والفنية', image: './assets/cards/music_art.webp', gradient: 'from-fuchsia-400 to-purple-600', border: 'border-purple-300', buildingId: 'voice_coach' },
];

export const SECTION_CARDS = [
  { id: 'writing', title: 'أنا أكتب', image: './assets/cards/writing.webp', badge: 'تعبير وإملاء', color: 'from-rose-400 to-pink-600' },
  { id: 'review_mistakes', title: 'النقائص', image: './assets/cards/review_mistakes.webp', badge: 'مراجعة ذكية', color: 'from-violet-400 to-purple-600' },
  { id: 'library', title: 'المكتبة', image: './assets/cards/library.webp', badge: 'كتب PDF', color: 'from-sky-400 to-blue-600' },
  { id: 'shop', title: 'المتجر', image: './assets/cards/shop.webp', badge: 'نجوم ومكافآت', color: 'from-amber-400 to-orange-500' },
  { id: 'achievements', title: 'الشهادات', image: './assets/cards/achievements.webp', badge: 'إنجازاتي', color: 'from-yellow-400 to-amber-600' },
  { id: 'parents_space', title: 'الأولياء', image: './assets/cards/parents_space.webp', badge: 'محمي بالكود', color: 'from-slate-600 to-slate-800' },
  { id: 'session_summary', title: 'ملخص الجلسة', image: './assets/cards/session_summary.webp', badge: 'تقرير اليوم', color: 'from-teal-400 to-cyan-600' },
];

// Starting point of the student avatar on the Grades Hub path (bottom center)
export const GRADES_HUB_AVATAR_START = { x: 50, y: 90 };

// 6 Building Hotspots precisely aligned with public/assets/art/grades-hub-bg.jpg (9:16 portrait)
export const GRADES_REGISTRY = [
  {
    code: 'KG',
    title: 'مبنى التحضيري',
    shortTitle: 'التحضيري',
    subtitle: 'التربية التحضيرية — 5 سنوات',
    status: 'locked',
    packId: 'kg',
    badgeText: 'قريباً 🔒',
    accent: '#D97706',
    hotspot: { x: 22, y: 76, width: 38, height: 18 },
    labelPos: { x: 22, y: 65 },
    doorPos: { x: 30, y: 81 },
    walkPath: [
      { x: 50, y: 88 },
      { x: 46, y: 82 },
      { x: 32, y: 81 },
    ],
    lockedVoice: 'مبنى قسم التحضيري قيد التحضير، سيفتح قريباً بإذن الله!',
  },
  {
    code: 'G1',
    title: 'مبنى السنة الأولى',
    shortTitle: 'السنة الأولى',
    subtitle: 'السنة الأولى ابتدائي',
    status: 'locked',
    packId: 'g1',
    badgeText: 'قريباً 🔒',
    accent: '#EAB308',
    hotspot: { x: 80, y: 75, width: 38, height: 18 },
    labelPos: { x: 78, y: 63 },
    doorPos: { x: 73, y: 80 },
    walkPath: [
      { x: 50, y: 88 },
      { x: 54, y: 81 },
      { x: 70, y: 80 },
    ],
    lockedVoice: 'مبنى السنة الأولى ابتدائي قيد التحضير، سيفتح قريباً!',
  },
  {
    code: 'G2',
    title: 'مبنى السنة الثانية',
    shortTitle: 'السنة الثانية',
    subtitle: 'السنة الثانية ابتدائي',
    status: 'locked',
    packId: 'g2',
    badgeText: 'قريباً 🔒',
    accent: '#0D9488',
    hotspot: { x: 23, y: 54, width: 38, height: 17 },
    labelPos: { x: 23, y: 44 },
    doorPos: { x: 32, y: 59 },
    walkPath: [
      { x: 50, y: 88 },
      { x: 53, y: 72 },
      { x: 46, y: 60 },
      { x: 34, y: 59 },
    ],
    lockedVoice: 'مبنى السنة الثانية ابتدائي قيد التحضير، سيفتح قريباً!',
  },
  {
    code: 'G3',
    title: 'مبنى السنة الثالثة ابتدائي',
    shortTitle: 'السنة الثالثة',
    subtitle: 'المنهاج الجزائري الكامل — 8 مبانٍ تفاعلية',
    status: 'unlocked',
    packId: 'g3',
    badgeText: 'ادخل هنا ▶',
    accent: '#EA580C',
    hotspot: { x: 77, y: 52, width: 38, height: 17 },
    labelPos: { x: 72, y: 42 },
    doorPos: { x: 72, y: 57 },
    walkPath: [
      { x: 50, y: 88 },
      { x: 53, y: 72 },
      { x: 51, y: 58 },
      { x: 69, y: 57 },
    ],
    welcomeVoice: 'أهلاً بك في مبنى السنة الثالثة ابتدائي! هيا ندخل إلى الساحة!',
  },
  {
    code: 'G4',
    title: 'مبنى السنة الرابعة',
    shortTitle: 'السنة الرابعة',
    subtitle: 'السنة الرابعة ابتدائي',
    status: 'locked',
    packId: 'g4',
    badgeText: 'قريباً 🔒',
    accent: '#7C3AED',
    hotspot: { x: 27, y: 36, width: 38, height: 15 },
    labelPos: { x: 27, y: 27 },
    doorPos: { x: 35, y: 41 },
    walkPath: [
      { x: 50, y: 88 },
      { x: 53, y: 72 },
      { x: 46, y: 56 },
      { x: 52, y: 43 },
      { x: 37, y: 41 },
    ],
    lockedVoice: 'مبنى السنة الرابعة ابتدائي قيد التحضير، سيفتح قريباً!',
  },
  {
    code: 'G5',
    title: 'مبنى السنة الخامسة',
    shortTitle: 'السنة الخامسة',
    subtitle: 'السنة الخامسة ابتدائي',
    status: 'locked',
    packId: 'g5',
    badgeText: 'قريباً 🔒',
    accent: '#2563EB',
    hotspot: { x: 78, y: 35, width: 36, height: 16 },
    labelPos: { x: 77, y: 25 },
    doorPos: { x: 71, y: 41 },
    walkPath: [
      { x: 50, y: 88 },
      { x: 53, y: 72 },
      { x: 47, y: 56 },
      { x: 55, y: 43 },
      { x: 69, y: 41 },
    ],
    lockedVoice: 'مبنى السنة الخامسة ابتدائي قيد التحضير، سيفتح قريباً!',
  },
];

// Starting point of the student avatar on the Grade 3 Courtyard (bottom courtyard gate)
export const G3_COURTYARD_AVATAR_START = { x: 50, y: 88 };

// 8 Active Grade 3 Subject Buildings precisely aligned with public/assets/art/g3-courtyard-bg.jpg
// (NO French, NO Physical Education, NO Blind Mode — preserves all active Grade 3 books + Voice Reading Coach)
export const G3_SUBJECT_BUILDINGS = [
  {
    id: 'arabic',
    title: 'اللغة العربية',
    shortTitle: 'العربية',
    buildingDesc: 'مكتبة الكتاب العربي',
    color: '#0F766E',
    badgeBg: 'from-teal-600 to-emerald-700',
    bookIds: ['arabic', 'activity'],
    bookLabels: { arabic: 'كتاب القراءة', activity: 'كراس النشاطات' },
    hotspot: { x: 18, y: 36, width: 30, height: 14 },
    labelPos: { x: 19, y: 29 },
    doorPos: { x: 24, y: 42 },
    walkPath: [
      { x: 50, y: 84 },
      { x: 45, y: 63 },
      { x: 31, y: 51 },
      { x: 25, y: 43 },
    ],
    voiceIntro: 'مرحباً بك في مكتبة اللغة العربية! هيا نقرأ ونستمتع معاً!',
  },
  {
    id: 'math',
    title: 'الرياضيات',
    shortTitle: 'الرياضيات',
    buildingDesc: 'برج الأرقام والمكعبات',
    color: '#EA580C',
    badgeBg: 'from-orange-500 to-amber-600',
    bookIds: ['math', 'math_activity'],
    bookLabels: { math: 'كتاب الرياضيات', math_activity: 'كراس النشاطات' },
    hotspot: { x: 35, y: 23, width: 29, height: 15 },
    labelPos: { x: 35, y: 15 },
    doorPos: { x: 40, y: 29 },
    walkPath: [
      { x: 50, y: 84 },
      { x: 45, y: 63 },
      { x: 36, y: 49 },
      { x: 44, y: 36 },
      { x: 40, y: 30 },
    ],
    voiceIntro: 'أهلاً بك في برج الرياضيات والأرقام الذكية!',
  },
  {
    id: 'science',
    title: 'التربية العلمية',
    shortTitle: 'العلمية',
    buildingDesc: 'مختبر القبة الزجاجية',
    color: '#0284C7',
    badgeBg: 'from-sky-500 to-cyan-700',
    bookIds: ['science'],
    hotspot: { x: 70, y: 21, width: 32, height: 15 },
    labelPos: { x: 70, y: 12 },
    doorPos: { x: 65, y: 27 },
    walkPath: [
      { x: 50, y: 84 },
      { x: 55, y: 63 },
      { x: 64, y: 49 },
      { x: 58, y: 35 },
      { x: 65, y: 28 },
    ],
    voiceIntro: 'مرحباً أيها العالم الصغير في مختبر التربية العلمية!',
  },
  {
    id: 'english',
    title: 'اللغة الإنجليزية',
    shortTitle: 'الإنجليزية',
    buildingDesc: 'البيت الإنجليزي الدافئ',
    color: '#2563EB',
    badgeBg: 'from-blue-600 to-indigo-700',
    bookIds: ['english'],
    hotspot: { x: 82, y: 36, width: 30, height: 14 },
    labelPos: { x: 81, y: 28 },
    doorPos: { x: 76, y: 42 },
    walkPath: [
      { x: 50, y: 84 },
      { x: 55, y: 63 },
      { x: 69, y: 50 },
      { x: 76, y: 43 },
    ],
    voiceIntro: 'أهلاً بك في بيت اللغة الإنجليزية! Hello my friend!',
  },
  {
    id: 'islamic',
    title: 'التربية الإسلامية',
    shortTitle: 'الإسلامية',
    buildingDesc: 'مبنى القبة الفيروزية',
    color: '#059669',
    badgeBg: 'from-emerald-600 to-teal-700',
    bookIds: ['islamic'],
    hotspot: { x: 83, y: 59, width: 30, height: 15 },
    labelPos: { x: 82, y: 50 },
    doorPos: { x: 76, y: 64 },
    walkPath: [
      { x: 50, y: 84 },
      { x: 57, y: 68 },
      { x: 74, y: 64 },
    ],
    voiceIntro: 'السلام عليكم! مرحباً بك في مبنى التربية الإسلامية والأخلاق الحميدة.',
  },
  {
    id: 'history_geo',
    title: 'التاريخ والجغرافيا',
    shortTitle: 'التاريخ والجغرافيا',
    buildingDesc: 'قلعة التاريخ والرحلات',
    color: '#B45309',
    badgeBg: 'from-amber-600 to-yellow-700',
    bookIds: ['history_geo'],
    hotspot: { x: 74, y: 78, width: 34, height: 15 },
    labelPos: { x: 74, y: 69 },
    doorPos: { x: 65, y: 83 },
    walkPath: [
      { x: 50, y: 86 },
      { x: 64, y: 83 },
    ],
    voiceIntro: 'أهلاً بك في قلعة التاريخ والجغرافيا! هيا نكتشف تاريخ الجزائر والعالم!',
  },
  {
    id: 'civic',
    title: 'التربية المدنية',
    shortTitle: 'المدنية',
    buildingDesc: 'بيت المواطنة والتربية المدنية',
    color: '#16A34A',
    badgeBg: 'from-green-600 to-emerald-700',
    bookIds: ['civic'],
    hotspot: { x: 18, y: 59, width: 30, height: 14 },
    labelPos: { x: 19, y: 51 },
    doorPos: { x: 25, y: 64 },
    walkPath: [
      { x: 50, y: 84 },
      { x: 42, y: 68 },
      { x: 26, y: 64 },
    ],
    voiceIntro: 'مرحباً بك في بيت التربية المدنية والمواطنة الصالحة!',
  },
  {
    id: 'voice_coach',
    title: 'مدرب القراءة الصوتي',
    shortTitle: 'مدرب القراءة',
    buildingDesc: 'أستوديو القراءة والنطق',
    color: '#9333EA',
    badgeBg: 'from-purple-600 to-fuchsia-700',
    isVoiceCoach: true,
    bookIds: [],
    hotspot: { x: 26, y: 78, width: 32, height: 15 },
    labelPos: { x: 26, y: 69 },
    doorPos: { x: 35, y: 83 },
    walkPath: [
      { x: 50, y: 86 },
      { x: 36, y: 83 },
    ],
    voiceIntro: 'أهلاً بك في أستوديو مدرب القراءة الصوتي! هيا نقرأ بصوت واضح وجميل!',
  },
];

// Dynamic lazy-loaders for Grade 3 book JSON modules (keeps initial JS bundle ultra-fast)
const BOOK_LOADERS = {
  arabic: () => import('./subjects/arabic.json').then((m) => m.default),
  activity: () => import('./subjects/activity.json').then((m) => m.default),
  math: () => import('./subjects/math.json').then((m) => m.default),
  math_activity: () => import('./subjects/math_activity.json').then((m) => m.default),
  science: () => import('./subjects/science.json').then((m) => m.default),
  english: () => import('./subjects/english.json').then((m) => m.default),
  islamic: () => import('./subjects/islamic.json').then((m) => m.default),
  history_geo: () => import('./subjects/history_geo.json').then((m) => m.default),
  civic: () => import('./subjects/civic.json').then((m) => m.default),
};

const bookCache = new Map();

export async function loadSubjectBook(bookId) {
  if (bookCache.has(bookId)) return bookCache.get(bookId);
  const loader = BOOK_LOADERS[bookId];
  if (!loader) throw new Error(`Unknown bookId: ${bookId}`);
  const data = await loader();
  bookCache.set(bookId, data);
  return data;
}

export async function loadBuildingBooks(buildingId) {
  const b = G3_SUBJECT_BUILDINGS.find((x) => x.id === buildingId);
  if (!b || !b.bookIds?.length) return [];
  const books = await Promise.all(b.bookIds.map((id) => loadSubjectBook(id)));
  return books;
}

export async function loadWordsIndex() {
  const m = await import('./subjects/wordsIndex.json');
  return m.default;
}

// Known lesson counts per building (used for fast progress rings before opening each book)
export const G3_BUILDING_LESSON_COUNTS = {
  arabic: 73 + 23, // arabic + activity
  math: 76 + 75, // math + math_activity
  science: 31,
  english: 18,
  islamic: 31,
  history_geo: 36,
  civic: 19,
  voice_coach: 12,
};
