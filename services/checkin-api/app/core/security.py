"""Passwords, ids, private links and session cookies. No database access here.

- Organizer: email + password → a signed session cookie.
- Member (e.g. Mom): her private link /m/<token> IS her login. Opening it sets
  a long-lived cookie, so a bookmark keeps working. Resetting the link kills
  the old one immediately (the cookie holds the token itself).
"""

import base64
import hashlib
import hmac
import secrets

from fastapi import Response
from itsdangerous import URLSafeTimedSerializer

from app.core.config import COOKIE_SECURE, PUBLIC_BASE_URL, SECRET_KEY

OWNER_COOKIE = "session"
MEMBER_COOKIE = "member_token"
SESSION_DAYS = 60
MEMBER_DAYS = 400  # browsers cap cookies at ~400 days


# ------------------------------------------------------------ passwords ----

_SCRYPT = {"n": 2**14, "r": 8, "p": 1, "dklen": 32}


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, **_SCRYPT)
    return f"scrypt${base64.b64encode(salt).decode()}${base64.b64encode(digest).decode()}"


def verify_password(password: str, stored: str | None) -> bool:
    if not stored or not stored.startswith("scrypt$"):
        return False
    _, salt, digest = stored.split("$")
    check = hashlib.scrypt(password.encode(), salt=base64.b64decode(salt), **_SCRYPT)
    return hmac.compare_digest(check, base64.b64decode(digest))


# --------------------------------------------------------------- ids ----

def new_id(prefix: str) -> str:
    return f"{prefix}_{secrets.token_hex(4)}"


def new_access_token() -> str:
    return secrets.token_urlsafe(16)  # 22 chars, 128 bits: unguessable


def member_link(token: str) -> str:
    return f"{PUBLIC_BASE_URL}/m/{token}"


# ----------------------------------------------------------- cookies ----

def session_serializer() -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(SECRET_KEY, salt="owner-session")


def fingerprint(password_hash: str) -> str:
    # Changing the password logs out existing sessions.
    return hashlib.sha256(password_hash.encode()).hexdigest()[:12]


def set_owner_session(response: Response, user_id: str, password_hash: str) -> None:
    value = session_serializer().dumps({"uid": user_id, "pf": fingerprint(password_hash)})
    response.set_cookie(OWNER_COOKIE, value, max_age=SESSION_DAYS * 86400, httponly=True,
                        secure=COOKIE_SECURE, samesite="lax")


def set_member_session(response: Response, token: str) -> None:
    response.set_cookie(MEMBER_COOKIE, token, max_age=MEMBER_DAYS * 86400, httponly=True,
                        secure=COOKIE_SECURE, samesite="lax")


def clear_sessions(response: Response) -> None:
    response.delete_cookie(OWNER_COOKIE)
    response.delete_cookie(MEMBER_COOKIE)
