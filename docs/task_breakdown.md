# LinguaPro — Task Breakdown

Who did what, recorded as of **25 October 2026** (Review III).
This document records actual contributions only.

## Team

| Member | Name | PRN | Role |
|---|---|---|---|
| Member 1 | [Student Name 1] | [Enter PRN] | Project lead, full-stack development |
| Member 2 | [Student Name 2] | [Enter PRN] | Team member |
| Member 3 | [Student Name 3] | [Enter PRN] | Team member |

## Contribution by module

✔ = contributed  ·  — = no contribution recorded

| Area | Module | Member 1 | Member 2 | Member 3 |
|---|---|:---:|:---:|:---:|
| Planning | Problem statement, requirements, SDLC planning | ✔ | — | — |
| Design | UI/UX design, colour palette, page layouts | ✔ | — | — |
| Design | System architecture, database design, diagrams | ✔ | — | — |
| Frontend | React pages, routing, dark mode, responsive layout | ✔ | — | — |
| Backend | Express REST API, middleware, error handling | ✔ | — | — |
| Database | PostgreSQL schema, sample data, upgrade script | ✔ | — | — |
| Security | Authentication (JWT, bcrypt), role checks, rate limiting | ✔ | — | — |
| Assessment | Timed proficiency tests, scoring, CEFR estimate | ✔ | — | — |
| Admin | Question bank, platform statistics | ✔ | — | — |
| Review III | F1 Learning path | ✔ | — | — |
| Review III | F2 Interactive exercises | ✔ | — | — |
| Review III | F3 Listen and speak (Web Speech API) | ✔ | — | — |
| Review III | F4 XP, streaks, goals, league, achievements | ✔ | — | — |
| Review III | F5 Smart review (spaced repetition) | ✔ | — | — |
| Content | Lesson content in 5 languages | ✔ | — | — |
| Testing | Unit, API and frontend tests; test plan | ✔ | — | — |
| DevOps | CI pipeline, deployment plan | ✔ | — | — |
| Documentation | README, setup guide, code explanations, system design | ✔ | — | — |
| Presentation | Review II and Review III slide decks | ✔ | — | — |

**Summary:** all modules to date were completed by Member 1. No contributions have been
recorded for Members 2 and 3.

## Review III work packages

| ID | Work package | Main files | Owner | Status |
|---|---|---|---|---|
| WP1 | Database changes for learning features | `backend/schema.sql`, `backend/setup-db.js` | Member 1 | Done |
| WP2 | Grading, spaced repetition, streak and XP rules + unit tests | `backend/learning.js`, `backend/tests/` | Member 1 | Done |
| WP3 | Learning, review and progress API | `backend/routes/learn.js`, `backend/progress.js`, `backend/routes/stats.js` | Member 1 | Done |
| WP4 | Exercise player and lesson / review pages | `frontend/src/components/ExercisePlayer.jsx`, `frontend/src/pages/Learn.jsx`, `Lesson.jsx`, `Review.jsx` | Member 1 | Done |
| WP5 | Listening and speaking | `frontend/src/speech.js` | Member 1 | Done |
| WP6 | Gamification UI (streak chip, daily goal, achievements, weekly league) | `Layout.jsx`, `Dashboard.jsx`, `Profile.jsx`, `Leaderboard.jsx` | Member 1 | Done |
| WP7 | Admin support for lesson exercises | `backend/routes/questions.js`, `frontend/src/pages/AdminQuestions.jsx` | Member 1 | Done |
| WP8 | Lesson content (16 lessons, 5 languages) | `backend/seed-lessons.js` | Member 1 | Done |
| WP9 | System design and SDLC documentation | `docs/system_design.md`, `docs/diagrams/` | Member 1 | Done |
| WP10 | CI and deployment plan | `.github/workflows/ci.yml`, `docs/deployment.md` | Member 1 | Done |
| WP11 | Automated test suite (99 tests) and test plan | `backend/tests/`, `frontend/src/tests/`, `docs/testing.md` | Member 1 | Done |
| WP12 | Review III presentation | `LinguaPro_Review-III.pptx` | Member 1 | Done |
| WP13 | Manual test checklist (microphone, speakers, phone) | `docs/testing.md` section 5 | Member 1 | Not started |
| WP14 | Production deployment (Vercel, Render, Neon) | — | — | Not started |

## Tools used

AI coding assistants (such as Claude Code) were used during development for code
generation, refactoring, testing and documentation.

## Keeping this record accurate

- From now on, the Git history is the evidence for this table: each commit shows its
  author and date.
- If Members 2 or 3 contribute later, add their work here with a link to the commits or
  documents, and update the date at the top.
