"""Password hashing (stdlib PBKDF2, no C-extension deps) and JWT issuing/verification.

SECRET_KEY and the token lifetime come from app.config, which refuses a weak secret in
production. Tokens carry a unique id (jti) so a revocation list can be added later; tokens
issued before jti existed are still accepted until they expire.
"""
import os
import base64
import hashlib
import hmac
import uuid
from datetime import datetime, timedelta, timezone

import jwt

from app.config import settings

SECRET_KEY = settings.secret_key
JWT_ALGORITHM = "HS256"
TOKEN_TTL_MINUTES = settings.jwt_ttl_minutes

PBKDF2_ITERATIONS = 200_000


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return base64.b64encode(salt).decode() + "$" + base64.b64encode(dk).decode()


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_b64, hash_b64 = stored.split("$")
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(hash_b64)
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
        return hmac.compare_digest(dk, expected)
    except Exception:
        return False


# Verified when the email is unknown, so a login attempt costs the same PBKDF2 work
# whether or not the account exists.
DUMMY_PASSWORD_HASH = hash_password(uuid.uuid4().hex)


def create_access_token(user_id: int, email: str, ttl_minutes: int | None = None) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "email": email,
        "exp": now + timedelta(minutes=TOKEN_TTL_MINUTES if ttl_minutes is None else ttl_minutes),
        "iat": now,
        "jti": uuid.uuid4().hex,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> dict | None:
    try:
        # exp and sub are required; jti is not, so tokens issued before it existed still work.
        return jwt.decode(token, SECRET_KEY, algorithms=[JWT_ALGORITHM], options={"require": ["exp", "sub"]})
    except jwt.PyJWTError:
        return None
