# SkillDNA AI: architecture and design system

This document describes how the project is put together, why, and the rules to follow when changing it.

## 1. System overview

```mermaid
flowchart LR
  subgraph Browser
    UI[React app<br/>HashRouter, GSAP motion]
    API[lib/api.js<br/>one client for every endpoint]
    UI --> API
  end
  subgraph Backend [FastAPI backend]
    R[routers/<br/>HTTP only]
    S[services/<br/>rules and parsing]
    M[models/<br/>SQLAlchemy tables]
    R --> S
    R --> M
    S --> M
  end
  API -- JSON, bearer token --> R
  M --> DB[(SQLite or<br/>PostgreSQL)]
  S --> OCR[Tesseract OCR]
  S --> GH[GitHub API]
```

- **Frontend** (`frontend/`): React 19 with Vite. Routes use `HashRouter`, so the app works on static hosting (GitHub Pages) without server rewrites.
- **Backend** (`backend/`): FastAPI. Routers handle HTTP and validation; services hold the rules (identity, scoring, plan, daily challenge); models hold the tables.
- **Dev wiring:** Vite proxies every backend route prefix to port 8000 (see `vite.config.js`). Production sets `VITE_API_URL`.

## 2. Frontend layers

| Layer | Folder | Responsibility | May import from |
|---|---|---|---|
| Pages | `src/pages/` | One screen each. Composes layout and components, owns page state. | components, ui, layout, lib, context |
| Layout | `src/layout/` | Shared chrome: the app header and its navigation list. | ui, context, lib |
| Components | `src/components/` | Feature components: upload cards, report panel, history, motion helpers. | ui, lib |
| UI primitives | `src/ui/` | Design-system pieces with no business logic: Button, Card, Badge, EmptyState, Skeleton, ThemeToggle, Toast, ErrorBoundary. | lib only |
| Lib | `src/lib/` | Non-React logic: API client, theme store, motion utilities, account rules. | nothing from React components |
| Context | `src/context/` | Auth session. | lib |

Rules:
1. Pages never call `fetch`. They call `api.*` from `lib/api.js`, so the base URL, token and error shape live in one place.
2. Shared primitives are used instead of hand-written styles. A new button is a `Button`, a new card is a `Card`.
3. Components that need a router, auth or toasts read them through their hooks, and a test renders them inside the matching provider.
4. Animation goes through `lib/motion.js` (`useGsap`), which scopes GSAP to the component, respects reduced motion, and cleans up on unmount.

## 3. Design system

### 3.1 Tokens

All colour lives in `src/index.css` under `@theme`. Utilities such as `bg-paper`, `text-ink` and `border-line` read these variables, so changing a token changes the whole app.

| Token | Light | Dark | Use |
|---|---|---|---|
| `paper` | `#F6F7F4` | `#0D1117` | page background |
| `surface` | `#FFFFFF` | `#161C25` | cards, inputs, popovers |
| `ink` | `#10151A` | `#E6EAF0` | primary text and primary buttons |
| `ink-soft` | `#4A5158` | `#97A2B1` | secondary text |
| `line` | `#D8DBD3` | `#2A313C` | borders and dividers |
| `helix-teal` | `#0F9E8E` | `#3CCFB4` | verified, success, primary accent |
| `helix-violet` | `#6C5CE0` | `#9C8EFF` | claimed, secondary accent |
| `signal-coral` | `#E85D4C` | `#FF8270` | errors, gaps, violations |

Rules:
- Never write a raw colour in a component. Use a token, so dark mode keeps working.
- Never use `bg-white`. Use `bg-surface`. The dark theme depends on it.
- The `-soft` variants are for tinted backgrounds behind text in the matching accent colour.

### 3.2 Typography

- Display: Space Grotesk (headings, buttons, labels in the UI).
- Body: Inter.
- Mono: IBM Plex Mono (eyebrows, numbers, status, timestamps).

### 3.3 Theme

- Preference is `light`, `dark` or `system`, stored in `localStorage` under `skilldna-theme`.
- `initTheme()` runs in `main.jsx` before the first render, so there is no flash.
- Switching theme eases the colours over 0.4 s. The transition class is removed afterwards, so it never slows normal interaction.

### 3.4 Components

