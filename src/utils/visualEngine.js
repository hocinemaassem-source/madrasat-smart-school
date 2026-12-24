/**
 * Visual & Motion Engine Registry (3D Pixar Style, 100% Offline Relative Paths)
 * All paths use `./assets/...` so they work reliably inside Capacitor WebView with `base: './'`.
 * Every asset defines clean fallback candidates so no broken image icon can ever appear.
 */

// Currently generated & bundled lesson backgrounds (17/18 verified inside public/assets/lessons/bgs/)
export const AVAILABLE_LESSON_BGS = [
  './assets/lessons/bgs/bg_01_nature_meadow.webp',
  './assets/lessons/bgs/bg_02_algerian_village.webp',
  './assets/lessons/bgs/bg_03_mosque_arabesque.webp',
  './assets/lessons/bgs/bg_04_school_courtyard.webp',
  './assets/lessons/bgs/bg_05_science_lab.webp',
  './assets/lessons/bgs/bg_06_water_stream.webp',
  './assets/lessons/bgs/bg_07_history_ruins.webp',
  './assets/lessons/bgs/bg_08_four_seasons.webp',
  './assets/lessons/bgs/bg_09_family_home.webp',
  './assets/lessons/bgs/bg_10_math_world.webp',
  './assets/lessons/bgs/bg_11_health_nutrition.webp',
  './assets/lessons/bgs/bg_12_sahara_oasis.webp',
  './assets/lessons/bgs/bg_14_safe_street.webp',
  './assets/lessons/bgs/bg_15_cozy_library.webp',
  './assets/lessons/bgs/bg_16_music_garden.webp',
  './assets/lessons/bgs/bg_17_ramadan_night.webp',
  './assets/lessons/bgs/bg_18_morning_orchard.webp',
];

// Full 18-theme background catalog matched to actual generated filenames.
// Any missing file (e.g. bg_13) cleanly falls back to an existing verified WebP.
export const LESSON_BG_CATALOG = {
  bg_01_nature_meadow: {
    src: './assets/lessons/bgs/bg_01_nature_meadow.webp',
    fallback: './assets/lessons/bgs/bg_01_nature_meadow.webp',
    effect: 'nature',
  },
  bg_02_algerian_village: {
    src: './assets/lessons/bgs/bg_02_algerian_village.webp',
    fallback: './assets/lessons/bgs/bg_01_nature_meadow.webp',
    effect: 'nature',
  },
  bg_03_mosque_arabesque: {
    src: './assets/lessons/bgs/bg_03_mosque_arabesque.webp',
    fallback: './assets/lessons/bgs/bg_03_mosque_arabesque.webp',
    effect: 'stars',
  },
  bg_04_school_courtyard: {
    src: './assets/lessons/bgs/bg_04_school_courtyard.webp',
    fallback: './assets/lessons/bgs/bg_15_cozy_library.webp',
    effect: 'math',
  },
  bg_05_science_lab: {
    src: './assets/lessons/bgs/bg_05_science_lab.webp',
    fallback: './assets/lessons/bgs/bg_05_science_lab.webp',
    effect: 'water',
  },
  bg_06_water_stream: {
    src: './assets/lessons/bgs/bg_06_water_stream.webp',
    fallback: './assets/lessons/bgs/bg_05_science_lab.webp',
    effect: 'water',
  },
  bg_07_history_ruins: {
    src: './assets/lessons/bgs/bg_07_history_ruins.webp',
    fallback: './assets/lessons/bgs/bg_12_sahara_oasis.webp',
    effect: 'stars',
  },
  bg_08_four_seasons: {
    src: './assets/lessons/bgs/bg_08_four_seasons.webp',
    fallback: './assets/lessons/bgs/bg_01_nature_meadow.webp',
    effect: 'nature',
  },
  bg_09_family_home: {
    src: './assets/lessons/bgs/bg_09_family_home.webp',
    fallback: './assets/lessons/bgs/bg_15_cozy_library.webp',
    effect: 'stars',
  },
  bg_10_math_world: {
    src: './assets/lessons/bgs/bg_10_math_world.webp',
    fallback: './assets/lessons/bgs/bg_10_math_world.webp',
    effect: 'math',
  },
  bg_11_health_nutrition: {
    src: './assets/lessons/bgs/bg_11_health_nutrition.webp',
    fallback: './assets/lessons/bgs/bg_05_science_lab.webp',
    effect: 'nature',
  },
  bg_12_sahara_oasis: {
    src: './assets/lessons/bgs/bg_12_sahara_oasis.webp',
    fallback: './assets/lessons/bgs/bg_12_sahara_oasis.webp',
    effect: 'stars',
  },
  bg_13_algeria_casbah: {
    src: './assets/lessons/bgs/bg_13_algeria_casbah.webp',
    fallback: './assets/lessons/bgs/bg_07_history_ruins.webp',
    effect: 'stars',
  },
  bg_14_safe_street: {
    src: './assets/lessons/bgs/bg_14_safe_street.webp',
    fallback: './assets/lessons/bgs/bg_15_cozy_library.webp',
    effect: 'math',
  },
  bg_15_cozy_library: {
    src: './assets/lessons/bgs/bg_15_cozy_library.webp',
    fallback: './assets/lessons/bgs/bg_15_cozy_library.webp',
    effect: 'stars',
  },
  bg_16_music_garden: {
    src: './assets/lessons/bgs/bg_16_music_garden.webp',
    fallback: './assets/lessons/bgs/bg_01_nature_meadow.webp',
    effect: 'nature',
  },
  bg_17_ramadan_night: {
    src: './assets/lessons/bgs/bg_17_ramadan_night.webp',
    fallback: './assets/lessons/bgs/bg_03_mosque_arabesque.webp',
    effect: 'stars',
  },
  bg_18_morning_orchard: {
    src: './assets/lessons/bgs/bg_18_morning_orchard.webp',
    fallback: './assets/lessons/bgs/bg_01_nature_meadow.webp',
    effect: 'nature',
  },
};

