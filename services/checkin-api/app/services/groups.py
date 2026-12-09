"""Members in more than one group: the groups they can see, switching, and accounts.

A member has one profile (users row) per group, each with its own private link.
Two things can tie profiles together:
  - this browser: every link it has opened (member_keys cookie), and
  - an account (email + password): users.account_id, so it works on any phone.
A request may see a profile only through one of those, so nobody can switch
into a group whose link they were never given.
"""

import psycopg
from fastapi import HTTPException, Request

from app.core import security
from app.db import connect
from app.dependencies import Caller, account_id
from app.schemas.auth import AccountRequest, LoginRequest


def tokens_from_request(request: Request) -> list[str]:
    """Every member link this browser holds: remembered keys, the current group, this tab's."""
    found = security.read_keys(request.cookies.get(security.KEYS_COOKIE))
    for extra in (request.cookies.get(security.MEMBER_COOKIE), request.headers.get("X-Member-Token")):
        if extra and extra not in found:
            found.append(extra)
    return found


def _profiles(tokens: list[str], aid: str | None) -> list[tuple]:
    """(userId, name, familyId, familyName, accountId, token) for each group profile visible here."""
    with connect() as conn:
        return conn.execute(
            "SELECT u.id, u.name, f.id, f.name, u.account_id, u.access_token FROM users u "
            "JOIN family_members m ON m.user_id = u.id JOIN families f ON f.id = m.family_id "
            "WHERE m.role = 'member' AND (u.access_token = ANY(%s::text[]) OR u.account_id = %s) "
            "ORDER BY f.name, u.name",
            (tokens, aid),
        ).fetchall()


def _account_email(aid: str | None) -> str | None:
    if not aid:
        return None
    with connect() as conn:
        row = conn.execute("SELECT email FROM accounts WHERE id = %s", (aid,)).fetchone()
    return row[0] if row else None


def list_groups(request: Request, c: Caller) -> dict:
    aid = account_id(request)
    rows = _profiles(tokens_from_request(request), aid)
    return {
        "hasAccount": aid is not None,
        "email": _account_email(aid),
        "groups": [
            {"userId": uid, "name": name, "familyId": fid, "familyName": fname, "active": uid == c.user_id}
            for uid, name, fid, fname, _acct, _tok in rows
        ],
    }


def switch(request: Request, user_id: str) -> tuple[dict, str]:
    """Returns (profile, token) for a group this browser or account can see."""
    for uid, name, fid, fname, _acct, token in _profiles(tokens_from_request(request), account_id(request)):
        if uid == user_id:
            return {"userId": uid, "name": name, "role": "member", "familyId": fid, "familyName": fname,
                    "face": _face(uid)}, token
    raise HTTPException(404, "That group isn't on this phone. Open the link they sent you, or log in.")


def on_link_opened(request: Request, c: Caller, token: str) -> bool:
    """Called when a private link is opened. Adds it to a signed-in account if it has none,
    and says whether to offer an account (2+ groups on this phone, no account yet)."""
    aid = account_id(request)
    if aid:
        with connect() as conn:
            conn.execute("UPDATE users SET account_id = %s WHERE id = %s AND account_id IS NULL", (aid, c.user_id))
        return False
    rows = _profiles(tokens_from_request(request) + [token], None)
    mine = next((r for r in rows if r[0] == c.user_id), None)
    if mine and mine[4]:  # this profile already belongs to an account: they should log in instead
        return False
    return len({r[2] for r in rows}) > 1


def create_account(request: Request, c: Caller, req: AccountRequest) -> tuple[str, str]:
    """Makes an account and adds every group profile on this phone to it. Returns (accountId, password_hash)."""
    if c.is_owner:
        raise HTTPException(403, "Organizers already sign in with their own account")
    if account_id(request):
        raise HTTPException(409, "You already have an account on this phone")
    rows = _profiles(tokens_from_request(request), None)
    if any(r[0] == c.user_id and r[4] for r in rows):
        raise HTTPException(409, "You already have an account. Log in instead.")
    ids = list({c.user_id, *(r[0] for r in rows if not r[4])})
    aid, password_hash = security.new_id("a"), security.hash_password(req.password)
    try:
        with connect() as conn:  # one transaction: the account and its links, or nothing
            conn.execute("INSERT INTO accounts (id, email, password_hash) VALUES (%s, %s, %s)",
                         (aid, req.email, password_hash))
            conn.execute("UPDATE users SET account_id = %s WHERE id = ANY(%s::text[]) AND account_id IS NULL",
                         (aid, ids))
    except psycopg.errors.UniqueViolation:
        raise HTTPException(409, "An account with that email already exists. Log in instead.") from None
    return aid, password_hash


def account_login(req: LoginRequest) -> tuple[str, str] | None:
    """(accountId, password_hash) if the email and password match a member account."""
    with connect() as conn:
        row = conn.execute("SELECT id, password_hash FROM accounts WHERE email = %s",
                           (req.email.strip().lower(),)).fetchone()
    if not row or not security.verify_password(req.password, row[1]):
        return None
    return row[0], row[1]


def _face(user_id: str) -> dict | None:
    with connect() as conn:
        return conn.execute("SELECT face FROM users WHERE id = %s", (user_id,)).fetchone()[0]


def token_for(user_id: str) -> str:
    with connect() as conn:
        return conn.execute("SELECT access_token FROM users WHERE id = %s", (user_id,)).fetchone()[0]