| Component | Purpose | Variants |
|---|---|---|
| `Button` | Every button | `primary`, `ink`, `ghost`, `danger`; `sm`, `md`, `lg` |
| `Card` | Every bordered surface | tone `default`, `teal`, `coral`, `violet` |
| `Badge` | Status labels | tone `neutral`, `teal`, `coral`, `violet` |
| `EmptyState` | What to do when there is no data yet | title, body, action |
| `Skeleton`, `SkeletonLines` | Loading placeholders that match the final layout | size via className |
| `ThemeToggle` | Light, dark, automatic | — |
| `ToastProvider`, `useToast` | Short messages: `success` announced politely, `error` assertively | tone |
| `ErrorBoundary` | Recoverable message per page, reset on navigation | — |
| `AppHeader` | The one header for signed-in pages, with the current page marked | width `wide`, `page`, `narrow` |
| `SourceCard`, `SourceChip` | One evidence source, in its own colour: the card with the round "+" button, and the chip beside a skill | states `empty`, `loading`, `counted`, `not_counted`, `replaced`, `error` |
| `Tabs`, `Accordion`, `Stepper` | Navigation inside a page, with the standard keyboard patterns | tabs `underline`, `pill` |
| `Modal`, `Drawer` (`Dialog.jsx`) | Dialogs with a focus trap, Escape to close, and focus returned to the opener | drawer `right` (bottom sheet on a phone), `left` |
| `DataTable` | Lists of records; rows become cards below 1024 px | loading, empty, error, sortable columns (a list of choices on cards) |
| `Menu` | The actions on one row of a table, with the menu keyboard pattern | danger item |
| `TextField`, `PasswordField`, `SelectField`, `TextArea`, `Checkbox` (`Field.jsx`) | Form fields with a visible label, hint and written error | loading, disabled, error |
| `ProgressRing`, `ScoreGauge` | Progress, and the score split into one segment per source | loading, empty |
| `Tooltip`, `Spinner` | Extra help on hover and focus; a loading mark | — |

Every primitive and state is shown at `/#/design` (`pages/DesignGuide.jsx`), in both themes. It is not linked from the app. Add a new primitive there too: that page is what the screenshot and accessibility checks run against. Source colours and icons come from `lib/sources.js`; chart colours from `lib/chartTheme.js`. The primary `Button` has a darker bottom edge that presses down (`.btn-edge` in `index.css`). Entrance animation is CSS (`.reveal`, `.fade-in`, `.grow-x`, `.ring-draw`); Framer Motion is no longer a dependency.

### 3.5 Motion

- Entrances: `Appear` (fade and lift on mount, keyed per screen), GSAP timelines on dashboards, CSS `.reveal`.
- Scroll: `ScrollProgress`; on the landing page only the two example numbers count up as they come into view.
- Ambient: `AmbientBackground` (aurora); the landing hero's `Helix` turns on the browser's frame timer, without GSAP.
- The landing page: `pages/Landing.jsx` (header and hero, in the main bundle) and `components/landing/` (everything below, its own chunk). `.band-dark` in `index.css` gives a section the dark palette on a light page.
- The live exam screen has no motion, so nothing distracts from the timer.
- Reduced motion (`prefers-reduced-motion`) turns off every continuous and scroll-driven effect and shows content in its final state.

### 3.6 Layout

- On narrow screens the header's navigation is a drawer opened by the menu button, and the bar names the current page. The avatar opens the account menu (Profile, Administration for admins, Log out). The helper button is fixed to the bottom-right corner (`.helpbot` in `index.css`), and every `main` ends with space to scroll clear of it.
- Signed-in pages share one header. Its width matches its page: `wide` for the dashboard, `page` for the plan, `narrow` for the daily challenge and exam screens.
- Content uses `px-6 md:px-10` gutters.
- Below 1280 px the e-mail address is hidden in the header, so navigation always fits.

## 4. Backend architecture

| Layer | Folder | Responsibility |
|---|---|---|
| Routers | `app/routers/` | HTTP: parse input, call services, return responses. No scoring rules here. |
| Services | `app/services/` | Rules: `identity.py` (name checks), `account_rules.py` (Gmail and password), `scoring_engine.py`, `roadmap.py`, `mock_engine.py`, `daily_engine.py`, `ocr_service.py`, `resume_parser.py`, `github_analyzer.py`. |
| Models | `app/models/` | SQLAlchemy tables and Pydantic response schemas. |
| Utils | `app/utils/` | Password hashing and tokens, safe file names. |
| Database | `app/database.py`, `app/db_bootstrap.py`, `migrations/` | Engine and sessions; applying Alembic migrations and adopting a pre-Alembic database; the migration files. |

