# LinguaPro — Testing

LinguaPro has **99 automated tests** at three levels, plus a short manual checklist for
the things software can't check by itself (a real microphone, real speakers, a real
phone, the live deployment).

| Level | Tool | Tests | What it proves |
|---|---|---|---|
| Unit | Node's built-in test runner | 9 | The grading, spaced-repetition, streak, XP and achievement rules are correct |
| API (integration) | Node's test runner + a real PostgreSQL test database | 50 | Every endpoint works end to end over HTTP, including security rules |
| Frontend (component) | Vitest + React Testing Library | 40 | Pages and components behave correctly when a user clicks and types |
| **Total** | | **99** | |

All 99 pass. They also run automatically on every push through GitHub Actions
([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)).

---

## 1. Running the tests

### Backend unit tests (no database needed)

```bash
cd backend
npm test
```

Without a test database the API tests are skipped with a message, and the 9 unit tests
still run.

### Backend API tests (needs PostgreSQL)

The API tests **wipe their database** at the start of every run, so they use a separate
database and refuse to run unless its name ends in `_test`.

1. Create an empty database called `linguapro_test`. In **pgAdmin**: right-click
   *Databases → Create → Database*, name it `linguapro_test`. Or from a terminal:

   ```powershell
   & "C:\Program Files\PostgreSQL\14\bin\psql.exe" -U postgres -c "CREATE DATABASE linguapro_test"
   ```

2. Run the tests with its address (PowerShell; use your own `postgres` password):

   ```powershell
   cd backend
   $env:TEST_DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/linguapro_test"
   npm test
   ```

You should see `# tests 59`, `# pass 59`, `# fail 0`.

### Frontend tests

```bash
cd frontend
npm test
```

You should see `Tests 40 passed (40)`. No server or database is needed: the tests replace
the API with a fake that returns whatever each test needs.

---

## 2. How the tests are built

**API tests** ([`backend/tests/api.test.js`](../backend/tests/api.test.js)) treat the
backend as a black box, exactly like the browser does:
1. Empty the test database, then build it with `setup-db.js` (the same script used for real).
2. Start `server.js` as a separate process on port 5099.
3. Call the API with `fetch` and check the responses, peeking into the database where
   needed (e.g. to check that a password is stored as a bcrypt hash).

**Frontend tests** ([`frontend/src/tests/`](../frontend/src/tests/)) render components
into a fake browser (jsdom), click and type the way a user would, and check what appears.
`vi.mock('../api')` swaps the real API for a fake. The timer test uses **fake timers**, so
a countdown can be run instantly instead of waiting for it.

---

## 3. Test cases

### Unit tests — `backend/tests/learning.test.js`

| ID | What is checked |
|---|---|
| U1 | Answers are compared ignoring case, accents, punctuation and extra spaces |
| U2 | Similarity is 1 for equal answers and low for unrelated ones |
| U3 | Typed and tile exercises need an exact (normalised) match |
| U4 | Listening and speaking accept small slips (80% similar) |
| U5 | The version of a question sent to the browser never contains the answer |
| U6 | Leitner boxes: correct moves up (1, 3, 7, 14 days), box 5 → mastered, wrong → box 1 |
| U7 | Streaks count consecutive days and survive until the day is over |
| U8 | XP: 10 per lesson, +5 for a perfect lesson, 10 + score/10 per test |
| U9 | Achievements unlock from stats, and newly unlocked ones are detected |

### API tests — `backend/tests/api.test.js`

