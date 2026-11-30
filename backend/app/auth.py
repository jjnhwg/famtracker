"""Two kinds of identity:

- Members/viewers (Mom): the private link token IS the login. Opening
  /m/<token> stores it in a long-lived cookie so a bare bookmark still works.
  The frontend also sends it as an X-Member-Token header from member pages, so
  the owner can test a member's link in their own browser without the two
  identities getting mixed up. Resetting the token kills the old link at once.
- Owner (Justin): email + password, kept in a signed session cookie.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
from dataclasses import dataclass

from fastapi import Depends, HTTPException, Request, Response, status
from itsdangerous import BadSignature, URLSafeTimedSerializer
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .database import get_db
from .models import FamilyMember, Role, User

OWNER_COOKIE = "owner_session"
MEMBER_COOKIE = "member_token"
MEMBER_HEADER = "X-Member-Token"
OWNER_SESSION_DAYS = 60
MEMBER_COOKIE_DAYS = 400  # browsers cap cookie lifetime at ~400 days


# ------------------------------------------------------------ passwords ----

_SCRYPT = {"n": 2**14, "r": 8, "p": 1, "dklen": 32}


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, **_SCRYPT)
    return "scrypt$" + base64.b64encode(salt).decode() + "$" + base64.b64encode(digest).decode()


def verify_password(password: str, stored: str | None) -> bool:
    if not stored or not stored.startswith("scrypt$"):
        return False
    _, salt_b64, digest_b64 = stored.split("$")
    digest = hashlib.scrypt(password.encode(), salt=base64.b64decode(salt_b64), **_SCRYPT)
    return hmac.compare_digest(digest, base64.b64decode(digest_b64))


# --------------------------------------------------------------- tokens ----


def new_access_token() -> str:
    """22 URL-safe chars (128 bits) — unguessable, short enough for a text."""
    return secrets.token_urlsafe(16)


def member_link(token: str) -> str:
    return f"{get_settings().public_base_url}/m/{token}"


# ------------------------------------------------------- owner sessions ----


def _serializer() -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(get_settings().secret_key, salt="owner-session")


def _password_fingerprint(user: User) -> str:
    # Changing the password invalidates existing sessions.
    return hashlib.sha256((user.password_hash or "").encode()).hexdigest()[:12]


def set_owner_cookie(response: Response, user: User) -> None:
    value = _serializer().dumps({"uid": user.id, "pf": _password_fingerprint(user)})
    response.set_cookie(
        OWNER_COOKIE,
        value,
        max_age=OWNER_SESSION_DAYS * 86400,
        httponly=True,
        secure=get_settings().cookie_secure,
        samesite="lax",
        path="/",
    )


def set_member_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        MEMBER_COOKIE,
        token,
        max_age=MEMBER_COOKIE_DAYS * 86400,
        httponly=True,
        secure=get_settings().cookie_secure,
        samesite="lax",
        path="/",
    )


def clear_cookies(response: Response) -> None:
    response.delete_cookie(OWNER_COOKIE, path="/")
    response.delete_cookie(MEMBER_COOKIE, path="/")


# ------------------------------------------------------------- actors ----


@dataclass
class Actor:
    user: User
    family_id: int | None
    role: Role
    via: str  # "owner_session" | "member_token"

    @property
    def is_owner(self) -> bool:
        return self.role == Role.owner


def _membership(db: Session, user: User) -> FamilyMember | None:
    return db.scalars(select(FamilyMember).where(FamilyMember.user_id == user.id)).first()


def actor_for_token(db: Session, token: str) -> Actor | None:
    user = db.scalars(select(User).where(User.access_token == token)).first()
    if not user:
        return None
    m = _membership(db, user)
    if not m or m.role == Role.owner:
        return None
    return Actor(user=user, family_id=m.family_id, role=m.role, via="member_token")


def _actor_for_owner_cookie(db: Session, raw: str) -> Actor | None:
    try:
        data = _serializer().loads(raw, max_age=OWNER_SESSION_DAYS * 86400)
    except BadSignature:
        return None
    user = db.get(User, data.get("uid"))
    if not user or not user.email or data.get("pf") != _password_fingerprint(user):
        return None
    m = _membership(db, user)
    return Actor(user=user, family_id=m.family_id if m else None, role=Role.owner, via="owner_session")


def optional_actor(request: Request, db: Session = Depends(get_db)) -> Actor | None:
    # 1) explicit member header (member pages), 2) owner session, 3) member cookie
    header = request.headers.get(MEMBER_HEADER)
    if header:
        return actor_for_token(db, header)
    owner_raw = request.cookies.get(OWNER_COOKIE)
    if owner_raw:
        actor = _actor_for_owner_cookie(db, owner_raw)
        if actor:
            return actor
    member_raw = request.cookies.get(MEMBER_COOKIE)
    if member_raw:
        return actor_for_token(db, member_raw)
    return None


def current_actor(actor: Actor | None = Depends(optional_actor)) -> Actor:
    if actor is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not signed in")
    return actor


def current_owner(actor: Actor = Depends(current_actor)) -> Actor:
    if not actor.is_owner:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the family owner can do that")
    return actor