Key decisions:
- **Identity:** every document is checked against the account name before it can count. A mismatch is stored with its own status (`name_mismatch`, `name_unverified`) and is excluded from scoring.
- **Scoring:** only submissions with status `processed` contribute. Reports are computed on read and never written. `GET /report/{id}/explain` returns the same user's working (each skill's confidences and each source's points) from the same functions, for the "How was this score calculated?" drawer.
- **Pages:** the dashboard is `/app`, the report `/app/report` (`/report` and `/app/score` redirect to it), the first-time set-up `/app/onboarding`. Whether the set-up has been seen is remembered per browser (`lib/onboarding.js`).
- **Batches:** a multi-file upload gives each file its own result. One bad file does not stop the others.
- **Demo account:** `app/services/demo.py`. One fixed non-Gmail address, so it cannot be registered or signed in to with a password. `get_current_user` refuses every method but GET, HEAD and OPTIONS for it (two helper routes that store nothing are excepted), so a new write route is covered without doing anything; a GET that writes must check `user.is_demo` itself, and `tests/test_demo.py` compares row counts across every GET.
- **Accounts:** Gmail only. Dotted and undotted forms of an address map to the same mailbox (`email_canonical`).
- **Passwords:** PBKDF2-SHA256 with a per-user salt. The rules are enforced at sign-up and mirrored in the form for live feedback.
- **Migrations:** every schema change is an Alembic migration in `backend/migrations/versions/`. `0001_baseline` is the schema as it was when Alembic was introduced; later files build on it. See section 9.

## 5. Testing

| Suite | Command | Covers |
|---|---|---|
| Backend unit and API | `cd backend && pytest` | Services, routes, identity, accounts, plan, daily, mock, security |
| Frontend unit | `cd frontend && npm test` | Pages, primitives, theme, toasts, header, rules |
| Browser flows | `cd e2e && npm run e2e` | Sign-up, plan, daily, exam, against a built app |
| Motion | `cd e2e && node motion.mjs` | Helix, in-page scrolling, reduced motion, phone layout |
| Live suites | `cd e2e && node live/run-all.mjs` | Uploads, identity checks, interview, profile and account flows, against the dev server |

CI runs the first two, on SQLite and PostgreSQL, and builds the Docker images. The browser suites are run by hand.

## 6. Conventions

- Keep files focused. A page composes; a service decides; a primitive renders.
- Name data attributes for animation hooks (`data-plan-card`, `data-word`) instead of styling classes.
- Every new route is wrapped by the route error boundary (it is applied in `App.jsx`) and every new signed-in page renders `AppHeader`.
- Changing a token, a rule or a status name needs a test in the same change.

## 7. Integrity, the AI interview, the assistant and the profile

- **Integrity (`services/integrity.py`).** Signals from the browser and from the answers add points: tab switches, window blur, fullscreen exit, copy/cut/paste attempts, camera loss, answers that arrive in a burst, answers that match someone else's word for word, and long answers given within seconds. At 5 points the mock test or AI interview is submitted automatically, and the reason and each signal are recorded. These are signals, not proof: a person reviews anything that matters.
- **AI interview (`services/interviewer.py`, `services/llm.py`).** A rule-based interviewer always runs. If `ANTHROPIC_API_KEY` is set, the same flow uses the Anthropic Messages API for wording and feedback, and falls back to the rule-based engine if the reply cannot be read.
- **Personal assistant (`services/assistant.py`, `services/assistant_context.py`).** Answers general questions from curated facts. Signed-in users who allow it (profile setting "let the assistant use my progress") also get one-tap actions: next step, week plan, progress, roles. The assistant reads summaries (scores, plan, streak), never documents.
- **Roles (`services/roles.py`).** Roles are ranked by how much of each role's skills the evidence already shows, with the strong, weak and missing skills listed. The plan follows the chosen target role, or the top recommendation once there is evidence.
- **Profile (`services/profile.py`, `routers/profile.py`).** Identity, the target role, a skill summary, achievements, one history timeline across every feature, and a JSON export that leaves out document text.
- **Honest note (`services/motto.py`).** One thought a day, shown on the dashboard, the profile and in the assistant.

## 8. Production hardening

| Concern | Where | Rule |
|---|---|---|
| Settings | `app/config.py` | Environment is read once. `ENV=production` refuses a weak `SECRET_KEY` or wildcard `CORS_ORIGINS` at import. Other modules import `settings`; they do not call `os.getenv` for these values. |
| Version | `app/__init__.py` | `__version__` is the only place the version is written. |
| CORS, headers, request log | `app/main.py`, `app/middleware.py` | Explicit origins, the methods and headers the frontend sends, security headers on every response, one JSON log line per request. |
| Uploads | `app/services/upload_guard.py` | Both upload routers call `check_upload` then `store`. Size while reading, type by magic bytes, PDF and image content checks, server-chosen stored name, path verified inside `uploads/`. |
| Rate limits, lockout | `app/services/rate_limit.py` | `rate_limit("auth" \| "upload" \| "llm")` route dependency; `login_guard` for failed sign-ins. In memory, per process. |
| Tokens | `app/utils/security.py` | `jti` and configurable lifetime. Tokens without `jti` remain valid. |
| Logging | `app/logging_config.py` | All code logs through `log`. A filter redacts sensitive fields and token-shaped text, and drops exception messages. Never pass request bodies or document text to it. |

