"""Set a user's role, or disable or re-enable an account. There is no admin API for this yet.

Run from backend/:

    python scripts/manage_user.py someone@gmail.com --show
    python scripts/manage_user.py someone@gmail.com --role admin
    python scripts/manage_user.py someone@gmail.com --disable
    python scripts/manage_user.py someone@gmail.com --enable

A disabled user cannot sign in, and tokens already issued to them stop working at once.
The last active admin cannot be demoted or disabled unless you add --force.
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.database import SessionLocal  # noqa: E402
from app.models.db_models import USER_ROLES, User  # noqa: E402
from app.services.account_rules import canonical_email  # noqa: E402
from app.services.admin import AdminRuleError, ensure_admin_remains  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Change a user's role or active state.")
    parser.add_argument("email")
    parser.add_argument("--role", choices=USER_ROLES)
    state = parser.add_mutually_exclusive_group()
    state.add_argument("--disable", action="store_true")
    state.add_argument("--enable", action="store_true")
    parser.add_argument("--show", action="store_true", help="print the account and change nothing")
    parser.add_argument("--force", action="store_true",
                        help="allow a change that leaves the platform with no active admin")
    args = parser.parse_args(argv)

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email_canonical == canonical_email(args.email)).first()
        if not user:
            print(f"No account found for {args.email}.", file=sys.stderr)
            return 1
        if not args.show and not args.force:
            try:
                ensure_admin_remains(db, user, role=args.role, is_active=False if args.disable else None)
            except AdminRuleError as e:
                print(f"Refused: {e} (use --force to do it anyway)", file=sys.stderr)
                return 2
        if args.role == "admin" and user.is_demo:
            print("Refused: the demo account cannot be an administrator.", file=sys.stderr)
            return 2
        if args.role:
            user.role = args.role
        if args.disable:
            user.is_active = False
        if args.enable:
            user.is_active = True
        if not args.show:
            db.commit()
            db.refresh(user)
        print(f"id={user.id} email={user.email} role={user.role} active={user.is_active}")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
