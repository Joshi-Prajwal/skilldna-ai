# Audit of the published repository

27 December 2026. Repository `Joshi-Prajwal/skilldna-ai`, branch `main`.

## Scorecard

| Area | Result | Why |
|---|---|---|
| Published state | **Warn** | Clean and working, but `main` is unprotected, dependency alerts are off, and release `v3.0.0` predates these fixes. |
| Secrets and privacy | **Pass** | No real secret, private file or unintended personal data found by pattern scan. |
| Correctness | **Pass** | All unit and API tests pass. One browser check needs Tesseract, which this machine lacks. |
| README accuracy | **Pass** | Errors found were fixed. Some setup routes are untried (see below). |
| Security | **Warn** | Known vulnerabilities upgraded away except one in Pillow. Some design choices need a decision. |
| Quality | **Warn** | Lint, npm audit and axe are clean. Landing LCP is 3.0 s against a 2.5 s target. |

## Findings

No Critical findings in the running application. The advisories npm rated "critical" were in
development tools (Vite, Vitest), so they are rated High here.

| ID | Severity | Where | What | Fixed | Commit |
|---|---|---|---|---|---|
| F1 | High | `backend/requirements.txt` | Known vulnerabilities in PyJWT, Starlette, python-multipart, Pillow, pdfminer and others | Yes, except F12 | `47e7044` |
| F2 | High | `frontend/package.json` | Known vulnerabilities in React Router, Vite, Vitest and others | Yes | `cb9c802` |
| F3 | Medium | `e2e/package.json` | Known vulnerabilities behind Puppeteer (development only) | Yes | `f59796e` |
| F4 | Medium | `backend/Dockerfile` | Container ran as root, and the image had never been built | Yes; CI now builds it and checks `/health` | `6bef088` |
| F5 | Medium | `POST /assistant/chat` | With `ANTHROPIC_API_KEY` set, visitors who are not signed in can spend it, within the rate limit | **No**: your decision. Now stated in the README | `424e48f` |
| F6 | Medium | Dashboard upload cards | Uploading the same file again was labelled "Could not read" | Yes, with a test | `1db48b0` |
| F7 | Medium | Plan, Daily, Profile | Low colour contrast (axe "serious") | Yes | `d8d8c8e` |
| F8 | Low | `e2e/run.mjs`, `motion.mjs` | Crashed on Windows before the first check | Yes | `0567fa6` |
| F9 | Low | `e2e/live/` | Checks raced the app, expected the old header, or expected a name since replaced | Yes | `9c2218e` |
| F10 | Low | README, `.env.example`, ARCHITECTURE, `frontend/README.md` | Wrong certificate confidence range, missing privacy and limit notes, missing settings, an out-of-date note, an untouched template README | Yes | `424e48f` |
| F11 | Low | Frontend | Lint warning, unused assets and dependencies | Yes | `d808f89`, `cddc5cd` |
| F12 | Medium | `Pillow==13.0.0` | CVE-2026-137940; `pip-audit` lists no fixed version | **No**: none to move to | |
| F13 | Low | Passwords | PBKDF2-SHA256 at 200,000 iterations; current guidance is higher | **No**: the stored format does not record the count, so it needs a migration plan | |
| F14 | Low | `POST /auth/register` | A 409 reveals that an address is registered | **No**: design choice | |
| F15 | Low | Accounts | Email ownership is not verified, so an unregistered `ADMIN_EMAILS` address can be claimed | **No**: documented | |
| F16 | Low | `frontend/Dockerfile` | nginx runs as root | **No** | |
| F17 | Low | `docs/design/DESIGN_PLAN.md` | Says "someone else's repository" and refers to screenshots that were never committed | **No**: historical document | |
| F18 | Low | Landing page | LCP 3.0 s on Lighthouse mobile (target 2.5 s) | **No** | |

## What was verified, and how

- **Published state:** `gh` for visibility, topics, licence, release and asset, CI runs, issues and
  protection settings. Tracked files listed and matched against private-file patterns. Every relative
  link and anchor in the Markdown files checked, and external links requested.
- **Secrets and privacy:** a pattern scan of every object in history (keys, tokens, database
  addresses, emails, names). Matches are test and placeholder values; real names appear only in the
  credits. Commits use the GitHub no-reply address. Demo data is synthetic, and a sample of the
  screenshots was viewed.
- **Clean clone (Python 3.13):** virtualenv, `pip install`, database bootstrap, backend tests, `npm ci`,
  frontend tests, lint, build. The server and dev server were started as the README describes and the
  dev proxy answered.
- **Tests, latest CI run:**

  | Where | Backend | Frontend |
  |---|---|---|
  | CI, SQLite (Python 3.12) | 502 passed, 10 skipped | 320 passed |
  | CI, PostgreSQL | 512 passed | |
  | This machine, without Tesseract | 497 passed, 15 skipped | 320 passed |

- **Browser checks:** `run.mjs` 7 of 7, `motion.mjs` 8 of 8. Every live suite passes except one check,
  certificate upload, which needs Tesseract. These are Puppeteer scripts, run by hand and not in CI.
- **Security:** every route called anonymously, as another user, and as the demo account; the demo
  changed no rows. Production configuration checks, upload limits and rate limits are covered by the
  existing tests. `pip-audit` and `npm audit`.
- **Accessibility:** axe on eight pages, light and dark, 390 and 1440 px: no violations.
- **Lighthouse mobile, landing page:** performance 92, accessibility 100, best practices 100, SEO 100.
- **Dependency note:** FastAPI is held at 0.136.3. Version 0.137 changes how routes are listed, which
  would blind the tests that check every write route is protected.

## Not verified

- **Docker on this machine** is not installed. CI builds both images and starts only the backend.
- **Docker Compose** has never been run, nor `scripts/test_postgres.sh` / `.ps1` (CI runs the same tests).
- **Deployment:** nothing has been created on Render, Vercel or a hosted database. There is no
  `vercel.json`, and the guide does not need one.
- **Setup steps:** `winget install`, PowerShell activation under a restricted execution policy, and the
  macOS and Linux instructions.
- **Python 3.12** was not available locally; only CI used it.
- **Secret scanners:** gitleaks and trufflehog were not installed, so the scan is pattern-based.
- **OCR in a browser**, a real microphone, camera and voice.
- **The origin of** `e2e/live/fixtures/speech.wav`. If it records a real person, replace it.

## Needs your decision

1. **Publish `v3.0.1`?** The `v3.0.0` source archive still has the old, vulnerable dependencies. A new
   release is better than moving the tag.
2. **Anonymous use of the Anthropic key (F5):** keep it, or require sign-in for model replies.
3. **Protect `main`** (require CI to pass) and **turn on Dependabot alerts**. Both are repository settings.
4. **Licence and credits:** left as they are. Confirm the four named team members are content to be
   named and to have the code under MIT.
5. **Backups outside the repository** (`skilldna-quarantine/*.bundle`) still hold an old name and your
   private email. Delete them when you no longer need them.

## Ten suggestions, in order

1. Publish `v3.0.1`.
2. Protect `main` and turn on Dependabot alerts and updates.
3. Require sign-in before the helper calls the model.
4. Verify email addresses, or create the first administrator by script only.
5. Raise password hashing strength, storing the iteration count with each hash.
6. Add self-service account deletion.
7. Run the browser checks in CI, with Tesseract, so they cannot go stale again.
8. Run the frontend container as a non-root user and add a `compose` smoke test.
9. Bring the landing page's LCP under 2.5 s.
10. Move to a FastAPI release after 0.136 by rewriting the route-coverage tests to read the OpenAPI schema.
