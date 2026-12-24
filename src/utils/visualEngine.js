/**
 * Visual & Motion Engine Registry (3D Pixar Style, 100% Offline Relative Paths)
 * All paths use `./assets/...` so they work reliably inside Capacitor WebView with `base: './'`.
 * Every asset defines clean fallback candidates so no broken image icon can ever appear.
 */

// Currently generated & bundled lesson backgrounds (verified inside public/assets/lessons/bgs/)
export const AVAILABLE_LESSON_BGS = [
  './assets/lessons/bgs/bg_01_nature_meadow.webp',
  './assets/lessons/bgs/bg_03_mosque_arabesque.webp',
  './assets/lessons/bgs/bg_05_science_lab.webp',
  './assets/lessons/bgs/bg_10_math_world.webp',
  './assets/lessons/bgs/bg_12_sahara_oasis.webp',
  './assets/lessons/bgs/bg_15_cozy_library.webp',
];

// Full 18-theme background catalog with guaranteed fallback to one of the 6 existing WebP files
export const LESSON_BG_CATALOG = {
  bg_01_nature_meadow: {
    src: './assets/lessons/bgs/bg_01_nature_meadow.webp',
    fallback: './assets/lessons/bgs/bg_01_nature_meadow.webp',
    effect: 'nature',
  },
  bg_02_autumn_forest: {
    src: './assets/lessons/bgs/bg_02_autumn_forest.webp',
    fallback: './assets/lessons/bgs/bg_01_nature_meadow.webp',
    effect: 'nature',
  },
  bg_03_mosque_arabesque: {
    src: './assets/lessons/bgs/bg_03_mosque_arabesque.webp',
    fallback: './assets/lessons/bgs/bg_03_mosque_arabesque.webp',
    effect: 'stars',
  },
  bg_04_ramadan_night: {
    src: './assets/lessons/bgs/bg_04_ramadan_night.webp',
    fallback: './assets/lessons/bgs/bg_03_mosque_arabesque.webp',
    effect: 'stars',
  },
  bg_05_science_lab: {
    src: './assets/lessons/bgs/bg_05_science_lab.webp',
    fallback: './assets/lessons/bgs/bg_05_science_lab.webp',
    effect: 'water',
  },
  bg_06_water_river: {
    src: './assets/lessons/bgs/bg_06_water_river.webp',
    fallback: './assets/lessons/bgs/bg_05_science_lab.webp',
    effect: 'water',
  },
  bg_07_rainy_garden: {
    src: './assets/lessons/bgs/bg_07_rainy_garden.webp',
    fallback: './assets/lessons/bgs/bg_01_nature_meadow.webp',
    effect: 'nature',
  },
  bg_08_sunny_farm: {
    src: './assets/lessons/bgs/bg_08_sunny_farm.webp',
    fallback: './assets/lessons/bgs/bg_01_nature_meadow.webp',
    effect: 'nature',
  },
  bg_09_starry_ethics: {
    src: './assets/lessons/bgs/bg_09_starry_ethics.webp',
    fallback: './assets/lessons/bgs/bg_03_mosque_arabesque.webp',
    effect: 'stars',
  },
  bg_10_math_world: {
    src: './assets/lessons/bgs/bg_10_math_world.webp',
    fallback: './assets/lessons/bgs/bg_10_math_world.webp',
    effect: 'math',
  },
  bg_11_geometry_plaza: {
    src: './assets/lessons/bgs/bg_11_geometry_plaza.webp',
    fallback: './assets/lessons/bgs/bg_10_math_world.webp',
    effect: 'math',
  },
  bg_12_sahara_oasis: {
    src: './assets/lessons/bgs/bg_12_sahara_oasis.webp',
    fallback: './assets/lessons/bgs/bg_12_sahara_oasis.webp',
    effect: 'stars',
  },
  bg_13_algeria_casbah: {
    src: './assets/lessons/bgs/bg_13_algeria_casbah.webp',
    fallback: './assets/lessons/bgs/bg_12_sahara_oasis.webp',
    effect: 'stars',
  },
  bg_14_mediterranean_sea: {
    src: './assets/lessons/bgs/bg_14_mediterranean_sea.webp',
    fallback: './assets/lessons/bgs/bg_12_sahara_oasis.webp',
    effect: 'water',
  },
  bg_15_cozy_library: {
    src: './assets/lessons/bgs/bg_15_cozy_library.webp',
    fallback: './assets/lessons/bgs/bg_15_cozy_library.webp',
    effect: 'stars',
  },
  bg_16_bright_classroom: {
    src: './assets/lessons/bgs/bg_16_bright_classroom.webp',
    fallback: './assets/lessons/bgs/bg_15_cozy_library.webp',
    effect: 'math',
  },
  bg_17_city_safety: {
    src: './assets/lessons/bgs/bg_17_city_safety.webp',
    fallback: './assets/lessons/bgs/bg_15_cozy_library.webp',
    effect: 'math',
  },
  bg_18_english_town: {
    src: './assets/lessons/bgs/bg_18_english_town.webp',
    fallback: './assets/lessons/bgs/bg_15_cozy_library.webp',
    effect: 'nature',
  },
};

