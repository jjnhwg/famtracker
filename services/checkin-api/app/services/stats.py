"""Read side: whatever the consumer services have saved in Postgres."""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import psycopg
from fastapi import HTTPException

from app.core.config import DEFAULT_TZ
from app.db import connect
from app.dependencies import Caller
from app.schemas.common import Habit


def _same_family(c: Caller, user_id: str) -> None:
    with connect() as conn:
        ok = conn.execute("SELECT 1 FROM family_members WHERE family_id = %s AND user_id = %s",
                          (c.family_id, user_id)).fetchone()
    if not ok:
        raise HTTPException(404, "That person isn't in your family")


def get_streak(c: Caller, user_id: str) -> dict:
    """Whatever the Streak Service has saved so far (family members only)."""
    _same_family(c, user_id)
    try:
        with connect() as conn:
            row = conn.execute(
                "SELECT user_id, current_streak, best_streak, last_checkin_date, updated_at "
                "FROM streaks WHERE user_id = %s", (user_id,)).fetchone()
    except psycopg.errors.UndefinedTable:
        row = None  # the Streak Service hasn't created its tables yet
    if not row:
        raise HTTPException(404, "No streak yet")
    return {"userId": row[0], "currentStreak": row[1], "bestStreak": row[2],
            "lastCheckinDate": row[3].isoformat(), "updatedAt": row[4].isoformat()}


def leaderboard(c: Caller, family_id: str, habit: Habit) -> dict:
    """This week's totals (weeks start Monday) plus progress toward each
    person's weekly goal (daily target × 7), as saved by the Leaderboard Service."""
    if family_id != c.family_id:
        raise HTTPException(404, "Family not found")
    today = datetime.now(ZoneInfo(DEFAULT_TZ)).date()
    monday = today - timedelta(days=today.weekday())
    try:
        with connect() as conn:
            rows = conn.execute(
                "SELECT t.user_id, COALESCE(u.name, t.user_id), t.total, t.unit, g.daily_target "
                "FROM weekly_totals t LEFT JOIN users u ON u.id = t.user_id "
                "LEFT JOIN goals g ON g.family_id = t.family_id AND g.user_id = t.user_id AND g.habit = t.habit "
                "WHERE t.family_id = %s AND t.habit = %s AND t.week_start = %s ORDER BY t.total DESC, t.user_id",
                (family_id, habit, monday),
            ).fetchall()
    except psycopg.errors.UndefinedTable:
        rows = []
    ranking = []
    for i, (uid, name, total, unit, daily) in enumerate(rows):
        entry = {"rank": i + 1, "userId": uid, "name": name, "total": total, "unit": unit}
        if daily:
            entry["weeklyGoal"] = daily * 7
            entry["goalProgress"] = f"{min(100, round(100 * total / (daily * 7)))}%"
        ranking.append(entry)
    return {"familyId": family_id, "habit": habit, "weekOf": monday.isoformat(), "ranking": ranking}


def summary(c: Caller, family_id: str) -> dict:
    """Everything the web app's home screen needs, in one read: per member,
    their streak, whether today is covered, and this week's totals and goals.

    The Streak Service only touches a row when an event arrives, so a stored
    streak whose last day is before yesterday is already broken: show 0.
    """
    if family_id != c.family_id:
        raise HTTPException(404, "Family not found")
    today = datetime.now(ZoneInfo(DEFAULT_TZ)).date()
    monday = today - timedelta(days=today.weekday())
    with connect() as conn:
        members = conn.execute(
            "SELECT u.id, u.name, m.role FROM family_members m JOIN users u ON u.id = m.user_id "
            "WHERE m.family_id = %s ORDER BY m.role DESC, u.name", (family_id,)).fetchall()
        streaks, totals, goals = {}, [], []
        try:  # each table appears once its consumer service has started
            streaks = {r[0]: r[1:] for r in conn.execute(
                "SELECT s.user_id, s.current_streak, s.best_streak, s.last_checkin_date, s.last_was_skip "
                "FROM streaks s JOIN family_members m ON m.user_id = s.user_id WHERE m.family_id = %s",
                (family_id,)).fetchall()}
        except psycopg.errors.UndefinedTable:
            conn.rollback()
        try:
            totals = conn.execute("SELECT user_id, habit, total FROM weekly_totals WHERE family_id = %s "
                                  "AND week_start = %s", (family_id, monday)).fetchall()
            goals = conn.execute("SELECT user_id, habit, daily_target, unit FROM goals WHERE family_id = %s",
                                 (family_id,)).fetchall()
        except psycopg.errors.UndefinedTable:
            conn.rollback()

    out = []
    for uid, name, role in members:
        s = streaks.get(uid)
        if s:
            current, best, last, last_skip = s
            alive = last >= today - timedelta(days=1)
            streak = {"current": current if alive else 0, "best": best, "lastDate": last.isoformat()}
            status = ("rest" if last_skip else "done") if last == today else "pending"
        else:
            streak, status = {"current": 0, "best": 0, "lastDate": None}, "pending"
        out.append({
            "userId": uid, "name": name, "role": role, "streak": streak, "today": status,
            "week": {h: t for u, h, t in totals if u == uid},
            "goals": {h: g for u, h, g, _ in goals if u == uid},
            "units": {h: unit for u, h, _, unit in goals if u == uid},
        })
    return {"familyId": family_id, "today": today.isoformat(), "weekOf": monday.isoformat(), "members": out}
