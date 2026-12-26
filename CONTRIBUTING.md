# Contributing

Small, focused contributions are welcome. Please read the [code of conduct](CODE_OF_CONDUCT.md) first,
and report security problems privately as described in [SECURITY.md](SECURITY.md).

## Set up

Follow [Quick start](README.md#quick-start) in the README. Use Python 3.12 or 3.13 and Node.js 22.22 or newer.

## Before you open a pull request

Run the backend tests:

```bash
cd backend && python -m pytest -q
```

Then the frontend tests, lint and build (the build also enforces the size budget):

```bash
cd frontend && npm test -- --run && npm run lint && npm run build
```

OCR tests are skipped when Tesseract is not installed, and PostgreSQL tests are skipped without a
PostgreSQL database. CI runs both.

## Rules of the codebase

- One logical change per pull request.
- Do not weaken or delete an existing test to make it pass.
- Keep API response shapes backward compatible: adding fields is fine, renaming or removing is not.
- A schema change needs an Alembic migration (`alembic revision --autogenerate` from `backend/`).
- Animation goes through `frontend/src/lib/motion.js` and respects `prefers-reduced-motion`.
- Use synthetic data in tests, fixtures and screenshots. Never commit `.env`, a database or an upload.
- Add a short entry to [CHANGELOG.md](CHANGELOG.md).

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains the layers and the design system.
