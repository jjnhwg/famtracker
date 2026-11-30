"""Plays "the phone" to show the eventId fix working end to end.

    docker compose up -d --build
    python3 scripts/phone_retry_demo.py

What it does:
  1. Signs up a brand-new family (so the leaderboard starts at 0).
  2. Tap #1, "walk 40": makes ONE eventId, sends it, then pretends the reply
     was lost and RETRIES with the SAME eventId. (Kafka gets 2 copies.)
  3. Tap #2, "walk 20": a NEW tap, so a NEW eventId.
  4. Reads the leaderboard: 60 minutes means the retry was skipped.
     (Without the fix it would say 100.)

Standard library only, no installs needed.
"""

import http.cookiejar
import json
import time
import urllib.error
import urllib.request
import uuid

API = "http://localhost:8001"

# A cookie jar, like a browser: keeps the login cookie for the next requests.
http_client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


def call(method: str, path: str, body: dict | None = None) -> dict:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(API + path, data=data, method=method,
                                 headers={"Content-Type": "application/json"})
    try:
        with http_client.open(req, timeout=15) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        raise SystemExit(f"{method} {path} → {e.code}: {e.read().decode()}") from None


def log_walk(minutes: int, lose_first_reply: bool = False) -> None:
    """One TAP. The eventId is made here, once, and reused by every retry below."""
    event_id = str(uuid.uuid4())
    print(f"\n👆 tap: walk {minutes} min   eventId = {event_id[:8]}…")

    attempts = 2 if lose_first_reply else 1
    for attempt in range(1, attempts + 1):
        receipt = call("POST", "/checkins", {"habit": "walk", "amount": minutes, "eventId": event_id})
        where = f"partition {receipt['partition']}, offset {receipt['offset']}"
        if attempt < attempts:
            print(f"   attempt {attempt}: broker saved it ({where}), but pretend the reply was LOST → retry")
        else:
            print(f"   attempt {attempt}: 202 OK ({where}), eventId {receipt['eventId'][:8]}…")


if __name__ == "__main__":
    me = call("POST", "/auth/signup", {
        "name": "Demo Mom", "email": f"demo-{uuid.uuid4().hex[:8]}@example.com",
        "password": "demo-password", "familyName": "Retry Demo",
    })
    family_id = me["familyId"]
    print(f"signed up as {me['name']} (family {family_id})")

    log_walk(40, lose_first_reply=True)   # sent twice, same ID
    log_walk(20)                          # different tap, different ID

    print("\n⏳ waiting for the leaderboard-service to catch up...")
    total = None
    for _ in range(15):
        time.sleep(1)
        ranking = call("GET", f"/families/{family_id}/leaderboard?habit=walk")["ranking"]
        total = ranking[0]["total"] if ranking else 0
        if total >= 60:
            break

    print(f"\n📊 leaderboard total: {total} minutes")
    if total == 60:
        print("✅ 40 + 20 = 60: the retried 40 was recognized as a duplicate and skipped")
    elif total == 100:
        print("❌ 100: the retry was counted twice")
    else:
        print("🤔 unexpected. Check: docker compose logs leaderboard-service")
    print("\nSee the skip in the logs:  docker compose logs leaderboard-service | grep duplicate")
