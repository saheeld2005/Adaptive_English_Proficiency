// Dashboard numbers, the leaderboard, and the admin statistics page.
import express from 'express';
import { query } from '../db.js';
import { requireLogin, requireAdmin } from '../auth.js';
import { getProgress } from '../progress.js';

const router = express.Router();

// The daily XP targets a learner can pick, like Duolingo's casual / regular / serious / intense.
const DAILY_GOALS = [10, 20, 30, 50];

// XP, streak, daily goal, reviews due and achievements for the logged-in user.
router.get('/progress', requireLogin, async (req, res) => {
  res.json(await getProgress(req.user.id));
});

router.put('/progress/goal', requireLogin, async (req, res) => {
  const goal = Number(req.body.dailyGoal);
  if (!DAILY_GOALS.includes(goal)) {
    return res.status(400).json({ error: `Daily goal must be one of ${DAILY_GOALS.join(', ')}` });
  }
  await query('UPDATE users SET daily_goal = $1 WHERE id = $2', [goal, req.user.id]);
  res.json(await getProgress(req.user.id));
});

// Weekly league: XP earned since Monday, top 10. It resets itself every week because
// date_trunc('week', ...) always gives the most recent Monday.
router.get('/leaderboard/weekly', async (req, res) => {
  const entries = await query(
    `SELECT u.name, SUM(x.amount) AS xp
     FROM xp_events x
     JOIN users u ON u.id = x.user_id
     WHERE x.created_at >= date_trunc('week', NOW())
     GROUP BY u.id, u.name
     ORDER BY xp DESC
     LIMIT 10`
  );
  res.json(entries.map((entry) => ({ name: entry.name, xp: Number(entry.xp) })));
});

// Everything the learner dashboard needs, in one request.
router.get('/dashboard', requireLogin, async (req, res) => {
  const attempts = await query(
    `SELECT a.*, t.title, t.language
     FROM attempts a
     JOIN tests t ON t.id = a.test_id
     WHERE a.user_id = $1
     ORDER BY a.completed_at DESC`,
    [req.user.id]
  );

  const averageScore = attempts.length
    ? Math.round(attempts.reduce((total, a) => total + a.score, 0) / attempts.length)
    : 0;

  // Average each section across all attempts, for the skill breakdown chart.
  const sectionTotals = {};
  for (const attempt of attempts) {
    for (const [section, score] of Object.entries(attempt.section_scores || {})) {
      if (!sectionTotals[section]) sectionTotals[section] = [];
      sectionTotals[section].push(score);
    }
  }

  const skillScores = Object.entries(sectionTotals).map(([skill, scores]) => ({
    skill,
    score: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
  }));

  // Oldest first so the trend line reads left to right.
  const scoreTrend = [...attempts].reverse().map((attempt) => ({
    label: new Date(attempt.completed_at).toLocaleDateString('en', { month: 'short', day: 'numeric' }),
    score: attempt.score,
  }));

  res.json({
    testsCompleted: attempts.length,
    averageScore,
    currentLevel: attempts[0]?.cefr_level || 'Not tested yet',
    passed: attempts.filter((a) => a.status === 'passed').length,
    skillScores,
    scoreTrend,
    recentAttempts: attempts.slice(0, 5),
  });
});

// Best score per user, top 10.
router.get('/leaderboard', async (req, res) => {
  const entries = await query(
    `SELECT u.name, MAX(a.score) AS score, COUNT(a.id) AS tests_completed
     FROM attempts a
     JOIN users u ON u.id = a.user_id
     GROUP BY u.id, u.name
     ORDER BY score DESC
     LIMIT 10`
  );
  res.json(entries);
});

// Admin overview: users, questions and pass/fail counts.
router.get('/admin/stats', requireLogin, requireAdmin, async (req, res) => {
  const [users] = await query('SELECT COUNT(*) AS count FROM users');
  const [questions] = await query('SELECT COUNT(*) AS count FROM questions');
  const [attempts] = await query(
    `SELECT
       COUNT(*) AS total,
       COUNT(*) FILTER (WHERE status = 'passed') AS passed,
       COUNT(*) FILTER (WHERE status = 'failed') AS failed
     FROM attempts`
  );
  const userList = await query(
    'SELECT id, name, email, role, created_at FROM users ORDER BY id'
  );

  res.json({
    totalUsers: Number(users.count),
    totalQuestions: Number(questions.count),
    totalAttempts: Number(attempts.total),
    passed: Number(attempts.passed),
    failed: Number(attempts.failed),
    users: userList,
  });
});

export default router;
