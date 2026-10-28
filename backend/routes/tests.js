// Browsing tests, taking a test, and storing the scored attempt.
import express from 'express';
import { query } from '../db.js';
import { requireLogin } from '../auth.js';
import { testXp } from '../learning.js';
import { awardXp, recordMistake } from '../progress.js';

const router = express.Router();

router.get('/tests', async (req, res) => {
  const tests = await query('SELECT * FROM tests ORDER BY id');
  res.json(tests);
});

router.get('/tests/:id', async (req, res) => {
  const [test] = await query('SELECT * FROM tests WHERE id = $1', [req.params.id]);
  if (!test) {
    return res.status(404).json({ error: 'Test not found' });
  }
  res.json(test);
});

// Questions for one test. The correct answer is stripped out so a student
// cannot read it from the browser's network tab while taking the test.
router.get('/tests/:id/questions', requireLogin, async (req, res) => {
  const questions = await query(
    'SELECT id, prompt, section, difficulty, options, audio_url, speak_text FROM questions WHERE test_id = $1 ORDER BY id',
    [req.params.id]
  );
  res.json(questions);
});

// Submit a finished test. Body: { answers: { questionId: "chosen option" }, writing: "..." }
router.post('/tests/:id/submit', requireLogin, async (req, res) => {
  const { answers = {}, writing = '' } = req.body;

  const [test] = await query('SELECT * FROM tests WHERE id = $1', [req.params.id]);
  if (!test) {
    return res.status(404).json({ error: 'Test not found' });
  }

  const questions = await query(
    "SELECT * FROM questions WHERE test_id = $1 AND section <> 'Writing'",
    [req.params.id]
  );

  // Count how many multiple-choice answers are correct, per section.
  const sectionScores = {};
  let correctCount = 0;
  const wrongQuestionIds = [];

  for (const question of questions) {
    if (!sectionScores[question.section]) {
      sectionScores[question.section] = { correct: 0, total: 0 };
    }
    sectionScores[question.section].total += 1;

    if (answers[question.id] === question.answer) {
      correctCount += 1;
      sectionScores[question.section].correct += 1;
    } else {
      wrongQuestionIds.push(question.id);
    }
  }

  // Turn the raw counts into percentages so the dashboard can chart them.
  for (const section of Object.keys(sectionScores)) {
    const { correct, total } = sectionScores[section];
    sectionScores[section] = Math.round((correct / total) * 100);
  }

  const mcqScore = questions.length ? (correctCount / questions.length) * 100 : 0;
  const writingScore = scoreWriting(writing);

  if (writing.trim()) {
    sectionScores.Writing = writingScore;
  }

  // Multiple choice is worth 70%, the writing task 30%.
  const score = writing.trim()
    ? Math.round(mcqScore * 0.7 + writingScore * 0.3)
    : Math.round(mcqScore);

  const [attempt] = await query(
    `INSERT INTO attempts
       (user_id, test_id, score, cefr_level, status, section_scores, writing_answer, writing_feedback)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      req.user.id,
      test.id,
      score,
      estimateCefrLevel(score),
      score >= 50 ? 'passed' : 'failed',
      JSON.stringify(sectionScores),
      writing,
      writingFeedback(writing),
    ]
  );

  // Taking a test also counts towards XP and the streak, and every question the learner
  // got wrong goes into their review queue to practise later.
  await awardXp(req.user.id, testXp(score), 'test');
  for (const questionId of wrongQuestionIds) {
    await recordMistake(req.user.id, questionId);
  }

  res.status(201).json(attempt);
});

// All attempts for the logged-in user, newest first.
router.get('/attempts', requireLogin, async (req, res) => {
  const attempts = await query(
    `SELECT a.*, t.title, t.language
     FROM attempts a
     JOIN tests t ON t.id = a.test_id
     WHERE a.user_id = $1
     ORDER BY a.completed_at DESC`,
    [req.user.id]
  );
  res.json(attempts);
});

router.get('/attempts/:id', requireLogin, async (req, res) => {
  const [attempt] = await query(
    `SELECT a.*, t.title, t.language
     FROM attempts a
     JOIN tests t ON t.id = a.test_id
     WHERE a.id = $1 AND a.user_id = $2`,
    [req.params.id, req.user.id]
  );
  if (!attempt) {
    return res.status(404).json({ error: 'Attempt not found' });
  }
  res.json(attempt);
});

// --- scoring helpers -------------------------------------------------------

function estimateCefrLevel(score) {
  if (score >= 90) return 'C2';
  if (score >= 75) return 'C1';
  if (score >= 60) return 'B2';
  if (score >= 45) return 'B1';
  if (score >= 30) return 'A2';
  return 'A1';
}

// A simple rule-based score for the writing task: length, sentence count and
// vocabulary variety. This is not real AI grading, just a reasonable estimate.
function scoreWriting(text) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;

  const sentences = text.split(/[.!?]+/).filter((s) => s.trim()).length;
  const uniqueWords = new Set(words.map((w) => w.toLowerCase())).size;

  const lengthScore = Math.min(words.length / 120, 1) * 50;   // aim for ~120 words
  const structureScore = Math.min(sentences / 6, 1) * 20;     // aim for ~6 sentences
  const varietyScore = (uniqueWords / words.length) * 30;     // reward varied vocabulary

  return Math.round(lengthScore + structureScore + varietyScore);
}

function writingFeedback(text) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'No writing answer was submitted.';

  const notes = [];
  if (words.length < 80) {
    notes.push('Your answer is quite short - try to develop your ideas with more examples.');
  } else {
    notes.push('Good length; you gave your ideas enough room to develop.');
  }

  const sentences = text.split(/[.!?]+/).filter((s) => s.trim()).length;
  if (sentences < 4) {
    notes.push('Break your writing into more sentences to make it easier to follow.');
  }

  const uniqueRatio = new Set(words.map((w) => w.toLowerCase())).size / words.length;
  if (uniqueRatio < 0.5) {
    notes.push('You repeat several words - try using synonyms for more variety.');
  } else {
    notes.push('Nice vocabulary range.');
  }

  return notes.join(' ');
}

export default router;
