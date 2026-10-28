// Learning path, lessons, instant answer checking, and spaced-repetition review.
// Mounted at /api/learn in server.js.
import express from 'express';
import { query } from '../db.js';
import { requireLogin } from '../auth.js';
import {
  isCorrect,
  toClientExercise,
  lessonXp,
  newAchievements,
  REVIEW_XP_PER_CORRECT,
  MASTERED_BOX,
} from '../learning.js';
import { awardXp, recordMistake, updateReviewItem, getStats } from '../progress.js';

const router = express.Router();

// Safe because this router has its own /api/learn prefix, so the guard only
// applies to the URLs below.
router.use(requireLogin);

// Speaking and listening can be skipped when the browser has no speech support.
const SKIPPABLE_TYPES = ['speak', 'listen_type'];

// All lessons of one language in path order, each marked completed / unlocked / locked.
// A lesson unlocks once the lesson before it is completed. This is the only place the
// unlock rule lives, and both the path page and the lesson routes use it.
async function getPath(userId, language) {
  const rows = await query(
    `SELECT u.id AS unit_id, u.title AS unit_title, u.level,
            l.id, l.title, l.xp_reward, lp.best_accuracy,
            (SELECT COUNT(*) FROM questions q WHERE q.lesson_id = l.id) AS exercise_count
     FROM units u
     JOIN lessons l ON l.unit_id = u.id
     LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.user_id = $2
     WHERE u.language = $1
     ORDER BY u.position, l.position`,
    [language, userId]
  );

  const units = [];
  let previousCompleted = true; // the very first lesson is always open

  for (const row of rows) {
    const completed = row.best_accuracy !== null;
    const status = completed ? 'completed' : previousCompleted ? 'unlocked' : 'locked';
    previousCompleted = completed;

    let unit = units.find((u) => u.id === row.unit_id);
    if (!unit) {
      unit = { id: row.unit_id, title: row.unit_title, level: row.level, lessons: [] };
      units.push(unit);
    }
    unit.lessons.push({
      id: row.id,
      title: row.title,
      xpReward: row.xp_reward,
      exerciseCount: Number(row.exercise_count),
      bestAccuracy: row.best_accuracy,
      status,
    });
  }
  return units;
}

// Looks up a lesson and works out whether this user may open it.
async function findLesson(userId, lessonId) {
  const [lesson] = await query(
    `SELECT l.*, u.language, u.title AS unit_title
     FROM lessons l JOIN units u ON u.id = l.unit_id
     WHERE l.id = $1`,
    [lessonId]
  );
  if (!lesson) return null;

  const units = await getPath(userId, lesson.language);
  const entry = units.flatMap((u) => u.lessons).find((l) => l.id === lesson.id);
  return { ...lesson, status: entry.status };
}

router.get('/path', async (req, res) => {
  const languages = (await query('SELECT DISTINCT language FROM units ORDER BY language'))
    .map((row) => row.language);

  const language = languages.includes(req.query.language) ? req.query.language : languages[0];
  const units = language ? await getPath(req.user.id, language) : [];

  res.json({ languages, language, units });
});

router.get('/lessons/:id', async (req, res) => {
  const lesson = await findLesson(req.user.id, req.params.id);
  if (!lesson) {
    return res.status(404).json({ error: 'Lesson not found' });
  }
  // Enforced here, not just by greying out the button in the browser.
  if (lesson.status === 'locked') {
    return res.status(403).json({ error: 'Finish the previous lesson first' });
  }

  const questions = await query('SELECT * FROM questions WHERE lesson_id = $1 ORDER BY id', [lesson.id]);
  res.json({
    id: lesson.id,
    title: lesson.title,
    unitTitle: lesson.unit_title,
    language: lesson.language,
    xpReward: lesson.xp_reward,
    exercises: questions.map(toClientExercise),
  });
});

// Instant feedback for one answer. Only lesson exercises and questions already in this
// user's review queue can be checked, so it cannot be used to peek at the answers of a
// proficiency test that is still being taken.
router.post('/exercises/:id/check', async (req, res) => {
  const [question] = await query(
    `SELECT q.* FROM questions q
     WHERE q.id = $1
       AND (q.lesson_id IS NOT NULL
            OR EXISTS (SELECT 1 FROM review_items r WHERE r.question_id = q.id AND r.user_id = $2))`,
    [req.params.id, req.user.id]
  );
  if (!question) {
    return res.status(404).json({ error: 'Exercise not found' });
  }
  res.json({ correct: isCorrect(question, req.body.answer), correctAnswer: question.answer });
});