// Identity assets with primary generated files in public/assets/identity/ and clean fallbacks
export const IDENTITY_ASSETS = {
  teacherUmmAbdelrahman: {
    src: './assets/identity/teacher_umm_abdelrahman.webp',
    fallbacks: [
      './assets/mascots/mascot-star.webp',
      './assets/art/teacher-explaining.webp',
    ],
  },
  studentAdam: {
    src: './assets/identity/student_adam.webp',
    fallbacks: ['./assets/art/avatar-boy.webp'],
  },
  studentAbdelrahman: {
    src: './assets/identity/student_abdelrahman.webp',
    fallbacks: [
      './assets/identity/student_adam.webp',
      './assets/art/avatar-boy.webp',
    ],
  },
  autismMode: {
    src: './assets/identity/autism_mode.webp',
    fallbacks: ['./assets/autism/autism_mode.webp'],
  },
  autismPecs: {
    src: './assets/identity/autism_pecs.webp',
    fallbacks: ['./assets/autism/autism_pecs.webp'],
  },
  autismRoutine: {
    src: './assets/identity/autism_routine.webp',
    fallbacks: ['./assets/autism/autism_routine.webp'],
  },
  autismEmotions: {
    src: './assets/identity/autism_emotions.webp',
    fallbacks: ['./assets/autism/autism_emotions.webp'],
  },
  autismFocus: {
    src: './assets/identity/autism_focus.webp',
    fallbacks: ['./assets/autism/autism_focus.webp'],
  },
};

export function resolveProfileIdentity(profile) {
  const id = String(profile?.id || '').toLowerCase();
  const name = String(profile?.name || '').trim();
  if (id.includes('abdelrahman') || name.includes('عبد الرحمان') || name.includes('عبدالرحمن')) {
    return {
      src: IDENTITY_ASSETS.studentAbdelrahman.src,
      fallbacks: IDENTITY_ASSETS.studentAbdelrahman.fallbacks,
    };
  }
  if (id.includes('adam') || name.includes('آدم')) {
    return {
      src: IDENTITY_ASSETS.studentAdam.src,
      fallbacks: IDENTITY_ASSETS.studentAdam.fallbacks,
    };
  }
  return {
    src: profile?.avatar || (profile?.gender === 'girl' ? './assets/art/avatar-girl.webp' : './assets/art/avatar-boy.webp'),
    fallbacks: ['./assets/art/avatar-boy.webp'],
  };
}

const DEFAULT_BG_BY_SUBJECT = {
  arabic: 'bg_15_cozy_library',
  activity: 'bg_15_cozy_library',
  math: 'bg_10_math_world',
  math_activity: 'bg_10_math_world',
  islamic: 'bg_03_mosque_arabesque',
  civic: 'bg_17_city_safety',
  science: 'bg_05_science_lab',
  history_geo: 'bg_12_sahara_oasis',
  english: 'bg_18_english_town',
  music_art: 'bg_01_nature_meadow',
};

/**
 * Determine the best themeBg key from the 18-bg catalog for any lesson.
 */
