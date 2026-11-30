import datetime as dt

from app import rewards


def add_mom(client, family_id, **extra):
    r = client.post(f"/api/families/{family_id}/members", json={"name": "Mom", **extra})
    assert r.status_code == 200, r.text
    return r.json()


def make_habit(client, family_id, user_id, **extra):
    body = {"title": "Walk 20 min", "assigned_user_id": user_id, "target_minutes": 20, **extra}
    r = client.post(f"/api/families/{family_id}/habits", json=body)
    assert r.status_code == 200, r.text
    return r.json()


def token_of(link):
    return link.rsplit("/m/", 1)[1]


def test_setup_only_once(client, owner):
    assert client.get("/api/auth/setup-status").json()["needs_setup"] is False
    r = client.post(
        "/api/auth/owner/setup",
        json={"name": "X", "email": "x@example.com", "password": "12345678", "family_name": "F"},
    )
    assert r.status_code == 409


def test_owner_login_and_logout(client, owner):
    client.post("/api/auth/logout")
    assert client.get("/api/me").json() is None
    assert client.post("/api/auth/owner/login", json={"email": "owner@example.com", "password": "nope"}).status_code == 401
    r = client.post("/api/auth/owner/login", json={"email": "OWNER@example.com", "password": "correct horse"})
    assert r.status_code == 200
    assert client.get("/api/me").json()["kind"] == "owner"


def test_mom_full_flow_with_private_link(client, anon, owner):
    fid = owner["family_id"]
    added = add_mom(client, fid)
    assert added["link"].startswith("https://family.test/m/")
    token = token_of(added["link"])
    assert len(token) >= 16
    habit = make_habit(client, fid, added["member"]["id"])

    # Mom taps the link: no login, cookie set, her habit is there.
    r = anon.get(f"/api/m/{token}")
    assert r.status_code == 200
    home = r.json()
    assert home["you"]["kind"] == "member"
    assert home["habits"][0]["title"] == "Walk 20 min"
    assert home["habits"][0]["today"]["status"] == "pending"
    assert "link" not in home["members"][0] or home["members"][0]["link"] is None  # links are owner-only

    # The cookie alone works afterwards (bookmark of "/").
    assert anon.get("/api/me").json()["member_token"] == token

    # One big button.
    r = anon.post(f"/api/habits/{habit['id']}/checkins", json={})
    assert r.status_code == 200, r.text
    res = r.json()
    assert res["habit"]["today"]["status"] == "done"
    assert res["habit"]["streak"]["current"] == 1
    assert res["message"].startswith("Nice!")

    # Double tap: updates, doesn't double count. Adding minutes later works too.
    r = anon.post(f"/api/habits/{habit['id']}/checkins", json={"minutes": 24})
    assert r.status_code == 200
    assert r.json()["checkin"]["id"] == res["checkin"]["id"]
    prog = client.get(f"/api/habits/{habit['id']}/progress").json()
    assert prog["done_this_month"] == 1

    # Owner sees the same thing, and the feed shows it.
    fam = client.get(f"/api/families/{fid}").json()
    assert fam["habits"][0]["today"]["status"] == "done"
    assert fam["feed"][0]["text"] == "Mom did “Walk 20 min” · 24 min 🎉"


def test_member_restrictions(client, anon, owner):
    fid = owner["family_id"]
    mom = add_mom(client, fid)
    habit = make_habit(client, fid, mom["member"]["id"])
    h = {"X-Member-Token": token_of(mom["link"])}

    # Members can't excuse, backdate, create habits, or see links.
    assert anon.post(f"/api/habits/{habit['id']}/checkins", json={"status": "excused"}, headers=h).status_code == 403
    old = (dt.date.fromisoformat(habit["today"]["date"]) - dt.timedelta(days=3)).isoformat()
    assert anon.post(f"/api/habits/{habit['id']}/checkins", json={"date": old}, headers=h).status_code in (400,)
    assert anon.post(f"/api/families/{fid}/habits", json={"title": "x", "assigned_user_id": 1}, headers=h).status_code == 403
    assert anon.post(f"/api/families/{fid}/members", json={"name": "x"}, headers=h).status_code == 403


def test_viewer_cannot_check_in(client, anon, owner):
    fid = owner["family_id"]
    mom = add_mom(client, fid)
    sis = client.post(f"/api/families/{fid}/members", json={"name": "Sis", "role": "viewer"}).json()
    habit = make_habit(client, fid, mom["member"]["id"])
    h = {"X-Member-Token": token_of(sis["link"])}
    assert anon.get(f"/api/families/{fid}", headers=h).status_code == 200
    assert anon.post(f"/api/habits/{habit['id']}/checkins", json={}, headers=h).status_code == 403


def test_reset_link_kills_old_one(client, anon, owner):
    fid = owner["family_id"]
    mom = add_mom(client, fid)
    old = token_of(mom["link"])
    assert anon.get(f"/api/m/{old}").status_code == 200
    new = token_of(client.post(f"/api/members/{mom['member']['id']}/reset-link").json()["link"])
    assert new != old
    assert anon.get(f"/api/m/{old}").status_code == 404
    assert anon.get("/api/me").json() is None  # old cookie is dead too
    assert anon.get(f"/api/m/{new}").status_code == 200


