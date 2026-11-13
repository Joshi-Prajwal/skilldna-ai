# Changelog

All notable changes to this project will be documented in this file.

## Unreleased

- Local cleanup before v3 work: uploads, the SQLite database, `.env`, the virtualenv and `node_modules` moved out of the tree; `.gitignore` now covers `.env`, `*.db`, `uploads/*`, `node_modules`, `.venv` and `dist`; added `CLAUDE.md` with working rules.
- Backend tests now run on Windows: `backend/tests/conftest.py` puts the test database in the platform temp directory instead of the hard-coded `/tmp`. No test files changed.

## 2.0.0 - 2026-09-23

- Released the version-2 SkillDNA AI assessment workflow.
- Added resume PDF parsing and evidence-based skill extraction.
- Added GitHub repository evidence analysis, OCR uploads, scoring reports, and JWT authentication.
- Fixed backend CI by installing pytest and reportlab test dependencies.
- Fixed frontend CI compatibility by running the Vite/Tailwind toolchain on Node.js 20.
- Set backend and frontend application metadata to version 2.0.0.

## 0.1.0 - Unreleased

- Initial planning.
