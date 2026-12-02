# LinguaPro — Learning Features (Review III)

At Review II, LinguaPro could **assess** a learner but not **teach** them. These five
features add the learning loop, modelled on Duolingo, on top of the existing assessment
platform.

| # | Feature | Duolingo equivalent |
|---|---|---|
| F1 | Learning path: units and lessons that unlock in order | The Path |
| F2 | Interactive exercises with instant feedback | Lesson exercises, "Correct! / Not quite" banner |
| F3 | Listen and speak, using the browser's Web Speech API | "Type what you hear", "Speak this sentence" |
| F4 | XP, streaks, daily goal, weekly league, achievements | XP, streak flame, daily goal, Leagues, Achievements |
| F5 | Smart review with spaced repetition | Practice Hub, mistakes review |

The diagrams for all of this are in [system_design.md](system_design.md).

---

## How the features fit together

```
 lesson / test ──answers──> grading ──mistakes──> review queue (F5)
       ▲                       │
       │                       └──XP──> xp_events ──> streak, daily goal,
  learning path (F1)                                  league, achievements (F4)
       ▲
  exercises (F2, F3)
```

Every place a learner earns something writes one row to `xp_events`. Totals, today's XP,
the streak and the weekly league are all calculated from that one table, so they can never
disagree with each other.

---

## F1 — Learning path

**What the learner sees:** a language picker, then units (e.g. "Everyday basics", A1),
each with lessons drawn as a zig-zag path. Completed lessons show a green tick, the next
lesson is highlighted, and later ones are locked.

**Data:** `units` (language, level, title, position) → `lessons` (unit, title, position,
XP reward). Progress is in `lesson_progress` (user, lesson, best accuracy).

**The unlock rule:** a lesson is open if the lesson before it (in unit order, then lesson
order) is completed. It lives in one function, `getPath()` in
[`backend/routes/learn.js`](../backend/routes/learn.js), and both the path page and the
lesson routes use it.

**Security point:** the rule is enforced on the server. Opening or completing a locked
lesson returns **403**, even if someone types the URL directly or edits the browser code.

| Endpoint | Purpose |
|---|---|
| `GET /api/learn/path?language=English` | Units and lessons with `completed` / `unlocked` / `locked` |
| `GET /api/learn/lessons/:id` | Lesson exercises, with answers removed (403 if locked) |

**Content:** 16 lessons, 80 exercises across all five languages
([`backend/seed-lessons.js`](../backend/seed-lessons.js)). Admins can add more from the
question bank.

---

## F2 — Interactive exercises with instant feedback

**Exercise types** (stored in the `type` column of `questions`):

| Type | What the learner does | How it is marked |
|---|---|---|
| `mcq` | picks one option | exact match |
| `fill_blank` | types the missing word | exact match after normalising |
| `word_order` | taps word tiles into the right order | exact match after normalising |
| `listen_type` | hears a sentence, types it | 80% similar or more |
| `speak` | says a sentence out loud | 80% similar or more |

**Normalising** (`normalizeAnswer` in [`backend/learning.js`](../backend/learning.js))
makes typing forgiving: lowercase, accents removed, punctuation removed, extra spaces
collapsed. So `"¿Cómo estás?"` and `"como estas"` are treated as the same answer.

**The flow** for each exercise:
1. The learner answers and presses **Check**.
2. `POST /api/learn/exercises/:id/check` returns `{ correct, correctAnswer }`.
3. A green or red banner shows the result; **Continue** moves on. Enter works for both.

At the end, `POST /api/learn/lessons/:id/complete` sends all the answers and the server
**grades everything again**. The check endpoint only gives feedback; the complete endpoint
is the one that decides the score and the XP, so faking the check responses in the browser
achieves nothing.

**Why exercises reuse the `questions` table:** one table, one admin screen and one set of
CRUD routes serve both tests and lessons. A question has either a `test_id` or a
`lesson_id`.

**Protecting test answers:** the check endpoint only accepts lesson exercises, or
questions already in this learner's review queue. It cannot be used to look up the answers
to a proficiency test while taking it.

The shared React component is
[`frontend/src/components/ExercisePlayer.jsx`](../frontend/src/components/ExercisePlayer.jsx),
used by both the Lesson page and the Review page.

