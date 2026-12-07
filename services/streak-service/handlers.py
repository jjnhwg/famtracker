"""One function per event type: handle(conn, event) -> log line."""

import os
from datetime import date, datetime
from zoneinfo import ZoneInfo

import repository
from consumer_loop import claim_event
from streaks import apply_checkin, apply_skip, apply_undo, remember_before

TIMEZONE = ZoneInfo(os.getenv("TIMEZONE", "America/Los_Angeles"))


def local_day(occurred_at: str) -> date:
    return datetime.fromisoformat(occurred_at).astimezone(TIMEZONE).date()


def update_streak(conn, event: dict, day: date, rule) -> str:
    """Each habit has its own streak, so the row is (userId, habit)."""
    user, habit = event["userId"], event.get("habit")
    if not habit:
        return "no habit on the event, skipped"
    with conn.transaction():  # claim eventId + update streak: both or neither
        if not claim_event(conn, repository.PROCESSED_TABLE, event["eventId"]):
            return "duplicate eventId, skipped"
        prev = repository.lock_streak(conn, user, habit)
        new = rule(prev, day)
        if new is None:
            repository.delete_streak(conn, user, habit)
        elif new is not prev:
            repository.save_streak(conn, user, habit, new)
    before = f"{prev.current}" if prev else "none"
    after = f"{new.current} (best {new.best})" if new else "none"
    return f"{user} {habit} {day}: streak {before} → {after}"


def event_day(event: dict) -> date:
    """Skips and undos say which day they're for; fall back to when they were sent."""
    return date.fromisoformat(event["date"]) if event.get("date") else local_day(event["occurredAt"])


def on_checked_in(conn, event: dict) -> str:
    return update_streak(conn, event, local_day(event["occurredAt"]),
                         lambda prev, day: remember_before(prev, apply_checkin(prev, day)))


def on_skipped(conn, event: dict) -> str:
    return "💤 " + update_streak(conn, event, event_day(event),
                                lambda prev, day: remember_before(prev, apply_skip(prev, day)))


def on_undone(conn, event: dict) -> str:
    return "↩️ " + update_streak(conn, event, event_day(event), apply_undo)