def test_owner_can_backfill_excuse_and_undo(client, owner):
    fid = owner["family_id"]
    mom = add_mom(client, fid)
    today = rewards.local_now("America/Los_Angeles").date()
    start = today - dt.timedelta(days=5)
    habit = make_habit(client, fid, mom["member"]["id"], start_date=start.isoformat())
    hid = habit["id"]

    for i in range(5):  # days start..yesterday
        status = "excused" if i == 2 else "done"
        d = (start + dt.timedelta(days=i)).isoformat()
        assert client.post(f"/api/habits/{hid}/checkins", json={"date": d, "status": status}).status_code == 200

    h = client.get(f"/api/habits/{hid}").json()
    assert h["streak"]["current"] == 4  # excused day bridges without counting

    # Undo the most recent day → yesterday is now missed → streak resets.
    prog = client.get(f"/api/habits/{hid}/progress", params={"month": f"{today.year:04d}-{today.month:02d}"}).json()
    yday = (today - dt.timedelta(days=1)).isoformat()
    ci_id = None
    for p in (prog, client.get(f"/api/habits/{hid}/progress", params={"month": yday[:7]}).json()):
        ci_id = ci_id or next((d["checkin_id"] for d in p["days"] if d["date"] == yday), None)
    assert client.delete(f"/api/checkins/{ci_id}").status_code == 200
    assert client.get(f"/api/habits/{hid}").json()["streak"]["current"] == 0

    # Future check-ins are rejected, even for the owner.
    tomorrow = (today + dt.timedelta(days=1)).isoformat()
    assert client.post(f"/api/habits/{hid}/checkins", json={"date": tomorrow}).status_code == 400


def test_member_grace_window(client, anon, owner, monkeypatch):
    fid = owner["family_id"]
    mom = add_mom(client, fid)
    today = rewards.local_now("America/Los_Angeles").date()
    habit = make_habit(
        client, fid, mom["member"]["id"], grace_hours=10, start_date=(today - dt.timedelta(days=3)).isoformat()
    )
    h = {"X-Member-Token": token_of(mom["link"])}
    yday = (today - dt.timedelta(days=1)).isoformat()

    monkeypatch.setattr(rewards, "grace_is_open", lambda now, hours: False)
    assert anon.get(f"/api/habits/{habit['id']}", headers=h).json()["today"]["can_log_yesterday"] is False
    assert anon.post(f"/api/habits/{habit['id']}/checkins", json={"date": yday}, headers=h).status_code == 400

    monkeypatch.setattr(rewards, "grace_is_open", lambda now, hours: True)
    assert anon.get(f"/api/habits/{habit['id']}", headers=h).json()["today"]["can_log_yesterday"] is True
    r = anon.post(f"/api/habits/{habit['id']}/checkins", json={"date": yday}, headers=h)
    assert r.status_code == 200
    assert "yesterday" in r.json()["message"]


def test_owner_testing_moms_link_in_same_browser(client, owner):
    """Justin opens Mom's link on his own phone: header picks Mom, plain requests stay Justin."""
    fid = owner["family_id"]
    mom = add_mom(client, fid)
    token = token_of(mom["link"])
    assert client.get(f"/api/m/{token}").status_code == 200  # sets member cookie in Justin's browser
    assert client.get("/api/me").json()["kind"] == "owner"
    assert client.get("/api/me", headers={"X-Member-Token": token}).json()["kind"] == "member"


def test_other_family_is_hidden(client, anon, owner):
    assert client.get("/api/families/999").status_code == 404
    assert client.get("/api/habits/999").status_code == 404


def test_audit_log_written_for_owner_edits(client, owner):
    from sqlalchemy import select

    from app.database import get_db
    from app.main import app
    from app.models import AuditLog

    fid = owner["family_id"]
    mom = add_mom(client, fid)
    habit = make_habit(client, fid, mom["member"]["id"])
    client.post(f"/api/habits/{habit['id']}/checkins", json={"status": "excused"})
    db = next(app.dependency_overrides[get_db]())
    actions = [a.action for a in db.scalars(select(AuditLog)).all()]
    assert actions == ["member.add", "habit.create", "checkin.set"]


def test_member_can_undo_own_accidental_tap_today_only(client, anon, owner):
    fid = owner["family_id"]
    mom = add_mom(client, fid)
    today = rewards.local_now("America/Los_Angeles").date()
    habit = make_habit(client, fid, mom["member"]["id"], start_date=(today - dt.timedelta(days=3)).isoformat())
    h = {"X-Member-Token": token_of(mom["link"])}

    ci = anon.post(f"/api/habits/{habit['id']}/checkins", json={}, headers=h).json()["checkin"]
    assert anon.delete(f"/api/checkins/{ci['id']}", headers=h).status_code == 200
    assert anon.get(f"/api/habits/{habit['id']}", headers=h).json()["today"]["status"] == "pending"

    # A day the owner set (or an older day) can't be removed by the member.
    old = (today - dt.timedelta(days=2)).isoformat()
    owner_ci = client.post(f"/api/habits/{habit['id']}/checkins", json={"date": old}).json()["checkin"]
    assert anon.delete(f"/api/checkins/{owner_ci['id']}", headers=h).status_code == 403


def test_habit_includes_last_seven_days(client, owner):
    fid = owner["family_id"]
    mom = add_mom(client, fid)
    habit = make_habit(client, fid, mom["member"]["id"])
    today = dt.date.fromisoformat(habit["today"]["date"])
    recent = habit["recent"]
    assert [d["date"] for d in recent] == [(today - dt.timedelta(days=i)).isoformat() for i in range(6, -1, -1)]
    assert recent[-1]["status"] == "pending"
    assert all(d["status"] == "before_start" for d in recent[:-1])  # habit started today

    r = client.post(f"/api/habits/{habit['id']}/checkins", json={})
    assert r.json()["habit"]["recent"][-1]["status"] == "done"
