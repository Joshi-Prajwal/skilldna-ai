# Changelog

All notable changes to this project will be documented in this file.

## Unreleased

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

## 2.0.0 - 2026-09-23

- Released the version-2 SkillDNA AI assessment workflow.
- Added resume PDF parsing and evidence-based skill extraction.
- Added GitHub repository evidence analysis, OCR uploads, scoring reports, and JWT authentication.
- Fixed backend CI by installing pytest and reportlab test dependencies.
- Fixed frontend CI compatibility by running the Vite/Tailwind toolchain on Node.js 20.
- Set backend and frontend application metadata to version 2.0.0.

## 0.1.0 - Unreleased

- Initial planning.