| ID | Area | What is checked |
|---|---|---|
| A1 | Auth | Sign-up returns a token and never the password |
| A2 | Auth | Passwords are stored as bcrypt hashes |
| A3 | Auth | Duplicate email and short password are rejected (400) |
| A4 | Auth | Wrong password and unknown email give the same message (no user enumeration) |
| A5 | Auth | Login works and `/auth/me` returns the user |
| A6 | Auth | Missing or tampered tokens are refused (401) |
| A7 | Learning path | All five languages are listed |
| A8 | Learning path | Only the first lesson is open at the start |
| A9 | Learning path | A locked lesson cannot be opened or completed (403) |
| A10 | Learning path | An open lesson sends exercises without answers, one of each type |
| A11 | Learning path | Word-order tiles are exactly the words of the answer |
| A12 | Answer check | Correct answers are accepted regardless of case and spaces |
| A13 | Answer check | A wrong answer returns the correct one |
| A14 | Answer check | Speaking accepts a near match |
| A15 | Answer check | Cannot be used to read proficiency-test answers (404) |
| A16 | Lessons | One mistake: 80%, 10 XP, first achievement, streak 1, next lesson opens |
| A17 | Lessons | Perfect run: 15 XP and "Perfectionist"; a worse retry keeps the best score |
| A18 | Lessons | Skipped speaking is left out of the score, not marked wrong |
| A19 | Lessons | Typed exercises cannot be skipped |
| A20 | Review | Lesson mistakes are due for review, without answers |
| A21 | Review | A correct review moves the item to box 2, due tomorrow, +2 XP |
| A22 | Review | A wrong review sends it back to box 1, due today |
| A23 | Review | A correct answer in box 5 masters the item |
| A24 | Review | Questions outside the learner's own queue are not graded |
| A25 | Tests | Test questions are sent without answers |
| A26 | Tests | All correct + writing: passed, CEFR level matches the score |
| A27 | Tests | All wrong: 0%, A1, failed, +10 XP, mistakes queued for review |
| A28 | Tests | History lists your attempts; another user's result returns 404 |
| A29 | Progress | Progress returns XP, streak and all 9 achievements |
| A30 | Progress | Daily goal accepts only 10, 20, 30 or 50 |
| A31 | Progress | Weekly league ranks learners by XP, as numbers |
| A32 | Progress | Dashboard and best-score leaderboard still work |
| A33 | Admin | Learners get 403 on admin routes |
| A34 | Admin | Admin sees all 16 lessons |
| A35 | Admin | Admin can add a speaking exercise to a lesson |
| A36 | Admin | Invalid questions are rejected (bad type, answer not an option, missing answer) |
| A37 | Admin | Admin can filter, edit and delete |
| A38 | Admin | Admin statistics come back as numbers |
| A39 | Security | The 21st login attempt in 15 minutes gets 429 |
| A40 | Security | Logged-in requests are not affected by the login limit |
| A41 | Tests | The listening question is read aloud (spoken text, no placeholder audio file) |
| A42 | Tests | Re-running setup-db repairs an older database that still has the placeholder clip |
| A43 | Tests | Re-running setup-db adds missing test questions back without duplicating any |
| A44 | Tests | There is at least one proficiency test for each of the 5 languages |
| A45 | Demo data | `seed-demo` adds 12 learners with history and leaves real accounts alone |
| A46 | Demo data | The showcase learner has a 7-day streak, the streak achievement and 6 tests on the dashboard |
| A47 | Demo data | Running `seed-demo` again replaces the demo data instead of doubling it |
| A48 | Demo data | `seed-demo -- --remove` deletes the demo learners and nothing else |
| A49 | Analytics | Learners get 403; admin analytics return 28 days of activity, per-language pass rates, all six CEFR levels and most-missed questions without answers |
| A50 | Analytics | With demo data: all 5 languages, 9+ learners active today, 4+ weeks of scores, 5 most-missed questions |

### Frontend tests — `frontend/src/tests/`

| ID | Component | What is checked |
|---|---|---|
| F1 | api.js | Calls are prefixed with `/api` and sent as JSON |
| F2 | api.js | The saved token is attached |
| F3 | api.js | No token header when logged out |
| F4 | api.js | An error response becomes an exception with the server's message |
| F5 | api.js | An error with no JSON body still gives a sensible message |
| F6 | Exercise player | Check is disabled until an answer is chosen |
| F7 | Exercise player | A correct answer shows the green banner, then moves on |
| F8 | Exercise player | A wrong answer shows the correct one |
| F9 | Exercise player | Word tiles build the sentence in tap order and can be removed |
| F10 | Exercise player | Enter checks, Enter again continues; all answers are sent at the end |
| F11 | Exercise player | Without speech support, speaking can be skipped |
| F12 | Exercise player | Without audio support, listening explains how to skip |
| F13 | Exercise player | The progress bar moves with each exercise |
| F14 | Session summary | Shows XP, accuracy, correct count and new achievements |
| F15 | Today stats | Shows streak, XP, reviews due and progress to the daily goal |
| F16 | Today stats | "Goal reached today!" and the bar stops at 100% |
| F17 | Learn page | Completed and open lessons are links; locked ones are not |
| F18 | Learn page | Switching language reloads the path and is remembered |
| F19 | Lesson page | A locked lesson shows the server's message and a way back |
| F20 | Lesson page | Finishing saves the lesson, shows the summary and refreshes the streak chip |
| F21 | Review page | "All caught up" when nothing is due |
| F22 | Review page | Shows how many items are due |
| F23 | Leaderboard | Two learners with the same name both show, without React warnings |
| F24 | Leaderboard | Switching to best test scores |
| F25 | Routing | Nobody is redirected while the session is still being checked |
| F26 | Routing | A logged-out visitor is sent to the login page |
| F27 | Routing | A learner can open the learning path |
| F28 | Routing | A learner is sent away from admin pages |
| F29 | Routing | An admin sees the admin links |
| F30 | Routing | A learner does not see the admin links |
| F31 | Routing | Only one admin link is highlighted at a time |
| F32 | Routing | Unknown pages show the 404 page |
| F33 | Proficiency test | Shows the countdown and moves on automatically after an answer |
| F34 | Proficiency test | When time runs out it submits the **latest** answers, then opens the result |
| F35 | Proficiency test | The word counter counts words, not spaces |
| F36 | Proficiency test | "Finish test" submits only once, even if clicked twice |
| F37 | Proficiency test | The listening announcement plays in English, at normal and slow speed |
| F38 | Proficiency test | Without speech support, the listening question explains what to do |
| F39 | Analytics | Shows the weekly numbers, per-language results, skills, most-missed questions and one bar per day |
| F40 | Analytics | An empty platform shows friendly placeholders instead of crashing |

