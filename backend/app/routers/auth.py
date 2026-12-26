from fastapi import APIRouter, Depends, HTTPException, Header, Request
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.db_models import User
from app.models.schemas import RegisterRequest, LoginRequest, AuthResponse, UserOut
from app.services.account_rules import (
    canonical_email, normalise_gmail, password_problems, validate_full_name,
)
from app.logging_config import log
from app.services import activity
from app.services.admin import promote_if_listed
from app.services.demo import DEMO_READ_ONLY, DEMO_SAFE_POSTS, demo_user, refresh_if_stale
from app.services.activity import log_activity
from app.services.rate_limit import client_ip, login_guard, rate_limit, too_many_requests
from app.utils.security import (
    DUMMY_PASSWORD_HASH, hash_password, verify_password, create_access_token, decode_access_token,
)

router = APIRouter(prefix="/auth", tags=["auth"])

ACCOUNT_DISABLED = "This account has been disabled."
TOKEN_CLOCK_SKEW_SECONDS = 5


def _token_belongs_to(payload: dict, user: User) -> bool:
    """A token names its user by id, and ids can be reused: SQLite hands a deleted user's id
    to the next account. So a token must also match the account's email, and must not be
    older than the account itself. Claims a token does not carry are not checked."""
    email = payload.get("email")
    if email and canonical_email(str(email)) != canonical_email(user.email):
        return False
    issued_at = payload.get("iat")
    if isinstance(issued_at, (int, float)) and user.created_at is not None:
        if issued_at < user.created_at.timestamp() - TOKEN_CLOCK_SKEW_SECONDS:
            return False
    return True


def get_current_user(
    request: Request,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    """Dependency that resolves the bearer token to a real User row, or 401s.

    Use this on any route that should trust `user_id` from the token instead
    of an unauthenticated path/query parameter.
    """
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    token = authorization.split(" ", 1)[1].strip()
    payload = decode_access_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired session")
    try:
        user_id = int(payload["sub"])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(status_code=401, detail="Invalid or expired session")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=401, detail="User no longer exists")
    if not _token_belongs_to(payload, user):
        raise HTTPException(status_code=401, detail="Invalid or expired session")
    if not user.is_active:
        # A token issued before the account was disabled stops working immediately.
        raise HTTPException(status_code=401, detail=ACCOUNT_DISABLED)
    if user.is_demo:
        if not settings.demo_mode:
            raise HTTPException(status_code=401, detail="The demo is switched off.")
        # Here rather than on each route, so a route added later is read-only too.
        if request.method not in ("GET", "HEAD", "OPTIONS") and request.url.path not in DEMO_SAFE_POSTS:
            raise HTTPException(status_code=403, detail=DEMO_READ_ONLY)
    return user


@router.post("/register", response_model=AuthResponse, dependencies=[Depends(rate_limit("auth", by="ip"))])
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    try:
        name = validate_full_name(payload.name)
        email = normalise_gmail(payload.email)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    problems = password_problems(payload.password, email)
    if problems:
        raise HTTPException(
            status_code=400,
            detail="Password needs " + ", ".join(problems) + ".",
        )

    canonical = canonical_email(email)
    existing = db.query(User).filter(User.email_canonical == canonical).first()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this Gmail address already exists. Try logging in instead.")

    user = User(
        name=name,
        email=email,
        email_canonical=canonical,
        hashed_password=hash_password(payload.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.email)
    log_activity(db, user, activity.REGISTER)
    promote_if_listed(db, user)  # ADMIN_EMAILS bootstrap
    return {"token": token, "user": user}


LOGIN_FAILED = "Incorrect email or password."
LOGIN_LOCKED = "Too many failed sign-in attempts. Please wait and try again."


@router.post("/login", response_model=AuthResponse, dependencies=[Depends(rate_limit("auth", by="ip"))])
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    try:
        email = normalise_gmail(payload.email)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    canonical = canonical_email(email)
    ip = client_ip(request)

    # Checked before the password, for known and unknown emails alike, so a locked-out
    # caller learns nothing about whether the account exists or the password was right.
    wait = login_guard.retry_after(canonical, ip)
    if wait:
        log_activity(db, None, activity.LOGIN_FAILURE, {"reason": "locked_out"})
        raise too_many_requests(wait, LOGIN_LOCKED)

    user = db.query(User).filter(User.email_canonical == canonical).first()
    # Always do one full password verification. An unknown email is checked against a dummy
    # hash, so both failures take the same time and return the same response.
    stored = user.hashed_password if user and user.hashed_password else DUMMY_PASSWORD_HASH
    password_ok = verify_password(payload.password, stored)
    if not user or not user.hashed_password or not password_ok:
        lockout = login_guard.record_failure(canonical, ip)
        log.warning("login_failed", extra={"client": ip, "locked_for_seconds": lockout or None})
        # user_id is recorded when the email belongs to an account. The typed email is not stored.
        log_activity(db, user, activity.LOGIN_FAILURE,
                     {"reason": "bad_credentials", "locked_for_seconds": lockout or None})
        raise HTTPException(status_code=401, detail=LOGIN_FAILED)

    if not user.is_active:
        # Only reached with the correct password, so this does not reveal which emails have
        # accounts. It is not counted towards the lockout: the password was right.
        log.warning("login_refused_disabled", extra={"user_id": user.id})
        log_activity(db, user, activity.LOGIN_FAILURE, {"reason": "account_disabled"})
        raise HTTPException(status_code=403, detail=ACCOUNT_DISABLED)

    login_guard.record_success(canonical, ip)
    token = create_access_token(user.id, user.email)
    log.info("login_succeeded", extra={"user_id": user.id})
    log_activity(db, user, activity.LOGIN_SUCCESS)
    promote_if_listed(db, user)  # ADMIN_EMAILS bootstrap
    return {"token": token, "user": user}


@router.get("/demo")
def demo_status():
    """Whether to offer the demo."""
    return {"enabled": settings.demo_mode}


@router.post("/demo", response_model=AuthResponse, dependencies=[Depends(rate_limit("demo", by="ip"))])
def demo_sign_in(db: Session = Depends(get_db)):
    """Sign in to the shared read-only demo account. No password, and nothing to guess."""
    if not settings.demo_mode:
        raise HTTPException(status_code=404, detail="The demo is switched off.")
    user = demo_user(db)
    if user is None:
        raise HTTPException(status_code=503, detail="The demo account is not set up yet.")
    if user.role == "admin" or not user.is_active:
        log.error("demo_account_refused", extra={"user_id": user.id, "role": user.role})
        raise HTTPException(status_code=403, detail="The demo is not available.")
    refresh_if_stale(db, user)
    return {"token": create_access_token(user.id, user.email), "user": user}


@router.get("/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)):
    return current_user


def authorize_user(user_id: int, current_user: User = Depends(get_current_user)) -> User:
    """Dependency for routes whose path contains a user_id: the caller must be
    logged in AND must be that user. Without this, anyone who knew a numeric id
    could read or write another person's data."""
    if current_user.id != user_id:
        raise HTTPException(status_code=403, detail="You can only access your own data")
    return current_user


def get_optional_user(request: Request, authorization: str | None = Header(default=None),
                      db: Session = Depends(get_db)) -> User | None:
    """The signed-in user if the request carries a valid token, otherwise None. Never raises."""
    if not authorization:
        return None
    try:
        return get_current_user(request=request, authorization=authorization, db=db)
    except HTTPException:
        return None
