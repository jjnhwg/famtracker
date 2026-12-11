"""Write side: validate → build the event → publish to habit-events.

Who it's for comes from the login, never from a typed userId. (The
organizer may pass a family member's userId to log on their behalf.)
"""

import uuid
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import psycopg
from fastapi import HTTPException

from app import kafka
from app.core.config import DEFAULT_TZ, TOPIC
from app.db import connect
from app.dependencies import Caller
from app.schemas.common import unit_for
from app.schemas.events import CheckInRequest, ClientEvent, GoalRequest, Published, SkipRequest, UndoRequest


def subject(c: Caller, user_id: str | None) -> tuple[str, str, str]:
    """Who the event is about: the caller, or (organizer only) a family member."""
    target = user_id or c.user_id
    if target != c.user_id and not c.is_owner:
        raise HTTPException(403, "You can only log your own habits")
    with connect() as conn:
        row = conn.execute(
            "SELECT u.id, u.name, u.timezone FROM users u JOIN family_members m ON m.user_id = u.id "
            "WHERE u.id = %s AND m.family_id = %s", (target, c.family_id)).fetchone()
    if not row:
        raise HTTPException(404, "That person isn't in your family")
    return row


def publish(event_type: str, c: Caller, req: ClientEvent, user_id: str | None, fields: dict) -> Published:
    """Wrap the fields in the standard envelope and publish, keyed by userId.

    eventId: the phone's, if it sent one (so its retries are recognized as the
    same event); otherwise a fresh one, as before.
    """
    uid, name, tz = subject(c, user_id)
    event = {
        "eventId": str(req.eventId or uuid.uuid4()),
        "type": event_type,
        "version": 1,
        "userId": uid,
        "userName": name,  # added field (optional for consumers): no version bump needed
        "familyId": c.family_id,
        **fields,
        "occurredAt": datetime.now(ZoneInfo(tz)).isoformat(),
    }
    try:
        msg = kafka.send_and_wait(TOPIC, key=uid, event=event)
    except kafka.PublishError as e:
        raise HTTPException(503, f"Couldn't save it, try again ({e})") from None
    return Published(eventId=event["eventId"], type=event_type, partition=msg.partition(), offset=msg.offset())


def _unit(c: Caller, req: CheckInRequest | GoalRequest) -> str:
    """A check-in for a custom habit without a unit reuses the one its goal was saved with."""
    if isinstance(req, CheckInRequest) and req.unit is None:
        uid = req.userId or c.user_id
        try:
            with connect() as conn:
                row = conn.execute("SELECT unit FROM goals WHERE family_id = %s AND user_id = %s AND habit = %s",
                                   (c.family_id, uid, req.habit)).fetchone()
        except psycopg.errors.UndefinedTable:
            row = None
        if row:
            return unit_for(req.habit, row[0])
    return unit_for(req.habit, req.unit)


# How far back a day can still be changed: the week the app shows.
EDIT_WINDOW_DAYS = 7


def _day(requested: date | None) -> date:
    """The day an event is for: today, or a recent earlier day being edited."""
    today = datetime.now(ZoneInfo(DEFAULT_TZ)).date()
    day = requested or today
    if day > today:
        raise HTTPException(422, "Can't log a day in the future")
    if day <= today - timedelta(days=EDIT_WINDOW_DAYS):
        raise HTTPException(422, f"Only the last {EDIT_WINDOW_DAYS} days can be changed")
    return day


def check_in(c: Caller, req: CheckInRequest) -> Published:
    fields = {"habit": req.habit, "amount": req.amount, "unit": _unit(c, req)}
    if req.date:  # an edit: say which day (plain check-ins count on the day they're sent)
        fields["date"] = _day(req.date).isoformat()
    if req.replace:
        fields["replace"] = True
    return publish("HABIT_CHECKED_IN", c, req, req.userId, fields)


def skip(c: Caller, req: SkipRequest) -> Published:
    fields = {"habit": req.habit, "date": _day(req.date).isoformat()}
    if req.reason:
        fields["reason"] = req.reason
    return publish("HABIT_SKIPPED", c, req, req.userId, fields)


def undo(c: Caller, req: UndoRequest) -> Published:
    """Take back today, or a recent earlier day."""
    return publish("HABIT_UNDONE", c, req, req.userId, {"habit": req.habit, "date": _day(req.date).isoformat()})


def change_goal(c: Caller, req: GoalRequest) -> Published:
    return publish("GOAL_CHANGED", c, req, req.userId,
                   {"habit": req.habit, "dailyTarget": req.dailyTarget, "unit": _unit(c, req)})
