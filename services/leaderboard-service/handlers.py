"""One function per event type: handle(conn, event) -> log line.

Weeks start Monday (in TIMEZONE), so the leaderboard "resets" every Monday
simply because a new week_start begins.
"""

import os
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import repository
from consumer_loop import claim_event

TIMEZONE = ZoneInfo(os.getenv("TIMEZONE", "America/Los_Angeles"))


def week_start(occurred_at: str):
    day = datetime.fromisoformat(occurred_at).astimezone(TIMEZONE).date()
    return day - timedelta(days=day.weekday())  # Monday


def on_checked_in(conn, event: dict) -> str:
    week = week_start(event["occurredAt"])
    amount = int(event["amount"])  # a non-number here raises → retries → DLT
    if amount <= 0:
        raise ValueError(f"amount must be positive, got {amount}")
    user, habit, unit = event["userId"], event["habit"], event.get("unit", "")

    with conn.transaction():
        if not claim_event(conn, repository.PROCESSED_TABLE, event["eventId"]):
            return "duplicate eventId, skipped"
        new_total = repository.add_to_weekly_total(
            conn, week, event.get("familyId", "fam-01"), user, habit, unit, amount)
    return f"{user} {habit} week of {week}: {new_total - amount} → {new_total} {unit}"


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