---

## F3 — Listen and speak

Both use the **Web Speech API**, which is built into the browser, so there are no audio
files to store and no paid speech service. The wrapper is
[`frontend/src/speech.js`](../frontend/src/speech.js).

- **Listen and type:** `speechSynthesis` reads the sentence in the right accent
  (`en-US`, `de-DE`, `fr-FR`, `ja-JP`, `es-ES`). There is a normal-speed button and a slow
  (turtle) button. The sentence plays automatically when the exercise opens.
- **Speak:** `SpeechRecognition` turns what the learner says into text, which is then
  marked like any other answer.

**Why "80% similar" instead of an exact match?** Speech recognition makes small spelling
slips: it may hear *"Ich heiße Max"* and write *"ich heisse max"*. `similarity()` uses the
**Levenshtein edit distance** (the number of single-letter inserts, deletes or changes
needed to turn one string into the other) and accepts the answer if
`1 − distance / length ≥ 0.8`.

**When the browser cannot do speech:** speech recognition works in Chrome and Edge, not in
Firefox or Safari. The learner gets a "Can't speak now" / "Can't listen now" button, like
Duolingo. Skipped speech exercises are left out of the score instead of counting as wrong.
Typed exercises cannot be skipped this way; the server checks the type.

---

## F4 — XP, streaks, daily goal, weekly league, achievements

**XP rules** (`learning.js`):

| Action | XP |
|---|---|
| Finish a lesson | 10, plus 5 if there were no mistakes |
| Correct answer in review | 2 each |
| Finish a proficiency test | 10 + score ÷ 10 |

**Streak:** `calculateStreak()` takes the list of "how many days ago" each XP-earning day
was (e.g. `[0, 1, 2, 5]`) and counts consecutive days back from today, giving 3 here. If the
learner hasn't practised *yet* today, yesterday still counts, so the streak isn't lost
until the day is over.

**Daily goal:** 10 / 20 / 30 / 50 XP per day (Casual / Regular / Serious / Intense), stored
in `users.daily_goal` and shown as a progress bar.

**Weekly league:** XP summed since Monday:

```sql
SELECT u.name, SUM(x.amount) AS xp
FROM xp_events x JOIN users u ON u.id = x.user_id
WHERE x.created_at >= date_trunc('week', NOW())
GROUP BY u.id, u.name ORDER BY xp DESC LIMIT 10
```

It resets itself every Monday with no scheduled job, because `date_trunc('week', ...)`
always returns the most recent Monday.

**Achievements:** nine rules such as "First steps", "Perfectionist", "On fire" (3-day
streak), "Polyglot" (lessons in two languages) and "Certified" (passed a test). They are
**not stored**. Each one is a test against the learner's current stats, so they can never
get out of sync. Newly unlocked ones are found by comparing the stats before and after a
lesson.

| Endpoint | Purpose |
|---|---|
| `GET /api/progress` | XP, today's XP, goal, streak, reviews due, achievements |
| `PUT /api/progress/goal` | Change the daily goal |
| `GET /api/leaderboard/weekly` | This week's league |

---

## F5 — Smart review (spaced repetition)

Every wrong answer, in a lesson *or* in a proficiency test, goes into `review_items` for that
learner. The **Practice** page shows up to 10 items that are due, using the same exercise
player as lessons.

**The Leitner system** (`nextReview()` in `learning.js`): items live in boxes 1 to 5.

| Answer in review | Moves to | Comes back in |
|---|---|---|
| correct in box 1 | box 2 | 1 day |
| correct in box 2 | box 3 | 3 days |
| correct in box 3 | box 4 | 7 days |
| correct in box 4 | box 5 | 14 days |
| correct in box 5 | mastered | never |
| wrong in any box | box 1 | today |

Things you know well appear less and less; things you keep getting wrong keep coming back.
This is the core idea behind spaced repetition, which apps like Duolingo and Anki build on.

| Endpoint | Purpose |
|---|---|
| `GET /api/learn/review` | Up to 10 due items, oldest first |
| `POST /api/learn/review/complete` | Grade answers, move items between boxes, award XP |

---

## Admin analytics