export function pickThemeBgKey(lesson, subjectId = '') {
  if (lesson?.themeBg && LESSON_BG_CATALOG[lesson.themeBg]) {
    return lesson.themeBg;
  }

  const haystack = `${lesson?.title || ''} ${lesson?.category || ''} ${lesson?.id || ''}`.toLowerCase();

  // Water / Sea / Rain
  if (/الماء|بحر|بحار|مطر|نهر|ساحل|قطرة|غيم|water|sea|river|rain/.test(haystack)) {
    return /بحر|بحار|ساحل|sea/.test(haystack) ? 'bg_14_mediterranean_sea' : 'bg_06_water_river';
  }
  // Islamic / Quran / Ramadan / Mosque
  if (/قرآن|سورة|رمضان|صلاة|وضوء|مسجد|الرسول|إسلام|أركان|آية|عيد/.test(haystack)) {
    return /رمضان|عيد/.test(haystack) ? 'bg_04_ramadan_night' : 'bg_03_mosque_arabesque';
  }
  // Nature / Plants / Animals / Seasons
  if (/طبيعة|نبات|شجر|حيوان|ربيع|خريف|فصل|غابة|مزرعة|زهرة|بيئة|طير|فواكه|برتقال|pet|animal|plant/.test(haystack)) {
    if (/خريف/.test(haystack)) return 'bg_02_autumn_forest';
    if (/مزرعة|فواكه|برتقال/.test(haystack)) return 'bg_08_sunny_farm';
    return 'bg_01_nature_meadow';
  }
  // Ethics / Family / Respect
  if (/أخلاق|والدين|تعاون|احترام|صدق|أمانة|مساعدة|طفولة|أبوة|حديث/.test(haystack)) {
    return 'bg_09_starry_ethics';
  }
  // Geometry / Measurement / Clock
  if (/هندسة|مثلث|مربع|دائرة|زوايا|قياس|محيط|مساحة|ساعة|زمن|طول|وزن/.test(haystack)) {
    return 'bg_11_geometry_plaza';
  }
  // Math default
  if (subjectId === 'math' || subjectId === 'math_activity') {
    return 'bg_10_math_world';
  }
  // Science
  if (subjectId === 'science' || /كهرباء|تجربة|مادة|طاقة|جسم|صحة|غذاء/.test(haystack)) {
    return 'bg_05_science_lab';
  }
  // History & Geography
  if (subjectId === 'history_geo' || /صحراء|واحة|جزائر|تاريخ|جغرافيا|خريطة|وطن|شهيد/.test(haystack)) {
    return /قصبة|تاريخ|آثار/.test(haystack) ? 'bg_13_algeria_casbah' : 'bg_12_sahara_oasis';
  }
  // Civic / Safety
  if (subjectId === 'civic' || /مرور|سلامة|قانون|بلدية|نظافة|شارع/.test(haystack)) {
    return 'bg_17_city_safety';
  }
  // English
  if (subjectId === 'english') {
    return 'bg_18_english_town';
  }
  // Reading / Writing / Library
  if (/قراءة|كتاب|مكتبة|إملاء|تعبير|حرف|قصة/.test(haystack)) {
    return 'bg_15_cozy_library';
  }

  return DEFAULT_BG_BY_SUBJECT[subjectId] || 'bg_15_cozy_library';
}

/**
 * Resolve full image source, fallback source, and ambient effect type for a lesson.
 */
export function resolveLessonThemeBg(lesson, buildingOrSubject) {
  const subjectId =
    typeof buildingOrSubject === 'string'
      ? buildingOrSubject
      : buildingOrSubject?.id || lesson?.subject || 'arabic';

  const key = pickThemeBgKey(lesson, subjectId);
  const entry = LESSON_BG_CATALOG[key] || LESSON_BG_CATALOG.bg_15_cozy_library;

  return {
    themeBg: key,
    src: entry.src,
    fallbackSrc: entry.fallback,
    effect: entry.effect || 'stars',
  };
}

/**
 * Resolve 3 sequential WebP chant scenes from public/assets/chants/<id>_scene_{1,2,3}.webp
 * with smart fallback onto the 6 existing lesson theme backgrounds.
 */
export function resolveChantScenes(chant) {
  const id = chant?.id || 'default';
  const subjectId = chant?.subject || 'arabic';
  const theme = resolveLessonThemeBg(
    { id: chant?.id, title: chant?.title, themeBg: chant?.themeBg },
    subjectId
  );

  // Pick 3 distinct existing backgrounds as graceful fallbacks for crossfade
  const idx = AVAILABLE_LESSON_BGS.indexOf(theme.fallbackSrc);
  const safeIdx = idx >= 0 ? idx : 0;
  const fallbackPool = [
    AVAILABLE_LESSON_BGS[safeIdx],
    AVAILABLE_LESSON_BGS[(safeIdx + 1) % AVAILABLE_LESSON_BGS.length],
    AVAILABLE_LESSON_BGS[(safeIdx + 2) % AVAILABLE_LESSON_BGS.length],
  ];

  return {
    effect: theme.effect,
    scenes: [1, 2, 3].map((n, i) => ({
      src: `./assets/chants/${id}_scene_${n}.webp`,
      fallbackSrc: fallbackPool[i],
    })),
  };
}
