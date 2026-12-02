# LinguaPro

A web application for **learning** languages and **measuring** language level, in
English, German, French, Japanese and Spanish.

- **Learn:** a Duolingo-style path of short lessons with interactive exercises,
  listening and speaking practice, XP, streaks, a weekly league, and a spaced-repetition
  review of every mistake.
- **Assess:** timed CEFR-aligned proficiency tests (reading, grammar, listening, writing),
  scored automatically and mapped to a level from A1 to C2.

Admins manage all questions and lesson exercises and see platform statistics.

Built as a final year capstone project.

> Setup: **[how_to_run.md](how_to_run.md)** · Design and diagrams: **[docs/system_design.md](docs/system_design.md)** ·
> Learning features: **[docs/features.md](docs/features.md)** · Hosting: **[docs/deployment.md](docs/deployment.md)** ·
> Testing: **[docs/testing.md](docs/testing.md)** · Who did what: **[docs/task_breakdown.md](docs/task_breakdown.md)**

---

## Tech stack

**Frontend**

- React 18 (JavaScript + JSX)
- Vite — dev server and build tool
- Tailwind CSS — styling, including dark mode
- React Router — page navigation
- Web Speech API (built into the browser) — text-to-speech and speech recognition
- Lucide React — icons

**Backend**

- Node.js + Express — REST API
- PostgreSQL — database, queried with the `pg` driver and plain SQL
- JSON Web Tokens (`jsonwebtoken`) — login sessions
- bcryptjs — password hashing
- express-rate-limit — limits login attempts
- Node's built-in test runner — unit and API tests

**Testing (frontend)**

- Vitest + React Testing Library — component tests in a simulated browser (jsdom)

---

## Project structure

```
linguapro-simplified/
├── README.md               <- this file
├── how_to_run.md           <- setup instructions
├── explain_backend.md      <- walkthrough of the backend code
├── explain_frontend.md     <- walkthrough of the frontend code
├── .github/workflows/ci.yml  <- runs tests + build on every push
│
├── docs/
│   ├── system_design.md    <- SDLC model, requirements, all diagrams
│   ├── diagrams/           <- PNG copies of the diagrams
│   ├── features.md         <- the 5 learning features, with viva Q&A
│   ├── deployment.md       <- hosting and deployment plan
│   ├── testing.md          <- test plan, test cases, manual checklist
│   └── task_breakdown.md   <- who did what
│
├── backend/
│   ├── server.js           <- starts Express, registers routes
│   ├── db.js               <- PostgreSQL connection pool + query() helper
│   ├── auth.js             <- JWT creation and the login/admin middlewares
│   ├── learning.js         <- grading, spaced repetition, streak, XP, achievements (no DB)
│   ├── progress.js         <- reads/writes XP, review queue and stats
│   ├── schema.sql          <- CREATE TABLE statements (safe to re-run)
│   ├── setup-db.js         <- creates/updates the tables and inserts sample data
│   ├── seed-lessons.js     <- lesson content for all 5 languages
│   ├── seed-tests.js       <- 7 proficiency tests (78 questions) in all 5 languages
│   ├── seed-demo.js        <- optional demo learners with 4 weeks of history
│   ├── tests/              <- unit + API tests (npm test)
│   └── routes/
│       ├── auth.js         <- register, login, current user
│       ├── learn.js        <- learning path, lessons, answer checking, review
│       ├── tests.js        <- proficiency tests: questions, submit + score
│       ├── questions.js    <- admin question bank (CRUD)
│       └── stats.js        <- dashboard, progress, leaderboards, admin statistics
│
└── frontend/
    ├── index.html
    ├── vite.config.js      <- dev server + /api proxy to the backend
    ├── vercel.json         <- page routing when hosted on Vercel
    ├── tailwind.config.js  <- colour palette
    └── src/
        ├── main.jsx        <- app entry point
        ├── App.jsx         <- all routes in one place
        ├── api.js          <- small fetch wrapper used by every page
        ├── speech.js       <- text-to-speech and speech recognition helpers
        ├── AuthContext.jsx <- keeps track of the logged-in user
        ├── index.css       <- Tailwind + shared .card / .btn classes
        ├── tests/          <- component tests (npm test)
        ├── components/
        │   ├── Layout.jsx          <- sidebar, top bar, streak/XP chip, dark mode
        │   ├── ExercisePlayer.jsx  <- plays lesson and review exercises
        │   ├── TodayStats.jsx      <- streak, daily goal, XP, reviews due
        │   └── Charts.jsx          <- simple SVG line chart, bar list and column chart
        └── pages/          <- one file per screen
            ├── Home.jsx           Login.jsx        Signup.jsx
            ├── Dashboard.jsx      Learn.jsx        Lesson.jsx
            ├── Review.jsx         Tests.jsx        TakeTest.jsx
            ├── Result.jsx         Leaderboard.jsx  Profile.jsx
            ├── AdminDashboard.jsx AdminQuestions.jsx AdminAnalytics.jsx
            └── NotFound.jsx
```

