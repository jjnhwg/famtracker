"""One function per event type: handle(conn, event) -> log line."""

import os
from datetime import date, datetime
from zoneinfo import ZoneInfo

import repository
from consumer_loop import claim_event
from streaks import apply_checkin, apply_skip

TIMEZONE = ZoneInfo(os.getenv("TIMEZONE", "America/Los_Angeles"))


def local_day(occurred_at: str) -> date:
    return datetime.fromisoformat(occurred_at).astimezone(TIMEZONE).date()


def update_streak(conn, event: dict, day: date, rule) -> str:
    user = event["userId"]
    with conn.transaction():  # claim eventId + update streak: both or neither
        if not claim_event(conn, repository.PROCESSED_TABLE, event["eventId"]):
            return "duplicate eventId, skipped"
        prev = repository.lock_streak(conn, user)
        new = rule(prev, day)
        repository.save_streak(conn, user, new)
    before = f"{prev.current}" if prev else "none"
    return f"{user} {day}: streak {before} → {new.current} (best {new.best})"


def on_checked_in(conn, event: dict) -> str:
    return update_streak(conn, event, local_day(event["occurredAt"]), apply_checkin)


def on_skipped(conn, event: dict) -> str:
    # The skip says which day it's for; fall back to when it was sent.
    day = date.fromisoformat(event["date"]) if event.get("date") else local_day(event["occurredAt"])
    return "💤 " + update_streak(conn, event, day, apply_skip)
