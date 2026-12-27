# Changelog

All notable changes to this project are documented here.

## Unreleased

Fixes from an audit of the published repository ([report](docs/AUDIT_REPORT.md)).

- **Security:** dependencies with known vulnerabilities upgraded (backend and frontend). The backend
  container runs as a non-root user, and CI builds both images and checks `/health`.
- **Fixed:** uploading the same file again no longer shows "Could not read". The browser check scripts
  crashed on Windows, raced the app or expected the old header.
- **Docs:** certificate confidence range, privacy and limitation notes, missing settings, and the
  frontend README.
- **Accessibility:** low-contrast text on the plan, daily and profile pages now uses the readable shades.
- Unused assets, dependencies and a lint warning removed.

## 3.0.0 - 2026-12-27

First public release.

### Security
- Production refuses to start with a missing or weak secret or with wildcard CORS.
- Upload checks (size, file type from content, PDF page limit), rate limits, sign-in lockout,
  security headers and redacted JSON logs.

### Database
- PostgreSQL support and Alembic migrations; an existing SQLite database is adopted and keeps its data.

### Administration
- Admin page with statistics, users, submissions and an activity log.

### Interface
- A design system with self-hosted fonts and a style guide at `/#/design`.
- Rebuilt landing page, dashboard and report (with a score explanation), sign-in and registration,
  a skippable first-time set-up, and admin tables that work on a phone.

### Demo and deployment
- An optional read-only demo account with synthetic data.
- A wake-up notice for sleeping free-tier servers, deployment files and [DEPLOY.md](DEPLOY.md).

### Tests and fixes
- Many more backend and frontend tests; CI runs them on SQLite and PostgreSQL with Tesseract.
- A short text PDF is now read when Tesseract is not installed, instead of being rejected for lack of OCR.
- The profile page and helper no longer show a 0-day streak when the server's date is ahead of UTC.
- Names used in tests, fixtures and examples are fictional.

### Detailed notes

- Local cleanup before v3 work: uploads, the SQLite database, `.env`, the virtualenv and `node_modules` moved out of the tree; `.gitignore` now covers `.env`, `*.db`, `uploads/*`, `node_modules`, `.venv` and `dist`; added `CLAUDE.md` with working rules.
- Backend tests now run on Windows: `backend/tests/conftest.py` puts the test database in the platform temp directory instead of the hard-coded `/tmp`. No test files changed.
- Backend production hardening:
  - `app/config.py` reads settings once. With `ENV=production` the app refuses to start on a missing, short or default `SECRET_KEY`, or on missing or wildcard `CORS_ORIGINS`.
  - CORS: explicit origins, methods `GET/POST/PUT/OPTIONS`, headers `Authorization` and `Content-Type`, no credentials. **Changed default:** in development, an unset `CORS_ORIGINS` now allows only the local Vite origins instead of `*`.
  - Uploads: 10 MB limit while reading, type from magic bytes, 15-page PDF cap, friendly rejection of encrypted or corrupt files, server-chosen stored names that cannot leave `uploads/`, at most 10 certificates per batch. **Changed:** `original_filename` is now the cleaned base name of the client's filename; an oversized resume returns 413.
  - Rate limiting with `429` and `Retry-After` on sign-in, sign-up, uploads, GitHub analysis, assistant and interview endpoints. Off under pytest; `RATE_LIMIT_ENABLED=0` disables it.
  - Sign-in: same response and timing for an unknown email and a wrong password; lockout with backoff after 5 failures.
  - JWT: `jti` and `JWT_TTL_MINUTES`. Old-format tokens still work.
  - Security headers on every response; `/health` checks the database (503 on failure); version 2.0.0 read from `app/__init__.py`; `/` now also returns `version`.
  - Structured JSON logging with redaction of passwords, tokens and document text.
  - README documents supported Python versions (3.12, 3.13). Requirement pins are unchanged.