// Finish a lesson. Body: { answers: { exerciseId: "answer" }, skipped: [exerciseId] }
// Everything is graded again here: the /check endpoint only gives feedback, this one
// decides the result.
router.post('/lessons/:id/complete', async (req, res) => {
  const answers = req.body.answers || {};
  const skipped = new Set((req.body.skipped || []).map(Number));

  const lesson = await findLesson(req.user.id, req.params.id);
  if (!lesson) {
    return res.status(404).json({ error: 'Lesson not found' });
  }
  if (lesson.status === 'locked') {
    return res.status(403).json({ error: 'Finish the previous lesson first' });
  }

  const questions = await query('SELECT * FROM questions WHERE lesson_id = $1', [lesson.id]);
  const statsBefore = await getStats(req.user.id);

  let graded = 0;
  let correct = 0;
  for (const question of questions) {
    if (skipped.has(question.id) && SKIPPABLE_TYPES.includes(question.type)) {
      continue; // not the learner's fault their browser cannot do speech
    }
    graded += 1;
    if (isCorrect(question, answers[question.id])) {
      correct += 1;
    } else {
      await recordMistake(req.user.id, question.id);
    }
  }

  const accuracy = graded ? Math.round((correct / graded) * 100) : 100;

  await query(
    `INSERT INTO lesson_progress (user_id, lesson_id, best_accuracy)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, lesson_id)
     DO UPDATE SET best_accuracy = GREATEST(lesson_progress.best_accuracy, $3), completed_at = NOW()`,
    [req.user.id, lesson.id, accuracy]
  );

  const xpEarned = lessonXp(lesson.xp_reward, accuracy);
  await awardXp(req.user.id, xpEarned, 'lesson');

  const statsAfter = await getStats(req.user.id);
  res.json({
    correct,
    total: graded,
    accuracy,
    xpEarned,
    streak: statsAfter.streak,
    mistakes: graded - correct,
    newAchievements: newAchievements(statsBefore, statsAfter),
  });
});

// Up to 10 review items that are due today, oldest first.
router.get('/review', async (req, res) => {
  const questions = await query(
    `SELECT q.* FROM review_items r
     JOIN questions q ON q.id = r.question_id
     WHERE r.user_id = $1 AND r.box < $2 AND r.due_on <= CURRENT_DATE
     ORDER BY r.due_on, r.box
     LIMIT 10`,
    [req.user.id, MASTERED_BOX]
  );
  res.json({ exercises: questions.map(toClientExercise) });
});

// Finish a review session. Same body shape as finishing a lesson.
router.post('/review/complete', async (req, res) => {
  const answers = req.body.answers || {};
  const skipped = new Set((req.body.skipped || []).map(Number));
  const ids = Object.keys(answers).map(Number);

  // Only grade questions that really are in this user's queue.
  const questions = await query(
    `SELECT q.* FROM review_items r
     JOIN questions q ON q.id = r.question_id
     WHERE r.user_id = $1 AND q.id = ANY($2::int[])`,
    [req.user.id, ids]
  );

  const statsBefore = await getStats(req.user.id);
  let graded = 0;
  let correct = 0;
  let mastered = 0;

  for (const question of questions) {
    if (skipped.has(question.id) && SKIPPABLE_TYPES.includes(question.type)) continue;
    graded += 1;
    const right = isCorrect(question, answers[question.id]);
    if (right) correct += 1;
    const box = await updateReviewItem(req.user.id, question.id, right);
    if (box === MASTERED_BOX) mastered += 1;
  }

  const xpEarned = correct * REVIEW_XP_PER_CORRECT;
  await awardXp(req.user.id, xpEarned, 'review');

  const statsAfter = await getStats(req.user.id);
  res.json({
    correct,
    total: graded,
    accuracy: graded ? Math.round((correct / graded) * 100) : 100,
    xpEarned,
    mastered,
    streak: statsAfter.streak,
    mistakes: graded - correct,
    newAchievements: newAchievements(statsBefore, statsAfter),
  });
});

export default router;
