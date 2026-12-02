# How the Backend Works

A detailed walkthrough of the Express + PostgreSQL API in `backend/`.

This document explains *why* each piece exists and *how* the parts fit together,
so you can answer questions about any line of it.

---

## Table of contents

1. [The big picture](#1-the-big-picture)
2. [What happens when the server starts](#2-what-happens-when-the-server-starts)
3. [The life of a request](#3-the-life-of-a-request)
4. [`db.js` — talking to PostgreSQL](#4-dbjs--talking-to-postgresql)
5. [`auth.js` — JWT and middleware](#5-authjs--jwt-and-middleware)
6. [`routes/auth.js` — register, login, me](#6-routesauthjs--register-login-me)
7. [`routes/tests.js` — taking and scoring a test](#7-routestestsjs--taking-and-scoring-a-test)
8. [`routes/questions.js` — the admin question bank](#8-routesquestionsjs--the-admin-question-bank)
9. [`routes/stats.js` — dashboard and leaderboard](#9-routesstatsjs--dashboard-and-leaderboard)
10. [`schema.sql` and `setup-db.js` — the database](#10-schemasql-and-setup-dbjs--the-database)
11. [Security decisions](#11-security-decisions)
12. [Subtleties worth knowing](#12-subtleties-worth-knowing)
13. [Learning features (Review III)](#13-learning-features-review-iii)

---

## 1. The big picture

The backend is a **REST API**. It does not render any HTML. It receives HTTP
requests carrying JSON, reads or writes the PostgreSQL database, and sends JSON
back. The React frontend is a completely separate program that calls it.

```
Browser (React)  ──HTTP + JSON──>  Express server  ──SQL──>  PostgreSQL
                 <──HTTP + JSON──                  <──rows──
```

There are three layers, and each file belongs to exactly one:

| Layer          | Files                        | Job                                        |
| -------------- | ---------------------------- | ------------------------------------------ |
| **Entry**      | `server.js`                  | Start Express, plug in middleware + routes |
| **Shared**     | `db.js`, `auth.js`           | Database connection, login checks          |
| **Routes**     | `routes/*.js`                | One file per feature area                  |

Plus two setup files that are not part of the running server: `schema.sql`
(table definitions) and `setup-db.js` (run once to create everything).

---

## 2. What happens when the server starts

You run `npm run dev`, which runs `node --watch server.js`. Node then reads
`server.js` from the top.

### Step 1 — imports are resolved first

This is important and slightly counter-intuitive. In JavaScript modules, **all
`import` statements run before any other code in the file**, and they run
depth-first in the order written:

```js
import 'express-async-errors';   // 1
import express from 'express';   // 2
import cors from 'cors';         // 3
import dotenv from 'dotenv';     // 4

import authRoutes from './routes/auth.js';  // 5 -> this pulls in db.js and auth.js
...
dotenv.config();                 // this line runs LAST, after every import above
```

So by the time line `dotenv.config()` runs in `server.js`, the route files have
**already** been loaded. Does that break reading environment variables?

No — because `db.js` calls `dotenv.config()` itself at the top of *its* module
body, and `db.js` is imported by `routes/auth.js` *before* `routes/auth.js`
imports `../auth.js`. So the chain is:

```
server.js
  └─> routes/auth.js
        ├─> db.js        <- calls dotenv.config(), .env is now loaded
        └─> auth.js      <- reads process.env.JWT_SECRET, finds it
```

This works, but it is fragile: it depends on `db.js` being imported first. If you
ever reorder those imports and `JWT_SECRET` silently becomes the fallback
`'dev-secret-change-me'`, this is why. (A more robust fix would be to read
`JWT_SECRET` inside `createToken()` rather than at module load.)

### Step 2 — `express-async-errors`

```js
import 'express-async-errors';
```

This import has no variable because it does not export anything — it **patches
Express**. Express 4 was written before `async`/`await` existed. If an `async`
route handler throws (for example a database query fails), Express 4 does not
notice: the promise rejects, nobody catches it, and **the request hangs forever**
with the browser spinning.

Without this package, every single route would need wrapping:

```js
router.get('/tests', async (req, res, next) => {
  try {
    const tests = await query('SELECT * FROM tests ORDER BY id');
    res.json(tests);
  } catch (err) {
    next(err);            // <- this is what express-async-errors does for you
  }
});
```

With the import, we write the clean version and thrown errors automatically
reach the error handler at the bottom of `server.js`.

### Step 3 — global middleware

```js
app.set('trust proxy', 1);
app.use(cors({ origin: process.env.CLIENT_URL || true }));
app.use(express.json());
```

**Middleware** is a function that runs on every request *before* the route
handler. It receives `(req, res, next)` and must either send a response or call
`next()` to pass control along.

- **`cors()`** adds the `Access-Control-Allow-Origin` header. Browsers block a
  page on `localhost:3000` from reading a response from `localhost:5000` unless
  the server explicitly permits it — different port means different origin.
  When `CLIENT_URL` is set (in production), only that site is allowed; locally
  `true` allows any origin.
- **`express.json()`** reads the raw request body, parses it as JSON, and puts
  the result on `req.body`. Without it, `req.body` is `undefined` and every POST
  route breaks.
- **`trust proxy`** matters once the app is hosted: requests then arrive through
  the host's proxy, and this setting makes `req.ip` the visitor's real address
  instead of the proxy's. The rate limiter below depends on it.

Order matters: these are registered before the routes, so they run first.

**Rate limiting login and sign-up:**

```js
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, ... });
app.use(['/api/auth/login', '/api/auth/register'], authLimiter);
```

`express-rate-limit` counts requests per IP address. The 21st login attempt within
15 minutes gets **429 Too Many Requests**, which makes guessing passwords impractical.
It is applied only to login and register, not to `/api/auth/me`, which the frontend
calls on every page load. The counts are kept in memory, so they reset when the server
restarts.

### Step 4 — mounting the routes

```js
app.use('/api/auth', authRoutes);
app.use('/api/learn', learnRoutes);
app.use('/api', testRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api', statsRoutes);
```

`app.use(prefix, router)` means "for any URL starting with *prefix*, strip the
prefix and try this router". So a request to `/api/auth/login` arrives at
`authRoutes` looking like `/login`.

> **A bug that lived here.** `questions.js` starts with
> `router.use(requireLogin, requireAdmin)` — a router-level middleware with no
> path, so it applies to *everything* reaching that router. It was originally
> mounted at `/api` like the others. Because Express tries routers in
> registration order, a request to `/api/dashboard` would fail to match anything
> in `testRoutes`, fall through to `questionRoutes`, and hit the admin guard —
> so ordinary users got **403 Admins only** on their own dashboard, and the
> public leaderboard returned **401**. Mounting it at its own `/api/questions`
> prefix means only question URLs ever reach that router. This is worth
> remembering: a prefix-less `router.use()` is a trap when two routers share a
> mount path. `routes/learn.js` uses the same `router.use(requireLogin)` pattern
> and is safe for the same reason: it has its own `/api/learn` prefix.

### Step 5 — the error handler

```js
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});
```

Express identifies error handlers by their **four** parameters. It must be
registered last, after all routes. Any error thrown anywhere lands here.

Notice it logs the real error to the terminal but sends a generic message to the
browser. That is deliberate — see [Security decisions](#11-security-decisions).

### Step 6 — listen

```js
app.listen(PORT, () => console.log(`API server running on http://localhost:${PORT}`));
```

The process now stays alive waiting for connections.

---

## 3. The life of a request

Let us trace a real one: the dashboard loading.

```
1.  Browser:  GET http://localhost:3000/api/dashboard
              Header: Authorization: Bearer eyJhbGciOi...

2.  Vite dev server sees the /api prefix and forwards to
    http://localhost:5000/api/dashboard   (configured in frontend/vite.config.js)

3.  Express receives it.
       cors()            -> adds CORS headers, next()
       express.json()    -> no body on a GET, next()
       /api/auth router  -> URL does not start with /api/auth, skipped
       testRoutes        -> no route matches /dashboard, falls through
       /api/questions    -> URL does not start with /api/questions, skipped
       statsRoutes       -> matches router.get('/dashboard', requireLogin, handler)

4.  requireLogin runs:
       reads the Authorization header
       strips "Bearer "
       jwt.verify(token, JWT_SECRET)
         - valid   -> sets req.user = { id: 2, email: ..., role: 'user' }, next()
         - invalid -> res.status(401), request ends here

5.  The handler runs:
       await query('SELECT a.*, t.title ... WHERE a.user_id = $1', [req.user.id])
       pg takes a connection from the pool, sends the SQL, gets rows back

6.  The handler shapes the rows into the dashboard object and calls res.json(...)

7.  Express serialises it, sets Content-Type: application/json, sends it

8.  Vite forwards the response back to the browser

9.  React's api.get('/dashboard') promise resolves, setData(...) runs, the page re-renders
```

Every request in the app follows this same shape. Only step 5 changes.

---

## 4. `db.js` — talking to PostgreSQL

```js
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

export async function query(sql, params = []) {
  const result = await pool.query(sql, params);
  return result.rows;
}
```

### Why a pool and not a single connection

Opening a TCP connection to PostgreSQL and authenticating takes time. A
**connection pool** keeps a handful of connections open and lends one out per
query, returning it afterwards. If two requests arrive at once they get
different connections and run in parallel. You never create or close connections
yourself — `pool.query()` handles borrow-and-return.

### Why the `query()` wrapper

`pool.query()` returns a big result object (`rowCount`, `fields`, `command`,
`rows`, …). Almost always we only want `rows`, so the wrapper returns that
directly. It turns this:

```js
const result = await pool.query('SELECT * FROM tests');
const tests = result.rows;
```

into this:

```js
const tests = await query('SELECT * FROM tests');
```

### The `$1` placeholders — the most important detail in the file

```js
await query('SELECT * FROM users WHERE email = $1', [email]);
```

The `$1`, `$2`, … are **parameter placeholders**. The SQL string and the values
are sent to PostgreSQL *separately*. PostgreSQL parses the query first, then
plugs the values in as pure data — they can never be read as SQL commands.

This is what prevents **SQL injection**. Compare the dangerous version:

```js
// NEVER DO THIS
await query(`SELECT * FROM users WHERE email = '${email}'`);
```

If someone submits the email `' OR '1'='1` the query becomes
`SELECT * FROM users WHERE email = '' OR '1'='1'`, which matches every row and
logs the attacker in as the first user. With `$1`, that same input is treated as
a literal email address that simply does not exist.

**Every single query in this project uses `$n` placeholders.** The one place
where SQL is built by string concatenation is the filter in
`routes/questions.js`, and there only the *placeholder numbers* are generated —
never the user's values:

```js
if (language) {
  values.push(language);                          // the value goes in the array
  conditions.push(`language = $${values.length}`); // only "$1" goes in the string
}
```

### The missing-config check

```js
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is missing. Copy .env.example to .env and fill it in.');
  process.exit(1);
}
```

Failing immediately with a clear message beats crashing later with
`connection string required` from deep inside the pg library.

---

## 5. `auth.js` — JWT and middleware

### What a JWT actually is

A JSON Web Token is three base64 strings joined by dots:

```
eyJhbGciOiJIUzI1NiJ9 . eyJpZCI6MiwiZW1haWwiOiJhQGIuYyIsInJvbGUiOiJ1c2VyIn0 . 4fQ2k...
└──── header ────┘   └─────────────── payload ───────────────┘   └ signature ┘
```

Two things students commonly get wrong:

1. **A JWT is not encrypted.** Anyone can paste it into jwt.io and read the
   payload. Never put a password or anything secret inside one.
2. **A JWT is signed.** The signature is computed from the header + payload +
   your `JWT_SECRET`. Change one character of the payload and the signature no
   longer matches, so `jwt.verify()` rejects it. That is what makes it
   trustworthy: the client holds the token but cannot forge one.

### Creating a token

```js
export function createToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}
```

We store the `role` inside the token. That means `requireAdmin` can check
permissions **without a database query** — the role travels with the request.
The trade-off: if you promote a user to admin, their existing token still says
`user` until it expires or they log in again. For this project that is fine.

### Why token-based login instead of sessions

With sessions, the server stores who is logged in and hands the browser a
cookie. That means server memory or a session table, and it breaks if you run
more than one server. With JWTs the server stores **nothing** — it just verifies
a signature. That is why it is called *stateless* authentication.

### `requireLogin`

```js
const header = req.headers.authorization || '';
const token = header.startsWith('Bearer ') ? header.slice(7) : null;

if (!token) return res.status(401).json({ error: 'You must be logged in' });

try {
  req.user = jwt.verify(token, JWT_SECRET);
  next();
} catch {
  res.status(401).json({ error: 'Session expired, please log in again' });
}
```

`'Bearer '` is 7 characters, so `slice(7)` removes it. `jwt.verify()` **throws**
on a bad, tampered, or expired token, so the `catch` handles all three cases.

The key line is `req.user = jwt.verify(...)`. Middleware can attach anything to
`req`, and later handlers see it. That is how every route knows who is calling
without re-parsing the token.

Used per-route:

```js
router.get('/dashboard', requireLogin, async (req, res) => { ... });
//                       ^^^^^^^^^^^^ runs first; handler only runs if it calls next()
```

### `requireAdmin`

```js
export function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admins only' });
  }
  next();
}
```

It reads `req.user`, so it **must** run after `requireLogin` — on its own it
would crash on `undefined.role`. Hence always `requireLogin, requireAdmin` in
that order.

**401 vs 403** is a real distinction: 401 Unauthorized means "I do not know who
you are", 403 Forbidden means "I know who you are and you are not allowed".

---

## 6. `routes/auth.js` — register, login, me

### `POST /api/auth/register`

```js
const hashed = await bcrypt.hash(password, 10);
```

**Hashing is one-way.** Given the password you can compute the hash; given the
hash you cannot recover the password. So if the database leaks, the passwords
are not exposed.

The `10` is the **cost factor** (salt rounds). It means 2¹⁰ = 1024 internal
rounds. Higher is slower to crack but also slower to log in; 10 is the normal
default, taking roughly 100 ms.

bcrypt also generates a random **salt** per password and stores it inside the
hash string. Two users with the identical password `hello123` therefore get
completely different hashes, which defeats precomputed rainbow-table attacks.

The insert ends with:

```sql
RETURNING id, name, email, role
```

`RETURNING` is a PostgreSQL feature that gives back the inserted row in the same
round trip — no second `SELECT` needed. Note it deliberately does **not** return
`password`, so the hash never leaves the server.

### `POST /api/auth/login`

```js
const passwordMatches = await bcrypt.compare(password, user.password);
```

`bcrypt.compare` extracts the salt from the stored hash, re-hashes the submitted
password with that same salt, and compares the results. You can never "decrypt"
the stored hash — you can only hash the attempt and check if it matches.

Both failure branches return the **same** message:

```js
if (!user)             return res.status(401).json({ error: 'Wrong email or password' });
if (!passwordMatches)  return res.status(401).json({ error: 'Wrong email or password' });
```

That is intentional. Saying "no account with that email" would let an attacker
discover which emails are registered (*user enumeration*).

Note also `safeUser` — the full `user` row includes the password hash, so a
trimmed copy is built before sending it or putting it in the token.

### `GET /api/auth/me`

Used on page refresh. The browser still has the token in `localStorage`, but
React state was wiped by the reload. The frontend calls `/me` to ask "who does
this token belong to?" and restores the logged-in user.

---

## 7. `routes/tests.js` — taking and scoring a test

This is the heart of the application.

### Route order

```js
router.get('/tests/:id', ...);            // line 13
router.get('/tests/:id/questions', ...);  // line 23
```

You might worry the first swallows the second. It does not — Express matches
**segment by segment**. `/tests/1/questions` has three segments while
`/tests/:id` expects two, so there is no conflict.

### `GET /tests/:id/questions` — the security-critical one

```js
'SELECT id, prompt, section, difficulty, options, audio_url FROM questions WHERE test_id = $1'
```

Look at what is missing: **`answer`**. This is deliberate. If we wrote
`SELECT *`, the correct answers would be sent to the browser, and any student
could open DevTools → Network and read every answer before choosing. By
selecting explicit columns, the answers never leave the server.

This is why **scoring must happen on the server**. Anything the browser knows,
the user can see and change.

### `POST /tests/:id/submit` — scoring, step by step

The request body looks like:

```json
{
  "answers": { "1": "has been", "2": "09:50", "3": "The library" },
  "writing": "I would like to visit Japan because..."
}
```

**Step 1 — fetch the real questions with their answers.**

```js
const questions = await query(
  "SELECT * FROM questions WHERE test_id = $1 AND section <> 'Writing'",
  [req.params.id]
);
```

`<>` is SQL's "not equal" (`!=` also works). Writing questions are excluded
because they have no fixed correct answer.

**Step 2 — compare each answer and tally per section.**

```js
for (const question of questions) {
  if (!sectionScores[question.section]) {
    sectionScores[question.section] = { correct: 0, total: 0 };
  }
  sectionScores[question.section].total += 1;

  if (answers[question.id] === question.answer) {
    correctCount += 1;
    sectionScores[question.section].correct += 1;
  }
}
```

A subtlety: `question.id` is a **number** (from PostgreSQL) but the keys in
`answers` are **strings** (`"1"`), because JSON object keys are always strings.
This still works, because JavaScript converts the key to a string when you index
an object — `answers[1]` and `answers["1"]` are the same lookup. Worth knowing,
because the equivalent code using a `Map` would silently fail.

Unanswered questions give `answers[id] === undefined`, which never equals the
answer, so they simply count as wrong.

**Step 3 — convert the tallies to percentages.**

```js
for (const section of Object.keys(sectionScores)) {
  const { correct, total } = sectionScores[section];
  sectionScores[section] = Math.round((correct / total) * 100);
}
```

The object is rewritten in place: `{ Reading: { correct: 2, total: 3 } }` becomes
`{ Reading: 67 }`. That is the shape the dashboard chart wants.

**Step 4 — score the writing.**

```js
function scoreWriting(text) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;

  const sentences = text.split(/[.!?]+/).filter((s) => s.trim()).length;
  const uniqueWords = new Set(words.map((w) => w.toLowerCase())).size;

  const lengthScore    = Math.min(words.length / 120, 1) * 50;  // up to 50 points
  const structureScore = Math.min(sentences / 6, 1) * 20;       // up to 20 points
  const varietyScore   = (uniqueWords / words.length) * 30;     // up to 30 points

  return Math.round(lengthScore + structureScore + varietyScore);
}
```

- `split(/\s+/)` splits on any run of whitespace; `.filter(Boolean)` drops the
  empty string that a leading space produces.
- `Math.min(x / 120, 1)` **caps** the ratio at 1, so writing 500 words does not
  score 200 — it maxes out at the full 50 points.
- `new Set(...)` removes duplicates, so `.size` is the count of distinct words.
  Dividing by total words gives a vocabulary-variety ratio between 0 and 1.

Be honest about this in your report: it is a **rule-based heuristic**, not
language understanding. It cannot tell whether the writing answers the question
or is even grammatical. `writingFeedback()` works the same way, assembling
sentences from the same three measurements.

**Step 5 — combine into one score.**

```js
const score = writing.trim()
  ? Math.round(mcqScore * 0.7 + writingScore * 0.3)
  : Math.round(mcqScore);
```

A **weighted average**: multiple choice counts for 70%, writing for 30%. If the
learner wrote nothing, the multiple choice is worth 100% rather than dragging
the total down with a zero.

**Step 6 — map the score to a CEFR level.**

```js
function estimateCefrLevel(score) {
  if (score >= 90) return 'C2';
  if (score >= 75) return 'C1';
  if (score >= 60) return 'B2';
  if (score >= 45) return 'B1';
  if (score >= 30) return 'A2';
  return 'A1';
}
```

The `if`s are ordered high to low, so the first match wins and no upper bound is
needed on each branch.

**Step 7 — save the attempt.**

```js
JSON.stringify(sectionScores)
```

`section_scores` is a `JSONB` column, so the object is serialised on the way in.
Coming back out, the `pg` driver parses JSONB **automatically** — so
`attempt.section_scores` is already a JavaScript object when you read it. You do
not call `JSON.parse` on it.

**Step 8 — XP and review queue.** The test also feeds the learning features: it
awards `testXp(score)` (10 + score ÷ 10) and every wrong multiple-choice answer is
added to the learner's review queue with `recordMistake()` from `progress.js`.

---

## 8. `routes/questions.js` — the admin question bank

### The router-level guard

```js
const router = express.Router();
router.use(requireLogin, requireAdmin);   // applies to every route below
```

Rather than repeating the two middlewares on all four routes, one `router.use()`
covers them. As explained in section 2, this is exactly why the router needs its
own `/api/questions` mount point.

### Building filters safely

```js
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
await query(`SELECT * FROM questions ${where} ORDER BY id DESC`, values);
```

The challenge is that `$1`/`$2` numbering must match the array positions, and
the filters are optional. The trick is pushing the value **first**, so
`values.length` is then the correct placeholder number.

The column names in the SQL string come from the keys of the `filters` object, which
are written in the code. Only the *values* come from the request, and they go into
`values`, so this is still injection-safe.

With `language` and `section` supplied but no `difficulty`:

```
values     = ['English', 'Reading']
conditions = ['language = $1', 'section = $2']
where      = "WHERE language = $1 AND section = $2"
```

The user's text only ever goes into `values`, never into the SQL string.

### Arrays

`options` is a PostgreSQL `TEXT[]` column. The `pg` driver converts between JS
arrays and PostgreSQL arrays in both directions, so you pass `['a','b','c']` and
read back `['a','b','c']` with no manual formatting.

### `PUT` vs `PATCH`

`PUT` replaces the whole row, so the frontend sends every field even if only one
changed. `PATCH` (partial update) would need dynamic SQL building like the
filter above — `PUT` keeps it simple.

### Validation

`validate(body)` runs before every insert or update and returns an error message or
`null`. It checks the required fields, that `type` is one of the five exercise types,
that a multiple-choice question has at least two options and its answer is one of them,
and that every other type has an answer. Writing questions in tests are exempt, since
they are marked by the writing heuristic rather than a stored answer.

### Lessons for the admin form

`GET /api/questions/lessons` lists every lesson with its language and unit, to fill
the "Belongs to lesson" dropdown. A question can belong to a test (`test_id`) or a
lesson (`lesson_id`).

---

## 9. `routes/stats.js` — dashboard and leaderboard

### `GET /dashboard`

One request returns everything the dashboard needs, rather than five separate
calls. It fetches the user's attempts once and derives four things from them.

**The JOIN:**

```sql
SELECT a.*, t.title, t.language
FROM attempts a
JOIN tests t ON t.id = a.test_id
WHERE a.user_id = $1
ORDER BY a.completed_at DESC
```

`attempts` stores only `test_id`, not the title. The `JOIN` stitches each attempt
to its test row so the result carries the title. `a` and `t` are table aliases.
`a.*` means all columns from `attempts`.

**Averaging sections across attempts:**

```js
const sectionTotals = {};
for (const attempt of attempts) {
  for (const [section, score] of Object.entries(attempt.section_scores || {})) {
    if (!sectionTotals[section]) sectionTotals[section] = [];
    sectionTotals[section].push(score);
  }
}

const skillScores = Object.entries(sectionTotals).map(([skill, scores]) => ({
  skill,
  score: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
}));
```

It collects every score per section into an array, then averages each. The
`|| {}` guards against an attempt with no section data. `reduce((a, b) => a + b, 0)`
sums an array, starting from 0.

**Reversing for the trend chart:**

```js
const scoreTrend = [...attempts].reverse().map(...)
```

The query sorted newest-first for the "recent attempts" table, but a trend line
must read oldest-to-newest left to right. `[...attempts]` makes a **copy** first,
because `.reverse()` mutates the array in place — reversing `attempts` directly
would also flip the recent-attempts table.

### `GET /leaderboard`

```sql
SELECT u.name, MAX(a.score) AS score, COUNT(a.id) AS tests_completed
FROM attempts a
JOIN users u ON u.id = a.user_id
GROUP BY u.id, u.name
ORDER BY score DESC
LIMIT 10
```

`GROUP BY` collapses all of one user's attempts into a single row, then `MAX`
and `COUNT` are **aggregate functions** computed over that group. Rule of thumb:
every selected column must either appear in `GROUP BY` or be wrapped in an
aggregate.

This route has no `requireLogin`, so the leaderboard is public.

### `GET /admin/stats`

```sql
COUNT(*) FILTER (WHERE status = 'passed') AS passed
```

`FILTER` is a neat PostgreSQL feature for counting a subset within the same
query — total, passed, and failed all come back in one round trip.

**A quirk to know:** `COUNT()` returns PostgreSQL's `bigint` type, which can hold
values larger than JavaScript's safe integer range. To avoid silent precision
loss, the `pg` driver returns it as a **string** — `"5"`, not `5`. That is why
the code wraps them:

```js
totalUsers: Number(users.count),
```

Without `Number()`, `"5" + 1` would give `"51"`. (In `routes/stats.js` the
leaderboard's `tests_completed` is left as a string because it is only ever
displayed, never used in arithmetic.)

### `GET /api/admin/analytics`

The admin Analytics page needs about seven numbers and lists, so this route runs seven small
queries and returns them in one object. Two PostgreSQL tricks are worth knowing:

```sql
-- one row for every one of the last 28 days, even days nobody practised
FROM generate_series(CURRENT_DATE - 27, CURRENT_DATE, INTERVAL '1 day') AS d
LEFT JOIN xp_events x ON x.created_at::date = d::date

-- turn {"Reading": 80, "Grammar": 60} into rows, so AVG works per skill
FROM attempts a, jsonb_each_text(a.section_scores) s
```

`DISTINCT ON (user_id) ... ORDER BY user_id, completed_at DESC` keeps only each learner's
latest attempt, which gives the "learners by CEFR level" chart. The most-missed questions
come from `review_items`: a question sits in a learner's review queue only after they
answered it wrong. The route sends prompts, never answers.

---

## 10. `schema.sql` and `setup-db.js` — the database

### The tables

The original four, for proficiency tests:

```
users ──┐
        ├──< attempts >── tests ──< questions
```

- **`users`** — name, email (UNIQUE), bcrypt hash, role, daily XP goal
- **`tests`** — title, language, CEFR level, duration
- **`questions`** — a test question *or* a lesson exercise; `type`, prompt, section,
  `options TEXT[]`, answer
- **`attempts`** — one completed test by one user; score, level, `section_scores JSONB`

Five more, added for the learning features in Review III:

- **`units`** and **`lessons`** — the learning path for each language
- **`lesson_progress`** — which lessons a user finished, with their best accuracy
- **`xp_events`** — one row per bit of XP earned
- **`review_items`** — a user's mistakes, in spaced-repetition boxes

The full ER diagram is in [docs/system_design.md](docs/system_design.md#6-er-diagram)
and the learning tables are explained in [docs/features.md](docs/features.md).

### Key column choices

| Column                    | Type          | Why                                                        |
| ------------------------- | ------------- | ---------------------------------------------------------- |
| `id`                      | `SERIAL`      | Auto-incrementing integer, PostgreSQL assigns it            |
| `email`                   | `TEXT UNIQUE` | Database-level guarantee of no duplicate accounts           |
| `options`                 | `TEXT[]`      | A list of choices without needing a separate table          |
| `section_scores`          | `JSONB`       | Section names vary per test, so a fixed set of columns fits badly |
| `role`                    | `TEXT DEFAULT 'user'` | New signups are never accidentally admins           |

### Foreign keys and `ON DELETE CASCADE`

```sql
user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE
```

`REFERENCES` means the value must exist in `users.id` — the database rejects an
attempt for a user who does not exist (*referential integrity*).

`ON DELETE CASCADE` means deleting a user automatically deletes their attempts.
Without it, PostgreSQL would refuse to delete a user who has any attempts,
because that would leave orphaned rows.

### `setup-db.js`

```js
await pool.query(fs.readFileSync('./schema.sql', 'utf8'));
```

It reads the SQL file as text and executes it. Every statement uses
`CREATE TABLE IF NOT EXISTS` or `ADD COLUMN IF NOT EXISTS`, so running it again
is harmless, and running it on an older database **upgrades** it by adding only what
is missing.

It then fills in the sample data, adding only what is missing:

```js
if (freshInstall) await seedUsers();                      // admin + student, only on an empty DB
await syncTests();                                        // from seed-tests.js
if (Number(unitCount.count) === 0) await seedLessons();   // from seed-lessons.js
```

`syncTests()` looks each test up by its title and each question by its test and prompt,
and inserts only the ones that are not there yet. So the 7 tests and 78 questions in
`seed-tests.js` can be added to an older database that only had the first 3 tests.

This makes the script **idempotent**: safe to run repeatedly without creating
duplicates. Checking each part separately is what lets an older database pick up new
lessons and test questions while keeping its existing users and results.

### `seed-demo.js` (optional)

`npm run seed-demo` adds 12 sample learners (`...@demo.linguapro.com`, password
`demo1234`) with about four weeks of history: completed lessons, test attempts that slowly
improve, XP on many days, a streak ending today and a few review items. It uses a seeded
random generator, so every run produces the same data. It first deletes any earlier demo
learners (their rows go too, thanks to `ON DELETE CASCADE`), so running it twice never
doubles anything, and `npm run seed-demo -- --remove` only deletes them.

Finally `await pool.end()` closes the pool so the Node process exits. Without it
the script would hang with open connections.

> Note the relative path `'./schema.sql'`. It resolves against the directory you
> ran the command from, which is why you must run `npm run setup-db` from inside
> `backend/`.

---

## 11. Security decisions

Things you can point to if asked "how is this secure?":

1. **Passwords are hashed with bcrypt**, salted, never stored or returned in
   plain text. `SELECT` statements that return user data list columns explicitly
   so the hash cannot leak.
2. **Every query uses `$n` parameters**, so SQL injection is not possible.
3. **Correct answers are never sent to the browser** during a test, and scoring
   happens server-side, so scores cannot be tampered with from DevTools.
4. **Login failures give an identical message** whether the email or the password
   was wrong, preventing user enumeration.
5. **Role checks happen on the server.** Hiding the admin link in the React
   sidebar is only cosmetic — `requireAdmin` is the actual protection. Even if
   someone types `/admin/questions` directly, the API refuses.
6. **The error handler hides internals.** Database errors often contain table
   names, column names, or query fragments; those go to the server log, and the
   browser gets a generic message.
7. **Tokens expire after 7 days**, limiting the damage from a stolen token.
8. **Login and sign-up are rate-limited** to 20 attempts per 15 minutes per IP,
   so passwords cannot be brute-forced.
9. **Locked lessons are refused by the server** (403), and lesson answers are
   re-graded on the server however the browser was tampered with.
10. **The answer-check endpoint cannot leak test answers**: it only accepts lesson
    exercises and questions already in the learner's own review queue.

### Honest limitations (good to mention before an examiner does)

- The token lives in `localStorage`, which is readable by JavaScript, so an XSS
  bug would expose it. An `httpOnly` cookie would be safer.
- The login rate limiter keeps its counts in memory, so they reset on restart and
  would not be shared between several servers.
- `JWT_SECRET` falls back to a hardcoded default if `.env` is missing.
- There is no email verification on signup.
- Admin role can only be granted by editing the database directly.

---

## 12. Subtleties worth knowing

**Why `const [user] = await query(...)`**
Array destructuring takes the first row. If there are no rows, `user` is
`undefined` rather than throwing — which is why the checks are written
`if (!user)`.

**Why `return res.status(...)` and not just `res.status(...)`**
`res.json()` does not stop the function. Without `return`, execution continues
and may try to send a second response, causing
`Cannot set headers after they are sent`. The `return` is a guard clause.

**`404` vs empty array**
Fetching a list that has no rows returns `[]` with status 200 — an empty list is
a valid answer. Fetching a single item that does not exist returns 404.

**`res.json()` vs `res.send()`**
`res.json()` serialises the value and sets `Content-Type: application/json`.
The frontend's `api.js` always calls `.json()` on the response, so every route
must return JSON.

**Status codes used here**

| Code | Meaning                | Used when                              |
| ---- | ---------------------- | -------------------------------------- |
| 200  | OK                     | Successful GET/PUT/DELETE              |
| 201  | Created                | Successful POST that created a row     |
| 400  | Bad Request            | Missing or invalid input               |
| 401  | Unauthorized           | Not logged in / bad token              |
| 403  | Forbidden              | Logged in but not an admin             |
| 404  | Not Found              | The requested row does not exist       |
| 500  | Internal Server Error  | Something threw                        |

---

## 13. Learning features (Review III)

Five Duolingo-style features were added in Review III. They are explained in full,
with the algorithms and likely viva questions, in **[docs/features.md](docs/features.md)**.
This section only shows where they live in the backend and how the files divide the work.

| File | What it does |
|---|---|
| `learning.js` | **Pure rules, no database:** answer normalising, Levenshtein similarity, grading, word-tile shuffling, Leitner boxes, streak counting, XP amounts, achievements |
| `progress.js` | **Database helpers:** award XP, record a mistake, move a review item between boxes, gather a user's stats |
| `routes/learn.js` | `/api/learn/...`: learning path, lessons, instant answer check, lesson completion, review sessions |
| `routes/stats.js` | adds `/api/progress`, `/api/progress/goal`, `/api/leaderboard/weekly` |
| `seed-lessons.js` | the course content: 16 lessons in 5 languages |
| `seed-tests.js` | the proficiency tests: 7 tests, 78 questions, all 5 languages |
| `seed-demo.js` | optional demo learners with four weeks of history (`npm run seed-demo`) |
| `tests/learning.test.js` | unit tests for `learning.js`, run with `npm test` |

**Why split `learning.js` from `progress.js`?** `db.js` stops the process if
`DATABASE_URL` is missing, so any file that imports it cannot be unit-tested without a
database. Keeping the rules in a file with no database import means `npm test` runs
anywhere, including in CI, in under a second.

**Two endpoints for one lesson.** `POST /exercises/:id/check` gives instant feedback
for one answer. `POST /lessons/:id/complete` re-grades every answer and is the only one
that saves progress and awards XP, so nothing the browser does during the lesson can
change the result.

---

## Quick reference

| File                    | Lines | Responsibility                                   |
| ----------------------- | ----- | ------------------------------------------------ |
| `server.js`             | ~57   | Start Express, middleware, rate limit, mount routers |
| `db.js`                 | ~18   | Connection pool + `query()` helper               |
| `auth.js`               | ~37   | `createToken`, `requireLogin`, `requireAdmin`    |
| `learning.js`           | ~183  | grading, Leitner, streak, XP, achievements (pure) |
| `progress.js`           | ~101  | XP, review queue and stats in the database       |
| `routes/auth.js`        | ~59   | register / login / me                            |
| `routes/learn.js`       | ~243  | path, lessons, check, complete, review           |
| `routes/tests.js`       | ~191  | tests, questions, submit, scoring                |
| `routes/questions.js`   | ~121  | admin CRUD on questions and exercises            |
| `routes/stats.js`       | ~227  | dashboard, progress, leaderboards, admin stats + analytics |
| `schema.sql`            | ~103  | table definitions                                |
| `setup-db.js`           | ~147  | create / upgrade tables + insert sample data     |
| `seed-lessons.js`       | ~254  | lesson content                                   |
| `seed-tests.js`         | ~202  | 7 proficiency tests, 78 questions                |
| `seed-demo.js`          | ~161  | optional demo learners with history              |
| `tests/learning.test.js`| ~97   | unit tests                                       |

See **[explain_frontend.md](explain_frontend.md)** for the React side.
