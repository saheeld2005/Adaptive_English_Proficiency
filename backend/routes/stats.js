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

// Admin analytics: how the platform is being used and where learners struggle.
// PostgreSQL returns COUNT / SUM / AVG as strings, so everything goes through Number().
router.get('/admin/analytics', requireLogin, requireAdmin, async (req, res) => {
  // This week at a glance
  const [week] = await query(
    `SELECT
       (SELECT COUNT(DISTINCT user_id) FROM xp_events WHERE created_at >= NOW() - INTERVAL '7 days') AS active_learners,
       (SELECT COALESCE(SUM(amount), 0) FROM xp_events WHERE created_at >= NOW() - INTERVAL '7 days') AS xp,
       (SELECT COUNT(*) FROM lesson_progress WHERE completed_at >= NOW() - INTERVAL '7 days') AS lessons,
       (SELECT COUNT(*) FROM attempts WHERE completed_at >= NOW() - INTERVAL '7 days') AS tests`
  );

  // Learners active on each of the last 28 days. generate_series makes a row for every
  // day, so days with no activity show up as 0 instead of being missing.
  const daily = await query(
    `SELECT d::date AS day, COUNT(DISTINCT x.user_id) AS learners, COALESCE(SUM(x.amount), 0) AS xp
     FROM generate_series(CURRENT_DATE - 27, CURRENT_DATE, INTERVAL '1 day') AS d
     LEFT JOIN xp_events x ON x.created_at::date = d::date
     GROUP BY d
     ORDER BY d`
  );

  // Average test score per week, last 6 weeks (weeks start on Monday)
  const weekly = await query(
    `SELECT date_trunc('week', completed_at)::date AS week, ROUND(AVG(score)) AS score, COUNT(*) AS attempts
     FROM attempts
     WHERE completed_at >= date_trunc('week', NOW()) - INTERVAL '5 weeks'
     GROUP BY week
     ORDER BY week`
  );

  // Results per language
  const languages = await query(
    `SELECT t.language,
       COUNT(*) AS attempts,
       COUNT(DISTINCT a.user_id) AS learners,
       ROUND(AVG(a.score)) AS average_score,
       ROUND(100.0 * COUNT(*) FILTER (WHERE a.status = 'passed') / COUNT(*)) AS pass_rate
     FROM attempts a
     JOIN tests t ON t.id = a.test_id
     GROUP BY t.language
     ORDER BY attempts DESC`
  );

  // Each learner's latest CEFR level, counted per level
  const levels = await query(
    `SELECT cefr_level AS level, COUNT(*) AS learners
     FROM (SELECT DISTINCT ON (user_id) user_id, cefr_level
           FROM attempts ORDER BY user_id, completed_at DESC) latest
     GROUP BY cefr_level`
  );

  // Average score per skill across every attempt (section_scores is JSONB like {"Reading": 80})
  const skills = await query(
    `SELECT s.key AS skill, ROUND(AVG(s.value::numeric)) AS score
     FROM attempts a, jsonb_each_text(a.section_scores) s
     GROUP BY s.key
     ORDER BY score`
  );

  // Questions in the most learners' review queues, i.e. answered wrong by the most people
  const missed = await query(
    `SELECT q.id, q.prompt, q.section, q.language, COUNT(*) AS learners
     FROM review_items r
     JOIN questions q ON q.id = r.question_id
     GROUP BY q.id
     ORDER BY learners DESC, q.id
     LIMIT 5`
  );

  const levelCounts = Object.fromEntries(levels.map((row) => [row.level, Number(row.learners)]));
  const label = (date) => new Date(date).toLocaleDateString('en', { month: 'short', day: 'numeric' });

  res.json({
    thisWeek: {
      activeLearners: Number(week.active_learners),
      xp: Number(week.xp),
      lessonsCompleted: Number(week.lessons),
      testsTaken: Number(week.tests),
    },
    dailyActivity: daily.map((row) => ({ label: label(row.day), learners: Number(row.learners), xp: Number(row.xp) })),
    weeklyScores: weekly.map((row) => ({ label: label(row.week), score: Number(row.score), attempts: Number(row.attempts) })),
    languages: languages.map((row) => ({
      language: row.language,
      attempts: Number(row.attempts),
      learners: Number(row.learners),
      averageScore: Number(row.average_score),
      passRate: Number(row.pass_rate),
    })),
    // always all six levels, in order, so the chart has a fixed shape
    levels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((level) => ({ level, learners: levelCounts[level] || 0 })),
    skills: skills.map((row) => ({ skill: row.skill, score: Number(row.score) })),
    mostMissed: missed.map((row) => ({
      id: row.id,
      prompt: row.prompt,
      section: row.section,
      language: row.language,
      learners: Number(row.learners),
    })),
  });
});

export default router;
