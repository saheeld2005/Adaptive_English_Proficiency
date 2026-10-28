// Database helpers for XP, streaks, the review queue and achievements.
// The rules themselves live in learning.js; this file only reads and writes the tables.
import { query } from './db.js';
import { calculateStreak, listAchievements, nextReview, MASTERED_BOX } from './learning.js';

export async function awardXp(userId, amount, source) {
  if (amount > 0) {
    await query(
      'INSERT INTO xp_events (user_id, amount, source) VALUES ($1, $2, $3)',
      [userId, amount, source]
    );
  }
}

// A wrong answer in a lesson or a test puts the question into the review queue
// (or back to the start of it), due straight away.
export async function recordMistake(userId, questionId) {
  await query(
    `INSERT INTO review_items (user_id, question_id, box, due_on)
     VALUES ($1, $2, 1, CURRENT_DATE)
     ON CONFLICT (user_id, question_id) DO UPDATE SET box = 1, due_on = CURRENT_DATE`,
    [userId, questionId]
  );
}

// An answer given in a review session moves the item between Leitner boxes.
export async function updateReviewItem(userId, questionId, correct) {
  const [item] = await query(
    'SELECT box FROM review_items WHERE user_id = $1 AND question_id = $2',
    [userId, questionId]
  );
  const { box, daysUntilDue } = nextReview(item ? item.box : 1, correct);

  await query(
    `INSERT INTO review_items (user_id, question_id, box, due_on)
     VALUES ($1, $2, $3, CURRENT_DATE + $4::int)
     ON CONFLICT (user_id, question_id) DO UPDATE SET box = $3, due_on = CURRENT_DATE + $4::int`,
    [userId, questionId, box, daysUntilDue]
  );
  return box;
}

// Everything the achievements and the "today" widgets need, in one object.
// Note: COUNT and SUM come back from PostgreSQL as strings, hence the Number() calls.
export async function getStats(userId) {
  const [xp] = await query(
    `SELECT COALESCE(SUM(amount), 0) AS total,
            COALESCE(SUM(amount) FILTER (WHERE created_at::date = CURRENT_DATE), 0) AS today
     FROM xp_events WHERE user_id = $1`,
    [userId]
  );

  // How many days ago each XP-earning day was, e.g. [0, 1, 2, 5]
  const days = await query(
    'SELECT DISTINCT CURRENT_DATE - created_at::date AS days_ago FROM xp_events WHERE user_id = $1',
    [userId]
  );

  const [lessons] = await query(
    `SELECT COUNT(*) AS completed,
            COUNT(*) FILTER (WHERE lp.best_accuracy = 100) AS perfect,
            COUNT(DISTINCT u.language) AS languages
     FROM lesson_progress lp
     JOIN lessons l ON l.id = lp.lesson_id
     JOIN units u ON u.id = l.unit_id
     WHERE lp.user_id = $1`,
    [userId]
  );

  const [review] = await query(
    `SELECT COUNT(*) FILTER (WHERE box = $2) AS mastered,
            COUNT(*) FILTER (WHERE box < $2 AND due_on <= CURRENT_DATE) AS due
     FROM review_items WHERE user_id = $1`,
    [userId, MASTERED_BOX]
  );

  const [tests] = await query(
    "SELECT COUNT(*) AS passed FROM attempts WHERE user_id = $1 AND status = 'passed'",
    [userId]
  );

  const [user] = await query('SELECT daily_goal FROM users WHERE id = $1', [userId]);

  return {
    totalXp: Number(xp.total),
    todayXp: Number(xp.today),
    dailyGoal: user.daily_goal,
    streak: calculateStreak(days.map((d) => d.days_ago)),
    lessonsCompleted: Number(lessons.completed),
    perfectLessons: Number(lessons.perfect),
    languages: Number(lessons.languages),
    mastered: Number(review.mastered),
    dueReviews: Number(review.due),
    testsPassed: Number(tests.passed),
  };
}

export async function getProgress(userId) {
  const stats = await getStats(userId);
  return { ...stats, achievements: listAchievements(stats) };
}
