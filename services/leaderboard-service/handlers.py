"""One function per event type: handle(conn, event) -> log line.

Weeks start Monday (in TIMEZONE), so the leaderboard "resets" every Monday
simply because a new week_start begins.
"""

import os
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import repository
from consumer_loop import claim_event

TIMEZONE = ZoneInfo(os.getenv("TIMEZONE", "America/Los_Angeles"))


def local_day(occurred_at: str) -> date:
    return datetime.fromisoformat(occurred_at).astimezone(TIMEZONE).date()


def monday_of(day: date) -> date:
    return day - timedelta(days=day.weekday())


def week_start(occurred_at: str) -> date:
    return monday_of(local_day(occurred_at))


def event_day(event: dict) -> date:
    """Events for an earlier day (an edit) say which day; otherwise it's the day they were sent."""
    return date.fromisoformat(event["date"]) if event.get("date") else local_day(event["occurredAt"])


def on_checked_in(conn, event: dict) -> str:
    """Add the amount to its day and week. replace: true (editing a day) makes
    it that day's whole amount instead of adding to what was there."""
    day = event_day(event)
    week = monday_of(day)
    amount = int(event["amount"])  # a non-number here raises → retries → DLT
    if amount <= 0:
        raise ValueError(f"amount must be positive, got {amount}")
    user, habit, unit = event["userId"], event["habit"], event.get("unit", "")

    with conn.transaction():
        if not claim_event(conn, repository.PROCESSED_TABLE, event["eventId"]):
            return "duplicate eventId, skipped"
        family = event.get("familyId", "fam-01")
        added = amount
        if event.get("replace"):
            added -= repository.undo_day(conn, day, week, family, user, habit)
        new_total = repository.add_to_weekly_total(conn, week, family, user, habit, unit, amount)
        repository.add_to_daily_total(conn, day, family, user, habit, amount)
    return f"{user} {habit} {day} (week of {week}): {new_total - added} → {new_total} {unit}"


def on_undone(conn, event: dict) -> str:
    """Take back everything checked in for this habit on that day."""
    day = event_day(event)
    user, habit = event["userId"], event["habit"]
    with conn.transaction():
        if not claim_event(conn, repository.PROCESSED_TABLE, event["eventId"]):
            return "duplicate eventId, skipped"
        removed = repository.undo_day(conn, day, monday_of(day), event.get("familyId", "fam-01"), user, habit)
    return f"↩️ {user} {habit} {day}: took {removed} back out of the week of {monday_of(day)}"


def on_goal_changed(conn, event: dict) -> str:
    target = int(event["dailyTarget"])
    if target <= 0:
        raise ValueError(f"dailyTarget must be positive, got {target}")
    with conn.transaction():
        if not claim_event(conn, repository.PROCESSED_TABLE, event["eventId"]):
            return "duplicate eventId, skipped"
        repository.save_goal(conn, event.get("familyId", "fam-01"), event["userId"], event["habit"],
                             target, event.get("unit", ""))
    return f"🎯 {event['userId']} {event['habit']} goal → {target} {event.get('unit', '')}/day"
