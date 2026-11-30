import pytest

from app import supabase_auth
from app.supabase_auth import SupabaseUser

TOKEN = "a" * 40  # stands in for a Supabase access token


@pytest.fixture
def supabase(monkeypatch):
    """Fake Supabase: maps access tokens to users (None = invalid/expired)."""
    users: dict[str, SupabaseUser | None] = {}
    monkeypatch.setattr(supabase_auth, "configured", lambda: True)
    monkeypatch.setattr(supabase_auth, "user_for_token", lambda t: users.get(t))
    return users


def sign_in(client, supabase, email, token=TOKEN):
    supabase[token] = SupabaseUser(id="uuid-" + email, email=email)
    return client.post("/api/auth/supabase", json={"access_token": token, "timezone": "America/New_York"})


def test_new_person_signs_in_then_names_their_group(client, supabase):
    r = sign_in(client, supabase, "new@example.com")
    assert r.status_code == 200, r.text
    me = r.json()
    assert me["kind"] == "owner" and me["family_id"] is None and me["name"] == ""

    assert client.post("/api/families", json={"name": "Roommates"}).status_code == 400  # needs their name
    fam = client.post("/api/families", json={"name": "Roommates", "your_name": "Jo", "timezone": "Europe/London"}).json()
    assert fam["you"]["name"] == "Jo"
    assert fam["members"][0]["timezone"] == "Europe/London"
    assert client.get("/api/me").json()["family_id"] == fam["id"]


def test_anyone_can_start_a_group_alongside_an_existing_one(client, anon, owner, supabase):
    assert sign_in(anon, supabase, "second@example.com").status_code == 200
    fam = anon.post("/api/families", json={"name": "Gym crew", "your_name": "Sam"}).json()
    assert fam["id"] != owner["family_id"]
    assert anon.get(f"/api/families/{owner['family_id']}").status_code == 404  # other groups stay hidden


def test_existing_organizer_signs_in_with_same_email(client, anon, owner, supabase):
    me = sign_in(anon, supabase, "owner@example.com").json()
    assert me["user_id"] == owner["user_id"] and me["family_id"] == owner["family_id"]


def test_signing_in_twice_reuses_the_account(client, anon, supabase):
    first = sign_in(client, supabase, "jo@example.com").json()
    again = sign_in(anon, supabase, "jo@example.com", token="b" * 40).json()
    assert again["user_id"] == first["user_id"]


def test_bad_token_is_refused(client, supabase):
    r = client.post("/api/auth/supabase", json={"access_token": "z" * 40})
    assert r.status_code == 401
    assert client.get("/api/me").json() is None


def test_refuses_when_supabase_not_configured(client, monkeypatch):
    monkeypatch.setattr(supabase_auth, "configured", lambda: False)
    assert client.post("/api/auth/supabase", json={"access_token": TOKEN}).status_code == 503


def test_unconfirmed_email_is_not_a_user(monkeypatch):
    import io, json, urllib.request

    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "supabase_url", "https://proj.supabase.co")
    body = {"id": "u1", "email": "x@example.com", "email_confirmed_at": None}
    monkeypatch.setattr(urllib.request, "urlopen", lambda req, timeout: io.BytesIO(json.dumps(body).encode()))
    assert supabase_auth.user_for_token(TOKEN) is None
    body["email_confirmed_at"] = "2026-11-29T00:00:00Z"
    monkeypatch.setattr(urllib.request, "urlopen", lambda req, timeout: io.BytesIO(json.dumps(body).encode()))
    assert supabase_auth.user_for_token(TOKEN) == SupabaseUser(id="u1", email="x@example.com")
