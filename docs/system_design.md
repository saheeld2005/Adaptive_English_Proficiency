# LinguaPro — System Design (SDLC)

This document describes how LinguaPro was planned and built, following the Software
Development Life Cycle, and contains the system diagrams.

All diagrams are written in [Mermaid](https://mermaid.js.org/) so they live next to the
code and render directly on GitHub and in VS Code. PNG copies for the report and slides are
in [`diagrams/`](diagrams/).

| # | Diagram | PNG |
|---|---|---|
| 1 | SDLC model | [01-sdlc.png](diagrams/01-sdlc.png) |
| 2 | System architecture | [02-architecture.png](diagrams/02-architecture.png) |
| 3 | DFD level 0 (context diagram) | [03-dfd-level-0.png](diagrams/03-dfd-level-0.png) |
| 4 | DFD level 1 | [04-dfd-level-1.png](diagrams/04-dfd-level-1.png) |
| 5 | Use-case diagram | [05-use-case.png](diagrams/05-use-case.png) |
| 6 | ER diagram | [06-er-diagram.png](diagrams/06-er-diagram.png) |
| 7 | Sequence: login | [07-sequence-login.png](diagrams/07-sequence-login.png) |
| 8 | Sequence: taking a lesson | [08-sequence-lesson.png](diagrams/08-sequence-lesson.png) |
| 9 | State diagram: spaced repetition | [09-state-review.png](diagrams/09-state-review.png) |
| 10 | Deployment diagram | [10-deployment.png](diagrams/10-deployment.png) |

---

## 1. SDLC model: Iterative and Incremental

LinguaPro follows an **iterative and incremental** model. The project is built in
increments, and each increment goes through every SDLC phase (requirements, design,
implementation, testing, deployment) before the next one starts. Each university review
marks the end of one iteration.

**Why this model and not Waterfall?**
- Requirements changed between reviews (the Review-II feedback asked for learning
  features), and an iterative model absorbs change at the start of every iteration.
- Every review needs a *working* product to demonstrate, not just documents.
- Risky parts (authentication, scoring) were built and tested early.

<!-- diagram: 01-sdlc -->
```mermaid
flowchart LR
    subgraph I1["Iteration 1 — Review I"]
        direction TB
        R1[Requirements] --> D1[Design] --> B1[Build] --> T1[Test]
    end
    subgraph I2["Iteration 2 — Review II"]
        direction TB
        R2[Requirements] --> D2[Design] --> B2[Build] --> T2[Test]
    end
    subgraph I3["Iteration 3 — Review III"]
        direction TB
        R3[Requirements] --> D3[Design] --> B3[Build] --> T3[Test] --> DEP[Deploy] --> M[Maintenance]
    end
    I1 -- "review feedback" --> I2
    I2 -- "review feedback" --> I3
```

### What each iteration delivered

| Iteration | Increment delivered |
|---|---|
| 1 — Review I | Problem statement, requirements, technology choice, initial design and prototype |
| 2 — Review II | Assessment platform: accounts (JWT), timed tests, automatic scoring, CEFR estimate, dashboards, admin question bank, dark mode |
| 3 — Review III | Learning platform: learning path, interactive exercises, listening and speaking, XP / streaks / league / achievements, spaced-repetition review, 89 automated tests, CI, deployment plan |

> Adjust the Iteration 1 row if your first review covered different material.

### SDLC phases and their artefacts

| Phase | What was done | Artefact in this repository |
|---|---|---|
| Requirements | Functional and non-functional requirements (section 2) | this document |
| Design | Architecture, data model, DFDs, use cases, sequences | this document, `backend/schema.sql` |
| Implementation | React frontend, Express API, PostgreSQL schema | `frontend/`, `backend/` |
| Testing | 89 automated tests (unit, API, frontend) + manual checklist | `backend/tests/`, `frontend/src/tests/`, `docs/testing.md` |
| Deployment | Hosting plan and CI pipeline | `docs/deployment.md`, `.github/workflows/ci.yml` |
| Maintenance | Idempotent schema upgrades; future roadmap | `npm run setup-db`, `docs/features.md` |

---

## 2. Requirements

### Functional requirements

| ID | Requirement |
|---|---|
| FR1 | Users can sign up, log in and log out; passwords are stored hashed |
| FR2 | Learners can take timed CEFR tests (reading, grammar, listening, writing) |
| FR3 | Tests are scored automatically with a per-section breakdown and CEFR estimate |
| FR4 | Learners follow a learning path of units and lessons that unlock in order |
| FR5 | Lessons contain interactive exercises: multiple choice, fill in the blank, word order, listen and type, speak |
| FR6 | Each answer gets instant feedback with the correct answer |
| FR7 | Learners earn XP, keep a daily streak, set a daily goal and unlock achievements |
| FR8 | A weekly league ranks learners by XP earned since Monday |
| FR9 | Every mistake enters a spaced-repetition review queue |
| FR10 | Admins manage test and lesson questions by language, level and type |
| FR11 | Admins see platform statistics (users, pass/fail rate) |

### Non-functional requirements

| ID | Requirement | How it is met |
|---|---|---|
| NFR1 | Security | bcrypt hashing, JWT, role checks on the server, parameterised SQL, answers never sent to the browser, login rate limiting |
| NFR2 | Usability | Responsive layout, dark mode, keyboard support (Enter to check / continue) |
| NFR3 | Maintainability | Plain SQL, small route files, pure grading logic with unit tests |
| NFR4 | Portability | Runs anywhere Node.js and PostgreSQL run; free-tier cloud hosting |
| NFR5 | Performance | One request per page where possible; database does the aggregation |

---

## 3. System architecture

Three tiers. The browser never talks to the database. Speech is handled by the browser's
built-in Web Speech API, so no audio is stored on the server.

<!-- diagram: 02-architecture -->
```mermaid
flowchart LR
    subgraph Client["Presentation tier — browser"]
        UI["React + Vite app<br/>Tailwind CSS"]
        WS["Web Speech API<br/>text-to-speech and recognition"]
        UI --- WS
    end
    subgraph Server["Application tier — Node.js"]
        API["Express REST API"]
        AUTH["Auth middleware<br/>JWT + roles"]
        LOGIC["learning.js<br/>grading, Leitner, streaks"]
        API --- AUTH
        API --- LOGIC
    end
    subgraph Data["Data tier"]
        DB[("PostgreSQL<br/>9 tables")]
    end
    UI -- "HTTPS / JSON" --> API
    API -- "SQL (pg driver)" --> DB
```

---

## 4. Data flow diagrams

### Level 0 — context diagram

The whole system is one process; only the external entities and the data crossing the
boundary are shown.

<!-- diagram: 03-dfd-level-0 -->
```mermaid
flowchart LR
    L[Learner]
    A[Admin]
    S(("0<br/>LinguaPro<br/>System"))
    L -- "sign-up / login details" --> S
    L -- "answers, spoken and typed" --> S
    S -- "lessons and test questions" --> L
    S -- "feedback, scores, CEFR level, XP, streak" --> L
    A -- "questions, lessons" --> S
    S -- "statistics, user list" --> A
```

### Level 1

The system is split into its main processes and the data stores they read and write.

<!-- diagram: 04-dfd-level-1 -->
```mermaid
flowchart LR
    L[Learner]
    A[Admin]

    P1(("1.0<br/>Authenticate"))
    P2(("2.0<br/>Learn<br/>lessons"))
    P3(("3.0<br/>Take<br/>test"))
    P4(("4.0<br/>Grade<br/>answers"))
    P5(("5.0<br/>Review<br/>scheduler"))
    P6(("6.0<br/>Progress and<br/>gamification"))
    P7(("7.0<br/>Manage<br/>questions"))

    D1[("D1 users")]
    D2[("D2 units, lessons, questions")]
    D3[("D3 attempts")]
    D4[("D4 lesson_progress, xp_events")]
    D5[("D5 review_items")]

    L -- credentials --> P1
    P1 <--> D1
    P1 -- token --> L

    L -- "lesson answers" --> P2
    P2 -- "read path" --> D2
    P2 --> P4
    L -- "test answers" --> P3
    P3 --> P4
    P4 -- "correct answers" --> D2
    P4 -- "result" --> D3
    P4 -- "mistakes" --> P5
    P5 <--> D5
    P4 -- "XP earned" --> P6
    P6 <--> D4
    P6 -- "XP, streak, achievements" --> L

    A -- "new / edited questions" --> P7
    P7 --> D2
```

---

## 5. Use-case diagram

<!-- diagram: 05-use-case -->
```mermaid
flowchart LR
    G[Guest]
    L[Learner]
    A[Admin]

    subgraph SYS["LinguaPro"]
        UC1([View landing page])
        UC2([Sign up / log in])
        UC3([Follow learning path])
        UC4([Do a lesson])
        UC5([Listen and speak])
        UC6([Practise mistakes])
        UC7([Take a proficiency test])
        UC8([View results and dashboard])
        UC9([Set daily goal, view achievements])
        UC10([View leaderboards])
        UC11([Manage question bank])
        UC12([View platform statistics])
    end

    G --- UC1
    G --- UC2
    L --- UC3
    L --- UC4
    L --- UC6
    L --- UC7
    L --- UC8
    L --- UC9
    L --- UC10
    UC4 -. includes .-> UC5
    A --- UC11
    A --- UC12
```

An Admin is also a Learner, so every learner use case is available to admins too.

---

## 6. ER diagram

<!-- diagram: 06-er-diagram -->
```mermaid
erDiagram
    users ||--o{ attempts : takes
    users ||--o{ lesson_progress : completes
    users ||--o{ xp_events : earns
    users ||--o{ review_items : reviews
    tests ||--o{ questions : contains
    tests ||--o{ attempts : "is taken in"
    units ||--o{ lessons : contains
    lessons ||--o{ questions : contains
    lessons ||--o{ lesson_progress : "is completed in"
    questions ||--o{ review_items : "is reviewed as"

    users {
        int id PK
        text name
        text email UK
        text password "bcrypt hash"
        text role "user or admin"
        int daily_goal
    }
    tests {
        int id PK
        text title
        text language
        text level
        int duration_minutes
    }
    questions {
        int id PK
        int test_id FK "or null"
        int lesson_id FK "or null"
        text type "mcq, fill_blank, word_order, listen_type, speak"
        text prompt
        text section
        text_array options
        text answer
    }
    attempts {
        int id PK
        int user_id FK
        int test_id FK
        int score
        text cefr_level
        jsonb section_scores
    }
    units {
        int id PK
        text language
        text level
        text title
        int position
    }
    lessons {
        int id PK
        int unit_id FK
        text title
        int position
        int xp_reward
    }
    lesson_progress {
        int user_id PK, FK
        int lesson_id PK, FK
        int best_accuracy
    }
    xp_events {
        int id PK
        int user_id FK
        int amount
        text source "lesson, review or test"
        timestamp created_at
    }
    review_items {
        int user_id PK, FK
        int question_id PK, FK
        int box "1-5, 6 = mastered"
        date due_on
    }
```

**Design decision:** lesson exercises are stored in the same `questions` table as test
questions, with a `type` column and an optional `lesson_id`. This reuses the admin
question bank and the existing CRUD API for both, instead of duplicating them.

---

## 7. Sequence diagrams

### Login (JWT)

<!-- diagram: 07-sequence-login -->
```mermaid
sequenceDiagram
    actor U as Learner
    participant R as React app
    participant E as Express API
    participant D as PostgreSQL

    U->>R: email + password
    R->>E: POST /api/auth/login
    E->>E: rate limiter (20 tries / 15 min)
    E->>D: SELECT * FROM users WHERE email = $1
    D-->>E: user row with bcrypt hash
    E->>E: bcrypt.compare(password, hash)
    alt password matches
        E->>E: jwt.sign({ id, role }, secret, 7 days)
        E-->>R: { token, user }
        R->>R: save token in localStorage
        R-->>U: dashboard
    else wrong email or password
        E-->>R: 401 "Wrong email or password"
        R-->>U: error message
    end
```

### Taking a lesson

<!-- diagram: 08-sequence-lesson -->
```mermaid
sequenceDiagram
    actor U as Learner
    participant R as React app
    participant E as Express API
    participant D as PostgreSQL

    U->>R: open lesson
    R->>E: GET /api/learn/lessons/:id
    E->>D: work out unlock status
    alt lesson is locked
        E-->>R: 403 "Finish the previous lesson first"
    else lesson is open
        E->>D: SELECT questions WHERE lesson_id = :id
        E-->>R: exercises without answers
    end

    loop each exercise
        U->>R: answer and press Check
        R->>E: POST /api/learn/exercises/:id/check
        E-->>R: { correct, correctAnswer }
        R-->>U: green or red feedback banner
    end

    R->>E: POST /api/learn/lessons/:id/complete { answers }
    E->>E: re-grade every answer on the server
    E->>D: upsert lesson_progress (best accuracy)
    E->>D: INSERT review_items for each mistake
    E->>D: INSERT xp_events
    E-->>R: { accuracy, xpEarned, streak, newAchievements }
    R-->>U: "Lesson complete!" screen
```

---

## 8. State diagram: spaced repetition (Leitner boxes)

Each item in a learner's review queue moves between boxes. The further it gets, the longer
it waits before coming back.

<!-- diagram: 09-state-review -->
```mermaid
stateDiagram-v2
    [*] --> Box1: wrong answer in a lesson or test
    Box1 --> Box2: correct (back in 1 day)
    Box2 --> Box3: correct (back in 3 days)
    Box3 --> Box4: correct (back in 7 days)
    Box4 --> Box5: correct (back in 14 days)
    Box5 --> Mastered: correct
    Box2 --> Box1: wrong (due today)
    Box3 --> Box1: wrong (due today)
    Box4 --> Box1: wrong (due today)
    Box5 --> Box1: wrong (due today)
    Mastered --> [*]
```

---

## 9. Deployment diagram

See [deployment.md](deployment.md) for the step-by-step plan.

<!-- diagram: 10-deployment -->
```mermaid
flowchart LR
    DEV[Developer] -- git push --> GH[GitHub repository]
    GH -- runs --> CI["GitHub Actions<br/>npm test + build"]
    GH -- auto-deploy --> V["Vercel<br/>static React build"]
    GH -- auto-deploy --> RE["Render<br/>Node.js web service"]
    RE -- "SQL over TLS" --> N[("Neon<br/>managed PostgreSQL")]

    B[Learner's browser] -- "HTTPS: pages" --> V
    B -- "HTTPS: /api" --> RE
    B -. "speech recognition<br/>(Chrome's cloud service)" .-> G[Google speech service]
```
