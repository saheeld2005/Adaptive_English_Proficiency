# How to Run LinguaPro Assessment

Step-by-step setup for running the project on your own machine.

---

## 1. What you need installed

| Software   | Version   | Check with        |
| ---------- | --------- | ----------------- |
| Node.js    | 18 or newer | `node -v`       |
| npm        | 9 or newer  | `npm -v`        |
| PostgreSQL | 14 or newer | `psql --version` |

Download links:

- Node.js: https://nodejs.org
- PostgreSQL: https://www.postgresql.org/download/

---

## 2. Create the database

Open a terminal and start the PostgreSQL shell:

```bash
psql -U postgres
```

Then create an empty database and quit:

```sql
CREATE DATABASE linguapro;
\q
```

> On Windows you can also do this with pgAdmin: right-click **Databases → Create → Database**, name it `linguapro`.

---

## 3. Set up the backend

Open a terminal in the project folder:

```bash
cd backend
npm install
```

Create the `.env` file by copying the example:

```bash
copy .env.example .env
```

(On macOS/Linux use `cp .env.example .env`.)

Open `backend/.env` and put in your own PostgreSQL password:

```
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/linguapro
JWT_SECRET=any-random-string-you-like
PORT=5000
```

Now create the tables and add the sample data:

```bash
npm run setup-db
```

You should see:

```
Creating / updating tables...
Adding sample users...
Added 7 tests and 78 test questions.
Adding lessons...
  16 lessons added.

Done!
You can log in with:
  Admin   -> admin@linguapro.com / admin123
  Student -> student@linguapro.com / student123
```

> **Already had LinguaPro set up from Review II?** Just run `npm install` and
> `npm run setup-db` again. It adds the new tables, lessons, tests and test questions and
> keeps your existing users and results. Running it twice never duplicates anything.

**Optional, for a demo:** fill the app with 12 sample learners who have about four weeks
of history (tests, lessons, XP, streaks), so the dashboard, leaderboards and admin
statistics have something to show:

```bash
npm run seed-demo
```

Then log in as `aarav.mehta@demo.linguapro.com` / `demo1234` (7-day streak, 6 tests).
Every demo learner uses the password `demo1234`. They all have `@demo.linguapro.com`
addresses, and `npm run seed-demo -- --remove` deletes exactly those and nothing else.

Start the server:

```bash
npm run dev
```

The API now runs at **http://localhost:5000**. Check it by opening
http://localhost:5000/api/health — you should see `{"status":"ok"}`.

**Leave this terminal open.**

---

## 4. Set up the frontend

Open a **second** terminal in the project folder:

```bash
cd frontend
npm install
npm run dev
```

The website now runs at **http://localhost:3000**.

You do not need to configure anything else — Vite forwards every `/api` request
to the backend on port 5000 (see `frontend/vite.config.js`).

---

## 5. Try it out

1. Open http://localhost:3000
2. Click **Sign up** and create an account (or log in with `student@linguapro.com` / `student123`)
3. Go to **Learn**, pick a language and start the first lesson
4. Answer each exercise and press **Check**; get one wrong on purpose
5. After the lesson, open **Practice** to review the mistake
6. Go to **Tests** and take the English test, then look at your result
7. Open **Dashboard** to see your streak, daily goal and score trend

**Listening and speaking exercises** need sound and a microphone. Speech recognition
only works in **Chrome or Edge**; the first time, allow the microphone when the browser
asks. In other browsers, use the "Can't speak now" button to skip.

To see the admin pages, log out and log in as `admin@linguapro.com` / `admin123`.
Two extra links appear in the sidebar: **Admin Stats** and **Questions**.

---

## 6. Running the tests

```bash
cd backend
npm test

cd ../frontend
npm test
```

The backend shows `# pass 9` (unit tests) and the frontend `Tests 40 passed`.

To also run the 50 API tests, create an empty database called `linguapro_test` and point
`TEST_DATABASE_URL` at it before `npm test` in `backend`. Step-by-step instructions and the
full list of tests are in [docs/testing.md](docs/testing.md).

---

## 7. Building for submission

To create the production build of the frontend:

```bash
cd frontend
npm run build
```

The output goes into `frontend/dist/`.

---

## Common problems

**`Too many attempts, please try again in a few minutes`**
Login and sign-up are limited to 20 tries per 15 minutes. Wait, or restart the backend
(the counter resets on restart).

**The microphone button does nothing / "Microphone access is blocked"**
Click the camera/microphone icon in the address bar and allow the microphone, then reload.
Speech recognition does not work in Firefox or Safari.

**`DATABASE_URL is missing`**
You did not create `backend/.env`. Go back to step 3.

**`password authentication failed for user "postgres"`**
The password in `DATABASE_URL` is wrong. Use the password you set when you
installed PostgreSQL.

**`database "linguapro" does not exist`**
You skipped step 2. Create the database first.

**`ECONNREFUSED ::1:5432`**
PostgreSQL is not running. Start the PostgreSQL service
(Windows: Services → `postgresql-x64-16` → Start).

**Frontend loads but every page says "Failed to fetch"**
The backend terminal is not running. Go back to step 3 and run `npm run dev`.

**Port 5000 or 3000 already in use**
Change `PORT` in `backend/.env`, or change `port` in `frontend/vite.config.js`.
If you change the backend port, update the proxy target in `vite.config.js` too.
