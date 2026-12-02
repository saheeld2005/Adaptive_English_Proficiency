// API tests: start the real server against a throwaway test database and call it over HTTP,
// exactly like the browser does.
//
// Needs TEST_DATABASE_URL pointing at an EMPTY database whose name ends in _test, e.g.
//   postgresql://postgres:yourpassword@localhost:5432/linguapro_test
// The database is wiped at the start of every run, so never point it at real data.
// Without TEST_DATABASE_URL these tests are skipped and only the unit tests run.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const TEST_DB = process.env.TEST_DATABASE_URL;
const PORT = 5099;
const API = `http://localhost:${PORT}/api`;
const BACKEND_DIR = fileURLToPath(new URL('..', import.meta.url));

// Refuse to run against anything that is not clearly a test database.
const dbName = TEST_DB ? new URL(TEST_DB).pathname.slice(1) : '';
let skip = false;
if (!TEST_DB) skip = 'set TEST_DATABASE_URL to run the API tests (see docs/testing.md)';
else if (!dbName.endsWith('_test')) skip = 'TEST_DATABASE_URL must point to a database whose name ends in _test';

let db;
let server;

async function call(method, path, token, body) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

const answerOf = async (id) => (await db.query('SELECT answer FROM questions WHERE id = $1', [id])).rows[0].answer;

// Same CEFR bands as routes/tests.js
function expectedLevel(score) {
  if (score >= 90) return 'C2';
  if (score >= 75) return 'C1';
  if (score >= 60) return 'B2';
  if (score >= 45) return 'B1';
  if (score >= 30) return 'A2';
  return 'A1';
}

