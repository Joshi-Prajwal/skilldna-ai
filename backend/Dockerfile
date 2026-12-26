# Bakes Tesseract OCR into the image so OCR works out of the box on any
# machine that can run this container -- no manual "install tesseract"
# step for whoever deploys or runs this, on any OS.
FROM python:3.12-slim

# tesseract-ocr: the actual OCR engine (this is the whole point of this file)
RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# TESSERACT_CMD is intentionally left unset here -- apt installs tesseract
# to /usr/bin/tesseract, which is already on PATH inside this image, so
# pytesseract finds it automatically. (TESSERACT_CMD only matters for local
# Windows dev, where PATH often isn't set up by the installer.)
# Default for running this image on its own. docker-compose.yml overrides it with PostgreSQL.
ENV DATABASE_URL=sqlite:////app/data/skilldna.db
RUN mkdir -p /app/data /app/uploads

# Run as an ordinary user. It owns only what the app writes to. A named volume created by an
# earlier image belongs to root: fix it with `docker compose run --user root backend chown -R app /app/uploads`.
RUN useradd --system --uid 10001 --no-create-home app && chown app /app/data /app/uploads
USER app

EXPOSE 8000
# Wait for the database, apply the Alembic migrations (`alembic upgrade head`, plus adoption
# of a pre-Alembic database), then start the server. If the migration fails the container
# exits instead of serving a half-migrated schema.
# With DEMO_MODE=1 the demo account is refilled on the way; if that fails the app still starts.
# PORT is set by hosts such as Render. One worker: the rate limiter and the sign-in lockout
# live in memory, so more workers would each keep their own count.
CMD ["sh", "-c", "python -m app.db_bootstrap && { python scripts/seed_demo.py --only-if-enabled || echo 'demo seed failed; starting without it'; } && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]
