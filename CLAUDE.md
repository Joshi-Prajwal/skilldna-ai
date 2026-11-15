# SkillDNA AI — working rules

FastAPI backend (`backend/`) + React/Vite frontend (`frontend/`). Evidence-based
skill assessment: resume, GitHub, LinkedIn and certificates roll up into one
SkillDNA score. See `README.md` and `docs/ARCHITECTURE.md` for the layers and
design-system rules.

This is someone else's project, worked on locally. The rules below are not optional.

## Rules

1. **Never push, never add remotes.** No `git push`, no `git remote add`, no
   `gh repo`/`gh pr` commands. All work stays in local commits.
2. **Never commit secrets or user data.** No `.env`, nothing under
   `backend/uploads/` (except `.gitkeep`), no `*.db`. Check `git status` before
   every commit.
3. **Verify after every change.** Run both, and report the real numbers:
   ```bash
   cd backend && python -m pytest -q
   ```
   ```bash
   cd frontend && npm test -- --run && npm run lint && npm run build
   ```
4. **Do not weaken or delete existing tests to make them pass.** Fix the code.
5. **Keep API response shapes backward compatible** unless a prompt explicitly
   says otherwise. Adding fields is fine; renaming or removing them is not.
6. **Respect `prefers-reduced-motion`.** Animation goes through
   `frontend/src/lib/motion.js` (`useGsap`); with reduced motion, content shows
   in its final state and nothing continuous or scroll-driven runs.
7. **Write a short `CHANGELOG.md` entry for each completed task.**
8. **Before big changes, show a plan first** and wait for a go-ahead.

## Local setup notes

- Backend tests run from `backend/` using the virtualenv at `backend/.venv`
  (activate it, or call `.venv/Scripts/python -m pytest -q` on Windows).
- This machine has Python 3.14 only. The pinned `pydantic==2.9.2` and
  `Pillow==10.4.0` have no 3.14 wheels, so the local venv uses newer versions of
  those two. `requirements.txt` is unchanged.
- `backend/tests/conftest.py` points the test database at the platform temp
  directory (the test modules' own `/tmp` default does not open on Windows) and
  removes the file afterwards. A `DATABASE_URL` set in the environment still wins.
- Tesseract is not installed here: 5 OCR tests skip and
  `test_linkedin_skills_only_pdf_is_not_counted_and_explains_name_requirement`
  fails for that reason alone. Baseline on this machine: 467 passed, 15 skipped,
  1 failed (483 collected); frontend 260 tests. The other 10 skips are the PostgreSQL-only tests.
- No Docker and no PostgreSQL on this machine. `scripts/test_postgres.sh`, the
  compose file, the Dockerfile start command and the `backend-postgres` CI job
  have never been run. Say so whenever a change depends on them.
- Schema changes need an Alembic migration (`alembic revision --autogenerate`
  from `backend/`, then review the file). Tests build tables with `create_all`;
  run `DB_BOOTSTRAP=migrate` with a temp `DATABASE_URL` to test on migrations.
- The rate limiter is off under pytest (`tests/conftest.py`); use the
  `rate_limits` fixture in a test that needs it on. Start the backend with
  `RATE_LIMIT_ENABLED=0` for the e2e suites.
- Backend tests write files into `backend/uploads/`; they are git-ignored.
- `backend/.env` is local only; create it from `backend/.env.example`.
- Items removed from the tree during cleanup live in `../skilldna-quarantine/`.
  Do not move them back into the repo.
