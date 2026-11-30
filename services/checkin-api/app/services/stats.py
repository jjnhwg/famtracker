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