describe('LinguaPro API', { skip }, () => {
  // Values shared between the tests below, which run in order.
  let learner;
  let admin;
  let englishLessons;
  let lesson1;

  before(async () => {
    db = new pg.Client({ connectionString: TEST_DB });
    await db.connect();

    // Start from an empty database, then build it exactly the way setup-db does.
    await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    execFileSync(process.execPath, ['setup-db.js'], {
      cwd: BACKEND_DIR,
      env: { ...process.env, DATABASE_URL: TEST_DB },
      stdio: 'pipe',
    });

    server = spawn(process.execPath, ['server.js'], {
      cwd: BACKEND_DIR,
      env: { ...process.env, DATABASE_URL: TEST_DB, PORT: String(PORT), JWT_SECRET: 'test-secret', CLIENT_URL: '' },
      stdio: ['ignore', 'pipe', 'inherit'], // show server errors in the test output
    });
    await new Promise((resolve, reject) => {
      server.stdout.on('data', (chunk) => { if (String(chunk).includes('API server running')) resolve(); });
      server.on('exit', (code) => reject(new Error(`server exited with code ${code}`)));
    });
  });

  after(async () => {
    server?.kill();
    await db?.end();
  });

  describe('authentication', () => {
    test('sign up returns a token and never the password', async () => {
      const res = await call('POST', '/auth/register', null, { name: 'Test Learner', email: 'learner@test.com', password: 'secret123' });
      assert.equal(res.status, 201);
      assert.ok(res.data.token);
      assert.equal(res.data.user.password, undefined);
      learner = res.data.token;
    });

    test('passwords are stored as bcrypt hashes', async () => {
      const { rows } = await db.query("SELECT password FROM users WHERE email = 'learner@test.com'");
      assert.match(rows[0].password, /^\$2[aby]\$10\$/);
    });

    test('duplicate email and short password are rejected', async () => {
      assert.equal((await call('POST', '/auth/register', null, { name: 'X', email: 'learner@test.com', password: 'secret123' })).status, 400);
      assert.equal((await call('POST', '/auth/register', null, { name: 'X', email: 'new@test.com', password: '123' })).status, 400);
    });

    test('wrong password and unknown email give the same message', async () => {
      const wrongPassword = await call('POST', '/auth/login', null, { email: 'learner@test.com', password: 'nope' });
      const unknownEmail = await call('POST', '/auth/login', null, { email: 'ghost@test.com', password: 'nope' });
      assert.equal(wrongPassword.status, 401);
      assert.equal(unknownEmail.status, 401);
      assert.equal(wrongPassword.data.error, unknownEmail.data.error);
    });

    test('login works and /auth/me returns the user', async () => {
      const login = await call('POST', '/auth/login', null, { email: 'learner@test.com', password: 'secret123' });
      assert.equal(login.status, 200);
      const me = await call('GET', '/auth/me', login.data.token);
      assert.equal(me.data.email, 'learner@test.com');
      assert.equal(me.data.role, 'user');
    });

    test('protected routes need a valid token', async () => {
      assert.equal((await call('GET', '/auth/me')).status, 401);
      assert.equal((await call('GET', '/auth/me', learner + 'tampered')).status, 401);
      assert.equal((await call('GET', '/dashboard')).status, 401);
    });
  });

  describe('learning path', () => {
    test('lists all five languages', async () => {
      const res = await call('GET', '/learn/path', learner);
      assert.deepEqual(res.data.languages, ['English', 'French', 'German', 'Japanese', 'Spanish']);
    });

    test('only the first lesson is open at the start', async () => {
      const res = await call('GET', '/learn/path?language=English', learner);
      englishLessons = res.data.units.flatMap((u) => u.lessons);
      assert.equal(res.data.units.length, 2);
      assert.deepEqual(englishLessons.map((l) => l.status), ['unlocked', 'locked', 'locked', 'locked']);
    });

    test('a locked lesson cannot be opened or completed', async () => {
      assert.equal((await call('GET', `/learn/lessons/${englishLessons[1].id}`, learner)).status, 403);
      assert.equal((await call('POST', `/learn/lessons/${englishLessons[1].id}/complete`, learner, { answers: {} })).status, 403);
    });

    test('an open lesson sends its exercises without answers', async () => {
      const res = await call('GET', `/learn/lessons/${englishLessons[0].id}`, learner);
      lesson1 = res.data;
      assert.equal(lesson1.exercises.length, 5);
      assert.ok(lesson1.exercises.every((e) => e.answer === undefined));
      assert.deepEqual(lesson1.exercises.map((e) => e.type).sort(), ['fill_blank', 'listen_type', 'mcq', 'speak', 'word_order']);
    });

    test('word-order tiles are the words of the answer', async () => {
      const tiles = lesson1.exercises.find((e) => e.type === 'word_order');
      const answer = await answerOf(tiles.id);
      assert.deepEqual([...tiles.options].sort(), answer.split(' ').sort());
    });
  });

  describe('instant answer check', () => {
    test('accepts a correct answer regardless of case and spaces', async () => {
      const fill = lesson1.exercises.find((e) => e.type === 'fill_blank');
      const res = await call('POST', `/learn/exercises/${fill.id}/check`, learner, { answer: '  AM ' });
      assert.deepEqual(res.data, { correct: true, correctAnswer: 'am' });
    });

    test('a wrong answer gets the correct one back', async () => {
      const fill = lesson1.exercises.find((e) => e.type === 'fill_blank');
      const res = await call('POST', `/learn/exercises/${fill.id}/check`, learner, { answer: 'is' });
      assert.equal(res.data.correct, false);
      assert.equal(res.data.correctAnswer, 'am');
    });

    test('speaking accepts a near match', async () => {
      const speak = lesson1.exercises.find((e) => e.type === 'speak');
      const res = await call('POST', `/learn/exercises/${speak.id}/check`, learner, { answer: 'how are you to day' });
      assert.equal(res.data.correct, true);
    });

    test('cannot be used to read proficiency-test answers', async () => {
      const { rows } = await db.query('SELECT id FROM questions WHERE test_id IS NOT NULL LIMIT 1');
      assert.equal((await call('POST', `/learn/exercises/${rows[0].id}/check`, learner, { answer: 'x' })).status, 404);
    });
  });

  describe('completing a lesson', () => {
    let answers;

    test('one mistake: 80%, 10 XP, first achievement, next lesson opens', async () => {
      answers = {};
      for (const e of lesson1.exercises) answers[e.id] = await answerOf(e.id);
      const fill = lesson1.exercises.find((e) => e.type === 'fill_blank');

      const res = await call('POST', `/learn/lessons/${lesson1.id}/complete`, learner, { answers: { ...answers, [fill.id]: 'is' } });
      assert.equal(res.data.accuracy, 80);
      assert.equal(res.data.mistakes, 1);
      assert.equal(res.data.xpEarned, 10);
      assert.equal(res.data.streak, 1);
      assert.ok(res.data.newAchievements.some((a) => a.id === 'first-lesson'));

      const path = await call('GET', '/learn/path?language=English', learner);
      const statuses = path.data.units.flatMap((u) => u.lessons).map((l) => l.status);
      assert.deepEqual(statuses, ['completed', 'unlocked', 'locked', 'locked']);
    });

    test('a perfect run earns the bonus and keeps the best score', async () => {
      const res = await call('POST', `/learn/lessons/${lesson1.id}/complete`, learner, { answers });
      assert.equal(res.data.accuracy, 100);
      assert.equal(res.data.xpEarned, 15);
      assert.ok(res.data.newAchievements.some((a) => a.id === 'perfect'));

      // a worse attempt afterwards (the same one mistake again) must not lower the best score
      const fill = lesson1.exercises.find((e) => e.type === 'fill_blank');
      await call('POST', `/learn/lessons/${lesson1.id}/complete`, learner, { answers: { ...answers, [fill.id]: 'is' } });
      const { rows } = await db.query('SELECT best_accuracy FROM lesson_progress WHERE lesson_id = $1', [lesson1.id]);
      assert.equal(rows[0].best_accuracy, 100);
    });

    test('skipped speaking is left out, not marked wrong', async () => {
      const speak = lesson1.exercises.find((e) => e.type === 'speak');
      const { [speak.id]: _, ...withoutSpeak } = answers;
      const res = await call('POST', `/learn/lessons/${lesson1.id}/complete`, learner, { answers: withoutSpeak, skipped: [speak.id] });
      assert.equal(res.data.total, 4);
      assert.equal(res.data.accuracy, 100);
    });

    test('typed exercises cannot be skipped', async () => {
      const fill = lesson1.exercises.find((e) => e.type === 'fill_blank');
      const { [fill.id]: _, ...withoutFill } = answers;
      const res = await call('POST', `/learn/lessons/${lesson1.id}/complete`, learner, { answers: withoutFill, skipped: [fill.id] });
      assert.equal(res.data.total, 5);
      assert.equal(res.data.mistakes, 1);
    });
  });

  describe('spaced-repetition review', () => {
    let item;

    test('lesson mistakes are due for review', async () => {
      const res = await call('GET', '/learn/review', learner);
      assert.equal(res.data.exercises.length, 1);
      item = res.data.exercises[0];
      assert.equal(item.type, 'fill_blank');
      assert.equal(item.answer, undefined);
    });

    test('a correct review moves the item to box 2, due tomorrow', async () => {
      const res = await call('POST', '/learn/review/complete', learner, { answers: { [item.id]: 'am' } });
      assert.equal(res.data.correct, 1);
      assert.equal(res.data.xpEarned, 2);
      const { rows } = await db.query('SELECT box, due_on - CURRENT_DATE AS days FROM review_items WHERE question_id = $1', [item.id]);
      assert.deepEqual(rows[0], { box: 2, days: 1 });
      assert.equal((await call('GET', '/learn/review', learner)).data.exercises.length, 0);
    });

    test('a wrong review sends it back to box 1, due today', async () => {
      await db.query('UPDATE review_items SET due_on = CURRENT_DATE WHERE question_id = $1', [item.id]);
      await call('POST', '/learn/review/complete', learner, { answers: { [item.id]: 'wrong' } });
      const { rows } = await db.query('SELECT box, due_on - CURRENT_DATE AS days FROM review_items WHERE question_id = $1', [item.id]);
      assert.deepEqual(rows[0], { box: 1, days: 0 });
    });

    test('a correct answer in box 5 masters the item', async () => {
      await db.query('UPDATE review_items SET box = 5, due_on = CURRENT_DATE WHERE question_id = $1', [item.id]);
      const res = await call('POST', '/learn/review/complete', learner, { answers: { [item.id]: 'am' } });
      assert.equal(res.data.mastered, 1);
      assert.equal((await call('GET', '/learn/review', learner)).data.exercises.length, 0);
      assert.equal((await call('GET', '/progress', learner)).data.mastered, 1);
    });

    test("cannot grade questions that are not in the user's queue", async () => {
      const tilesId = lesson1.exercises.find((e) => e.type === 'word_order').id;
      const res = await call('POST', '/learn/review/complete', learner, { answers: { [tilesId]: 'x' } });
      assert.equal(res.data.total, 0);
    });
  });

  describe('proficiency tests', () => {
    let questions;

    test('questions are sent without answers', async () => {
      const res = await call('GET', '/tests/1/questions', learner);
      questions = res.data;
      assert.ok(questions.length >= 4);
      assert.ok(questions.every((q) => q.answer === undefined));
    });

    test('the listening question is read aloud, not a placeholder clip', async () => {
      const listening = questions.find((q) => q.section === 'Listening');
      assert.equal(listening.audio_url, null);
      assert.match(listening.speak_text, /nine fifty/);
    });

    test('setup-db repairs an older database that still has the placeholder clip', async () => {
      const placeholder = 'https://upload.wikimedia.org/wikipedia/commons/c/c8/Example.ogg';
      await db.query("UPDATE questions SET audio_url = $1, speak_text = NULL WHERE test_id = 1 AND prompt LIKE 'Listen to the announcement%'", [placeholder]);
      execFileSync(process.execPath, ['setup-db.js'], { cwd: BACKEND_DIR, env: { ...process.env, DATABASE_URL: TEST_DB }, stdio: 'pipe' });
      const { rows } = await db.query("SELECT audio_url, speak_text FROM questions WHERE test_id = 1 AND prompt LIKE 'Listen to the announcement%'");
      assert.equal(rows[0].audio_url, null);
      assert.match(rows[0].speak_text, /nine fifty/);
    });

    test('setup-db adds missing test questions without duplicating any', async () => {
      const countFor = async (testId) => Number((await db.query('SELECT COUNT(*) FROM questions WHERE test_id = $1', [testId])).rows[0].count);
      const before = await countFor(3);
      await db.query("DELETE FROM questions WHERE test_id = 3 AND section = 'Vocabulary'");
      assert.ok(await countFor(3) < before);
      execFileSync(process.execPath, ['setup-db.js'], { cwd: BACKEND_DIR, env: { ...process.env, DATABASE_URL: TEST_DB }, stdio: 'pipe' });
      execFileSync(process.execPath, ['setup-db.js'], { cwd: BACKEND_DIR, env: { ...process.env, DATABASE_URL: TEST_DB }, stdio: 'pipe' });
      assert.equal(await countFor(3), before);
    });

    test('there is a test for every language', async () => {
      const res = await call('GET', '/tests');
      assert.deepEqual([...new Set(res.data.map((t) => t.language))].sort(), ['English', 'French', 'German', 'Japanese', 'Spanish']);
      assert.ok(res.data.every((t) => t.description));
    });

    test('all correct plus writing: passed, level matches the score', async () => {
      const answers = {};
      for (const q of questions.filter((q) => q.section !== 'Writing')) answers[q.id] = await answerOf(q.id);
      const writing = 'I would like to visit Japan because the culture is very different from mine. '
        + 'I am interested in the food, the trains and the old temples. I want to practise the language with local people.';
      const res = await call('POST', '/tests/1/submit', learner, { answers, writing });

      assert.equal(res.status, 201);
      assert.equal(res.data.status, 'passed');
      assert.equal(res.data.cefr_level, expectedLevel(res.data.score));
      assert.equal(res.data.section_scores.Reading, 100);
      assert.ok(res.data.writing_feedback.length > 0);
      // 70% of 100 for multiple choice, plus up to 30 for writing
      assert.ok(res.data.score >= 70 && res.data.score <= 100);
    });

    test('all wrong, no writing: 0%, A1, failed, mistakes queued for review', async () => {
      const answers = {};
      for (const q of questions.filter((q) => q.section !== 'Writing')) answers[q.id] = 'wrong';
      const before = (await call('GET', '/progress', learner)).data;
      const res = await call('POST', '/tests/1/submit', learner, { answers, writing: '' });

      assert.deepEqual([res.data.score, res.data.cefr_level, res.data.status], [0, 'A1', 'failed']);
      const after = (await call('GET', '/progress', learner)).data;
      assert.equal(after.totalXp, before.totalXp + 10);          // 10 + 0/10
      const mcqCount = questions.filter((q) => q.section !== 'Writing').length;
      assert.equal(after.dueReviews, before.dueReviews + mcqCount);  // every multiple-choice question

      // the listening question keeps its spoken announcement when it comes back for review
      const review = await call('GET', '/learn/review', learner);
      assert.ok(review.data.exercises.some((e) => /nine fifty/.test(e.speakText || '')));
    });

    test('history lists attempts and hides other users\' results', async () => {
      const mine = await call('GET', '/attempts', learner);
      assert.equal(mine.data.length, 2);

      const other = await call('POST', '/auth/register', null, { name: 'Other', email: 'other@test.com', password: 'secret123' });
      assert.equal((await call('GET', `/attempts/${mine.data[0].id}`, other.data.token)).status, 404);
    });
  });

  describe('progress, goals and leaderboards', () => {
    test('progress has XP, streak and achievements', async () => {
      const res = await call('GET', '/progress', learner);
      assert.equal(res.data.streak, 1);
      assert.ok(res.data.totalXp > 0);
      assert.equal(res.data.achievements.length, 9);
      assert.ok(res.data.achievements.find((a) => a.id === 'test-passed').unlocked);
    });

    test('daily goal accepts 10/20/30/50 only', async () => {
      assert.equal((await call('PUT', '/progress/goal', learner, { dailyGoal: 30 })).data.dailyGoal, 30);
      assert.equal((await call('PUT', '/progress/goal', learner, { dailyGoal: 25 })).status, 400);
    });

    test('weekly league ranks learners by XP', async () => {
      const res = await call('GET', '/leaderboard/weekly');
      assert.equal(res.data[0].name, 'Test Learner');
      assert.equal(typeof res.data[0].xp, 'number');
    });

    test('dashboard and best-score leaderboard still work', async () => {
      const dashboard = await call('GET', '/dashboard', learner);
      assert.equal(dashboard.data.testsCompleted, 2);
      assert.equal((await call('GET', '/leaderboard')).status, 200);
    });
  });

  describe('admin question bank', () => {
    let created;

    test('learners are kept out', async () => {
      assert.equal((await call('GET', '/questions', learner)).status, 403);
      assert.equal((await call('GET', '/admin/stats', learner)).status, 403);
    });

    test('admin sees all lessons', async () => {
      admin = (await call('POST', '/auth/login', null, { email: 'admin@linguapro.com', password: 'admin123' })).data.token;
      const res = await call('GET', '/questions/lessons', admin);
      assert.equal(res.data.length, 16);
    });

    test('admin can add a speaking exercise to a lesson', async () => {
      const res = await call('POST', '/questions', admin, {
        lessonId: lesson1.id, prompt: 'Say this sentence', language: 'English', difficulty: 'A1-A2',
        section: 'Speaking', type: 'speak', answer: 'Nice to meet you',
      });
      assert.equal(res.status, 201);
      created = res.data;
      assert.equal(created.type, 'speak');
      assert.equal(created.lesson_id, lesson1.id);
    });

    test('invalid questions are rejected', async () => {
      const base = { prompt: 'x', language: 'English', difficulty: 'A1-A2', section: 'Grammar' };
      assert.equal((await call('POST', '/questions', admin, { ...base, type: 'essay', answer: 'x' })).status, 400);
      assert.equal((await call('POST', '/questions', admin, { ...base, type: 'mcq', options: ['a', 'b'], answer: 'c' })).status, 400);
      assert.equal((await call('POST', '/questions', admin, { ...base, type: 'fill_blank', answer: '' })).status, 400);
    });

    test('admin can filter, edit and delete', async () => {
      const filtered = await call('GET', `/questions?type=speak&lessonId=${lesson1.id}`, admin);
      assert.equal(filtered.data.length, 2);

      const edited = await call('PUT', `/questions/${created.id}`, admin, { ...created, lessonId: created.lesson_id, answer: 'Pleased to meet you' });
      assert.equal(edited.data.answer, 'Pleased to meet you');

      assert.equal((await call('DELETE', `/questions/${created.id}`, admin)).status, 200);
      const { rows } = await db.query('SELECT 1 FROM questions WHERE id = $1', [created.id]);
      assert.equal(rows.length, 0);
    });

    test('admin statistics are numbers', async () => {
      const res = await call('GET', '/admin/stats', admin);
      assert.equal(res.data.totalUsers, 4);
      assert.equal(res.data.totalAttempts, 2);
      assert.equal(res.data.passed, 1);
    });

    test('admin analytics sum up activity and results', async () => {
      assert.equal((await call('GET', '/admin/analytics', learner)).status, 403);

      const res = await call('GET', '/admin/analytics', admin);
      assert.equal(res.status, 200);
      const a = res.data;
      assert.equal(a.thisWeek.testsTaken, 2);
      assert.ok(a.thisWeek.activeLearners >= 1);
      assert.equal(a.dailyActivity.length, 28);           // one entry per day, even empty ones
      assert.ok(a.dailyActivity.at(-1).learners >= 1);   // today
      assert.deepEqual(a.languages.map((l) => [l.language, l.attempts, l.passRate]), [['English', 2, 50]]);
      assert.deepEqual(a.levels.map((l) => l.level), ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
      const tested = (await db.query('SELECT COUNT(DISTINCT user_id) FROM attempts')).rows[0].count;
      assert.equal(a.levels.reduce((sum, l) => sum + l.learners, 0), Number(tested));
      assert.ok(a.skills.every((s) => typeof s.score === 'number'));
      assert.ok(a.mostMissed.length >= 1);                // the all-wrong attempt queued mistakes
      assert.equal(a.mostMissed[0].answer, undefined);    // never leaks answers
    });
  });

  describe('demo data (npm run seed-demo)', () => {
    const runDemo = (...args) => execFileSync(process.execPath, ['seed-demo.js', ...args], {
      cwd: BACKEND_DIR, env: { ...process.env, DATABASE_URL: TEST_DB }, stdio: 'pipe',
    });
    const demoCount = async () => Number((await db.query("SELECT COUNT(*) FROM users WHERE email LIKE '%@demo.linguapro.com'")).rows[0].count);
    const realCount = async () => Number((await db.query("SELECT COUNT(*) FROM users WHERE email NOT LIKE '%@demo.linguapro.com'")).rows[0].count);
    let realUsers;

    test('adds 12 learners with history, without touching real accounts', async () => {
      realUsers = await realCount();
      runDemo();
      assert.equal(await demoCount(), 12);
      assert.equal(await realCount(), realUsers);
      const { rows } = await db.query("SELECT COUNT(*) FROM attempts a JOIN users u ON u.id = a.user_id WHERE u.email LIKE '%@demo.linguapro.com'");
      assert.ok(Number(rows[0].count) >= 30);
    });

    test('the showcase learner has a 7-day streak and 6 tests', async () => {
      const login = await call('POST', '/auth/login', null, { email: 'aarav.mehta@demo.linguapro.com', password: 'demo1234' });
      const progress = await call('GET', '/progress', login.data.token);
      assert.equal(progress.data.streak, 7);
      assert.ok(progress.data.achievements.find((a) => a.id === 'streak-7').unlocked);
      const dashboard = await call('GET', '/dashboard', login.data.token);
      assert.equal(dashboard.data.testsCompleted, 6);
      assert.ok(dashboard.data.skillScores.length >= 3);
    });

    test('running it again replaces the demo data instead of doubling it', async () => {
      runDemo();
      assert.equal(await demoCount(), 12);
      const weekly = await call('GET', '/leaderboard/weekly');
      assert.equal(weekly.data.length, 10);
    });

    test('analytics are filled in by the demo data', async () => {
      const { data } = await call('GET', '/admin/analytics', admin);
      assert.equal(data.languages.length, 5);
      assert.ok(data.dailyActivity.at(-1).learners >= 9);  // 9 demo learners have a streak ending today
      assert.ok(data.dailyActivity.filter((d) => d.learners > 0).length >= 20);
      assert.ok(data.weeklyScores.length >= 4);
      assert.ok(data.skills.some((s) => s.skill === 'Listening'));
      assert.equal(data.mostMissed.length, 5);
    });

    test('--remove deletes the demo learners and nothing else', async () => {
      runDemo('--remove');
      assert.equal(await demoCount(), 0);
      assert.equal(await realCount(), realUsers);
    });
  });

  // Last, because it locks this IP out of logging in for 15 minutes.
  describe('rate limiting', () => {
    test('the 21st login attempt in 15 minutes is refused', async () => {
      let status = 0;
      for (let i = 0; i < 25 && status !== 429; i++) {
        status = (await call('POST', '/auth/login', null, { email: 'ghost@test.com', password: 'nope' })).status;
      }
      assert.equal(status, 429);
    });

    test('logged-in requests are not affected', async () => {
      assert.equal((await call('GET', '/auth/me', learner)).status, 200);
    });
  });
});
