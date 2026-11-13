# SkillDNA browser end-to-end checks

These drive the real app in a headless Chrome: register, dashboard, improve plan, daily challenge, and the proctored mock exam.

1. Start the backend on port 8300 with a fresh database:
   `DATABASE_URL=sqlite:////tmp/e2e.db RATE_LIMIT_ENABLED=0 uvicorn app.main:app --port 8300` (run from `backend/`)
   The suites sign up and sign in many times a minute from one address, so the rate limiter is turned off for the run.
2. Build and serve the frontend pointed at it:
   `VITE_API_URL=http://127.0.0.1:8300 npm run build` then `npx vite preview --port 4173` (run from `frontend/`)
3. Run the checks from this folder:
   `npm install && npm run e2e` (user flows) and `node motion.mjs` (animation checks)

Chrome: set `CHROME_PATH` to a local Chrome or Chromium. If unset, the bundled `@sparticuz/chromium` binary is used (Linux only).
Results and screenshots of failures are written to `e2e/artifacts/`.
