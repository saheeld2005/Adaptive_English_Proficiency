// Adds sample learners with a few weeks of history, so dashboards, charts, leaderboards and
// admin statistics have something to show in a demo.
//
//   npm run seed-demo              add (or re-create) the demo learners
//   npm run seed-demo -- --remove  delete them again
//
// Everything it creates belongs to users whose email ends in @demo.linguapro.com, so it never
// touches real accounts. Run `npm run setup-db` first.
import bcrypt from 'bcryptjs';
import { pool, query } from './db.js';
import { lessonXp, testXp } from './learning.js';

const DEMO_DOMAIN = '@demo.linguapro.com';
const PASSWORD = 'demo1234';

// name, main language, starting score, improvement per test, tests taken, lessons done,
// current streak (days), other active days in the last 4 weeks, daily goal
const LEARNERS = [
  { name: 'Aarav Mehta', language: 'English', start: 52, gain: 7, tests: 6, lessons: 4, streak: 7, active: 12, goal: 20, also: 'Spanish' },
  { name: 'Priya Nair', language: 'Spanish', start: 64, gain: 5, tests: 4, lessons: 4, streak: 5, active: 10, goal: 30 },
  { name: 'Rohan Kulkarni', language: 'German', start: 45, gain: 6, tests: 4, lessons: 3, streak: 3, active: 8, goal: 20 },
  { name: 'Sneha Iyer', language: 'French', start: 58, gain: 8, tests: 3, lessons: 2, streak: 4, active: 9, goal: 20 },
  { name: 'Karan Shah', language: 'English', start: 70, gain: 4, tests: 4, lessons: 4, streak: 0, active: 7, goal: 10 },
  { name: 'Ananya Rao', language: 'Japanese', start: 40, gain: 9, tests: 3, lessons: 2, streak: 2, active: 6, goal: 20 },
  { name: 'Meera Joshi', language: 'English', start: 35, gain: 5, tests: 3, lessons: 2, streak: 1, active: 5, goal: 10 },
  { name: 'Arjun Desai', language: 'German', start: 61, gain: 3, tests: 2, lessons: 4, streak: 6, active: 9, goal: 50 },
  { name: 'Isha Patil', language: 'Spanish', start: 48, gain: 7, tests: 3, lessons: 3, streak: 0, active: 4, goal: 20 },
  { name: 'Vikram Singh', language: 'English', start: 78, gain: 3, tests: 3, lessons: 1, streak: 2, active: 3, goal: 10 },
  { name: 'Neha Gupta', language: 'French', start: 30, gain: 6, tests: 2, lessons: 1, streak: 0, active: 2, goal: 10 },
  { name: 'Sara Fernandes', language: 'Japanese', start: 55, gain: 5, tests: 2, lessons: 2, streak: 3, active: 5, goal: 30 },
];

// Small seeded random generator, so every run produces the same demo data.
let seed = 20261202;
function random() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}
const between = (min, max) => Math.floor(min + random() * (max - min + 1));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Same CEFR bands as routes/tests.js
function cefrLevel(score) {
  if (score >= 90) return 'C2';
  if (score >= 75) return 'C1';
  if (score >= 60) return 'B2';
  if (score >= 45) return 'B1';
  if (score >= 30) return 'A2';
  return 'A1';
}

// XP earned `days` ago. Exactly N days back from now keeps the date right for streaks.
async function addXp(userId, amount, source, days) {
  await query(
    `INSERT INTO xp_events (user_id, amount, source, created_at)
     VALUES ($1, $2, $3, NOW() - ($4::int * INTERVAL '1 day'))`,
    [userId, amount, source, days]
  );
}