---

## 4. Do the tests actually catch bugs?

A test suite that always passes proves nothing unless it also **fails** when the code is
wrong. To check this, four real bugs were put back into the code one at a time and the
tests were run (this is called *mutation testing*):

| Bug planted | Caught by |
|---|---|
| Admin sidebar: removed `end`, so two links light up at once | F31 |
| Leaderboard keyed by name again, so duplicate names break the list | F23 |
| Server no longer refuses locked lessons | A9 |
| Answers included in the exercises sent to the browser | U5, A10, A20 |

Every planted bug turned at least one test red, and the code was then restored.
F23 and F31 are **regression tests** for bugs that were really found and fixed during
development.

---

## 5. Manual checklist

These need a real person, a real device or the live deployment. Tick them off before the
viva.

| ID | Check | Steps | Expected |
|---|---|---|---|
| M1 | Setup on your PostgreSQL 14 | Run `npm run setup-db` with your own `DATABASE_URL` | Ends with "Done!"; 16 lessons added. (Automated tests used PostgreSQL 18.) |
| M2 | Speaking, mic allowed | In **Chrome**, open a lesson, reach "Speak this sentence", press the microphone, allow access, say the sentence | "You said: …" appears; **Check** marks it correct |
| M3 | Speaking, mic blocked | Block the microphone in the address bar, press the microphone | Message about allowing the microphone |
| M4 | Speaking, other language | Do the German or Spanish speaking exercise | Recognised in that language and marked correct |
| M5 | Listening audio | Reach "Type what you hear"; press play, then the turtle | You hear the sentence in the right accent; the turtle is slower |
| M6 | Japanese voice | Open a Japanese lesson; press "Hear it first" on the speaking exercise | Japanese speech. If silent, Windows has no Japanese voice installed (*Settings → Time & language → Speech*) |
| M7 | Firefox fallback | Open a speaking exercise in Firefox | "Speech recognition needs Chrome or Edge" and a working "Can't speak now" button |
| M8 | Test listening audio | Take the English proficiency test; on the listening question press **Play the announcement**, then the turtle | You hear the train announcement (the answer is 09:50); the turtle plays it slower |
| M9 | Real phone | Open the site on your phone (same Wi-Fi: run `npm run dev -- --host` in `frontend`) | Layout fits, menu opens, lessons usable by touch. (Only a 390 px emulated screen was tested.) |
| M10 | Streak over real days | Do a lesson today and another tomorrow | Streak shows 2 tomorrow. (Day-to-day logic is unit-tested, but not across a real midnight.) |
| M11 | Login lockout message | Enter a wrong password 21 times | Login form shows "Too many attempts…" |
| M12 | Dark mode on new pages | Turn on dark mode; visit Learn, a lesson, Practice, Profile, Leaderboard | Everything readable, no white boxes |
| M13 | Keyboard only | Do a lesson using only Tab, Space and Enter | Every exercise can be completed without a mouse |
| M14 | GitHub Actions | Push to GitHub; open the *Actions* tab | Both jobs green. (The workflow can't be run on this machine.) |
| M15 | Live deployment | Follow [deployment.md](deployment.md); repeat M2 on the deployed site | Works over HTTPS; microphone allowed |
