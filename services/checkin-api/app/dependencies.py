"""Who is calling? FastAPI dependencies that turn a request into a Caller.

Routes use them like:  def route(c: Caller = Depends(current_caller))
"""

from dataclasses import dataclass

from fastapi import HTTPException, Request
from itsdangerous import BadSignature

from app.core.security import (
    ACCOUNT_COOKIE,
    MEMBER_COOKIE,
    MEMBER_DAYS,
    OWNER_COOKIE,
    SESSION_DAYS,
    account_serializer,
    fingerprint,
    session_serializer,
)
from app.db import connect


@dataclass
class Caller:
    user_id: str
    name: str
    family_id: str
    family_name: str
    role: str  # "owner" | "member"
    face: dict | None = None  # their doodle face, if they built one

    @property
    def is_owner(self) -> bool:
        return self.role == "owner"


_CALLER_SQL = (
    "SELECT u.id, u.name, f.id, f.name, m.role, u.password_hash, u.face FROM users u "
    "JOIN family_members m ON m.user_id = u.id JOIN families f ON f.id = m.family_id "
)


def caller_for_token(token: str) -> Caller | None:
    with connect() as conn:
        row = conn.execute(_CALLER_SQL + "WHERE u.access_token = %s AND m.role = 'member'", (token,)).fetchone()
    return Caller(*row[:5], face=row[6]) if row else None


def _caller_for_session(raw: str) -> Caller | None:
    try:
        data = session_serializer().loads(raw, max_age=SESSION_DAYS * 86400)
    except BadSignature:
        return None
    with connect() as conn:
        row = conn.execute(_CALLER_SQL + "WHERE u.id = %s AND m.role = 'owner'", (data.get("uid"),)).fetchone()
    if not row or not row[5] or data.get("pf") != fingerprint(row[5]):
        return None
    return Caller(*row[:5], face=row[6])


def account_id(request: Request) -> str | None:
    """The member account signed in on this browser, if any (and its password hasn't changed since)."""
    raw = request.cookies.get(ACCOUNT_COOKIE)
    if not raw:
        return None
    try:
        data = account_serializer().loads(raw, max_age=MEMBER_DAYS * 86400)
    except BadSignature:
        return None
    with connect() as conn:
        row = conn.execute("SELECT password_hash FROM accounts WHERE id = %s", (data.get("aid"),)).fetchone()
    if not row or data.get("pf") != fingerprint(row[0]):
        return None
    return data["aid"]


def caller_for_account(aid: str, user_id: str | None = None) -> Caller | None:
    """One of the account's group profiles: the one asked for, else the first by group name."""
    sql = _CALLER_SQL + "WHERE u.account_id = %s AND m.role = 'member' "
    args: tuple = (aid,)
    if user_id:
        sql, args = sql + "AND u.id = %s ", (aid, user_id)
    with connect() as conn:
        row = conn.execute(sql + "ORDER BY f.name, u.id LIMIT 1", args).fetchone()
    return Caller(*row[:5], face=row[6]) if row else None


def optional_caller(request: Request) -> Caller | None:
    """Member header (this tab) > organizer session > member cookie > member account."""
    if token := request.headers.get("X-Member-Token"):
        return caller_for_token(token)
    if raw := request.cookies.get(OWNER_COOKIE):
        if caller := _caller_for_session(raw):
            return caller
    if token := request.cookies.get(MEMBER_COOKIE):
        if caller := caller_for_token(token):
            return caller
    # Their current link was reset (or the cookie is gone) but they have an
    # account: the key ring still opens their first group.
    if aid := account_id(request):
        return caller_for_account(aid)
    return None


def current_caller(request: Request) -> Caller:
    caller = optional_caller(request)
    if caller is None:
        raise HTTPException(401, "Not signed in")
    return caller


def current_owner(request: Request) -> Caller:
    caller = current_caller(request)
    if not caller.is_owner:
        raise HTTPException(403, "Only the family organizer can do that")
    return caller
