# How the Frontend Works

A detailed walkthrough of the React + Vite + Tailwind application in `frontend/`.

This document explains *why* each piece exists and *how* the parts fit together,
so you can answer questions about any line of it.

---

## Table of contents

1. [The big picture](#1-the-big-picture)
2. [How the app boots](#2-how-the-app-boots)
3. [`vite.config.js` — the dev server and the proxy](#3-viteconfigjs--the-dev-server-and-the-proxy)
4. [`api.js` — every call to the backend](#4-apijs--every-call-to-the-backend)
5. [`AuthContext.jsx` — who is logged in](#5-authcontextjsx--who-is-logged-in)
6. [`App.jsx` — routing and route protection](#6-appjsx--routing-and-route-protection)
7. [`Layout.jsx` — the shell and dark mode](#7-layoutjsx--the-shell-and-dark-mode)
8. [The standard page pattern](#8-the-standard-page-pattern)
9. [`TakeTest.jsx` — the most complex page](#9-taketestjsx--the-most-complex-page)
10. [`Charts.jsx` — drawing without a chart library](#10-chartsjsx--drawing-without-a-chart-library)
11. [`AdminQuestions.jsx` — one form for add and edit](#11-adminquestionsjsx--one-form-for-add-and-edit)
12. [Styling with Tailwind](#12-styling-with-tailwind)
13. [React concepts used in this project](#13-react-concepts-used-in-this-project)
14. [Subtleties worth knowing](#14-subtleties-worth-knowing)
15. [Learning features (Review III)](#15-learning-features-review-iii)

---

## 1. The big picture

The frontend is a **single-page application (SPA)**. The browser downloads one
HTML file and one JavaScript bundle, and from then on React swaps the content on
screen. Clicking a link does not request a new page from a server — JavaScript
rewrites the DOM and updates the address bar.

All data comes from the Express API as JSON.

```
frontend/src/
├── main.jsx          entry point — mounts React into the page
├── App.jsx           every route, and the login guard
├── api.js            the only file that calls fetch()
├── speech.js         text-to-speech and speech recognition helpers
├── AuthContext.jsx   holds the logged-in user for the whole app
├── index.css         Tailwind + the shared .card / .btn classes
├── components/
│   ├── Layout.jsx          sidebar + top bar (streak/XP chip), wraps logged-in pages
│   ├── ExercisePlayer.jsx  plays lesson and review exercises
│   ├── TodayStats.jsx      streak, daily goal, XP and reviews due
│   └── Charts.jsx          line chart, bar list and column chart, hand-drawn
└── pages/            one file per screen (14 files)
```

The dependency direction is one-way and worth stating:

```
pages  ──use──>  api.js, AuthContext, components
```

Pages never import each other. `api.js` knows nothing about React. That keeps
each file readable on its own.

---

## 2. How the app boots

### Step 1 — `index.html`

```html
<div id="root"></div>
<script type="module" src="/src/main.jsx"></script>
```

That is the whole body. An empty `<div>` for React to fill, and the entry script.

### Step 2 — `main.jsx`

```jsx
if (localStorage.getItem('theme') === 'dark') {
  document.documentElement.classList.add('dark');
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
```

**The theme line runs before React renders.** That is deliberate. If dark mode
were applied inside a component, the page would paint white first and then flip
to dark — a visible flash on every reload. Setting the class on `<html>` before
the first render avoids it.

**The three wrappers**, outermost first:

- **`React.StrictMode`** — a development-only helper. It deliberately runs
  effects twice to surface bugs (see [subtleties](#14-subtleties-worth-knowing)).
  It disappears in the production build.
- **`BrowserRouter`** — enables URL-based routing. It must be outside anything
  using `useNavigate` or `<Link>`.
- **`AuthProvider`** — makes the logged-in user available everywhere. It is
  inside `BrowserRouter` because it does not need routing, but `App` needs both.

### Step 3 — `App.jsx` matches the URL and renders a page.

---

## 3. `vite.config.js` — the dev server and the proxy

```js
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
});
```

### What the proxy solves

The React app runs on port 3000; the API runs on port 5000. Different port means
a **different origin**, and browsers block cross-origin requests by default.

The proxy makes the browser think everything is on one origin. When the app
fetches `/api/tests`, the request goes to `localhost:3000/api/tests`, and Vite
forwards it to `localhost:5000/api/tests` behind the scenes. As far as the
browser is concerned, no cross-origin request happened.

This is why `api.js` uses relative paths like `/api/tests` instead of the full
`http://localhost:5000/api/tests`. It also means you can change the backend port
in one place instead of across every page.

(The backend also has `cors()` enabled as a belt-and-braces measure, and so it
still works if you call it directly, e.g. from Postman.)

### What `plugins: [react()]` does

It enables **JSX** (so `<div>` in a `.jsx` file compiles to
`React.createElement`) and **hot module replacement**, so saving a file updates
the browser instantly without losing your place.

---

## 4. `api.js` — every call to the backend

```js
const BASE_URL = import.meta.env.VITE_API_URL || '';

async function request(path, options = {}) {
  const token = getToken();

  const response = await fetch(BASE_URL + '/api' + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

export const api = {
  get:    (path)       => request(path),
  post:   (path, body) => request(path, { method: 'POST',   body: JSON.stringify(body) }),
  put:    (path, body) => request(path, { method: 'PUT',    body: JSON.stringify(body) }),
  delete: (path)       => request(path, { method: 'DELETE' }),
};
```

Every network call in the app goes through this one function. Four details matter.

### 1. The token is attached automatically

```js
...(token ? { Authorization: `Bearer ${token}` } : {})
```

This is conditional object spreading: if `token` exists, spread
`{ Authorization: ... }` into the headers; otherwise spread `{}`, adding nothing.
No page ever has to remember to send the token — it happens here, once.

### 2. Errors become thrown exceptions

`fetch()` does **not** throw on a 401 or 500. It only rejects if the network
itself fails. So a naive `fetch` would treat an error response as success and
try to render error JSON as data.

Checking `response.ok` (true for status 200–299) and throwing converts HTTP
errors into normal JavaScript exceptions, so pages can use `.catch()`:

```js
api.get('/dashboard').then(setData).catch((err) => setError(err.message));
```

And `data.error` is the exact message the backend sent — so
`{"error": "That email is already registered"}` is what the user sees on the
signup form.

### 3. `.catch(() => ({}))` on the JSON parse

Some responses have no body — `204 No Content`, or a crash that returns HTML.
`response.json()` throws on an empty or non-JSON body. Falling back to `{}`
means the code continues to the `response.ok` check and reports a sensible
error instead of a confusing `Unexpected end of JSON input`.

### 4. `import.meta.env`

Vite's way of reading environment variables (Node's `process.env` does not exist
in a browser). Only variables prefixed **`VITE_`** are exposed to the frontend —
a safety feature, so server secrets are not accidentally bundled into
JavaScript that anyone can read. Here it is normally empty, so the proxy handles
routing.

---

## 5. `AuthContext.jsx` — who is logged in

### The problem it solves

The logged-in user is needed by the layout (to show the name), the dashboard, and
the route guard. Passing it down manually through every component
(*prop drilling*) would be tedious. **Context** lets any component read it
directly.

### The three pieces

```jsx
const AuthContext = createContext(null);              // 1. create the channel

export function AuthProvider({ children }) {          // 2. provide the value
  ...
  return <AuthContext.Provider value={{ user, loading, login, register, logout }}>
    {children}
  </AuthContext.Provider>;
}

export function useAuth() {                           // 3. read the value
  return useContext(AuthContext);
}
```

Any component can now call `const { user, logout } = useAuth();`.

### Restoring the session on reload

```jsx
useEffect(() => {
  if (!localStorage.getItem('token')) {
    setLoading(false);
    return;
  }
  api.get('/auth/me')
    .then(setUser)
    .catch(() => localStorage.removeItem('token'))
    .finally(() => setLoading(false));
}, []);
```

React state lives in memory, so a page refresh wipes it. But the token survives
in `localStorage`. On startup the app asks the backend "who does this token
belong to?" and restores the user.

- The `[]` dependency array means this runs **once** on mount.
- If the token is expired or invalid, `/auth/me` returns 401, `api.js` throws,
  and the `.catch` deletes the dead token.
- `.finally()` sets `loading = false` either way.

### Why the `loading` flag is essential

Without it there is a race condition. On reload, `user` starts as `null` while
the `/auth/me` request is still in flight. The route guard would see `null`,
conclude "not logged in", and redirect to `/login` — **kicking out a logged-in
user on every refresh.**

`loading` says "I do not know yet". The guard shows a loading message and only
decides once the answer arrives.

### login / register / logout

```jsx
async function login(email, password) {
  const data = await api.post('/auth/login', { email, password });
  localStorage.setItem('token', data.token);
  setUser(data.user);
}
```

Save the token (so it survives reloads) and set the user (so the UI updates
immediately). `logout()` does the reverse. Note these functions `await` and do
not catch — errors propagate to the form, which displays them.

---

## 6. `App.jsx` — routing and route protection

### Route groups

```jsx
<Routes>
  {/* Public */}
  <Route path="/" element={<Home />} />
  <Route path="/login" element={<Login />} />
  <Route path="/signup" element={<Signup />} />

  {/* Logged-in, wrapped in the sidebar layout */}
  <Route element={<Protected><Layout /></Protected>}>
    <Route path="/dashboard" element={<Dashboard />} />
    <Route path="/tests" element={<Tests />} />
    <Route path="/tests/:id" element={<TakeTest />} />
    ...
  </Route>

  {/* Admin only */}
  <Route element={<Protected adminOnly><Layout /></Protected>}>
    <Route path="/admin" element={<AdminDashboard />} />
    <Route path="/admin/analytics" element={<AdminAnalytics />} />
    <Route path="/admin/questions" element={<AdminQuestions />} />
  </Route>

  <Route path="*" element={<NotFound />} />
</Routes>
```

The middle two `<Route>` elements have **no `path`** — they are *layout routes*.
They exist purely to wrap their children in `<Protected>` and `<Layout>`. This
means the guard and the sidebar are written **once** instead of on every page.

Inside `Layout.jsx`, `<Outlet />` marks where the matched child page renders:

```
Protected  ->  Layout  ->  <Outlet />  ->  Dashboard
```

`path="*"` is the catch-all for unmatched URLs, so it must be last.

### The `Protected` component

```jsx
function Protected({ children, adminOnly = false }) {
  const { user, loading } = useAuth();

  if (loading) return <p className="p-10 text-center text-slate-500">Loading...</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (adminOnly && user.role !== 'admin') return <Navigate to="/dashboard" replace />;

  return children;
}
```

Three checks in a deliberate order:

1. **Still checking?** Show a message. (This is the race condition from section 5.)
2. **Not logged in?** Redirect to login.
3. **Not an admin on an admin page?** Redirect to the dashboard rather than
   login — they *are* logged in, just not permitted.

`<Navigate>` is a component that redirects when rendered. `replace` swaps the
current history entry instead of adding one, so the browser Back button does not
bounce the user into a redirect loop.

> **This is convenience, not security.** All three checks run in the browser, and
> anyone can edit browser JavaScript. Real protection is `requireAdmin` in the
> backend. This guard exists so users see a sensible page, not to keep anyone
> out.

### `:id` route parameters

```jsx
<Route path="/tests/:id" element={<TakeTest />} />
```

`:id` matches any value and makes it readable inside the page:

```jsx
const { id } = useParams();   // "/tests/3" -> id === "3"
```

Note `id` is a **string**, because it came from a URL. That is fine here since it
is only interpolated back into a request path.

---

## 7. `Layout.jsx` — the shell and dark mode

### The responsive sidebar

```jsx
<aside className={`fixed inset-y-0 left-0 z-40 w-64 ... transition-transform
  lg:translate-x-0 ${menuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
```

One element behaves differently at two screen sizes:

- **Mobile:** `-translate-x-full` pushes it fully off-screen to the left. The
  hamburger button sets `menuOpen`, switching to `translate-x-0` to slide it in.
  `transition-transform` animates the slide.
- **Desktop:** `lg:translate-x-0` overrides both, pinning it open. The `lg:`
  prefix applies from 1024px up, and because it comes later it wins.

The main content uses `lg:pl-64` — left padding equal to the sidebar width — so
the sidebar (which is `fixed`, and therefore outside normal document flow) does
not overlap it.

### Active link highlighting

```jsx
function linkClass({ isActive }) {
  return `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
    isActive ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100 ...'
  }`;
}
```

`NavLink` (unlike `Link`) can take a **function** for `className` and passes it
`{ isActive }` based on whether its `to` matches the current URL. React Router
tracks which page you are on, so no manual comparison is needed.

By default the match is a **prefix** match, so "Tests" stays highlighted on
`/tests/3` — which is what we want. It caused a bug in the admin links, though:
`/admin` also matched `/admin/questions`, so both admin links lit up at once. The
admin links pass `end`, which makes `NavLink` match the exact path only.

### The streak / XP chip

The top bar shows the learner's streak and total XP from `GET /api/progress`. It is
re-fetched whenever the URL changes, and also when the lesson or review page fires a
`progress-changed` event after saving:

```jsx
useEffect(() => {
  function refresh() { api.get('/progress').then(setProgress) ... }
  refresh();
  window.addEventListener('progress-changed', refresh);
  return () => window.removeEventListener('progress-changed', refresh);
}, [location.pathname]);
```

The event is needed because finishing a lesson does not change the URL, so without it
the chip would stay out of date until the learner navigated somewhere else. The cleanup
function removes the listener, so it is never added twice.

### Dark mode

```jsx
const [dark, setDark] = useState(localStorage.getItem('theme') === 'dark');

function toggleTheme() {
  const next = !dark;
  setDark(next);
  localStorage.setItem('theme', next ? 'dark' : 'light');
  document.documentElement.classList.toggle('dark', next);
}
```

Three things happen together: React state updates (so the icon swaps between sun
and moon), the choice is persisted, and the `dark` class is toggled on `<html>`.

That last one is what actually restyles the page. `tailwind.config.js` sets
`darkMode: 'class'`, which makes every `dark:` utility activate only inside an
element with the `dark` class. Putting it on `<html>` covers everything:

```jsx
<div className="bg-white dark:bg-slate-800">
```

This reads the value from `localStorage` in `useState`, which is why the toggle
shows the correct icon after a reload — and `main.jsx` applies the class itself
before render to prevent a flash.

### Conditional admin links

```jsx
{user.role === 'admin' && (
  <>
    <p className="...">Admin</p>
    {adminLinks.map(...)}
  </>
)}
```

`condition && <jsx>` renders the JSX only when the condition is true (React
ignores `false`). `<>...</>` is a **fragment** — it groups elements without
adding a wrapper `<div>`.

Again: cosmetic. Hiding the link does not protect the route.

---

## 8. The standard page pattern

Most pages follow the same three-state shape. `Leaderboard.jsx`, which loads two
lists (the weekly league and best scores), shortened:

```jsx
export default function Leaderboard() {
  const [weekly, setWeekly] = useState([]);
  const [scores, setScores] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/leaderboard/weekly').then(setWeekly).catch((err) => setError(err.message));
    api.get('/leaderboard').then(setScores).catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="text-red-600">{error}</p>;

  return ( ... );
}
```

The pattern is:

1. **State** for the data and for any error.
2. **`useEffect(..., [])`** to fetch once when the page mounts.
3. **Early returns** for the error and loading cases.
4. **The real JSX** last, once data is available.

Pages that need an object rather than a list start at `null` so they can tell
"not loaded yet" from "loaded but empty":

```jsx
const [data, setData] = useState(null);
...
if (!data) return <p className="text-slate-500">Loading your dashboard...</p>;
```

With `useState([])` you could not distinguish those two cases.

### Why `.then(setWeekly)` works

It is shorthand for `.then(data => setWeekly(data))` — the promise resolves with
the parsed JSON, which is passed straight to the setter.

### Guarding against empty data

```jsx
{entries.length === 0 ? (
  <p>Nobody has finished a test yet.</p>
) : (
  <table>...</table>
)}
```

Every list page has one of these. Without it, a new install shows a table with
headers and no rows, which looks broken.

### `key` on mapped elements

```jsx
{entries.map((entry, index) => (
  <tr key={`${tab}-${index}`}>...</tr>
))}
```

React needs a stable, unique `key` per item to track which is which when the list
changes. Elsewhere it is `key={attempt.id}` — a database id is the ideal key.

The leaderboard originally used `key={entry.name}`. That broke as soon as two learners
had the same name: React warned about duplicate keys and could drop a row. The API
doesn't send user ids for the public leaderboard, and the rows are a fixed ranked list,
so the rank is a safe key here.

---

## 9. `TakeTest.jsx` — the most complex page

This page is a small **state machine**. Eight pieces of state:

```jsx
const [test, setTest] = useState(null);           // the test record
const [questions, setQuestions] = useState([]);   // all questions
const [step, setStep] = useState(0);              // which question we are on
const [answers, setAnswers] = useState({});       // { questionId: chosenOption }
const [writing, setWriting] = useState('');       // the writing answer
const [secondsLeft, setSecondsLeft] = useState(null);
const [submitting, setSubmitting] = useState(false);
const [error, setError] = useState('');
```

### Loading two things at once

```jsx
useEffect(() => {
  Promise.all([api.get(`/tests/${id}`), api.get(`/tests/${id}/questions`)])
    .then(([testData, questionData]) => {
      setTest(testData);
      setQuestions(questionData);
      setSecondsLeft(testData.duration_minutes * 60);
    })
    .catch((err) => setError(err.message));
}, [id]);
```

`Promise.all` fires both requests **in parallel** and waits for both. Two
sequential `await`s would take twice as long. The array destructuring in `.then`
unpacks the results in the same order they were passed.

The timer is initialised here because it depends on `duration_minutes`, which is
only known once the test loads. All three setters run in one callback, so React
batches them into a single re-render.

### The timer — and why it has no dependency array

```jsx
useEffect(() => {
  if (secondsLeft === null || submitting) return;

  if (secondsLeft <= 0) {
    handleSubmit();
    return;
  }

  const timer = setTimeout(() => setSecondsLeft(secondsLeft - 1), 1000);
  return () => clearTimeout(timer);
});
```

Note there is **no second argument** to `useEffect`. That means it runs after
*every* render. That looks like a mistake but is intentional here, and it is the
subtlest code in the project.

**How it loops:** the effect schedules a one-second timeout. When it fires,
`setSecondsLeft` triggers a re-render. The effect runs again, schedules the next
timeout. One tick per second, indefinitely.

**Why not `setInterval` with `[]`?** Because of stale closures. An effect with
`[]` captures the values from the first render forever. When the timer hit zero
and called `handleSubmit()`, that function would see `answers` and `writing` as
they were at mount — `{}` and `''` — and **submit an empty test**. Running the
effect every render means `handleSubmit` is always the current one, closing over
the latest answers.

**Why the cleanup function matters:** `return () => clearTimeout(timer)` cancels
the pending timeout before the next effect run. Without it, every render would
add another timer and the countdown would accelerate.

**The two guards:** `secondsLeft === null` stops the timer running before the
test has loaded. `submitting` stops it firing again during submission.

(This trades a little efficiency — an effect teardown per render — for
correctness. A production app would use a ref to hold the latest submit handler,
but that is harder to read.)

### Deriving values instead of storing them

```jsx
const mcqQuestions = questions.filter((q) => q.section !== 'Writing');
const writingQuestion = questions.find((q) => q.section === 'Writing');
const onWritingStep = step >= mcqQuestions.length;
const currentQuestion = mcqQuestions[step];
```

These are recomputed on every render rather than kept in state. That is the right
call: they are fully determined by `questions` and `step`. Storing them in state
would mean four more things to keep in sync — a classic source of bugs where the
displayed question does not match the step counter.

The page shows multiple-choice questions for steps `0 … mcqQuestions.length - 1`,
then the writing task.

### Auto-progression

```jsx
function chooseAnswer(questionId, option) {
  setAnswers({ ...answers, [questionId]: option });
  setTimeout(() => setStep((current) => current + 1), 350);
}
```

`{ ...answers, [questionId]: option }` builds a **new** object with the existing
answers plus the new one. React state must never be mutated directly — assigning
`answers[questionId] = option` would not trigger a re-render, because the object
reference would be unchanged.

`[questionId]` in braces is a *computed property name*: it uses the variable's
value as the key, not the literal string `"questionId"`.

The 350 ms delay lets the user see their choice highlighted before advancing.
Note `setStep((current) => current + 1)` uses the **updater form**, which reads
the freshest value — important inside a `setTimeout`, where `step` from the
current render may be stale.

### Preventing a double submit

```jsx
async function handleSubmit() {
  if (submitting) return;
  setSubmitting(true);

  try {
    const attempt = await api.post(`/tests/${id}/submit`, { answers, writing });
    navigate(`/results/${attempt.id}`);
  } catch (err) {
    setError(err.message);
    setSubmitting(false);
  }
}
```

The `if (submitting) return;` guard matters because there are two ways to submit
— clicking *Finish test* and the timer expiring — and they could coincide.
Without the guard the user would get two attempt rows.

`setSubmitting(false)` appears only in the `catch`. On success we navigate away,
so re-enabling the button is pointless (and setting state on an unmounting
component is pointless work).

The backend returns the created attempt, so `attempt.id` gives us the URL to
redirect to.

### The word counter

```jsx
const wordCount = writing.trim().split(/\s+/).filter(Boolean).length;
```

Recomputed on every keystroke. Because `writing` is a controlled input,
every character typed causes a re-render, so the count is always current.

`.trim()` removes surrounding whitespace, `split(/\s+/)` splits on runs of
whitespace, `.filter(Boolean)` drops empty strings. The backend uses the
identical expression, so the count you see matches the one used for scoring.

### The timer display

```jsx
const minutes = Math.floor(secondsLeft / 60);
const seconds = String(secondsLeft % 60).padStart(2, '0');
```

`padStart(2, '0')` turns `7` into `"07"`, so it reads `3:07` rather than `3:7`.

The clock also turns red under a minute:

```jsx
secondsLeft < 60 ? 'bg-red-100 text-red-700' : 'bg-brand-50 text-brand-700'
```

### The progress bar

```jsx
<div style={{ width: `${(step / totalSteps) * 100}%` }} />
```

An inline `style` is used rather than a Tailwind class because the width is a
computed value. Tailwind generates classes at build time by scanning your source,
so it cannot produce a class for a number only known at runtime.

---

## 10. `Charts.jsx` — drawing without a chart library

The original project pulled in Recharts (and the plan mentioned Chart.js). Both
charts here are about 30 lines of plain SVG instead.

### The line chart

```jsx
const width = 600;
const height = 200;

const coords = points.map((point, i) => ({
  ...point,
  x: points.length === 1 ? width / 2 : (i / (points.length - 1)) * (width - 40) + 20,
  y: height - 20 - (point.score / 100) * (height - 40),
}));

const path = coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
```

**The x calculation** spreads points evenly. `i / (points.length - 1)` gives a
fraction from 0 to 1; multiplying by `width - 40` and adding `20` leaves a 20px
margin each side. The `points.length === 1` special case avoids dividing by zero
for a single point.

**The y calculation** inverts the scale. In SVG, y increases *downward*, but a
higher score should appear *higher*. Subtracting from `height - 20` flips it, so
score 100 lands near the top and 0 near the bottom.

**The path string** uses SVG path commands: `M` = move to (pen up), `L` = line to
(pen down). The result looks like `M 20 60 L 136 45 L 252 80`.

The `viewBox="0 0 600 200"` with `className="w-full"` makes it scale to any
container while the internal coordinate system stays fixed at 600×200 — so the
maths never has to know the real pixel size.

### The bar list

```jsx
<div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700">
  <div className="h-full rounded-full bg-brand-500" style={{ width: `${score}%` }} />
</div>
```

A grey track with a coloured bar inside, width set as a percentage. Simpler than
a chart library and does the job for a 0–100 score.

Both components handle the empty case first:

```jsx
if (points.length === 0) {
  return <p className="py-10 text-center text-sm text-slate-500">No scores yet.</p>;
}
```

Without this, `Math.max()` of an empty array and a division by zero would produce
`NaN` in the SVG coordinates and the chart would vanish silently.

---

## 11. `AdminQuestions.jsx` — one form for add and edit

This page handles create, read, update and delete with a single form. The trick
is one piece of state:

```jsx
const [editingId, setEditingId] = useState(null);
```

`null` means "adding new"; a number means "editing that question". Everything
else follows from it:

```jsx
function startAdd() {
  setForm(emptyForm);      // blank fields
  setEditingId(null);
  setShowForm(true);
}

function startEdit(question) {
  setForm({ ...question converted to form shape... });
  setEditingId(question.id);
  setShowForm(true);
}
```

And on submit:

```jsx
if (editingId) {
  await api.put(`/questions/${editingId}`, payload);
} else {
  await api.post('/questions', payload);
}
```

The heading and button label read from the same flag, so there is one form, not
two:

```jsx
<h2>{editingId ? 'Edit question' : 'New question'}</h2>
```

### Converting between database shape and form shape

The database stores `options` as an array; a textarea holds a string. So there is
a conversion each way:

```jsx
// database -> form
options: question.options.join('\n'),

// form -> database (only multiple choice has options)
options: form.type === 'mcq' ? form.options.split('\n').map((o) => o.trim()).filter(Boolean) : [],
```

`.trim()` removes stray spaces per line and `.filter(Boolean)` drops blank lines,
so a trailing newline does not create an empty option.

Note also `question.audio_url` and `question.lesson_id` (snake_case, from PostgreSQL)
become `audioUrl` and `lessonId` (camelCase) in the form, matching what the API expects
in the body.

### Refetching after a change

```jsx
await api.put(...);
setShowForm(false);
loadQuestions();
```

Rather than trying to patch the local array to match what the server did, the
page just re-fetches. Slightly more network traffic, far fewer bugs — the list
cannot drift out of sync with the database.

### Filters driving a refetch

```jsx
useEffect(() => {
  loadQuestions();
}, [filters]);
```

Because `filters` is in the dependency array, changing a dropdown triggers a new
request automatically. The query string is built with `URLSearchParams`, which
handles escaping:

```jsx
const params = new URLSearchParams();
for (const [key, value] of Object.entries(filters)) {
  if (value) params.set(key, value);
}
setQuestions(await api.get(`/questions?${params}`));
```

Empty filters are skipped entirely, so the backend sees no parameter and returns
everything.

### Conditional form fields

```jsx
const isMcq = form.type === 'mcq';
const needsOptions = isMcq && form.section !== 'Writing';

{needsOptions && ( ...options textarea... )}
{(needsOptions || !isMcq) && ( ...answer field, labelled per type... )}
{isMcq && form.section === 'Listening' && ( ...audio URL field... )}
```

The form adapts as the **Type** and **Section** dropdowns change:
- Multiple choice needs options and a correct answer (one of the options).
- Writing questions in tests have no options or stored answer.
- The other exercise types only need an answer, and its label explains what it means
  for that type: "Missing word(s)", "Correct sentence", "Sentence the browser reads
  out" or "Sentence the learner must say".

The **Belongs to test** and **Belongs to lesson** dropdowns decide where the question
appears. The lesson list comes from `GET /api/questions/lessons`.

---

## 12. Styling with Tailwind

### How Tailwind works

Instead of writing CSS in a separate file, you compose utility classes in the
markup:

```jsx
<div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
```

Each class sets one property. At build time Tailwind scans the files listed in
`tailwind.config.js`:

```js
content: ['./index.html', './src/**/*.{js,jsx}'],
```

and includes **only the classes it actually finds**. That is why the built CSS is
about 20 KB rather than megabytes.

> A consequence: Tailwind cannot see class names you build dynamically at
> runtime. `` className={`bg-${color}-500`} `` will not work, because that string
> never appears literally in the source. Where a value is computed, this project
> uses inline `style` instead (the progress bar and chart bars).

### The shared component classes

Repeating the same 12 utilities on every card gets noisy, so `index.css` defines
a few reusable classes:

```css
@layer components {
  .card {
    @apply rounded-xl border border-slate-200 bg-white p-6 shadow-sm
           dark:border-slate-700 dark:bg-slate-800;
  }

  .btn-primary {
    @apply btn bg-brand-600 text-white hover:bg-brand-700;
  }
}
```

`@apply` inlines other utilities into a custom class. Now pages just write
`className="card"`. Note `.btn-primary` applies `btn` itself, so the shared
button layout lives in one place.

There are six of these: `.card`, `.btn`, `.btn-primary`, `.btn-secondary`,
`.btn-danger`, `.input`, `.label`. They cover most of the UI, which is why the
page files stay readable.

### The colour palette

```js
colors: {
  brand:  { 50: '#eef4ff', 100: '#dbe6ff', 500: '#3b6fe0', 600: '#2f59c4', 700: '#26469b', 900: '#172a5e' },
  accent: { 100: '#ede9fe', 500: '#7c5cf0', 600: '#6841dd' },
}
```

Defining `brand` and `accent` means writing `bg-brand-600` instead of a raw hex
value, and changing the whole theme means editing one file. This is the
blue/white/purple palette from the project requirements.

### Responsive design

Tailwind is mobile-first: an unprefixed class applies at all sizes, and prefixes
apply from that breakpoint **up**.

```jsx
<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
```

One column on phones, two from 640px, four from 1024px. Tables get
`min-w-[500px]` inside an `overflow-x-auto` wrapper so they scroll sideways on a
phone instead of squashing.

---

## 13. React concepts used in this project

A quick reference of the hooks and patterns, with where to find each.

| Concept | What it does | Example |
| ------- | ------------ | ------- |
| `useState` | Holds a value that triggers a re-render when changed | every page |
| `useEffect` | Runs code after render — used for fetching | every page |
| `useContext` | Reads a value provided higher up the tree | `useAuth()` |
| `useParams` | Reads `:id` from the URL | `TakeTest.jsx` |
| `useNavigate` | Redirects in code | after login, after submit |
| Controlled input | React state is the single source of truth for a field | every form |
| Conditional render | `cond && <jsx>` or a ternary | admin links, empty states |
| Derived state | Compute from existing state instead of storing it | `mcqQuestions` |
| Lists + `key` | Render an array, with a stable identity per item | every table |

### Controlled inputs

```jsx
<input value={email} onChange={(e) => setEmail(e.target.value)} />
```

The input's displayed value comes from state, and typing updates that state,
which re-renders with the new value. The loop feels circular but it means state
and screen can never disagree — and it is why the word counter is always accurate.

Leaving out `onChange` would make the field appear frozen, because the value
would be pinned to an unchanging state variable.

### Dependency arrays

| Written | Runs |
| ------- | ---- |
| `useEffect(fn, [])` | once, on mount |
| `useEffect(fn, [id])` | on mount, and whenever `id` changes |
| `useEffect(fn)` | after every render |

All three appear in this project: `[]` in `AuthContext`, `[id]` in `TakeTest`'s
loader, `[filters]` in `AdminQuestions`, and no array in `TakeTest`'s timer.

---

## 14. Subtleties worth knowing

**StrictMode double-invokes effects in development.**
React 18's `StrictMode` deliberately mounts, unmounts and remounts components in
dev, so effects run twice. If you see two identical requests in the Network tab,
that is why — it does not happen in the production build. It is a feature: it
surfaces effects that are missing cleanup.

**`localStorage` is synchronous and string-only.**
`localStorage.getItem` returns a string or `null`, never a number or boolean.
Hence `localStorage.getItem('theme') === 'dark'` rather than a truthiness check.

**`navigate()` vs `<Link>`.**
`<Link>` for something the user clicks; `navigate()` for redirecting from code
after an action completes. Both update the URL without a page reload. Using a
plain `<a href>` would reload the whole app and lose all state.

**Why `:id` is a string.**
URLs are text. `useParams()` gives `"3"`, not `3`. It is only interpolated into
request paths here so it never matters, but `id === 3` would be `false`.

**Snake_case vs camelCase.**
PostgreSQL columns are `snake_case`, so API responses contain `duration_minutes`,
`cefr_level`, `completed_at`, `audio_url`. The frontend reads them as-is rather
than converting — so you will see both conventions in the JSX, and that is
expected, not an inconsistency to fix.

**Dates arrive as strings.**
JSON has no date type, so `completed_at` is an ISO string. Every display wraps it:
`new Date(attempt.completed_at).toLocaleDateString()`.

**Refresh on a sub-page needs server support.**
In dev, Vite handles this. If you deploy the `dist/` folder to a static host, you
must configure it to serve `index.html` for all paths — otherwise loading
`/dashboard` directly returns 404, because no such file exists. This is a normal
SPA deployment step.

---

## 15. Learning features (Review III)

The five Duolingo-style features are explained in full, with likely viva questions, in
**[docs/features.md](docs/features.md)**. On the frontend they come down to a few files.

| File | What it does |
|---|---|
| `pages/Learn.jsx` | Language tabs and the zig-zag path of lessons (completed / open / locked) |
| `pages/Lesson.jsx` | Loads one lesson, runs the player, sends the answers, shows the summary |
| `pages/Review.jsx` | Same, for the spaced-repetition review queue |
| `components/ExercisePlayer.jsx` | Shows one exercise at a time, checks it, shows the feedback banner |
| `components/TodayStats.jsx` | Streak, daily goal bar, total XP, reviews due |
| `speech.js` | `speak()` and `listen()` around the browser's Web Speech API |

### One player for lessons and review

`ExercisePlayer` gets a list of exercises and an `onFinish` callback, and knows nothing
about where they came from. `Lesson.jsx` and `Review.jsx` only differ in which URL they
load and which URL they send the answers to. That is why review supports every exercise
type without any extra code.

Inside the player, `ExerciseInput` picks what to draw from `exercise.type`:

| Type | Input |
|---|---|
| `mcq` | option buttons (plus an audio player for listening questions from tests) |
| `fill_blank` | text box |
| `listen_type` | play and slow-play buttons + text box |
| `word_order` | `WordTiles`: tap words into the answer row, tap again to remove |
| `speak` | `SpeakInput`: the sentence, a "hear it first" button and a microphone button |

**Resetting per exercise with `key`.** The player renders
`<ExerciseInput key={exercise.id} ... />`. When the key changes, React throws away the
old component and creates a new one, so state such as the tiles already chosen never
leaks from one exercise into the next.

**One form, Enter everywhere.** The whole player is a `<form>`. Its `onSubmit` checks the
answer the first time and moves on the second time, so pressing Enter works for every
exercise type, like Duolingo.

### Word tiles

```jsx
const [chosen, setChosen] = useState([]); // positions in `tiles`, in the order tapped

function update(next) {
  setChosen(next);
  setAnswer(next.map((i) => tiles[i]).join(' '));
}
```

`chosen` stores **positions**, not words, so a sentence with the same word twice still
works. Used tiles stay in the bank as greyed-out placeholders so the layout doesn't
jump around.

### Speech

```js
export function speak(text, language, rate = 0.9) {
  if (!canSpeak()) return;
  window.speechSynthesis.cancel();                // stop anything still playing
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = LOCALES[language] || 'en-US';  // e.g. 'de-DE' for German
  utterance.rate = rate;                          // 0.5 for the slow button
  window.speechSynthesis.speak(utterance);
}
```

`listen()` wraps `SpeechRecognition` in a Promise that resolves with what the browser
heard. `canSpeak()` and `canListen()` let the player hide the buttons and show
"Can't speak now" in browsers without support.

---

## Quick reference

| File | Lines | Responsibility |
| ---- | ----- | -------------- |
| `main.jsx` | ~21 | Mount React, apply saved theme |
| `App.jsx` | ~80 | All routes, `Protected` guard |
| `api.js` | ~33 | fetch wrapper, attaches the token |
| `speech.js` | ~48 | Text-to-speech and speech recognition |
| `AuthContext.jsx` | ~50 | Logged-in user, login/register/logout |
| `components/Layout.jsx` | ~154 | Sidebar, top bar, streak/XP chip, dark mode toggle |
| `components/ExercisePlayer.jsx` | ~404 | Exercise player and session summary |
| `components/TodayStats.jsx` | ~51 | Streak, daily goal, XP, reviews due |
| `components/Charts.jsx` | ~93 | SVG line chart, bar list, column chart |
| `pages/Home.jsx` | ~104 | Landing page |
| `pages/Login.jsx` / `Signup.jsx` | ~79 / ~92 | Auth forms |
| `pages/Dashboard.jsx` | ~109 | Today row, cards, charts, recent attempts |
| `pages/Learn.jsx` | ~125 | Learning path |
| `pages/Lesson.jsx` | ~71 | One lesson |
| `pages/Review.jsx` | ~71 | Spaced-repetition practice |
| `pages/Tests.jsx` | ~70 | Test list with language filter |
| `pages/TakeTest.jsx` | ~181 | Timer, questions, writing task |
| `pages/Result.jsx` | ~75 | Score, level, section breakdown |
| `pages/Leaderboard.jsx` | ~89 | Weekly league and best scores |
| `pages/Profile.jsx` | ~151 | Account, daily goal, achievements, history |
| `pages/AdminQuestions.jsx` | ~284 | Question bank CRUD for tests and lessons |
| `pages/AdminDashboard.jsx` | ~83 | Platform stats, user list |
| `pages/AdminAnalytics.jsx` | ~150 | Activity, score trend, per-language results, CEFR levels, most-missed questions |
| `pages/NotFound.jsx` | ~11 | 404 page |

See **[explain_backend.md](explain_backend.md)** for the Express and PostgreSQL side.
