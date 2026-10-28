// Creates the tables and fills them with some sample data.
// Run once with: npm run setup-db
import fs from 'fs';
import bcrypt from 'bcryptjs';
import { pool, query } from './db.js';
import { courses } from './seed-lessons.js';

// What the browser reads aloud for the English listening question. The answer is 09:50.
const LISTENING_ANNOUNCEMENT =
  'Attention please. The next train to London will leave from platform three at nine fifty. Please have your tickets ready.';

// Older databases point the listening question at a placeholder clip that never said
// anything useful. Swap it for the spoken announcement.
const OLD_PLACEHOLDER_AUDIO = 'https://upload.wikimedia.org/wikipedia/commons/c/c8/Example.ogg';

const tests = [
  {
    title: 'English - Everyday Communication',
    language: 'English',
    level: 'B2',
    duration_minutes: 15,
    description: 'Reading, grammar and listening questions based on everyday situations.',
  },
  {
    title: 'Spanish - Conversational Basics',
    language: 'Spanish',
    level: 'B1',
    duration_minutes: 15,
    description: 'Check how comfortable you are with everyday conversational Spanish.',
  },
  {
    title: 'German - Foundation Check',
    language: 'German',
    level: 'A2',
    duration_minutes: 10,
    description: 'A short check of basic German grammar and reading.',
  },
];

// test_id is the position in the list above (1, 2 or 3).
const questions = [
  {
    test_id: 1,
    prompt: 'Choose the sentence that best completes the paragraph about remote work.',
    language: 'English',
    difficulty: 'B1-B2',
    section: 'Reading',
    options: [
      'It has become more common in recent years.',
      'It will never change.',
      'It was invented yesterday.',
      'It is only useful for students.',
    ],
    answer: 'It has become more common in recent years.',
  },
  {
    test_id: 1,
    prompt: 'She ___ working here since 2019.',
    language: 'English',
    difficulty: 'B1-B2',
    section: 'Grammar',
    options: ['has been', 'have been', 'is being', 'was being'],
    answer: 'has been',
  },
  {
    test_id: 1,
    prompt: 'Listen to the announcement. What time does the train leave?',
    language: 'English',
    difficulty: 'B1-B2',
    section: 'Listening',
    options: ['09:15', '09:50', '10:15', '10:50'],
    answer: '09:50',
    speak_text: LISTENING_ANNOUNCEMENT,
  },
  {
    test_id: 1,
    prompt: 'Describe a place you would like to visit and explain why it interests you.',
    language: 'English',
    difficulty: 'B1-B2',
    section: 'Writing',
    options: [],
    answer: '',
  },
  {
    test_id: 2,
    prompt: 'Cual es la forma correcta? Yo ___ estudiando espanol.',
    language: 'Spanish',
    difficulty: 'A1-A2',
    section: 'Grammar',
    options: ['estoy', 'soy', 'tengo', 'hago'],
    answer: 'estoy',
  },
  {
    test_id: 2,
    prompt: 'Que significa "la biblioteca"?',
    language: 'Spanish',
    difficulty: 'A1-A2',
    section: 'Reading',
    options: ['The library', 'The bookshop', 'The office', 'The classroom'],
    answer: 'The library',
  },
  {
    test_id: 2,
    prompt: 'Escribe sobre tu rutina diaria. (Write about your daily routine.)',
    language: 'Spanish',
    difficulty: 'A1-A2',
    section: 'Writing',
    options: [],
    answer: '',
  },
  {
    test_id: 3,
    prompt: 'Waehlen Sie die richtige Antwort: Ich ___ heute keine Zeit.',
    language: 'German',
    difficulty: 'A1-A2',
    section: 'Grammar',
    options: ['habe', 'bin', 'mache', 'gehe'],
    answer: 'habe',
  },
  {
    test_id: 3,
    prompt: 'Was bedeutet "der Bahnhof"?',
    language: 'German',
    difficulty: 'A1-A2',
    section: 'Reading',
    options: ['The train station', 'The airport', 'The hospital', 'The market'],
    answer: 'The train station',
  },
];

// Users, proficiency tests and their questions.
async function seedTests() {
  console.log('Adding sample users...');
  await query(
    'INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, $4)',
    ['Admin User', 'admin@linguapro.com', await bcrypt.hash('admin123', 10), 'admin']
  );
  await query(
    'INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, $4)',
    ['Demo Student', 'student@linguapro.com', await bcrypt.hash('student123', 10), 'user']
  );

  console.log('Adding sample tests...');
  for (const test of tests) {
    await query(
      'INSERT INTO tests (title, language, level, duration_minutes, description) VALUES ($1, $2, $3, $4, $5)',
      [test.title, test.language, test.level, test.duration_minutes, test.description]
    );
  }

  console.log('Adding sample questions...');
  for (const q of questions) {
    await query(
      `INSERT INTO questions (test_id, prompt, language, difficulty, section, options, answer, speak_text)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [q.test_id, q.prompt, q.language, q.difficulty, q.section, q.options, q.answer, q.speak_text || null]
    );
  }
}

// The question bank groups CEFR levels in pairs: A1 -> 'A1-A2', B2 -> 'B1-B2', ...
function difficultyFor(level) {
  return `${level[0]}1-${level[0]}2`;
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

  // Each part is seeded only if its table is empty, so running this again is harmless.
  const [testCount] = await query('SELECT COUNT(*) AS count FROM tests');
  const freshInstall = Number(testCount.count) === 0;
  if (freshInstall) {
    await seedTests();
  } else {
    console.log('Tests already exist, skipping.');
  }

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
