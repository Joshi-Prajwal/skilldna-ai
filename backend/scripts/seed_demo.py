"""Create or refresh the read-only demo account with synthetic data.

Run from backend/, with DATABASE_URL pointing at the database to fill:

    python scripts/seed_demo.py
    python scripts/seed_demo.py --only-if-enabled    do nothing unless DEMO_MODE=1 (container start)

Safe to run repeatedly. Prints no secrets.
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import settings  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.services.demo import seed_demo  # noqa: E402
from app.services.scoring_engine import build_report  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Create or refresh the demo account.")
    parser.add_argument("--only-if-enabled", action="store_true")
    args = parser.parse_args(argv)
    if args.only_if_enabled and not settings.demo_mode:
        return 0
    db = SessionLocal()
    try:
        user = seed_demo(db)
        report = build_report(db, user.id)
        print(f"Demo account ready: {len(report['all_scores'])} skills, score {report['overall_score']}.")
    finally:
        db.close()
    if not settings.demo_mode:
        print("Note: DEMO_MODE is not 1 here, so this server will not let anyone sign in to it.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
