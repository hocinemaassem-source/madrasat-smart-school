// Pure data normalizer that maps any of the 382 existing Grade 3 lessons
// directly into the 4-Stage Interactive Lesson Engine without altering any JSON file.

/**
 * Split lesson audioText / summary into clean synchronized segments.
 * Supports explicit `lesson.timestamps` ([{ text, start, end }]) when present,
 * and falls back to character-weighted proportional timing automatically.
 */
export function buildSyncedSegments(lesson) {
  if (Array.isArray(lesson?.timestamps) && lesson.timestamps.length > 0) {
    return lesson.timestamps.map((seg, idx) => ({
      id: `seg-${idx}`,
      text: seg.text || '',
      start: typeof seg.start === 'number' ? seg.start : null,
      end: typeof seg.end === 'number' ? seg.end : null,
      weight: Math.max(4, (seg.text || '').length),
    }));
  }

  const rawText = (
    lesson?.audioText ||
    lesson?.explanation?.summary ||
    lesson?.title ||
    'استمع جيداً إلى شرح الدرس وتابع الكلمات المظلّلة.'
  ).trim();

  // Split by Arabic/Latin sentence delimiters while preserving natural cadence
  const rawChunks = rawText
    .split(/(?<=[.،؟!؛\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // If text is a single long paragraph without punctuation, chunk into ~9-word phrases
  const chunks = [];
  for (const chunk of rawChunks) {
    const words = chunk.split(/\s+/).filter(Boolean);
    if (words.length > 14) {
      for (let i = 0; i < words.length; i += 9) {
        chunks.push(words.slice(i, i + 9).join(' '));
      }
    } else {
      chunks.push(chunk);
    }
  }

  const safeChunks = chunks.length > 0 ? chunks : [rawText];
  const totalWeight = safeChunks.reduce((sum, t) => sum + Math.max(4, t.length), 0);

  let cursor = 0;
  return safeChunks.map((text, idx) => {
    const weight = Math.max(4, text.length);
    const ratioStart = cursor / totalWeight;
    cursor += weight;
    const ratioEnd = cursor / totalWeight;
    return {
      id: `seg-${idx}`,
      text,
      start: null,
      end: null,
      ratioStart,
      ratioEnd,
      weight,
    };
  });
}

/**
 * Build swipeable Stage 2 Concept Cards + 1 Quick Comprehension Check before Stage 3.
 */
export function buildConceptCardsAndCheck(lesson, building) {
  const cards = [];
  const exp = lesson?.explanation || {};

  if (exp.summary) {
    cards.push({
      id: 'summary',
      badge: '📌 فكرة الدرس الأساسية',
      title: lesson.title,
      body: exp.summary,
      accent: 'from-blue-600 to-indigo-600',
      audioText: exp.summary,
    });
  }

  if (Array.isArray(exp.keyPoints) && exp.keyPoints.length > 0) {
    exp.keyPoints.forEach((pt, idx) => {
      cards.push({
        id: `kp-${idx}`,
        badge: `💡 نقطة مهمة (${idx + 1}/${exp.keyPoints.length})`,
        title: `تذكّر هذه القاعدة`,
        body: pt,
        accent: idx % 2 === 0 ? 'from-teal-600 to-emerald-600' : 'from-amber-500 to-orange-500',
        audioText: pt,
      });
    });
  }

  if (Array.isArray(exp.vocabulary) && exp.vocabulary.length > 0) {
    cards.push({
      id: 'vocab',
      badge: '🔤 كلمات ومفردات الدرس',
      title: 'اضغط على أي كلمة لسماع نطقها',
      vocabulary: exp.vocabulary,
      accent: 'from-violet-600 to-purple-600',
      audioText: exp.vocabulary.map((v) => `${v.word}: ${v.meaning}`).join('. '),
    });
  }

  if (Array.isArray(lesson?.exercises) && lesson.exercises.length > 0) {
    const firstEx = lesson.exercises[0];
    cards.push({
      id: 'example',
      badge: '✏️ مثال تطبيقي محلول',
      title: firstEx.section || 'مثال من الكتاب المدرسي',
      body: firstEx.prompt,
      exampleAnswer: firstEx.answer,
      accent: 'from-sky-600 to-blue-700',
      audioText: `${firstEx.prompt}. الحل: ${firstEx.answer || ''}`,
    });
  }

  if (exp.tip) {
    cards.push({
      id: 'tip',
      badge: '🌟 نصيحة المعلّم الذهبية',
      title: 'احفظ هذه النصيحة',
      body: exp.tip,
      accent: 'from-emerald-600 to-teal-700',
      audioText: exp.tip,
    });
  }

  if (cards.length === 0) {
    cards.push({
      id: 'fallback-card',
      badge: `📘 ${building?.title || 'شرح الدرس'}`,
      title: lesson?.title || 'الدرس',
      body: lesson?.audioText || 'اقرأ الدرس بتركيز ثم انتقل إلى التمارين المتدرجة.',
      accent: 'from-blue-600 to-indigo-600',
      audioText: lesson?.audioText || lesson?.title,
    });
  }

  // Pick 1 clear Quick Comprehension Check to gate Stage 3
  const quiz = Array.isArray(lesson?.quiz) ? lesson.quiz : [];
  const existingMcq = quiz.find((q) => q.type === 'mcq' && Array.isArray(q.options) && q.options.length >= 2);
  const existingTf = quiz.find((q) => q.type === 'tf');

  let quickCheck;
  if (existingMcq) {
    quickCheck = {
      type: 'mcq',
      question: existingMcq.question,
      options: existingMcq.options,
      answer: existingMcq.answer,
      explanation: existingMcq.explanation || 'أحسنت! إجابة صحيحة وموفّقة!',
    };
  } else if (existingTf) {
    quickCheck = {
      type: 'mcq',
      question: existingTf.question,
      options: ['صحيح ✓', 'خطأ ✗'],
      answer: existingTf.answer ? 0 : 1,
      explanation: existingTf.explanation || 'أحسنت! فهمت الفكرة الأساسية للدرس!',
    };
  } else {
    const point = exp.keyPoints?.[0] || exp.summary || lesson?.title;
    quickCheck = {
      type: 'mcq',
      question: `هل قرأت وفهمت فكرة درس «${lesson?.title}» جيداً؟`,
      options: ['نعم، فهمت الفكرة الأساسية وأنا جاهز للتمارين!', 'أحتاج لقراءة البطاقات مرة أخرى'],
      answer: 0,
      explanation: `ممتاز! ${point || ''}`,
    };
  }

  return { cards, quickCheck };
}

/**
 * Build Stage 3 Tiered Exercises (سهل / متوسط / صعب) guaranteed playable for all 382 lessons.
 */
export function buildTieredQuiz(lesson) {
  const quiz = Array.isArray(lesson?.quiz) ? lesson.quiz : [];
  const exp = lesson?.explanation || {};

  // 1. EASY (سهل): Multiple-Choice
  const easy = quiz
    .filter((q) => q.type === 'mcq' && Array.isArray(q.options) && q.options.length >= 2)
    .map((q, i) => ({ ...q, id: `easy-${i}`, level: 'easy' }));

  if (easy.length === 0) {
    // Synthesize an authentic MCQ from vocabulary or keyPoints
    const vocab = exp.vocabulary?.[0];
    if (vocab) {
      easy.push({
        id: 'easy-synth-0',
        level: 'easy',
        type: 'mcq',
        question: `ما معنى كلمة «${vocab.word}» في هذا الدرس؟`,
        options: [
          vocab.meaning,
          'الجلوس في الساحة فقط',
          'الذهاب للنوم باكراً',
          'لا علاقة لها بالدرس',
        ],
        answer: 0,
        explanation: `أحسنت! «${vocab.word}» تعني: ${vocab.meaning}.`,
      });
    } else {
      easy.push({
        id: 'easy-synth-1',
        level: 'easy',
        type: 'mcq',
        question: `ما هو موضوع درس اليوم؟`,
        options: [lesson?.title || 'درس السنة الثالثة', 'درس غير موجود', 'الرحلة الفضائية', 'لعبة الشطرنج'],
        answer: 0,
        explanation: `ممتاز! عنوان درس اليوم هو «${lesson?.title}».`,
      });
    }
  }

  // 2. MEDIUM (متوسط): Tap-to-Match (ربط بسهم) + True/False
  const medium = [];
  quiz.forEach((q, i) => {
    if (q.type === 'match' && Array.isArray(q.pairs) && q.pairs.length >= 2) {
      medium.push({ ...q, id: `med-match-${i}`, level: 'medium' });
    } else if (q.type === 'tf') {
      medium.push({ ...q, id: `med-tf-${i}`, level: 'medium' });
    }
  });

  // Ensure at least one match or tf exists
  if (!medium.some((q) => q.type === 'match') && Array.isArray(exp.vocabulary) && exp.vocabulary.length >= 2) {
    medium.unshift({
      id: 'med-synth-match',
      level: 'medium',
      type: 'match',
      question: 'اربط كل كلمة بمعناها الصحيح (ربط بسهم):',
      pairs: exp.vocabulary.slice(0, 3).map((v) => ({
        right: v.word,
        left: v.meaning,
      })),
      explanation: 'رائع! ربطت جميع الكلمات بمعانيها الصحيحة.',
    });
  }

  if (medium.length === 0) {
    const kp = exp.keyPoints?.[0] || exp.summary || lesson?.title;
    medium.push({
      id: 'med-synth-tf',
      level: 'medium',
      type: 'tf',
      question: `العبارة التالية صحيحة حسب الدرس: «${kp}»`,
      answer: true,
      explanation: 'صحيح! هذه من أهم المعلومات في الدرس.',
    });
  }

  // 3. HARD (صعب): Fill-in-the-blank / Mini Subject Exam
  const hard = [];
  quiz.forEach((q, i) => {
    if (q.type === 'fill' && q.answer) {
      hard.push({ ...q, id: `hard-fill-${i}`, level: 'hard' });
    }
  });

  if (hard.length === 0) {
    // Synthesize a clean fill-in-the-blank challenge from vocabulary or MCQ answer
    const vocab = exp.vocabulary?.[0];
    const mcq = easy[0];
    if (vocab && vocab.word) {
      const distractors = [
        ...(exp.vocabulary.slice(1, 3).map((v) => v.word)),
        'المدرسة',
        'الكتاب',
      ].filter((w) => w && w !== vocab.word);
      const bank = [vocab.word, ...distractors.slice(0, 2)];
      hard.push({
        id: 'hard-synth-fill-v',
        level: 'hard',
        type: 'fill',
        question: `أكمل الفراغ بالكلمة المناسبة: الكلمة التي تعني «${vocab.meaning}» هي ........`,
        answer: vocab.word,
        wordBank: bank,
        explanation: `ممتاز! الكلمة الصحيحة هي «${vocab.word}».`,
      });
    } else if (mcq && Array.isArray(mcq.options)) {
      const correctOpt = String(mcq.options[mcq.answer] ?? mcq.options[0]);
      hard.push({
        id: 'hard-synth-fill-m',
        level: 'hard',
        type: 'fill',
        question: `اختبار التحدي الصعب — اكتب أو اختر الإجابة الدقيقة: ${mcq.question}`,
        answer: correctOpt,
        wordBank: mcq.options.slice(0, 4).map(String),
        explanation: mcq.explanation || `أحسنت! الإجابة الدقيقة هي: ${correctOpt}.`,
      });
    }
  }

  return { easy, medium, hard };
}

/**
 * Build Stage 4 concise memorization summary points.
 */
export function buildMemorizationSummary(lesson) {
  const exp = lesson?.explanation || {};
  const points = [];
  if (Array.isArray(exp.keyPoints) && exp.keyPoints.length > 0) {
    points.push(...exp.keyPoints.slice(0, 4));
  } else if (exp.summary) {
    points.push(exp.summary);
  }
  if (exp.tip) points.push(exp.tip);
  if (points.length === 0) {
    points.push(`أكملت بنجاح درس «${lesson?.title}»! راجعه باستمرار لتتفوّق دائماً.`);
  }
  return points;
}
