"""Accounts: organizers, families, members and their private links."""

import psycopg
from fastapi import HTTPException

from app.core import security
from app.db import connect
from app.dependencies import Caller
from app.schemas.auth import LoginRequest, SignupRequest
from app.schemas.families import AddMemberRequest


def profile(c: Caller) -> dict:
    return {"userId": c.user_id, "name": c.name, "role": c.role, "familyId": c.family_id, "familyName": c.family_name}


def signup(req: SignupRequest) -> tuple[dict, str]:
    """Creates the organizer's account AND their family in one step.
    Returns (profile, password_hash); the router needs the hash for the session cookie."""
    user_id, family_id = security.new_id("u"), security.new_id("fam")
    password_hash = security.hash_password(req.password)
    try:
        with connect() as conn:  # one transaction: all three rows, or none
            conn.execute(
                "INSERT INTO users (id, name, email, password_hash, timezone) VALUES (%s, %s, %s, %s, %s)",
                (user_id, req.name.strip(), req.email, password_hash, req.timezone),
            )
            conn.execute("INSERT INTO families (id, name, owner_id) VALUES (%s, %s, %s)",
                         (family_id, req.familyName.strip(), user_id))
            conn.execute("INSERT INTO family_members (family_id, user_id, role) VALUES (%s, %s, 'owner')",
                         (family_id, user_id))
    except psycopg.errors.UniqueViolation:
        raise HTTPException(409, "An account with that email already exists. Log in instead.") from None
    return ({"userId": user_id, "name": req.name.strip(), "role": "owner",
             "familyId": family_id, "familyName": req.familyName.strip()}, password_hash)


def login(req: LoginRequest) -> tuple[dict, str]:
    """Checks the password. Returns (profile, password_hash)."""
    with connect() as conn:
        row = conn.execute("SELECT id, password_hash FROM users WHERE email = %s",
                           (req.email.strip().lower(),)).fetchone()
    if not row or not security.verify_password(req.password, row[1]):
        raise HTTPException(401, "Wrong email or password")
    with connect() as conn:
        f = conn.execute(
            "SELECT u.name, f.id, f.name FROM users u JOIN family_members m ON m.user_id = u.id "
            "JOIN families f ON f.id = m.family_id WHERE u.id = %s AND m.role = 'owner'", (row[0],)).fetchone()
    return {"userId": row[0], "name": f[0], "role": "owner", "familyId": f[1], "familyName": f[2]}, row[1]


def get_family(c: Caller, family_id: str) -> dict:
    if family_id != c.family_id:
        raise HTTPException(404, "Family not found")
    with connect() as conn:
        rows = conn.execute(
            "SELECT u.id, u.name, m.role, u.access_token, u.timezone FROM family_members m "
            "JOIN users u ON u.id = m.user_id WHERE m.family_id = %s ORDER BY m.role DESC, u.name",
            (family_id,),
        ).fetchall()
    members = []
    for uid, name, role, token, tz in rows:
        m = {"userId": uid, "name": name, "role": role, "timezone": tz}
        if c.is_owner and token:
            m["link"] = security.member_link(token)  # only the organizer sees links
        members.append(m)
    return {"familyId": family_id, "name": c.family_name, "you": profile(c), "members": members}


def add_member(c: Caller, family_id: str, req: AddMemberRequest) -> dict:
    """Organizer adds someone by name only. They get a private link to text."""
    if family_id != c.family_id:
        raise HTTPException(404, "Family not found")
    user_id, token = security.new_id("u"), security.new_access_token()
    with connect() as conn:
        tz = req.timezone or conn.execute("SELECT timezone FROM users WHERE id = %s", (c.user_id,)).fetchone()[0]
        conn.execute("INSERT INTO users (id, name, access_token, timezone) VALUES (%s, %s, %s, %s)",
                     (user_id, req.name.strip(), token, tz))
        conn.execute("INSERT INTO family_members (family_id, user_id, role) VALUES (%s, %s, 'member')",
                     (family_id, user_id))
    return {"userId": user_id, "name": req.name.strip(), "role": "member", "timezone": tz,
            "link": security.member_link(token)}


def reset_link(c: Caller, user_id: str) -> dict:
    """Kills a member's link and makes a new one."""
    token = security.new_access_token()
    with connect() as conn:
        row = conn.execute(
            "UPDATE users u SET access_token = %s FROM family_members m "
            "WHERE u.id = %s AND m.user_id = u.id AND m.family_id = %s AND m.role = 'member' RETURNING u.name",
            (token, user_id, c.family_id),
        ).fetchone()
    if not row:
        raise HTTPException(404, "Member not found")
    return {"userId": user_id, "name": row[0], "link": security.member_link(token)}
