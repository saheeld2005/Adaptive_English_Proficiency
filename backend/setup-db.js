// Creates the tables and fills them with the sample users, tests and lessons.
// Run with: npm run setup-db
// Safe to run again: it only adds what is missing, so it also upgrades an older database.
import fs from 'fs';
import bcrypt from 'bcryptjs';
import { pool, query } from './db.js';
import { courses } from './seed-lessons.js';
import { tests, LISTENING_ANNOUNCEMENT } from './seed-tests.js';

// Older databases point the listening question at a placeholder clip that never said
// anything useful. Swap it for the spoken announcement.
const OLD_PLACEHOLDER_AUDIO = 'https://upload.wikimedia.org/wikipedia/commons/c/c8/Example.ogg';

// The question bank groups CEFR levels in pairs: A1 -> 'A1-A2', B2 -> 'B1-B2', ...
function difficultyFor(level) {
  return `${level[0]}1-${level[0]}2`;
}

// The admin and demo student accounts.
async function seedUsers() {
  console.log('Adding sample users...');
  await query(
    'INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, $4)',
    ['Admin User', 'admin@linguapro.com', await bcrypt.hash('admin123', 10), 'admin']
  );
  await query(
    'INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, $4)',
    ['Demo Student', 'student@linguapro.com', await bcrypt.hash('student123', 10), 'user']
  );
}

// Proficiency tests from seed-tests.js. A test is matched by its title and a question by
// its test and prompt, so only missing ones are added and nothing is ever duplicated.
async function syncTests() {
  let testsAdded = 0;
  let questionsAdded = 0;

  for (const test of tests) {
    let [row] = await query('SELECT id FROM tests WHERE title = $1', [test.title]);
    if (row) {
      // keep the details up to date for tests that already exist
      await query(
        'UPDATE tests SET language = $2, level = $3, duration_minutes = $4, description = $5 WHERE id = $1',
        [row.id, test.language, test.level, test.duration_minutes, test.description]
      );
    } else {
      [row] = await query(
        'INSERT INTO tests (title, language, level, duration_minutes, description) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [test.title, test.language, test.level, test.duration_minutes, test.description]
      );
      testsAdded += 1;
    }

    for (const q of test.questions) {
      const [existing] = await query('SELECT id FROM questions WHERE test_id = $1 AND prompt = $2', [row.id, q.prompt]);
      if (existing) continue;
      await query(
        `INSERT INTO questions (test_id, prompt, language, difficulty, section, options, answer, speak_text)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [row.id, q.prompt, test.language, difficultyFor(test.level), q.section, q.options, q.answer, q.speak_text || null]
      );
      questionsAdded += 1;
    }
  }

  if (testsAdded || questionsAdded) {
    console.log(`Added ${testsAdded} tests and ${questionsAdded} test questions.`);
  } else {
    console.log('Tests already up to date.');
  }
}

// Units, lessons and lesson exercises from seed-lessons.js.
async function seedLessons() {
  console.log('Adding lessons...');
  let lessonCount = 0;

  for (const course of courses) {
    for (const [unitIndex, unit] of course.units.entries()) {
      const [unitRow] = await query(
        'INSERT INTO units (language, level, title, position) VALUES ($1, $2, $3, $4) RETURNING id',
        [course.language, unit.level, unit.title, unitIndex + 1]
      );

      for (const [lessonIndex, lesson] of unit.lessons.entries()) {
        const [lessonRow] = await query(
          'INSERT INTO lessons (unit_id, title, position) VALUES ($1, $2, $3) RETURNING id',
          [unitRow.id, lesson.title, lessonIndex + 1]
        );
        lessonCount += 1;

        for (const exercise of lesson.exercises) {
          await query(
            `INSERT INTO questions (lesson_id, prompt, language, difficulty, section, type, options, answer)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [lessonRow.id, exercise.prompt, course.language, difficultyFor(unit.level),
              exercise.section, exercise.type, exercise.options || [], exercise.answer]
          );
        }
      }
    }
  }
  console.log(`  ${lessonCount} lessons added.`);
}

async function setup() {
  // Every statement in schema.sql uses IF NOT EXISTS, so this also upgrades an older database.
  console.log('Creating / updating tables...');
  await pool.query(fs.readFileSync('./schema.sql', 'utf8'));

  const [userCount] = await query('SELECT COUNT(*) AS count FROM users');
  const freshInstall = Number(userCount.count) === 0;
  if (freshInstall) {
    await seedUsers();
  }

  await syncTests();

  const [unitCount] = await query('SELECT COUNT(*) AS count FROM units');
  if (Number(unitCount.count) === 0) {
    await seedLessons();
  } else {
    console.log('Lessons already exist, skipping.');
  }

  const fixed = await query(
    'UPDATE questions SET audio_url = NULL, speak_text = $1 WHERE audio_url = $2 RETURNING id',
    [LISTENING_ANNOUNCEMENT, OLD_PLACEHOLDER_AUDIO]
  );
  if (fixed.length > 0) {
    console.log('Replaced the placeholder listening audio with a spoken announcement.');
  }

  console.log('\nDone!');
  if (freshInstall) {
    console.log('You can log in with:');
    console.log('  Admin   -> admin@linguapro.com / admin123');
    console.log('  Student -> student@linguapro.com / student123');
  }

  await pool.end();
}

setup().catch((err) => {
  console.error('Setup failed:', err.message);
  process.exit(1);
});
