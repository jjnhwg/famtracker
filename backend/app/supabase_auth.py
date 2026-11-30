"""Organizer sign-in goes through Supabase Auth (it sends the emails).

The browser signs in with Supabase, then hands us the Supabase access token
once. We ask Supabase who it belongs to (GET /auth/v1/user), which works with
both the legacy shared JWT secret and the newer signing keys, then switch to
our own owner session cookie. Supabase only does sign-in; all app data stays
in our database.
"""

from __future__ import annotations

import json
import logging
import urllib.error
import urllib.request
from dataclasses import dataclass

from .config import get_settings

log = logging.getLogger("famtracker.supabase")


@dataclass
class SupabaseUser:
    id: str
    email: str


def configured() -> bool:
    s = get_settings()
    return bool(s.supabase_url and s.supabase_anon_key)


def user_for_token(access_token: str) -> SupabaseUser | None:
    """The confirmed user behind a Supabase access token, or None if it isn't valid."""
    s = get_settings()
    req = urllib.request.Request(
        f"{s.supabase_url}/auth/v1/user",
        headers={"Authorization": f"Bearer {access_token}", "apikey": s.supabase_anon_key},
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.load(resp)
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            return None
        log.error("Supabase /user returned %s", e.code)
        raise
    email = (data.get("email") or "").strip().lower()
    # Magic-link and OTP sign-ins confirm the address; refuse anything unconfirmed.
    if not data.get("id") or not email or not data.get("email_confirmed_at"):
        return None
    return SupabaseUser(id=data["id"], email=email)
