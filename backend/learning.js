// Rules for the learning features: grading answers, spaced repetition, streaks, XP and
// achievements. Nothing in this file touches the database, so every function can be
// unit-tested on its own (see tests/learning.test.js).

export const EXERCISE_TYPES = ['mcq', 'fill_blank', 'word_order', 'listen_type', 'speak'];

// Listening and speaking go through the browser's speech engine, which makes small
// mistakes, so for those we accept an answer that is "close enough".
const FUZZY_TYPES = ['listen_type', 'speak'];
const FUZZY_THRESHOLD = 0.8;

// Leitner boxes 1-5. A correct answer moves an item up one box, and it comes back after
// REVIEW_INTERVALS[box it left - 1] days: 1, then 3, 7 and 14. A correct answer in box 5
// masters the item (box 6) and it stops coming back.
export const REVIEW_INTERVALS = [1, 3, 7, 14];
export const MASTERED_BOX = 6;

export const PERFECT_LESSON_BONUS = 5;
export const REVIEW_XP_PER_CORRECT = 2;

// ---------------------------------------------------------------------------
// Grading
// ---------------------------------------------------------------------------

// Makes two answers comparable: "¿Cómo   estás?" and "como estas" both become "como estas".
export function normalizeAnswer(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')                  // drop accents: é -> e, ü -> u
    .replace(/[.,!?¿¡;:"'’‘“”()。、？！「」]/g, '')    // drop punctuation
    .replace(/\s+/g, ' ')
    .trim();
}

// How alike two answers are, from 0 (nothing in common) to 1 (identical).
// Uses the Levenshtein edit distance: the number of single-letter inserts, deletes or
// swaps needed to turn one string into the other.
export function similarity(a, b) {
  a = normalizeAnswer(a);
  b = normalizeAnswer(b);
  if (a === b) return 1;
  if (!a || !b) return 0;

  // table[i][j] = edits needed to turn the first i letters of a into the first j letters of b
  const table = [];
  for (let i = 0; i <= a.length; i++) table[i] = [i];
  for (let j = 0; j <= b.length; j++) table[0][j] = j;

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      table[i][j] = Math.min(
        table[i - 1][j] + 1,       // delete a letter
        table[i][j - 1] + 1,       // insert a letter
        table[i - 1][j - 1] + cost // swap a letter (free if they already match)
      );
    }
  }

  const distance = table[a.length][b.length];
  return 1 - distance / Math.max(a.length, b.length);
}

export function isCorrect(question, answer) {
  if (FUZZY_TYPES.includes(question.type)) {
    return similarity(answer, question.answer) >= FUZZY_THRESHOLD;
  }
  return normalizeAnswer(answer) === normalizeAnswer(question.answer);
}

// Fisher-Yates shuffle on a copy of the array.
export function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// The version of a question that is safe to send to the browser: no answer field.
export function toClientExercise(question) {
  const exercise = {
    id: question.id,
    type: question.type,
    prompt: question.prompt,
    section: question.section,
    language: question.language,
    options: question.type === 'mcq' ? question.options : [],
    audio_url: question.audio_url,
  };

  if (question.type === 'word_order') {
    // The learner rebuilds the sentence from its words, so send them shuffled.
    exercise.options = shuffle(question.answer.split(' '));
  }

  if (question.type === 'listen_type' || question.type === 'speak') {
    // The browser has to speak this sentence, so it has to receive it. Real apps send an
    // audio file instead, which carries the same information.
    exercise.speakText = question.answer;
  } else if (question.speak_text) {
    // A listening question from a test, read aloud instead of played from a file.
    exercise.speakText = question.speak_text;
  }

  return exercise;
}

// ---------------------------------------------------------------------------
// Spaced repetition (Leitner system)
// ---------------------------------------------------------------------------

// Where an item goes after it is answered in a review session.
// Correct: move up one box and wait longer. Wrong: back to box 1, due again today.
export function nextReview(box, correct) {
  if (!correct) {
    return { box: 1, daysUntilDue: 0 };
  }
  if (box >= 5) {
    // Mastered. The due date no longer matters: the review query skips box 6.
    return { box: MASTERED_BOX, daysUntilDue: 0 };
  }
  return { box: box + 1, daysUntilDue: REVIEW_INTERVALS[box - 1] };
}

// ---------------------------------------------------------------------------
// Streaks and XP
// ---------------------------------------------------------------------------

// daysAgo lists how many days ago each XP event happened, e.g. [0, 1, 2, 5].
// The streak is the run of consecutive days ending today. If the learner has not
// practised yet today, yesterday still counts, so the streak is not lost until midnight.
export function calculateStreak(daysAgo) {
  const days = new Set(daysAgo.map(Number));
  let day = days.has(0) ? 0 : 1;
  let streak = 0;
  while (days.has(day)) {
    streak += 1;
    day += 1;
  }
  return streak;
}

export function lessonXp(xpReward, accuracy) {
  return xpReward + (accuracy === 100 ? PERFECT_LESSON_BONUS : 0);
}

export function testXp(score) {
  return 10 + Math.round(score / 10);
}

// ---------------------------------------------------------------------------
// Achievements
// ---------------------------------------------------------------------------

// Achievements are not stored anywhere: each one is a rule checked against the
// learner's current stats (see getStats in progress.js).
export const ACHIEVEMENTS = [
  { id: 'first-lesson', title: 'First steps', description: 'Complete your first lesson', test: (s) => s.lessonsCompleted >= 1 },
  { id: 'perfect', title: 'Perfectionist', description: 'Finish a lesson with no mistakes', test: (s) => s.perfectLessons >= 1 },
  { id: 'streak-3', title: 'On fire', description: 'Reach a 3-day streak', test: (s) => s.streak >= 3 },
  { id: 'streak-7', title: 'Week warrior', description: 'Reach a 7-day streak', test: (s) => s.streak >= 7 },
  { id: 'xp-100', title: 'Century', description: 'Earn 100 XP', test: (s) => s.totalXp >= 100 },
  { id: 'xp-500', title: 'Scholar', description: 'Earn 500 XP', test: (s) => s.totalXp >= 500 },
  { id: 'mastered-10', title: 'Sharp memory', description: 'Master 10 review items', test: (s) => s.mastered >= 10 },
  { id: 'polyglot', title: 'Polyglot', description: 'Complete lessons in 2 languages', test: (s) => s.languages >= 2 },
  { id: 'test-passed', title: 'Certified', description: 'Pass a proficiency test', test: (s) => s.testsPassed >= 1 },
];

export function listAchievements(stats) {
  return ACHIEVEMENTS.map(({ id, title, description, test }) => ({
    id,
    title,
    description,
    unlocked: test(stats),
  }));
}

// Achievements that were locked before an action and unlocked after it.
export function newAchievements(statsBefore, statsAfter) {
  return ACHIEVEMENTS
    .filter((a) => !a.test(statsBefore) && a.test(statsAfter))
    .map(({ id, title, description }) => ({ id, title, description }));
}
