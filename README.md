# SkillDNA AI

SkillDNA AI is an evidence-based career skill assessment platform that evaluates a user's skills using multiple sources instead of trusting a single resume claim. The system combines resume parsing, GitHub activity, LinkedIn profile data, and certificate evidence to generate a composite SkillDNA score.

[![CI](https://github.com/Adi-byte-ARP/skilldna-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/Adi-byte-ARP/skilldna-ai/actions/workflows/ci.yml)

[Open the live frontend](https://adi-byte-arp.github.io/skilldna-ai/)

Project Synopsis 22UIS717P — Basaveshwar Engineering College Bagalkote, Department of Information Science & Engineering.

Live deployment refreshed on 2026-10-02.

To host it on free plans (Render, Neon or Supabase, Vercel), see [DEPLOY.md](DEPLOY.md).

## Overview

Most career tools rely on what a candidate writes on a resume. SkillDNA AI challenges that by verifying whether the claimed skills are actually supported by evidence from real sources.

The app analyzes:
- Resume PDF content
- GitHub public repositories and language usage
- LinkedIn profile exports/screenshots
- Certificates and course uploads

Then it produces:
- overall score out of 100
- skill-by-skill confidence scores
- strengths and gaps
- actionable roadmap suggestions
- visually represented evidence strands

## Why this project matters

This project helps students and early-career professionals understand the gap between:
- what they claim to know
- what they have actually demonstrated

It reduces false confidence and gives a clearer view of where skills are strong and where they need more evidence.

## Features

### Resume intelligence
- Extracts skills from uploaded PDF resumes
- Normalizes skill names and recognizes common technologies
- Builds a claim base for each user

### GitHub evidence analysis
- Checks public GitHub profiles and repositories
- Reads repository language usage and project activity
- Identifies practical technical competence from code artifacts

### LinkedIn and certificate validation
- Accepts LinkedIn exports or screenshots
- Supports PDF and image uploads for certificate evidence
- Uses OCR fallback when needed

### SkillDNA scoring engine
- Combines evidence from all sources
- Scores skills by confidence and proof strength
- Highlights verified skills vs. weakly supported claims
- Produces strengths, gaps, and role-fit recommendations

### Dashboard experience
- React landing page and app dashboard
- Evidence upload cards for every source
- Real-time score and report updates
- Visual DNA-style representation of claimed vs verified strengths

## Tech Stack

### Backend
- Python
- FastAPI
- SQLAlchemy
- Pydantic
- PyMuPDF / PDFPlumber
- Tesseract OCR support
- JWT authentication

### Frontend
- React
- Vite
- GSAP
- Framer Motion
- Recharts

## Project Structure

```text
skilldna-ai-repo/
├── backend/
│   ├── app/
│   │   ├── database.py
│   │   ├── main.py
│   │   ├── models/
│   │   ├── routers/
│   │   ├── services/
│   │   └── utils/
│   ├── tests/
│   ├── requirements.txt
│   ├── scripts/
│   └── uploads/
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── vite.config.js
├── docker-compose.yml
├── README.md
├── CHANGELOG.md
├── CONTRIBUTING.md
├── .gitignore
└── .github/
```

## Getting Started

### 1) Clone the repository

```bash
git clone https://github.com/Adi-byte-ARP/skilldna-ai.git
cd skilldna-ai
```

### 2) Start the backend

```bash
cd backend
python -m venv venv
# Windows
venv\Scripts\activate
# Linux / macOS
# source venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 3) Start the frontend

```bash
cd frontend
npm install
npm run dev -- --host 0.0.0.0
```

### 4) Open the app

Visit:
- Live frontend: https://adi-byte-arp.github.io/skilldna-ai/
- Frontend: http://localhost:5173
- Backend API: http://localhost:8000
- Docs: http://localhost:8000/docs

## Environment Setup

Create a backend environment file if needed:

```bash
cp backend/.env.example backend/.env
```

Important variables may include:
- `SECRET_KEY`
- `GITHUB_TOKEN`
- `DATABASE_URL`
- `TESSERACT_CMD` for Windows OCR install setup

`backend/.env.example` lists every variable with its default. All settings are read once, in `backend/app/config.py`.

### Supported Python versions

| Python | Status |
|---|---|
| 3.12 | Supported. The Docker image (`backend/Dockerfile`) uses `python:3.12-slim`. |
| 3.13 | Supported. CI (`.github/workflows/ci.yml`) runs the tests on 3.13. |
| 3.14 | Not supported with the pinned requirements. `pydantic==2.9.2` and `Pillow==10.4.0` publish no 3.14 wheels, so `pip install -r requirements.txt` tries to build them from source and fails. |

The pins in `requirements.txt` are unchanged. If you only have Python 3.14, the tests do pass with newer `pydantic` and `Pillow` installed by hand, but that combination is not what Docker or CI run.

## Production configuration

Set `ENV=production` on any real deployment. With it set, the backend **refuses to start** unless:

- `SECRET_KEY` is set, is at least 32 characters, and is not the development default. Generate one with `python -c "import secrets; print(secrets.token_hex(32))"`.
- `CORS_ORIGINS` lists the exact frontend origin(s), comma-separated. `*` is not accepted.

Without `ENV=production` the app runs in development mode: it falls back to a built-in secret (with a warning) and allows the local Vite origins (`localhost` and `127.0.0.1` on ports 5173 and 4173).

What the backend enforces:

- **CORS:** explicit origins only; methods `GET, POST, PUT, PATCH, DELETE, OPTIONS`; headers `Authorization` and `Content-Type`; no cookies.
- **Uploads:** 10 MB per file (`MAX_UPLOAD_MB`), checked while reading. The file type is taken from the file's first bytes, not its name or content type. PDFs must open, must not be password-protected and may have at most 15 pages (`MAX_PDF_PAGES`). Files are stored under a random server-chosen name inside `backend/uploads/`; the client's filename is kept only as a display label. A batch may hold at most 10 certificates.
- **Rate limits, per minute:** sign-in and sign-up 10 per IP; uploads and GitHub analysis 20 per user; assistant and AI interview 30 per user. Over the limit returns `429` with a `Retry-After` header. Set `RATE_LIMIT_ENABLED=0` to turn it off (tests and the e2e suites do).
- **Sign-in:** an unknown email and a wrong password get the same response in the same time. After 5 failed attempts for one email from one address, sign-in returns `429` for 30 seconds, doubling on each further failure up to 15 minutes.
- **Tokens:** JWTs carry a unique `jti` and last `JWT_TTL_MINUTES` (default 7 days). Tokens issued before `jti` existed keep working until they expire.
- **Headers:** every response carries `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and a `Content-Security-Policy`; `Strict-Transport-Security` is added in production.
- **Health:** `GET /health` runs a database query and returns `503` if it fails.
- **Logs:** one JSON line per request on stderr. Passwords, tokens and document text are never logged; a filter redacts them if a log call ever includes one.

Limits to know about:

- The rate limiter and sign-in lockout live in memory, per process. With several workers each one counts separately, and counters reset on restart.
- Behind a reverse proxy every request arrives from the proxy's address. Set `TRUST_PROXY_HEADERS=1` so the client address is read from `X-Forwarded-For`. Leave it off when there is no proxy, because the header can then be forged.
- The upload size limit is enforced when the backend reads the file, after the web server has received it. Also set a body-size limit on the proxy (for example `client_max_body_size` in nginx).
- There is no token revocation list yet; `jti` is there so one can be added.

## Database

SQLite is the default for local development and for the tests: nothing to install or configure. PostgreSQL is the production database, and `docker compose up` runs the app on PostgreSQL 16.

### DATABASE_URL

| Database | Value |
|---|---|
| SQLite (default) | `sqlite:///./skilldna.db` |
| PostgreSQL | `postgresql://USER:PASSWORD@HOST:5432/DBNAME` |
| Supabase | `postgresql://postgres.PROJECT_REF:PASSWORD@aws-0-REGION.pooler.supabase.com:6543/postgres?sslmode=require` |

- `postgres://` and `postgresql://` both work. The app rewrites either to the `psycopg` (version 3) driver it ships with.
- **Supabase:** use the **pooled** connection string, not the direct one. Copy it from the Supabase dashboard (Connect, then the "Transaction pooler" string), put your database password in, and add `?sslmode=require` to the end. The host and port in the table are only the usual shape; the dashboard value is the one to trust.
- A password with characters such as `@`, `:`, `/`, `#` or `%` must be percent-encoded in the URL (`@` becomes `%40`).
- The app does not use server-side prepared statements, because pooled connections (Supabase, PgBouncer) do not support them.

### Migrations

The schema is managed by [Alembic](https://alembic.sqlalchemy.org/). Migration files live in `backend/migrations/versions/`. Run these from `backend/`:

```bash
python -m app.db_bootstrap
```

That waits for the database, applies every pending migration, and prints the revision it ended on. It is what the Docker image runs before starting the server. `alembic upgrade head` does the same on a database Alembic already manages.

```bash
alembic current
```

```bash
alembic revision --autogenerate -m "describe the change"
```

Use the last one after editing `backend/app/models/db_models.py`, then read the generated file before committing it. A test fails if the models and the migrations disagree.

When the app itself touches the schema is set by `DB_BOOTSTRAP`:

| Value | Behaviour | Default for |
|---|---|---|
| `migrate` | apply migrations when the app starts | development |
| `none` | do nothing; log an error if the schema is behind | production (`ENV=production`) |
| `create_all` | create tables straight from the models | the test suite |

**An existing SQLite database from before Alembic** is adopted, not rebuilt. On the first start (or `python -m app.db_bootstrap`) it is recognised, marked as being at the baseline revision, and then given the newer migrations. Its data stays in place. Back the file up first anyway.

### Activity log, roles and disabled accounts

- `activity_logs` records sign-ups, sign-ins (successful and failed), uploads, report views, and the start and finish of mock tests and interviews, with the user, the time and the IP address. Passwords, tokens and document text are never stored in it.
- Every user has a `role` (`user` or `admin`) and an `is_active` flag. A disabled user cannot sign in, and tokens already issued to them stop working. There is no admin screen yet; use the script:

```bash
python scripts/manage_user.py someone@gmail.com --disable
```

  Other options: `--enable`, `--role admin`, `--role user`, `--show`.

### Running the tests against PostgreSQL

```bash
scripts/test_postgres.sh
```

Run it from `backend/` (PowerShell: `.\scripts\test_postgres.ps1`). It needs Docker: it starts a throwaway `postgres:16` container, applies the migrations, runs the whole backend suite against it, and removes the container. Add `-m postgres` to run only the PostgreSQL-specific tests. To use a database you already have, set `TEST_DATABASE_URL` to an **empty, disposable** PostgreSQL database and Docker is not needed.

CI runs the same thing in the `backend-postgres` job.

## Administration

Admins get an **Admin** link in the header that opens `/app/admin`. Everyone else never sees the link, is sent back to their dashboard if they open the address, and gets `403` from the server on every admin request.

**Making the first admin.** Set `ADMIN_EMAILS` in `backend/.env` to a comma-separated list of Gmail addresses:

```env
ADMIN_EMAILS=you@gmail.com,colleague@gmail.com
```

A listed account becomes an admin when it registers or the next time it signs in. Capitals and Gmail dots are ignored, as they are at sign-in. Removing an address from the list later does not demote anyone; use the admin page or the script for that. `python scripts/manage_user.py someone@gmail.com --role admin` also still works.

**What the page shows.**

- Numbers: users (active, disabled, admins), new users in the last 30 days, assessments completed (users who have a SkillDNA score), the average score, documents by source, and documents by status.
- Charts: daily sign-ups, score distribution in the product's tiers, and the 15 most common skills.
- **Users:** search by name or email, sort, disable or enable, make or remove an admin, delete.
- **Submissions:** every uploaded document with its user, source, file name, size, status and any problem. Filter by status, source or user. The text and contents of documents are never sent to the admin page.
- **Activity:** the activity log, filtered by action or user.

**Rules the server enforces.**

- An admin cannot demote, disable or delete their own account.
- The last active admin cannot be demoted, disabled or deleted, from the page or from the script (the script has `--force`).
- Every change an admin makes is written to the activity log with the admin who made it.
- Deleting a user removes their rows from every table, including their own activity entries, and their uploaded files from disk. The log keeps one `delete` entry by the admin with the numeric user id and counts, and nothing that identifies the person. Files uploaded before this version are found by content hash; a file that another user also uploaded is left in place and counted in the response.

API: `GET /admin/stats`, `GET /admin/users`, `PATCH /admin/users/{id}`, `DELETE /admin/users/{id}`, `GET /admin/submissions`, `GET /admin/activity`. Lists take `page` and `page_size` (up to 100) and return `items`, `total`, `page`, `page_size`, `pages`. Tests: `backend/tests/test_admin.py`, `frontend/src/test/admin.test.jsx`.

The statistics are worked out from the documents on each request, with no cache. That is fine for a class-sized platform; it will need caching or a summary table well before tens of thousands of users.

## OCR Setup

OCR is required for LinkedIn screenshots and image-based certificate uploads.

Check if Tesseract is already available:

```bash
tesseract --version
```

If it is not installed:

### Linux
```bash
sudo apt-get install tesseract-ocr
```

### macOS
```bash
brew install tesseract
```

### Windows
Install Tesseract from the official project, then set the path in `backend/.env`:

```env
TESSERACT_CMD=C:\Program Files\Tesseract-OCR\tesseract.exe
```

## Running with Docker

This project also supports Docker-based local running:

```bash
docker compose up --build
```

Then open:
- http://localhost:5173/

This is useful for a consistent environment and for deployment-friendly setup.

Compose starts three containers: PostgreSQL 16 (data in the `skilldna-pgdata` volume), the backend, and the frontend. The backend waits for the database to be healthy, applies the migrations, and then starts. Set `POSTGRES_PASSWORD` in your shell or a `.env` file next to `docker-compose.yml` for anything but local use.

Earlier versions of the compose file kept a SQLite database in a volume named `skilldna-data`. That volume is left as it is and is no longer read; its data is not copied into PostgreSQL.

## Verified Project Status

The project has been checked locally and is functioning in its current version-2 state:

- GitHub repo is connected and the current branch is `main`
- App frontend responds successfully on `http://localhost:5173`
- The dashboard loads correctly and renders the SkillDNA UI
- The project contains a working evidence-based assessment workflow

## Key Implementation Notes

- The app follows a noisy-OR evidence scoring style: a skill gains confidence when multiple independent sources agree.
- The dashboard is designed around the DNA metaphor: claims on one side and proof on the other.
- GitHub analysis reduces API overhead by relying on repository metadata instead of repeated expensive calls.
- Authentication is implemented with JWT-based login and protected routes.
- LinkedIn uploads count only the **Skills section**. A LinkedIn screenshot also shows a right-hand sidebar with other people's headlines; OCR of the whole screenshot had picked up other people's skills. The parser now (1) drops words in the sidebar column when the screenshot visibly has one (detected from sidebar phrases such as "Who your viewers also viewed"), and (2) matches skills only between a "Skills" heading and the next profile section heading. A screenshot or PDF with no Skills section is rejected with an explanatory message instead of being scored from the rest of the page. Certificates and resumes are unaffected. Tests: `backend/tests/test_linkedin_section.py`. LinkedIn also contributes weak communication evidence from the connection count on the profile card (1+ connections 0.30, 50+ 0.40, 100+ 0.50, 300+ 0.60, 500+ 0.70). A connection count measures networking reach, not communication skill, so it stays low and capped.

## Mock Test and Mock Interview

`/app/mock` (linked from the dashboard) runs a proctored mock test or mock interview for a target role.

- **Rules the server enforces:** one active session per user; a deadline fixed at start; each violation recorded; the third violation ends and scores the session. Answer keys and expected keywords are never sent before the session ends.
- **Rules the browser enforces:** fullscreen (leaving it blocks the screen until it is restored), tab and window focus changes, copy, cut, paste, right-click, and blocked shortcuts (Ctrl/Cmd + C, V, X, U, S, P, F12, DevTools) are all reported. The camera must be on, and turning it off is recorded.
- **Scoring:** tests score the share of correct answers, with a per-skill breakdown. Interviews use a keyword-coverage rubric plus answer length. It checks whether expected points were mentioned, not how well the answer was delivered.
- **Limits:** a browser cannot see a second device or a person in the room, and the camera feed is not analyzed for faces. Video is never uploaded. Only the event log and answers are stored.

API: `GET /mock/roles`, `POST /mock/sessions`, `GET /mock/sessions/{id}`, `POST /mock/sessions/{id}/events`, `POST /mock/sessions/{id}/answers`, `POST /mock/sessions/{id}/submit`. Tests: `backend/tests/test_mock.py`.

## Improve Plan and Daily Challenge

**Improve plan** (`/app/plan`, linked from the dashboard) builds a detailed roadmap for a target role. For every skill the role expects that the user has not shown (missing) or shows only weakly (below 60, weak), it gives:

- why it matters, three objectives, three weekly tasks you can tick off (progress is saved), a project, official resource links, an hour estimate and how you will know you are ready
- phases sized by study hours at about 20 hours a week, each with a week range, followed by a proof phase (one mock test, one mock interview, a daily streak)

Skills that appear on a resume only are shown as weak, not missing, because one source is not enough to confirm them.

**Daily challenge** (`/app/daily`) gives one question each day. Most days cover the user's skill gaps. Every third day explores a skill outside them. The question is the same for the whole day, the answer is revealed only after answering, and each day can be answered once. The page shows the streak, points and the last 30 days.

API: `GET /plan?role=`, `POST /plan/tasks/{task_key}`, `GET /daily/today?role=`, `POST /daily/answer`, `GET /daily/history`. Tests: `backend/tests/test_plan_daily.py`. Frontend tests: `frontend/src/test/`, run with `npm test`.

## Daily challenge: free text, progress and reminders

- **Question bank:** 85 multiple-choice and 17 free-text daily questions across 18 skills, each with an explanation shown after answering. Free-text answers are graded by keyword: a question states how many of its accepted keywords are needed.
- **Skill progress on the plan:** the first time you open the plan, each gap skill's score is recorded as its starting point. The plan then shows the score change, tasks ticked, and how many daily challenges on that skill you got right in the last 30 days. Ticking tasks does not change your score by itself. The score moves when new evidence is added (a certificate, a GitHub update, a LinkedIn screenshot, or a resume), and the plan says so.
- **Reminders:** off by default. The daily page shows a notice after 6 pm local time while today's question is open. Browser notifications need your permission. Email reminders need your opt-in. Send them with `backend/scripts/send_reminders.py`: it is a dry run unless you pass `--send`, and it needs `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` and `APP_URL`. Schedule it once a day with cron or Task Scheduler.

API: `GET /daily/status?local_hour=`, `GET /reminders/settings`, `PUT /reminders/settings`.

## Browser end-to-end checks

`e2e/` drives the real app in headless Chrome: register, dashboard, improve plan, daily challenge, and the proctored mock exam through to its result. See `e2e/README.md` for the three commands to run it.

## Motion (GSAP)

All animation uses GSAP, with ScrollTrigger for scroll-linked motion.

- **Landing page:** an aurora of soft colour fields drifts behind the page. A double helix on the right rotates continuously and drifts with scroll. A progress bar fills at the top, and the hero has a cursor glow on mouse devices. "How it works" sticks while its steps light up in order and the sequence line draws. The explainer text lights up word by word as you scroll.
- **App pages:** the dashboard, plan, daily challenge, exam screens and login use the same aurora and entrance motion. Plan progress bars glide, cards reveal once as they scroll in, and the score counts up.
- **Shared code:** `frontend/src/lib/motion.js` holds `useGsap` (scoped, cleaned up on unmount, respects reduced motion). The components are `AmbientBackground`, `HelixBackdrop`, `ScrollProgress`, `ScrubText`, `Appear` and `SequenceBackground`.
- **Reduced motion:** with `prefers-reduced-motion`, nothing is hidden or moved. The helix stays still and the steps don't pin or scrub.
- **Live exam:** the timed exam screen itself is not animated, so nothing distracts from the clock.

Browser checks for the motion are in `e2e/motion.mjs` (13 checks, including reduced motion and a phone layout).

## Accounts, identity checks and practice history

- **Sign-up:** a real Gmail address (`name@gmail.com`, 6 to 30 characters, letters, numbers and single dots). Gmail ignores dots, so `tarun.e@gmail.com` and `tarune@gmail.com` are the same mailbox and cannot both register. The password needs 8+ characters with an uppercase letter, a lowercase letter, a number and a symbol, and must not contain your Gmail name or be a common password. The form shows each rule as you type and needs the confirm field to match. Registration needs a first and last name, because documents are checked against it.
- **Identity on uploads:** the name on each resume, LinkedIn upload and certificate must match the account name. The first name must match, and so must the surname when both have one. Initials and accents are ignored. A document that does not match, or has no readable name, is kept but not counted toward the score, and the upload shows why.
- **Certificates:** every file in a batch is scanned. A bad file gets its own error and the rest still run. The card lists each file with its own result.
- **Practice cards:** the dashboard shows Improve plan, Daily challenge and Mock test & interview as cards, each with a headline stat and its latest history. Each feature page has a history panel. The plan records one snapshot per role per day.
- **Existing databases:** schema changes are Alembic migrations (see [Database](#database)). A SQLite database from before Alembic is adopted on the first start and keeps its data. Logins now require a Gmail address, so accounts registered with another domain cannot sign in.

## Architecture and design system

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the layers, design tokens, components, motion rules, and the decisions behind them.

## Future Improvements

Planned enhancements include:
- stronger production deployment configuration
- expanded role-based recommendations
- more advanced skill taxonomy coverage
- improved scoring for edge-case evidence sources
- LLM-powered recommendation generation

## License and Project Context

This project is developed as part of:
- 22UIS717P
- Basaveshwar Engineering College Bagalkote
- Department of Information Science & Engineering

## Repository

GitHub:
https://github.com/Adi-byte-ARP/skilldna-ai

## Contribution

Contributions, issue reports, and suggestions are welcome. See `CONTRIBUTING.md` for project contribution guidelines.
