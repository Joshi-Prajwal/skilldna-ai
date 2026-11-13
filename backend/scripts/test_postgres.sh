#!/usr/bin/env bash
# Run the backend test suite against a real PostgreSQL 16.
#
#   scripts/test_postgres.sh                 whole suite (run from backend/)
#   scripts/test_postgres.sh -m postgres     only the PostgreSQL-specific tests
#   scripts/test_postgres.sh -k upload       any other pytest arguments
#
# Needs Docker. It starts a throwaway postgres:16 container on a free local port, applies
# the Alembic migrations to it, runs pytest against it, and removes the container.
#
# To use a database you already have instead (it must be EMPTY and disposable: the tests
# write to it), set TEST_DATABASE_URL and Docker is not needed:
#
#   TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/skilldna_test scripts/test_postgres.sh
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -n "${PYTHON:-}" ]; then
  PY="$PYTHON"
elif [ -x .venv/bin/python ]; then
  PY=.venv/bin/python
elif [ -x .venv/Scripts/python.exe ]; then
  PY=.venv/Scripts/python.exe
else
  PY=python
fi

CONTAINER=""
cleanup() {
  if [ -n "$CONTAINER" ]; then
    docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

if [ -n "${TEST_DATABASE_URL:-}" ]; then
  export DATABASE_URL="$TEST_DATABASE_URL"
  echo "Using the database in TEST_DATABASE_URL."
else
  if ! command -v docker >/dev/null 2>&1; then
    echo "Docker is not installed. Install it, or set TEST_DATABASE_URL to an empty PostgreSQL database." >&2
    exit 2
  fi
  CONTAINER="skilldna-pgtest-$$"
  echo "Starting postgres:16 ($CONTAINER)..."
  docker run -d --name "$CONTAINER" \
    -e POSTGRES_USER=skilldna -e POSTGRES_PASSWORD=skilldna -e POSTGRES_DB=skilldna_test \
    -p 127.0.0.1::5432 postgres:16 >/dev/null
  for _ in $(seq 1 60); do
    if docker exec "$CONTAINER" pg_isready -U skilldna -d skilldna_test >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done
  PORT="$(docker port "$CONTAINER" 5432/tcp | head -n 1 | sed 's/.*://')"
  export DATABASE_URL="postgresql://skilldna:skilldna@127.0.0.1:${PORT}/skilldna_test"
fi

# Build the schema with the real migrations, not create_all, so they are what gets tested.
export DB_BOOTSTRAP=migrate
export RATE_LIMIT_ENABLED=0

echo "Applying migrations..."
"$PY" -m app.db_bootstrap

echo "Running pytest against PostgreSQL..."
"$PY" -m pytest -q "$@"