async function createLearner(learner, passwordHash) {
  const email = learner.name.toLowerCase().replace(' ', '.') + DEMO_DOMAIN;
  const [user] = await query(
    `INSERT INTO users (name, email, password, role, daily_goal, created_at)
     VALUES ($1, $2, $3, 'user', $4, NOW() - INTERVAL '30 days') RETURNING id`,
    [learner.name, email, passwordHash, learner.goal]
  );

  // Learners joined on different days, so the activity chart does not start with a spike.
  // The showcase learner (first in the list) always starts 27 days ago.
  const offset = learner === LEARNERS[0] ? 0 : between(0, 10);
  const firstDay = 27 - offset;

  // ---- lessons, completed in path order (the first N of the language)
  const languages = learner.also ? [learner.language, learner.also] : [learner.language];
  for (const [i, language] of languages.entries()) {
    const lessons = await query(
      `SELECT l.id, l.xp_reward FROM lessons l JOIN units u ON u.id = l.unit_id
       WHERE u.language = $1 ORDER BY u.position, l.position LIMIT $2`,
      [language, i === 0 ? learner.lessons : 2]
    );
    for (const [n, lesson] of lessons.entries()) {
      const accuracy = [60, 80, 80, 100, 100][between(0, 4)];
      // spread evenly from the first day up to the last few days
      const days = clamp(Math.round(firstDay - 1 - (n * (firstDay - 3)) / Math.max(lessons.length - 1, 1)) - i * 3, 1, 27);
      await query(
        `INSERT INTO lesson_progress (user_id, lesson_id, best_accuracy, completed_at)
         VALUES ($1, $2, $3, NOW() - ($4::int * INTERVAL '1 day'))`,
        [user.id, lesson.id, accuracy, days]
      );
      await addXp(user.id, lessonXp(lesson.xp_reward, accuracy), 'lesson', days);
    }
  }

  // ---- proficiency tests, spread over the last 4 weeks and slowly improving
  const tests = await query('SELECT id FROM tests WHERE language = $1 ORDER BY id', [learner.language]);
  const wrongQuestionIds = [];
  for (let n = 0; n < learner.tests; n++) {
    const test = tests[n % tests.length];
    const questions = await query(
      "SELECT id, section FROM questions WHERE test_id = $1 AND section <> 'Writing' ORDER BY id",
      [test.id]
    );
    const score = clamp(learner.start + n * learner.gain + between(-5, 5), 15, 97);

    // per-section scores scattered around the overall score
    const sectionScores = {};
    for (const section of [...new Set(questions.map((q) => q.section))]) {
      sectionScores[section] = clamp(score + between(-15, 12), 0, 100);
    }
    // a few questions this learner got wrong
    for (const q of questions) if (random() * 100 > score) wrongQuestionIds.push(q.id);

    const days = learner.tests === 1 ? 2 : Math.round(firstDay - (n * (firstDay - 1)) / (learner.tests - 1));
    await query(
      `INSERT INTO attempts (user_id, test_id, score, cefr_level, status, section_scores, completed_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW() - ($7::int * INTERVAL '1 day') - ($8::int * INTERVAL '1 hour'))`,
      [user.id, test.id, score, cefrLevel(score), score >= 50 ? 'passed' : 'failed', JSON.stringify(sectionScores), days, between(1, 8)]
    );
    await addXp(user.id, testXp(score), 'test', days);
  }

  // ---- a streak ending today, plus some scattered practice days
  for (let day = 0; day < learner.streak; day++) await addXp(user.id, between(6, 16), 'review', day);
  for (let i = 0; i < learner.active; i++) await addXp(user.id, between(4, 14), 'review', between(learner.streak + 1, firstDay));

  // ---- review queue: some mistakes due now, some later
  for (const questionId of [...new Set(wrongQuestionIds)].slice(0, 6)) {
    await query(
      `INSERT INTO review_items (user_id, question_id, box, due_on)
       VALUES ($1, $2, $3, CURRENT_DATE + $4::int) ON CONFLICT DO NOTHING`,
      [user.id, questionId, between(1, 3), between(-2, 4)]
    );
  }

  return email;
}

async function main() {
  const removed = await query(`DELETE FROM users WHERE email LIKE $1 RETURNING id`, ['%' + DEMO_DOMAIN]);
  if (process.argv.includes('--remove')) {
    console.log(`Removed ${removed.length} demo learners and all their data.`);
    return;
  }

  const [counts] = await query('SELECT (SELECT COUNT(*) FROM tests) AS tests, (SELECT COUNT(*) FROM lessons) AS lessons');
  if (Number(counts.tests) === 0 || Number(counts.lessons) === 0) {
    throw new Error('No tests or lessons found. Run `npm run setup-db` first.');
  }

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const emails = [];
  for (const learner of LEARNERS) emails.push(await createLearner(learner, passwordHash));

  console.log(`Added ${LEARNERS.length} demo learners with about four weeks of history.`);
  console.log(`\nShowcase account (rich history, 7-day streak):`);
  console.log(`  ${emails[0]} / ${PASSWORD}`);
  console.log(`Every demo learner uses the password ${PASSWORD}.`);
  console.log(`Remove them again with: npm run seed-demo -- --remove`);
}

main()
  .catch((err) => {
    console.error('Demo seeding failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
