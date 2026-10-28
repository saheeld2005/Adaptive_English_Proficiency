// Admin question bank: list, create, edit and delete questions.
// A question belongs either to a proficiency test or to a lesson.
import express from 'express';
import { query } from '../db.js';
import { requireLogin, requireAdmin } from '../auth.js';
import { EXERCISE_TYPES } from '../learning.js';

const router = express.Router();

// Every route below is admin-only.
router.use(requireLogin, requireAdmin);

router.get('/', async (req, res) => {
  const { language, difficulty, section, type, lessonId } = req.query;

  // Build the WHERE clause from whichever filters were sent.
  const conditions = [];
  const values = [];

  const filters = { language, difficulty, section, type, lesson_id: lessonId };
  for (const [column, value] of Object.entries(filters)) {
    if (value) {
      values.push(value);
      conditions.push(`${column} = $${values.length}`);
    }
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const questions = await query(`SELECT * FROM questions ${where} ORDER BY id DESC`, values);
  res.json(questions);
});

// Every lesson, for the "Belongs to lesson" dropdown in the admin form.
router.get('/lessons', async (req, res) => {
  const lessons = await query(
    `SELECT l.id, l.title, u.language, u.title AS unit_title
     FROM lessons l JOIN units u ON u.id = l.unit_id
     ORDER BY u.language, u.position, l.position`
  );
  res.json(lessons);
});

// Checks the body of a create or edit request. Returns an error message, or null if it's fine.
function validate(body) {
  const { prompt, language, difficulty, section, type = 'mcq', options = [], answer } = body;

  if (!prompt || !language || !difficulty || !section) {
    return 'Prompt, language, difficulty and section are required';
  }
  if (!EXERCISE_TYPES.includes(type)) {
    return `Type must be one of: ${EXERCISE_TYPES.join(', ')}`;
  }
  // Writing questions in a test are marked by hand later, so they have no answer.
  if (type === 'mcq' && section !== 'Writing') {
    if (options.length < 2) return 'A multiple-choice question needs at least 2 options';
    if (!options.includes(answer)) return 'The correct answer must be one of the options';
  }
  if (type !== 'mcq' && !answer) {
    return 'This exercise type needs an answer';
  }
  return null;
}

// Turns the request body into the values for the INSERT / UPDATE below.
function toRow(body) {
  const { testId, lessonId, prompt, language, difficulty, section, type, options, answer, audioUrl, speakText } = body;
  return [
    testId || null,
    lessonId || null,
    prompt,
    language,
    difficulty,
    section,
    type || 'mcq',
    type && type !== 'mcq' ? [] : options || [],
    answer || '',
    audioUrl || null,
    speakText || null,
  ];
}

router.post('/', async (req, res) => {
  const error = validate(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  const [question] = await query(
    `INSERT INTO questions (test_id, lesson_id, prompt, language, difficulty, section, type, options, answer, audio_url, speak_text)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
    toRow(req.body)
  );

  res.status(201).json(question);
});

router.put('/:id', async (req, res) => {
  const error = validate(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  const [question] = await query(
    `UPDATE questions
     SET test_id = $1, lesson_id = $2, prompt = $3, language = $4, difficulty = $5,
         section = $6, type = $7, options = $8, answer = $9, audio_url = $10, speak_text = $11
     WHERE id = $12 RETURNING *`,
    [...toRow(req.body), req.params.id]
  );

  if (!question) {
    return res.status(404).json({ error: 'Question not found' });
  }
  res.json(question);
});

router.delete('/:id', async (req, res) => {
  await query('DELETE FROM questions WHERE id = $1', [req.params.id]);
  res.json({ message: 'Question deleted' });
});

export default router;
