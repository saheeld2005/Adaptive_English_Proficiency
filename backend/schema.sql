-- Database schema for LinguaPro Assessment
-- Run this with: npm run setup-db

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,          -- bcrypt hash, never the plain password
  role TEXT NOT NULL DEFAULT 'user', -- 'user' or 'admin'
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tests (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  language TEXT NOT NULL,          -- English, German, French, Japanese, Spanish
  level TEXT NOT NULL,             -- A1, A2, B1, B2, C1, C2
  duration_minutes INTEGER NOT NULL,
  description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS questions (
  id SERIAL PRIMARY KEY,
  test_id INTEGER REFERENCES tests(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL,
  language TEXT NOT NULL,
  difficulty TEXT NOT NULL,        -- A1-A2, B1-B2, C1-C2
  section TEXT NOT NULL,           -- Reading, Grammar, Listening, Writing
  options TEXT[] NOT NULL DEFAULT '{}',  -- empty for Writing questions
  answer TEXT NOT NULL DEFAULT '',       -- empty for Writing questions
  audio_url TEXT                   -- only used by Listening questions
);

CREATE TABLE IF NOT EXISTS attempts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
  score INTEGER NOT NULL,          -- 0 - 100
  cefr_level TEXT NOT NULL,        -- estimated level for this attempt
  status TEXT NOT NULL,            -- 'passed' or 'failed'
  section_scores JSONB NOT NULL DEFAULT '{}',
  writing_answer TEXT NOT NULL DEFAULT '',
  writing_feedback TEXT NOT NULL DEFAULT '',
  completed_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ===== Learning features (Review-III) =====
-- Everything below is safe to run on an existing database: it only adds what is missing.

-- A course is a list of units per language; each unit holds a few short lessons.
CREATE TABLE IF NOT EXISTS units (
  id SERIAL PRIMARY KEY,
  language TEXT NOT NULL,
  level TEXT NOT NULL,             -- CEFR level the unit aims at, e.g. A1
  title TEXT NOT NULL,
  position INTEGER NOT NULL        -- order of the unit inside its language
);

CREATE TABLE IF NOT EXISTS lessons (
  id SERIAL PRIMARY KEY,
  unit_id INTEGER NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  position INTEGER NOT NULL,       -- order of the lesson inside its unit
  xp_reward INTEGER NOT NULL DEFAULT 10
);

-- Lesson exercises live in the same questions table as test questions.
-- A question belongs either to a test (test_id) or to a lesson (lesson_id).
ALTER TABLE questions ADD COLUMN IF NOT EXISTS lesson_id INTEGER REFERENCES lessons(id) ON DELETE CASCADE;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'mcq';
  -- mcq | fill_blank | word_order | listen_type | speak

-- A sentence the browser reads aloud for a listening question (instead of an audio file).
ALTER TABLE questions ADD COLUMN IF NOT EXISTS speak_text TEXT;

-- Daily XP target the learner picked (10, 20, 30 or 50).
ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_goal INTEGER NOT NULL DEFAULT 20;

-- One row per lesson a user has finished, keeping their best accuracy.
CREATE TABLE IF NOT EXISTS lesson_progress (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  best_accuracy INTEGER NOT NULL,  -- 0 - 100
  completed_at TIMESTAMP NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, lesson_id)
);

-- Every time XP is earned we add a row. Totals, streaks and the weekly league are all
-- worked out from this one table.
CREATE TABLE IF NOT EXISTS xp_events (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  source TEXT NOT NULL,            -- 'lesson', 'review' or 'test'
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Spaced-repetition queue: questions a user got wrong, sorted into Leitner boxes 1-5.
-- Box 6 means mastered.
CREATE TABLE IF NOT EXISTS review_items (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  box INTEGER NOT NULL DEFAULT 1,
  due_on DATE NOT NULL DEFAULT CURRENT_DATE,
  PRIMARY KEY (user_id, question_id)
);