- Production-ready database:
  - Alembic migrations (`backend/migrations/`): `0001_baseline` is the existing schema, `0002_production_schema` adds everything below. `ensure_columns()` is gone. An existing SQLite database is adopted (stamped at the baseline, then upgraded) and keeps its data.
  - `DB_BOOTSTRAP` chooses what the app does to the schema on start: `migrate` (development), `none` (production), `create_all` (tests). `python -m app.db_bootstrap` waits for the database and migrates.
  - `activity_logs` table and `log_activity()`; called on register, sign-in success and failure, uploads, report views, and mock and interview start and finish. No delete route exists, so the `delete` action is defined but not yet used.
  - `users.role` (`user`/`admin`) and `users.is_active`. A disabled user gets 403 on sign-in and 401 on existing tokens. `scripts/manage_user.py` sets them. The user object in responses gains `role`.
  - PostgreSQL support: `postgres://` and `postgresql://` URLs are normalised to `psycopg` 3; no server-side prepared statements; timestamps are stored as `TIMESTAMP WITH TIME ZONE` and are always UTC-aware in Python. **Changed:** `user.created_at` and the interview list's `started_at` now carry a UTC offset in responses.
  - New indexes on filtered columns (`submissions.user_id`, `submissions.status`, `extracted_skills.submission_id`, `skill_scores.user_id`, `mock_sessions.user_id`, `daily_attempts.day`).
  - `docker-compose.yml` runs PostgreSQL 16 with a healthcheck and volume; the backend image migrates before it starts. The old SQLite volume is no longer used and its data is not copied.
  - `scripts/test_postgres.sh` / `.ps1`, a `postgres` pytest marker, and a `backend-postgres` CI job. **Not run on the development machine (no Docker or PostgreSQL there).**
  - New dependencies: `alembic==1.20.1`, `psycopg[binary]==3.2.13`.
- Administration module (FR10):
  - **Fixed:** `compute_scores_for_user` no longer adds score objects to the database session. Viewing the plan, profile or daily challenge used to save them, which is how `skill_scores` reached 1,488 rows for 4 users. Existing rows are left in place; the table is no longer written or read.
  - **Fixed:** a signed-in token is now also checked against the account's email and creation time. SQLite reuses a deleted user's id, so an old token could otherwise have matched the next account created.
  - `GET /admin/stats`, `GET /admin/users`, `PATCH /admin/users/{id}`, `DELETE /admin/users/{id}`, `GET /admin/submissions`, `GET /admin/activity`. Admin only: 401 unauthenticated, 403 for normal users.
  - `ADMIN_EMAILS` promotes listed accounts at registration or next sign-in.
  - An admin cannot demote, disable or delete themselves; the last active admin cannot be removed (also enforced in `scripts/manage_user.py`, with `--force`). Every admin change is logged.
  - Migration `0003_submission_files`: `submissions.stored_filename` and `submissions.size_bytes`, recorded on new uploads.
  - Frontend: `/app/admin` (admins only), an Admin link in the header for admins, stat tiles, three lazy-loaded charts, and Users, Submissions and Activity tabs.
  - **Changed:** CORS now also allows `PATCH` and `DELETE`, which the admin page uses.
  - Tests changed because the facts they asserted changed: the CORS method list, the migration head, and the delete-route reminder (now a check that the one DELETE route logs).
- Design research: `docs/design/DESIGN_PLAN.md` (audit, tokens, type, components, wireframes, accessibility, honesty rules, build order and performance budget) and 68 "before" screenshots in `docs/design/before/`. No application code changed.
- Design plan step 0 (bugs found in the "before" screenshots; numbers refer to `docs/design/DESIGN_PLAN.md`):
  - B4: the landing page's comparison numbers are in the markup, so they are correct with reduced motion instead of stuck at 0.
  - B6: chart axis text and grid lines use theme tokens (`src/lib/chartTheme.js`); skill names on the report chart were nearly invisible in the light theme.
  - B10: one date format everywhere, "14 Nov 2026" (`src/lib/dates.js`). Pages no longer call `toLocale…String` themselves.
  - B11: the daily challenge starts on the user's own role (target role, or best fit) instead of always "Full-Stack Developer".
  - B12: report scores carry a new `display_name` ("FastAPI", "PostgreSQL"); `skill_name` is unchanged. Recommendations use the same spelling.
  - B13: the sign-up form no longer uses a real person's name as its example.
  - B19: in the admin user list, registering counts as the first sign-in.
  - Also: "1 admin" instead of "1 admins" on the admin page.
