<div align="center">

# SkillDNA AI

**Evidence-based career skill assessment.**<br>
A skill on a resume is a claim. SkillDNA checks it against what else you can show.

[![CI](https://github.com/Joshi-Prajwal/skilldna-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/Joshi-Prajwal/skilldna-ai/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Joshi-Prajwal/skilldna-ai)](https://github.com/Joshi-Prajwal/skilldna-ai/releases)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue)](#licence)
[![Contributions welcome](https://img.shields.io/badge/contributions-welcome-brightgreen)](CONTRIBUTING.md)

<!-- LIVE-DEMO -->
**[Quick start](#quick-start)** Â· **[Documentation](docs/ARCHITECTURE.md)** Â· **[Contributing](CONTRIBUTING.md)**

</div>

![SkillDNA AI: dashboard, report, landing page and phone views](docs/screenshots/hero-collage.png)

SkillDNA AI reads a student's or early-career developer's resume, public GitHub repositories, LinkedIn
export and certificates, and turns them into one score out of 100 with the working shown: which skills
are backed by which source, which rest on a single claim, and what to do next. It is a web app with a
FastAPI backend and a React frontend that you run yourself.

## Why SkillDNA AI

- **Every skill is a claim until a second source confirms it.** One source alone gives a modest score.
- **Evidence per skill.** Each skill lists the sources behind it.
- **An explainable score.** "How was this score calculated?" shows your own numbers, step by step. The
  scoring is a fixed rule, not a model.
- **A roadmap that knows what you have shown.** Gaps for a target role become tasks, projects and
  resources; skills seen only on a resume count as weak, not missing.

| Evidence source | What is read | Confidence it can give a skill | Weight in the total |
|---|---|---|---|
| Resume (PDF) | Text of the file, matched to a skill list | 0.40 to 0.58, by how the skill is used | 30 |
| GitHub | Public repositories and their main language | up to 0.90 | 30 |
| LinkedIn (screenshot or profile PDF) | The Skills section and the connection count | as a resume mention; communication 0.30 to 0.70 from connections | 25 |
| Certificates (PDF or image) | Text of the file, by OCR for images | a resume-style match plus 0.20, so 0.60 to 0.78 | 15 |

The name on a resume, LinkedIn upload or certificate must match the account name, or the file is kept
but not counted.

## Features

- **Dashboard and report:** score, source coverage, strengths and gaps, score history, recommended
  roles, skills by category, and the score explanation.
- **Skill-gap plan and full roadmap:** phases, weekly tasks you can tick off, projects and official
  resource links for a target role.
- **Daily challenge:** one question a day, multiple choice or free text, with streaks. Optional browser
  and email reminders.
- **Practice:** a timed, proctored mock test and a conversational AI interview with a scorecard.
- **Helper:** answers questions about the app. It uses written answers unless you add an Anthropic key.
- **Administration:** statistics, users, submissions and an activity log.
- **Sign-in:** Gmail addresses with a password, a first-time set-up, light and dark themes, phone layouts.
- **Read-only demo account** with synthetic data.

## Screenshots

All screenshots use the synthetic demo data. More sizes and pages are in
[docs/screenshots](docs/screenshots).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/05-dashboard-dark.png">
  <img src="docs/screenshots/05-dashboard.png" alt="Dashboard with the SkillDNA score, evidence coverage, strengths and gaps">
</picture>

*Dashboard: the score and what it rests on.*

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/06-report-dark.png">
  <img src="docs/screenshots/06-report.png" alt="Report listing each skill with its score and sources">
</picture>

*Report: every skill with its sources.*

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/07-score-explainer-dark.png">
  <img src="docs/screenshots/07-score-explainer.png" alt="Panel explaining how the score was calculated">
</picture>

*The score, worked through with the user's own numbers.*

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/08-roadmap-dark.png">
  <img src="docs/screenshots/08-roadmap.png" alt="Full roadmap for a target role">
</picture>

*A full roadmap for a role, from the start.*

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/02-landing-how-it-works-dark.png">
  <img src="docs/screenshots/02-landing-how-it-works.png" alt="Landing page section explaining how two sources confirm a skill">
</picture>

*Landing page: how it works.*

![Set-up screen before an AI interview](docs/screenshots/10-ai-interview.png)

*AI interview: set-up check before the first question.*

![Administration page with user statistics and charts](docs/screenshots/14-admin.png)

*Administration.*

## How it works

```mermaid
flowchart LR
  B["Browser<br/>React app"] -->|"JSON over HTTPS, bearer token"| A["FastAPI backend<br/>parsers and scoring"]
  A --> O["Tesseract OCR<br/>images and scanned PDFs"]
  A --> G["GitHub REST API<br/>public data"]
  A --> D[("SQLite or PostgreSQL")]
  A -.->|"only with an API key"| L["Anthropic API<br/>helper and interview wording"]
```

Each source gives a skill a confidence between 0 and 1, and the skill's score is
100 Ã— (1 âˆ’ the product of (1 âˆ’ confidence)), known as noisy-OR, so independent sources add up without
ever passing 100. In the demo data SQL has 0.44 from the resume and 0.40 from LinkedIn, giving
100 Ã— (1 âˆ’ 0.56 Ã— 0.60) = **66.4**, where the resume alone would give 44. The overall score adds, for
each source, its weight times the average score of the skills that source backs: the demo account's four
sources earn 20.6, 20.6, 18.2 and 13.9 points, for **73.3 out of 100**.

## Tech stack

| Part | Built with |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS 4, React Router, GSAP, Recharts |
| Backend | Python, FastAPI, SQLAlchemy 2, Alembic, PyJWT |
| Documents | PyMuPDF, pdfplumber, Tesseract through pytesseract, Pillow |
| Database | SQLite for development, PostgreSQL for deployment |
| Tests | pytest, Vitest, Testing Library |

## Quick start

You need Git, Python 3.12 or 3.13 (not 3.14: a pinned package has no build for it), Node.js 22.22 or newer, and
Tesseract for images and scanned PDFs.

### Windows (PowerShell)

```powershell
git clone https://github.com/Joshi-Prajwal/skilldna-ai.git
cd skilldna-ai\backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
winget install UB-Mannheim.TesseractOCR
Copy-Item .env.example .env
```

In `backend\.env` set `TESSERACT_CMD=C:\Program Files\Tesseract-OCR\tesseract.exe`, then create the
database and start the server:

```powershell
python -m app.db_bootstrap
uvicorn app.main:app --reload --port 8000
```

In a second terminal, from the `skilldna-ai` folder:

```powershell
cd frontend
npm ci
npm run dev
```

### macOS and Linux

```bash
git clone https://github.com/Joshi-Prajwal/skilldna-ai.git
cd skilldna-ai/backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
brew install tesseract            # Linux: sudo apt-get install tesseract-ocr
cp .env.example .env
python -m app.db_bootstrap
uvicorn app.main:app --reload --port 8000
```

In a second terminal, from the `skilldna-ai` folder:

```bash
cd frontend
npm ci
npm run dev
```

Open <http://localhost:5173>. The API and its documentation are at <http://localhost:8000/docs>.

### Docker Compose

```bash
docker compose up --build
```

This starts PostgreSQL 16, the backend (with Tesseract) and the frontend at <http://localhost:5173>.
It passes only `ENV`, `SECRET_KEY`, `GITHUB_TOKEN` and `POSTGRES_PASSWORD` from your shell to the
containers; add other variables to `docker-compose.yml`.

To host it on free plans, see [DEPLOY.md](DEPLOY.md).

## Configuration

Backend variables go in `backend/.env` or the environment. None is required for local development.

| Variable | Required | Purpose (default) |
|---|---|---|
| `ENV` (or `APP_ENV`) | On a real deployment | `production` turns on the startup checks and HSTS (`development`) |
| `SECRET_KEY` | In production | Signs sign-in tokens; at least 32 characters |
| `CORS_ORIGINS` | In production | Exact frontend origins, comma-separated (local Vite addresses) |
| `DATABASE_URL` | No | SQLite or PostgreSQL URL (`sqlite:///./skilldna.db`) |
| `DB_BOOTSTRAP` | No | `migrate`, `none` or `create_all` (`migrate`; `none` in production) |
| `TESSERACT_CMD` | Windows | Path to the Tesseract program when it is not on `PATH` |
| `GITHUB_TOKEN` | No | Raises the GitHub limit from 60 to 5,000 requests an hour |
| `ANTHROPIC_API_KEY` | No | Turns on model-written helper and interview replies |
| `ANTHROPIC_MODEL` | No | Model used with that key |
| `ADMIN_EMAILS` | No | Addresses that become administrators |
| `DEMO_MODE` | No | `1` offers the read-only demo account |
| `JWT_TTL_MINUTES` | No | Token lifetime (10080, seven days) |
| `MAX_UPLOAD_MB` | No | Size of one file (10) |
| `MAX_REQUEST_MB` | No | Size of one request (60) |
| `MAX_PDF_PAGES` | No | Pages in one PDF (15) |
| `MAX_IMAGE_MEGAPIXELS` | No | Size of one image (40) |
| `MAX_FILES_PER_BATCH` | No | Certificates in one upload (10) |
| `RATE_LIMIT_ENABLED` | No | `0` turns rate limiting off (on) |
| `RATE_LIMIT_AUTH_PER_MINUTE` | No | Sign-in and sign-up per address (10) |
| `RATE_LIMIT_UPLOAD_PER_MINUTE` | No | Uploads and GitHub analysis per user (20) |
| `RATE_LIMIT_LLM_PER_MINUTE` | No | Helper and interview per user (30) |
| `RATE_LIMIT_DEMO_PER_MINUTE` | No | Demo sign-ins per address (5) |
| `LOGIN_MAX_FAILURES` | No | Failures before a lockout (5) |
| `LOGIN_LOCKOUT_SECONDS` | No | First lockout, doubling after that (30) |
| `LOGIN_LOCKOUT_MAX_SECONDS` | No | Longest lockout (900) |
| `TRUST_PROXY_HEADERS` | Behind a proxy | Read the caller's address from the proxy's header (off) |
| `CLIENT_IP_HEADER` | No | Which header that is, for example `cf-connecting-ip` |
| `HEALTH_DB_CACHE_SECONDS` | No | How long `/health` trusts its last database answer (0) |
| `LOG_LEVEL` | No | Log level (`INFO`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | For email reminders | Used by `scripts/send_reminders.py` |
| `APP_URL` | For email reminders | Link put in reminder emails |
| `PORT` | No | Port the container listens on (8000) |
| `VITE_API_URL` | For a deployed frontend | Backend address, set when the frontend is built |
| `POSTGRES_PASSWORD` | No | Database password for Docker Compose |

## Demo account

Set `DEMO_MODE=1`, then fill the account from `backend/`:

```bash
python scripts/seed_demo.py
```

"Try the demo account" then appears on the landing and sign-in pages. All of its data is invented and
every change is refused.

## Privacy and security

**Stored by the server:** your name, Gmail address and a salted password hash; uploaded files; the text
extracted from them and the skills found; your GitHub username and target role; plan, practice, interview and daily-challenge history; and an
activity log that includes IP addresses. Camera video is not uploaded.

**Sent elsewhere:**

- GitHub: the username you enter.
- Anthropic, only if `ANTHROPIC_API_KEY` is set: helper questions and recent messages (also from
  visitors who are not signed in), and, unless you
  turn it off on your profile, your first name, target role, score, strengths, gaps and streak; in an
  interview, the role, the question and your answer. Uploaded documents are not sent.
- Spoken interview answers use your browser's speech recognition, which in some browsers sends audio to
  the browser maker.

**Protections:** upload checks by file content, size and page limits; rate limits (sign-in 10 a minute
per address, uploads 20 and helper or interview 30 a minute per user); a lockout after repeated wrong
passwords; security headers; logs without passwords, tokens or document text.

**There is no self-service account deletion yet.** An administrator can delete an account, which removes
its data and uploaded files.

## Limitations

- OCR accuracy depends on the image; skills are matched against a fixed list, so some are missed.
- GitHub analysis sees public repositories only, and each repository's main language.
- **The GitHub username is not verified as yours.**
- Email addresses are not verified. Register any `ADMIN_EMAILS` address yourself before sharing a site.
- With an Anthropic key set, visitors who are not signed in can use the helper on your key, within the
  per-address rate limit.
- There is no live job-market data; role expectations are written into the app.
- Document checks compare names; they do not prove a certificate is genuine.
- Proctoring runs in the browser and cannot see a second device or another person.
- Interview and free-text grading is keyword-based unless a model is configured, and even then the score
  comes from the rules.
- Rate limits and lockouts are kept in memory, per process, and reset on restart. Signing out does not
  revoke a token.
- Free-tier hosting sleeps when idle; the first visit then takes a while.
- Some small labels on the plan, daily and profile pages have low colour contrast.

## Tests

```bash
cd backend && python -m pytest -q
```

```bash
cd frontend && npm test -- --run && npm run lint && npm run build
```

At 3.0.0 there are 512 backend tests and 319 frontend tests. Without Tesseract and PostgreSQL, 15 of
the backend tests are skipped. CI runs the suite on SQLite and again on PostgreSQL, both with Tesseract.
CI also builds both Docker images and checks the backend's `/health`. Browser checks are in
[e2e](e2e/README.md); they are run by hand, not in CI.

## Roadmap

- Self-service account deletion
- Token revocation and a shared store for rate limits
- Checking that the GitHub account belongs to the user
- Finishing the redesign of the plan, daily and profile pages, including contrast

## Contributing

Issues and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems
privately as described in [SECURITY.md](SECURITY.md).

## Credits

Original project team: Aditya Pattar, Tanish Kunthe, Swayam Hiremath and Sujal Bevanur, guided by
Prof. Chetana R Shivanagi, Basaveshwar Engineering College, Bagalkote. Maintained by
[Prajwal Joshi](https://github.com/Joshi-Prajwal). See [CREDITS.md](CREDITS.md).

## Licence

[MIT](LICENSE).
