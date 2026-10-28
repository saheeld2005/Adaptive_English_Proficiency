# LinguaPro — Hosting and Deployment Plan

How to put LinguaPro on the internet for free, how updates get deployed, and how it could
grow later. The deployment diagram is in [system_design.md](system_design.md#9-deployment-diagram).

---

## 1. Chosen setup

| Part | Host | Why |
|---|---|---|
| Frontend (React build) | **Vercel** | Free static hosting on a global CDN, automatic HTTPS, deploys on every `git push` |
| Backend (Express API) | **Render** web service | Free Node.js hosting, deploys from GitHub, built-in health checks |
| Database (PostgreSQL) | **Neon** | Free managed PostgreSQL, works from anywhere over TLS |
| Source code + CI | **GitHub** + GitHub Actions | Runs `npm test` and the frontend build on every push |

**HTTPS is required**, not just nice to have: browsers only allow microphone access and
speech recognition on `https://` pages (or `localhost`). Vercel and Render both provide
certificates automatically.

> Free-tier limits change over time. Check each provider's current pricing page before
> relying on them.

---

## 2. What the code already does for deployment

| Need | How it is handled |
|---|---|
| Server port chosen by the host | `server.js` uses `process.env.PORT` |
| Frontend calling a different domain | `api.js` prefixes every call with `VITE_API_URL` |
| Only our site may call the API | `server.js` sets CORS to `CLIENT_URL` when it is set |
| Page refresh on `/dashboard` etc. | `frontend/vercel.json` sends every path to `index.html` |
| Correct visitor IP behind the host's proxy | `app.set('trust proxy', 1)`, needed by the rate limiter |
| Password guessing | Login and sign-up are rate-limited (20 tries / 15 min per IP) |
| Upgrading the live database | `npm run setup-db` is safe to re-run; it only adds what is missing |
| Health check for the host | `GET /api/health` returns `{ "status": "ok" }` |

---

## 3. Environment variables

| Variable | Where | Example | Notes |
|---|---|---|---|
| `DATABASE_URL` | Render | `postgresql://user:pass@ep-xxx.neon.tech/linguapro?sslmode=require` | Copied from Neon |
| `JWT_SECRET` | Render | a long random string | Never commit it; changing it logs everyone out |
| `CLIENT_URL` | Render | `https://linguapro.vercel.app` | No trailing slash |
| `VITE_API_URL` | Vercel | `https://linguapro-api.onrender.com` | Read at build time; redeploy after changing it |

`PORT` is set by Render automatically.

---

## 4. Step by step

### Step 1 — Put the code on GitHub

From the `linguapro-simplified` folder:

```bash
git init
git add .
git commit -m "LinguaPro Review III"
```

Then create an empty repository on GitHub and follow its instructions to push. `.gitignore`
already excludes `node_modules`, `dist` and `.env`.

### Step 2 — Create the database (Neon)

1. Create a Neon project and a database called `linguapro`.
2. Copy the connection string. It already ends in `?sslmode=require`, which the `pg`
   driver understands.
3. Create the tables and sample data from your own machine (PowerShell):

```powershell
cd backend
$env:DATABASE_URL="<the Neon connection string>"
npm run setup-db
```

### Step 3 — Deploy the API (Render)

Create a **Web Service** from the GitHub repository with these settings:

| Setting | Value |
|---|---|
| Root directory | `backend` |
| Build command | `npm ci` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Environment | `DATABASE_URL`, `JWT_SECRET` (leave `CLIENT_URL` for step 5) |

When it is live, open `https://<your-service>.onrender.com/api/health` and check it says
`ok`.

### Step 4 — Deploy the frontend (Vercel)

Import the same repository into Vercel:

| Setting | Value |
|---|---|
| Root directory | `frontend` |
| Framework preset | Vite (build `npm run build`, output `dist`) |
| Environment variable | `VITE_API_URL` = the Render URL from step 3 |

### Step 5 — Lock the API to the frontend

On Render, add `CLIENT_URL` = your Vercel URL and redeploy. From now on the API only
accepts browser requests from your site.

### Step 6 — Smoke test

1. Open the Vercel URL and log in as `student@linguapro.com` / `student123`.
2. Finish one lesson; check that the streak and XP chip update.
3. Try a speaking exercise in Chrome and allow the microphone.
4. Log in as the admin and open the question bank.
5. **Change the two demo passwords**, or delete the demo accounts, before sharing the link.

---

## 5. Continuous integration and delivery

```
git push ──> GitHub ──> GitHub Actions: npm test + npm run build   (CI)
                   ├──> Vercel builds and deploys the frontend      (CD)
                   └──> Render builds and deploys the API           (CD)
```

- CI is defined in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml). A failing
  unit test shows a red cross on the commit.
- Vercel and Render redeploy automatically on every push to the main branch.
- **Rollback:** both keep previous deployments; promoting an older one undoes a bad
  release in one click.
- **Database changes** are not automatic. After changing `schema.sql`, run
  `npm run setup-db` against the production `DATABASE_URL`.

---

## 6. Known trade-offs of the free setup

| Issue | Effect | What to do |
|---|---|---|
| Render free services sleep after a period of no traffic | The first request after a sleep can take 30+ seconds | **Open the site a few minutes before the viva demo** |
| Neon pauses idle databases | A short delay on the first query | Same as above |
| Rate limiter keeps its counts in memory | Counts reset on restart and are not shared between servers | Fine for one server; use Redis if scaling out (section 8) |
| Database clock is usually UTC | "Today" for streaks rolls over at 5:30 am in India | Store each user's time zone (future work) |
| No automatic backups on the free plan | Data could be lost | Schedule `pg_dump` (section 7) |

---

## 7. Operations

- **Monitoring:** a free uptime checker (e.g. UptimeRobot) pinging `/api/health` every few
  minutes, alerting by email when it fails.
- **Logs:** Render shows the API's console output, including every error caught by the
  error handler in `server.js`.
- **Backups:** a weekly `pg_dump` of the Neon database:

```bash
pg_dump "<DATABASE_URL>" > linguapro-backup.sql
```

- **Secrets:** stored only in the hosts' dashboards, never in the repository.

---

## 8. Scaling path (future)

What would change as the number of users grows:

| Stage | Change | Why |
|---|---|---|
| 1 | Paid API instance that doesn't sleep; custom domain | No cold starts; professional URL |
| 2 | Move the JWT into an `httpOnly` cookie; add `helmet` security headers | Token can't be read by injected scripts |
| 3 | Add database indexes on `xp_events(user_id, created_at)` and `review_items(user_id, due_on)` | These tables grow fastest |
| 4 | Run several API instances behind a load balancer | Works already because JWT logins are stateless; move the rate limiter to Redis |
| 5 | Package the API with Docker | Same environment on every machine and host |
| 6 | Add a cache for the leaderboard | It is read often and changes slowly |
