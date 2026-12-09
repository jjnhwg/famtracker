"""One function per event type: handle(conn, event) -> log line."""

import os
from datetime import date, datetime
from zoneinfo import ZoneInfo

import repository
from consumer_loop import claim_event
from streaks import REST, checked_in, days_from, skipped, streak_from, undone

TIMEZONE = ZoneInfo(os.getenv("TIMEZONE", "America/Los_Angeles"))


def local_day(occurred_at: str) -> date:
    return datetime.fromisoformat(occurred_at).astimezone(TIMEZONE).date()


def event_day(event: dict) -> date:
    """Events for an earlier day (an edit) say which day; otherwise it's the day they were sent."""
    return date.fromisoformat(event["date"]) if event.get("date") else local_day(event["occurredAt"])


def update_streak(conn, event: dict, change, note: str | None = None) -> str:
    """Change one day of this habit's history, then work the streak out again.
    Each habit has its own streak, so the row is (userId, habit).
    note: why it's a rest day, saved with that day."""
    user, habit = event["userId"], event.get("habit")
    if not habit:
        return "no habit on the event, skipped"
    day = event_day(event)
    with conn.transaction():  # claim eventId + update days and streak: all or nothing
        if not claim_event(conn, repository.PROCESSED_TABLE, event["eventId"]):
            return "duplicate eventId, skipped"
        row = repository.lock_streak(conn, user, habit)
        prev, floor = (row[0], row[2]) if row else (None, 0)
        if row and not row[1]:
            # Saved before history was kept: start from the current run, keep its best.
            stored, before, floor = {}, days_from(prev), prev.best
        else:
            stored = before = repository.load_days(conn, user, habit)
        after = change(before, day)
        new = streak_from(after, floor)
        if new is None:
            repository.delete_streak(conn, user, habit)
        else:
            repository.save_days(conn, user, habit, stored, after)
            repository.save_streak(conn, user, habit, new, floor)
            if note and after.get(day) == REST:
                repository.set_note(conn, user, habit, day, note)
    was = f"{prev.current}" if prev else "none"
    now = f"{new.current} (best {new.best})" if new else "none"
    return f"{user} {habit} {day}: streak {was} → {now}"


def on_checked_in(conn, event: dict) -> str:
    return update_streak(conn, event, checked_in)


def on_skipped(conn, event: dict) -> str:
    reason = (event.get("reason") or "").strip() or None
    return "💤 " + update_streak(conn, event, skipped, note=reason)


def on_undone(conn, event: dict) -> str:
    return "↩️ " + update_streak(conn, event, undone)