// Identity assets (all 7 generated files verified in public/assets/identity/) with clean fallbacks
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
  activity: 'bg_04_school_courtyard',
  math: 'bg_10_math_world',
  math_activity: 'bg_10_math_world',
  islamic: 'bg_03_mosque_arabesque',
  civic: 'bg_14_safe_street',
  science: 'bg_05_science_lab',
  history_geo: 'bg_12_sahara_oasis',
  english: 'bg_04_school_courtyard',
  music_art: 'bg_16_music_garden',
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
    return 'bg_06_water_stream';
  }
  // Ramadan / Eid / Night Islamic themes
  if (/رمضان|عيد|هلال|ليلة|فانوس/.test(haystack)) {
    return 'bg_17_ramadan_night';
  }
  // Islamic / Quran / Mosque / Prayer
  if (/قرآن|سورة|صلاة|وضوء|مسجد|الرسول|إسلام|أركان|آية/.test(haystack)) {
    return 'bg_03_mosque_arabesque';
  }
  // Four Seasons
  if (/فصل|ربيع|خريف|شتاء|صيف|season/.test(haystack)) {
    return 'bg_08_four_seasons';
  }
  // Orchard / Fruits / Farm
  if (/بستان|مزرعة|فواكه|برتقال|فاكه|خضار|صباح/.test(haystack)) {
    return 'bg_18_morning_orchard';
  }
  // Health / Nutrition / Hygiene
  if (/صحة|غذاء|طعام|نظافة|أكل|تغذية|أسنان|جسم|نبض|قلب|رياضة/.test(haystack)) {
    return 'bg_11_health_nutrition';
  }
  // Nature / Plants / Animals
  if (/طبيعة|نبات|شجر|حيوان|غابة|زهرة|بيئة|طير|pet|animal|plant/.test(haystack)) {
    return 'bg_01_nature_meadow';
  }
  // Family / Ethics / Home / Respect
  if (/عائلة|أسرة|بيت|أخلاق|والدين|تعاون|احترام|صدق|أمانة|مساعدة|طفولة|أبوة|حديث/.test(haystack)) {
    return 'bg_09_family_home';
  }
  // Music / Art / Theater
  if (/موسيقى|نشيد|مسرح|غناء|رسم|فنون|فن/.test(haystack)) {
    return 'bg_16_music_garden';
  }
  // Algerian Village / Countryside
  if (/قرية|ريف|تراث|حرف|سوق|دكان|تاجر/.test(haystack)) {
    return 'bg_02_algerian_village';
  }
  // History / Ruins / Heritage
  if (/آثار|تاريخ|قصبة|قديم|ثورة|شهيد|أبطال|نضال/.test(haystack)) {
    return 'bg_07_history_ruins';
  }
  // Geography / Sahara / Algeria
  if (/صحراء|واحة|جزائر|جغرافيا|خريطة|وطن/.test(haystack)) {
    return 'bg_12_sahara_oasis';
  }
  // Civic / Street Safety / Traffic
  if (subjectId === 'civic' || /مرور|سلامة|قانون|بلدية|شارع|طريق/.test(haystack)) {
    return 'bg_14_safe_street';
  }
  // Math
  if (subjectId === 'math' || subjectId === 'math_activity') {
    return 'bg_10_math_world';
  }
  // Science
  if (subjectId === 'science' || /كهرباء|تجربة|مادة|طاقة|مختبر/.test(haystack)) {
    return 'bg_05_science_lab';
  }
  // School / Courtyard / English
  if (subjectId === 'english' || /مدرسة|قسم|ساحة|تلميذ|معلم|school/.test(haystack)) {
    return 'bg_04_school_courtyard';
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
 * Resolve 3 sequential WebP chant scenes from public/assets/chants/<id>_scene{1,2,3}.webp
 * (NO underscore before the scene number — matches actual generated filenames).
 * Gracefully falls back onto the 17 verified lesson theme backgrounds if a scene is missing.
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
      src: `./assets/chants/${id}_scene${n}.webp`,
      fallbackSrc: fallbackPool[i],
    })),
  };
}