A new upload route must go through `upload_guard`. A new route that calls an LLM or an external API must take a `rate_limit` dependency. Tests: `backend/tests/test_hardening_*.py`.

## 9. Database

- **Engines:** SQLite for development and tests, PostgreSQL in production. `app/config.py` rewrites `postgres://` and `postgresql://` to `postgresql+psycopg://`. PostgreSQL connections do not use server-side prepared statements, so pooled connections (Supabase, PgBouncer) work.
- **Changing the schema:** edit `app/models/db_models.py`, run `alembic revision --autogenerate -m "..."` from `backend/`, read the generated file, and commit both. `tests/test_db_migrations.py` fails if the models and migrations disagree. Autogenerate does not see check constraints or column type conversions; add those by hand.
- **Applying migrations:** `app/db_bootstrap.py`. `DB_BOOTSTRAP` picks what the app does on start: `migrate` (development), `none` (production, where the container entrypoint runs `python -m app.db_bootstrap` once before the server), `create_all` (tests).
- **Pre-Alembic databases:** a database with the app's tables and no Alembic version is adopted. The column fix-ups the old `ensure_columns()` made are applied once, the database is stamped at `0001_baseline`, and later migrations run. It is stamped at the baseline rather than at head so that it still receives everything added since.
- **Time:** every timestamp column is `UTCDateTime` (`app/models/types.py`): `TIMESTAMP WITH TIME ZONE` on PostgreSQL, and always a timezone-aware UTC value in Python on both databases. Never compare a database timestamp with a naive `datetime`; use `datetime.now(timezone.utc)`.
- **JSON:** plain `JSON` columns (not `JSONB`), so key order is preserved. Reassign a JSON value to save it (`row.answers = {**row.answers, key: value}`); in-place changes are not tracked.
- **Text comparison:** PostgreSQL compares text case-sensitively. Emails are lowercased before they are stored or looked up; do the same for any new text key.
- **Indexes:** PostgreSQL does not index foreign keys by itself. A column used in a `filter()` gets `index=True` unless a unique constraint already starts with it.
- **Activity log:** `log_activity(db, user, action, details)` in `app/services/activity.py`. It never raises, cleans `details` of anything sensitive, takes the IP from the current request, and commits the session. Call it after your own commit.
- **Roles and disabled accounts:** `users.role` is `user` or `admin` (enforced by a check constraint); `users.is_active` false blocks sign-in (403 after a correct password) and makes existing tokens fail with 401 in `get_current_user`.
- **Tests on PostgreSQL:** `scripts/test_postgres.sh` runs the whole suite against a throwaway `postgres:16`. Tests marked `@pytest.mark.postgres` only run there.

## 10. Administration

- **Access:** `require_admin` in `routers/admin.py` is a dependency of the router itself, so a route added there cannot forget it. It builds on `get_current_user`: 401 for no or bad token or a disabled account, 403 for a signed-in non-admin. The frontend hides the link and guards the route (`layout/AdminRoute.jsx`), but that is presentation only.
- **Rules:** `services/admin.py` holds them, and both the API and `scripts/manage_user.py` call the same functions. `ensure_admin_remains` keeps at least one active admin; `update_user` and `delete_user` refuse changes to the acting admin's own account.
- **Bootstrap:** `ADMIN_EMAILS`, compared with `canonical_email`. `promote_if_listed` runs after registration and after a successful sign-in. It only ever promotes.
- **Statistics:** `platform_stats` reads `extracted_skills` joined to processed submissions and scores each user with `score_evidence`, the same pure function the report uses. Dates are grouped in Python, so SQLite and PostgreSQL give the same answer. The `skill_scores` table is not read by anything and is no longer written.
- **Scoring is pure:** `compute_scores_for_user` returns `SkillResult` values and never touches the session. Do not add computed scores to a session again; any later commit in the request would save them.
- **Documents:** the submission list selects metadata columns only, so `raw_text` is never loaded. Error messages are cut to 300 characters.
- **Uploaded files:** each upload records `stored_filename` and `size_bytes` (migration `0003`). Deleting a user commits the database changes first and removes files second.
- **Tokens:** a token must match its account's email and must not be older than the account. SQLite reuses the id of a deleted user for the next sign-up, so the id alone is not enough.
- **Frontend:** `pages/Admin.jsx` uses the `ui/` primitives. `components/AdminCharts.jsx` is a separate lazy chunk, so Recharts is only downloaded when an admin opens the page. Charts skip animation under `prefers-reduced-motion` and carry a text summary.

Limits: no camera or face analysis is performed; a browser cannot prove who is answering. The AI features are only as good as the model configured, and run without one in rule-based mode.