Added for the final review: a separate **Analytics** page for admins
([`AdminAnalytics.jsx`](../frontend/src/pages/AdminAnalytics.jsx)), fed by one endpoint,
`GET /api/admin/analytics` in [`routes/stats.js`](../backend/routes/stats.js). Every
number is calculated live with SQL from the tables that already exist. Nothing extra is stored.

| Panel | Where the numbers come from |
|---|---|
| Last 7 days: active learners, XP, lessons, tests | `xp_events`, `lesson_progress`, `attempts` |
| Daily active learners (28 days) | distinct users in `xp_events` per day; `generate_series` fills days with no activity with 0 |
| Average test score per week | `AVG(score)` grouped by `date_trunc('week', completed_at)` |
| Average score per skill | `jsonb_each_text(section_scores)` turns each attempt's section scores into rows |
| Results per language | attempts joined to tests: learners, tests, average score, pass rate |
| Learners by CEFR level | each learner's latest attempt (`DISTINCT ON (user_id)`) |
| Most-missed questions | questions in the most learners' review queues (`review_items`) |

The charts are drawn by hand with divs and SVG, like the rest of the app (no chart library).
To see the page with realistic numbers, run `npm run seed-demo` and log in as the admin.

---

## Testing

99 automated tests. The full list, how to run them and a manual checklist are in
[testing.md](testing.md).

| Level | What | How to run |
|---|---|---|
| Unit | 9 tests for the grading, Leitner, streak, XP and achievement rules | `cd backend && npm test` |
| API | 50 tests against a real PostgreSQL test database, including the 403s, answer protection and rate limit | `npm test` with `TEST_DATABASE_URL` set |
| Frontend | 40 component tests: exercise player, pages, route guards, countdown auto-submit | `cd frontend && npm test` |
| CI | All of the above + production build on every push | `.github/workflows/ci.yml` |

During development the whole app was also driven end to end in headless Chrome (a full
lesson, review, dashboard, profile, leaderboard, dark mode, phone width, admin form).

---

## Honest limitations

- **Speech recognition is Chrome and Edge only**, and Chrome sends the audio to Google's
  servers to transcribe it. Recognition quality depends on the microphone.
- **Listen-and-type sentences reach the browser**, since the browser has to speak them,
  just as apps that use audio files send the audio. This only affects practice lessons,
  never the graded proficiency test.
- **Normalising is lenient:** accents are ignored, so `ano` is accepted for `año`.
- **"Today" follows the database server's clock.** On a cloud host set to UTC, a learner in
  India sees the day roll over at 5:30 am.
- **Writing feedback is rule-based**, not a language model.
- **Japanese has no typed exercises**, because typing Japanese needs a Japanese keyboard.

---

## Likely viva questions

**Why can't a student cheat by editing the score in the browser?**
Scores and XP are worked out on the server from the stored answers. The browser never
receives the answers, and `/complete` re-grades everything regardless of what `/check`
said earlier.

**How do you stop someone from skipping ahead to a locked lesson?**
`GET` and `POST` on a locked lesson return 403. The unlock rule runs on the server in
`getPath()`; the grey lock in the UI is only a visual hint.

**Why no table for achievements?**
They are derived from data we already have (XP, lessons, streak, tests). Storing them would
mean keeping two copies of the same facts in sync.

**How is the streak calculated?**
Distinct days with XP, expressed as "days ago", then counted consecutively from 0 (or from
1 if the learner hasn't practised yet today). See `calculateStreak()` and its unit tests.

**Why Levenshtein distance for speaking?**
Speech-to-text output is close but rarely exact. Edit distance measures *how* close, so
one wrong letter in a 15-letter sentence still passes, while a different sentence fails.

**What happens to an existing database when you deploy these changes?**
`schema.sql` only uses `CREATE TABLE IF NOT EXISTS` and `ADD COLUMN IF NOT EXISTS`, and
`setup-db.js` seeds each part only if its table is empty. Running `npm run setup-db` on the
Review-II database adds the new tables and lessons without touching existing users or
results. This was tested.

**Why the Web Speech API rather than a paid speech service?**
It is free, needs no API key or audio storage, and runs in the browser. The trade-off is
browser support, which is handled with the skip button.