---

## Database tables

| Table             | Purpose                                                                  |
| ----------------- | ------------------------------------------------------------------------ |
| `users`           | Name, email, bcrypt password hash, role, daily XP goal                   |
| `tests`           | A proficiency test: title, language, CEFR level, duration                |
| `questions`       | A test question **or** a lesson exercise: type, prompt, options, answer  |
| `attempts`        | One finished test: score, CEFR level, per-section scores, feedback       |
| `units`           | A unit of a language course (e.g. "Everyday basics", A1)                 |
| `lessons`         | A short lesson inside a unit                                             |
| `lesson_progress` | Which lessons a user finished, with their best accuracy                  |
| `xp_events`       | Every bit of XP earned; streaks and the weekly league come from here     |
| `review_items`    | A user's mistakes, sorted into spaced-repetition boxes                   |

The full definitions are in [`backend/schema.sql`](backend/schema.sql); the ER diagram is in
[docs/system_design.md](docs/system_design.md#6-er-diagram).

---

## API endpoints

| Method | Endpoint                             | Who can use it | What it does                                  |
| ------ | ------------------------------------ | -------------- | --------------------------------------------- |
| POST   | `/api/auth/register`                 | Anyone         | Create an account (rate-limited)              |
| POST   | `/api/auth/login`                    | Anyone         | Log in, returns a JWT (rate-limited)          |
| GET    | `/api/auth/me`                       | Logged in      | Details of the current user                   |
| GET    | `/api/learn/path?language=`          | Logged in      | Units and lessons with locked/unlocked status |
| GET    | `/api/learn/lessons/:id`             | Logged in      | Lesson exercises, answers removed (403 if locked) |
| POST   | `/api/learn/exercises/:id/check`     | Logged in      | Instant feedback for one answer               |
| POST   | `/api/learn/lessons/:id/complete`    | Logged in      | Grade a lesson, award XP, queue mistakes      |
| GET    | `/api/learn/review`                  | Logged in      | Up to 10 review items due today               |
| POST   | `/api/learn/review/complete`         | Logged in      | Grade a review session, move items between boxes |
| GET    | `/api/progress`                      | Logged in      | XP, streak, daily goal, reviews due, achievements |
| PUT    | `/api/progress/goal`                 | Logged in      | Change the daily XP goal                      |
| GET    | `/api/tests`                         | Anyone         | List all proficiency tests                    |
| GET    | `/api/tests/:id`                     | Anyone         | One test                                      |
| GET    | `/api/tests/:id/questions`           | Logged in      | Questions (correct answers removed)           |
| POST   | `/api/tests/:id/submit`              | Logged in      | Score the answers, save the attempt, award XP |
| GET    | `/api/attempts`                      | Logged in      | Your test history                             |
| GET    | `/api/attempts/:id`                  | Logged in      | One result                                    |
| GET    | `/api/dashboard`                     | Logged in      | Dashboard numbers and charts                  |
| GET    | `/api/leaderboard`                   | Anyone         | Top 10 by best test score                     |
| GET    | `/api/leaderboard/weekly`            | Anyone         | Top 10 by XP this week                        |
| GET    | `/api/questions`                     | Admin          | List / filter questions and exercises         |
| GET    | `/api/questions/lessons`             | Admin          | All lessons, for the admin form               |
| POST   | `/api/questions`                     | Admin          | Add a question or exercise                    |
| PUT    | `/api/questions/:id`                 | Admin          | Edit it                                       |
| DELETE | `/api/questions/:id`                 | Admin          | Delete it                                     |
| GET    | `/api/admin/stats`                   | Admin          | Users, questions, pass/fail counts            |
| GET    | `/api/admin/analytics`               | Admin          | Activity, score trends, per-language results  |

---

## How the important parts work

### Authentication

Passwords are hashed with bcrypt before they are stored, so the database never
holds a readable password. On login the server checks the password with
`bcrypt.compare()` and returns a JWT that the browser keeps in `localStorage`.
Every protected request sends it back as an `Authorization: Bearer <token>`
header, which `requireLogin` in `backend/auth.js` verifies. Admin-only routes
add a second `requireAdmin` check on the role stored inside the token. Login and
sign-up are limited to 20 attempts per 15 minutes per IP address.

### Learning

Lessons follow a path that unlocks in order; the server refuses (403) to open a
locked lesson. Each exercise is checked instantly, and when the lesson ends the
server grades everything again, awards XP and puts each mistake into a
spaced-repetition queue. Details, algorithms and likely viva questions are in
**[docs/features.md](docs/features.md)**.

### Taking a test

`TakeTest.jsx` loads the test and its questions, starts a countdown timer, and
shows one question at a time. Picking an answer moves to the next question
automatically. The last step is the writing task, which shows a live word count.
If the timer reaches zero the test is submitted automatically.

The correct answers are **not** sent to the browser — `/api/tests/:id/questions`
only selects the columns needed to display the question, so the answers cannot
be read from the network tab.

### Scoring

All test scoring happens on the server in `backend/routes/tests.js`:

1. Each multiple-choice answer is compared with the stored correct answer.
2. Section scores are worked out as a percentage per section.
3. The writing task gets a rule-based score from its length, number of sentences
   and vocabulary variety.
4. The final score is **70% multiple choice + 30% writing** (or 100% multiple
   choice if no writing answer was given).
5. The score maps to a CEFR level: 90+ = C2, 75+ = C1, 60+ = B2, 45+ = B1,
   30+ = A2, below that = A1. Anything from 50 upwards counts as a pass.

Wrong answers also go into the learner's review queue, and finishing a test earns XP.

### Dark mode

`Layout.jsx` toggles a `dark` class on `<html>` and remembers the choice in
`localStorage`. Tailwind's `darkMode: 'class'` setting does the rest. The theme
is applied in `main.jsx` before the app renders so there is no flash of the
wrong theme on reload.

---

## Testing

99 automated tests: 9 unit tests, 50 API tests against a real test database, and 40
frontend component tests.

```bash
cd backend
npm test          # unit tests; add TEST_DATABASE_URL to also run the API tests

cd frontend
npm test          # component tests
```

All of them, plus a production build, run on every push via GitHub Actions
(`.github/workflows/ci.yml`). The full test plan, the test-case list and a manual
checklist are in **[docs/testing.md](docs/testing.md)**.

---

## Test accounts

Created by `npm run setup-db`:

| Role    | Email                     | Password     |
| ------- | ------------------------- | ------------ |
| Admin   | admin@linguapro.com       | `admin123`   |
| Student | student@linguapro.com     | `student123` |

For a demo, `npm run seed-demo` adds 12 sample learners with about four weeks of tests,
lessons, XP and streaks, so the dashboard, charts, leaderboards and admin statistics are
filled in. Log in as `aarav.mehta@demo.linguapro.com` / `demo1234` (7-day streak, 6 tests).
Remove them again with `npm run seed-demo -- --remove`.

---

## Features implemented

**Learning**
- Learning path for 5 languages: 8 units, 16 lessons, 80 exercises
- Exercise types: multiple choice, fill in the blank, word-order tiles, listen and
  type, speak, each with instant correct / incorrect feedback
- Listening and speaking through the browser's Web Speech API, with normal and slow playback
- XP, daily streak, daily goal (10 / 20 / 30 / 50 XP), weekly XP league, 9 achievements
- Smart review: every mistake comes back on a spaced-repetition (Leitner) schedule

**Assessment**
- Timed test: reading, grammar and listening multiple choice, plus a writing
  task with a live word counter and automatic progression
- Automatic scoring, per-section breakdown and CEFR level estimate
- Rule-based written feedback on the writing task
- Test history and individual result pages

**Platform**
- Landing page with hero, features, testimonials and FAQ
- Sign up, log in, log out with JWT, hashed passwords and rate limiting
- Learner dashboard with today's progress, score trend and skill breakdown
- Leaderboards: weekly XP league and best test scores
- Admin question bank for tests and lessons, with filters and full create / edit / delete
- Admin statistics page with user list and pass/fail rate
- Admin analytics: daily active learners, weekly score trend, results per language, CEFR levels, weakest skills and most-missed questions
- Dark and light mode, responsive down to mobile widths

## Not implemented yet

- **PDF certificates** and certificate verification
- **AI-generated feedback** — writing feedback is rule-based, not from a language model
- **Email notifications**, contact form and blog
- **Speaking in proficiency tests** — speaking is practised in lessons, but is not part of
  the graded test

See the roadmap in the Review-II slides and [docs/deployment.md](docs/deployment.md#8-scaling-path-future).