- Design plan step 1 (tokens): the evidence-source palette (resume violet, GitHub teal, LinkedIn blue, certificates amber, gap coral, each with a pastel-card and a text shade, in both themes), navy band, action and focus colours, radii (`rounded-control/card/block/pill`), three shadows, layers, durations and easings, all in `src/index.css`. The older colour names are aliases of the new ones, so no screen changed (checked by comparing all 68 views pixel by pixel). `src/test/tokens.test.js` checks the values and the WCAG AA contrast of every text pair.
- Design plan step 2 (fonts): Space Grotesk, Inter, IBM Plex Mono and Instrument Serif Italic are self-hosted from `@fontsource` packages (Latin subset, 119 kB, two files preloaded); the Google Fonts import is removed. New `font-accent` utility for the one serif word per headline. `npm run build` now runs `scripts/check-budget.mjs`, which fails the build when a performance budget is exceeded.
- Design plan step 3 (primitives): `ui/` rebuilt to the plan. Button (primary has a 4 px bottom edge that presses, AA-contrast face, `loading`), Card and Badge (a tone per source, AA text shades), and new SourceCard, SourceChip, Tabs, Accordion, Stepper, Modal and Drawer (focus trap), DataTable (cards on narrow screens), form fields, ProgressRing, ScoreGauge, Tooltip and Spinner. Toasts: errors stay until dismissed. One blue focus ring everywhere. New hidden style guide at `/#/design` showing every component and state. Framer Motion is removed; its animations are now CSS. axe reports no violations on `/#/design` in either theme at 390 or 1440 px.
- Design plan step 4 (app shell): the header has a working menu on narrow screens (a drawer listing every page, with the current one marked), an account menu on the avatar (Profile, Administration for admins, Log out), and the Admin link for admins. The helper button is always in the bottom-right corner, smaller on a phone, and every page leaves room to scroll its last line clear of it.
- Design plan step 5: the dashboard's upload cards and score are now `SourceCard` and `ScoreGauge`. Source colours are the same everywhere (resume violet, GitHub teal, LinkedIn blue, certificates amber, gap coral); the report no longer colours resume teal and GitHub violet, and chart bars no longer borrow source colours for categories. Small text uses the AA shades. Fixed: the dashboard's evidence column was cut off on a 390 px screen.
- Design plan step 6: the dashboard is rebuilt (score gauge, evidence coverage, strengths and gaps, score history, recommended roles, evidence cards, identity check, practice) and the report has its own page at `/app/report` (`/report` and `/app/score` redirect to it). Each skill opens to show which sources back it, drawn as two strands; skills by category as a radar. A "How was this score calculated?" drawer shows the user's own numbers, from a new read-only endpoint `GET /report/{id}/explain`; existing responses are unchanged. "Mock test" is now "Practice" in the navigation and headings.
- Sign-in and register use a split layout with problems shown under each field, a password strength meter and plainer error messages. New accounts, and a first sign-in with nothing uploaded, go to a skippable four-step set-up at `/app/onboarding`, also linked from the dashboard. Identity check rows no longer split file names on a phone.
- Admin lists use the shared table: cards below 1024 px, sortable column headings on the users list (a list of choices on narrow screens), and each user's actions behind a menu that works from the keyboard. Deleting asks in a dialog with Cancel focused. Admin charts use a neutral colour, so they no longer look like evidence sources, and every top skill is labelled. The server's rules are unchanged.
- Landing page rebuilt: dark hero, four source cards, how it works with an example that uses the real scoring rule, a screenshot of a demo account, claimed against verified, audiences, privacy, FAQ and a closing call to action, with a menu on phones. The empty band is gone. The helix no longer turns when reduced motion is asked for, and no longer loads GSAP. Added `robots.txt`. Three background components only the old page used were removed.
- A sleeping free server is explained: after three seconds, or on a network, 502 or 503 error, a bar says the server is waking, shows progress, retries for about 90 seconds, then offers Retry. Requests wait for `/health` first, so nothing that writes is sent twice, and an unreachable server no longer signs anyone out.
- A read-only demo account, off unless `DEMO_MODE=1`: "Try the demo account" on the landing and sign-in pages, a banner on every page, synthetic data from `scripts/seed_demo.py`. Every write is refused for it, it cannot be an administrator, and its sign-in is rate limited. `GET /auth/demo` says whether it is offered; the demo user's response carries `is_demo: true` (other responses are unchanged).
- Deployment files: `render.yaml`; the container listens on `PORT`, runs one worker and refills the demo when `DEMO_MODE=1`. New optional settings `CLIENT_IP_HEADER` (a caller address that cannot be forged) and `HEALTH_DB_CACHE_SECONDS`. CI installs Tesseract and runs the frontend tests; GitHub Pages publishing is off unless `ENABLE_PAGES` is `true`, and reads `VITE_API_URL` from a repository variable.
- A demo sign-in now refreshes demo data whose dates have aged.
- Added `DEPLOY.md`: database, backend, frontend, demo, first admin, keep-alive, smoke test (Render, Neon or Supabase, Vercel).
- A real-looking name and e-mail addresses in tests, test images, comments and one error message were replaced with the fictional "Tarun Example", in every local commit.

## 2.0.0 - 2026-09-23

- Released the version-2 SkillDNA AI assessment workflow.
- Added resume PDF parsing and evidence-based skill extraction.
- Added GitHub repository evidence analysis, OCR uploads, scoring reports, and JWT authentication.
- Fixed backend CI by installing pytest and reportlab test dependencies.
- Fixed frontend CI compatibility by running the Vite/Tailwind toolchain on Node.js 20.
- Set backend and frontend application metadata to version 2.0.0.

## 0.1.0 - Unreleased

- Initial planning.
