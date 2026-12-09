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


def get_streak(c: Caller, user_id: str, habit: str | None = None) -> dict:
    """Whatever the Streak Service has saved so far (family members only):
    one streak per habit, or just `habit`'s."""
    _same_family(c, user_id)
    sql = ("SELECT habit, current_streak, best_streak, last_checkin_date, updated_at "
           "FROM habit_streaks WHERE user_id = %s")
    args: tuple = (user_id,)
    if habit:
        sql, args = sql + " AND habit = %s", (user_id, habit)
    try:
        with connect() as conn:
            rows = conn.execute(sql + " ORDER BY habit", args).fetchall()
    except psycopg.errors.UndefinedTable:
        rows = []  # the Streak Service hasn't created its tables yet
    if not rows:
        raise HTTPException(404, "No streak yet")
    return {"userId": user_id, "streaks": [
        {"habit": h, "currentStreak": cur, "bestStreak": best,
         "lastCheckinDate": last.isoformat(), "updatedAt": upd.isoformat()}
        for h, cur, best, last, upd in rows]}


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


def _habit_streak(row: tuple, today) -> dict:
    """One habit's streak as the app shows it. The Streak Service only touches
    a row when an event arrives, so a last day before yesterday means it's
    already broken: show 0."""
    current, best, last, last_skip = row
    alive = last >= today - timedelta(days=1)
    return {"current": current if alive else 0, "best": best, "lastDate": last.isoformat(),
            "today": ("rest" if last_skip else "done") if last == today else "pending"}


_NO_STREAK = {"current": 0, "best": 0, "lastDate": None, "today": "pending"}


def _overall(habits: list[str], streaks: dict[str, dict]) -> tuple[dict, str]:
    """The person-level numbers for screens that rank people: their longest
    current habit streak, and "done" only once every habit is covered today."""
    rows = [streaks.get(h, _NO_STREAK) for h in habits] or list(streaks.values()) or [_NO_STREAK]
    top = max(rows, key=lambda s: (s["current"], s["lastDate"] or ""))
    streak = {"current": top["current"], "best": max(s["best"] for s in rows), "lastDate": top["lastDate"]}
    days = [s["today"] for s in rows]
    status = "pending" if "pending" in days else "rest" if all(d == "rest" for d in days) else "done"
    return streak, status


def summary(c: Caller, family_id: str) -> dict:
    """Everything the web app's home screen needs, in one read: per member,
    each habit's streak and whether it's covered today, their overall streak
    and status, and this week's totals and goals."""
    if family_id != c.family_id:
        raise HTTPException(404, "Family not found")
    today = datetime.now(ZoneInfo(DEFAULT_TZ)).date()
    monday = today - timedelta(days=today.weekday())
    with connect() as conn:
        members = conn.execute(
            "SELECT u.id, u.name, m.role, u.face FROM family_members m JOIN users u ON u.id = m.user_id "
            "WHERE m.family_id = %s ORDER BY m.role DESC, u.name", (family_id,)).fetchall()
        streak_rows, day_rows, totals, goals, amounts = [], [], [], [], []
        week_ago = today - timedelta(days=6)
        try:  # each table appears once its consumer service has started
            streak_rows = conn.execute(
                "SELECT s.user_id, s.habit, s.current_streak, s.best_streak, s.last_checkin_date, s.last_was_skip "
                "FROM habit_streaks s JOIN family_members m ON m.user_id = s.user_id WHERE m.family_id = %s",
                (family_id,)).fetchall()
            day_rows = conn.execute(
                "SELECT d.user_id, d.habit, d.day, d.kind, d.note FROM habit_days d "
                "JOIN family_members m ON m.user_id = d.user_id WHERE m.family_id = %s AND d.day >= %s",
                (family_id, week_ago)).fetchall()
        except psycopg.errors.UndefinedColumn:
            # The Streak Service hasn't added habit_days.note yet: read without it.
            conn.rollback()
            day_rows = [(*r, None) for r in conn.execute(
                "SELECT d.user_id, d.habit, d.day, d.kind FROM habit_days d "
                "JOIN family_members m ON m.user_id = d.user_id WHERE m.family_id = %s AND d.day >= %s",
                (family_id, week_ago)).fetchall()]
        except psycopg.errors.UndefinedTable:
            conn.rollback()
        try:
            totals = conn.execute("SELECT user_id, habit, total FROM weekly_totals WHERE family_id = %s "
                                  "AND week_start = %s", (family_id, monday)).fetchall()
            goals = conn.execute("SELECT user_id, habit, daily_target, unit FROM goals WHERE family_id = %s",
                                 (family_id,)).fetchall()
            amounts = conn.execute("SELECT user_id, habit, day, total FROM daily_totals WHERE family_id = %s "
                                   "AND day >= %s", (family_id, week_ago)).fetchall()
        except psycopg.errors.UndefinedTable:
            conn.rollback()

    out = []
    for uid, name, role, face in members:
        streaks = {h: _habit_streak(r, today) for u, h, *r in streak_rows if u == uid}
        # The last 7 days as logged, so past days show (and can be edited) as they are.
        # Streaks saved before day history was kept have no "days" yet.
        for u, h, d, kind, note in day_rows:
            if u == uid and h in streaks:
                streaks[h].setdefault("days", {})[d.isoformat()] = kind
                if note:  # why it's a rest day, for the family to see
                    streaks[h].setdefault("notes", {})[d.isoformat()] = note
        for u, h, d, total in amounts:
            if u == uid and h in streaks:
                streaks[h].setdefault("amounts", {})[d.isoformat()] = total
        my_goals = {h: g for u, h, g, _ in goals if u == uid}
        streak, status = _overall(list(my_goals), streaks)
        out.append({
            "userId": uid, "name": name, "role": role, "face": face, "streak": streak, "today": status,
            "streaks": streaks,
            "week": {h: t for u, h, t in totals if u == uid},
            "goals": my_goals,
            "units": {h: unit for u, h, _, unit in goals if u == uid},
        })
    return {"familyId": family_id, "today": today.isoformat(), "weekOf": monday.isoformat(), "members": out}


HISTORY_WEEKS = 4


def history(c: Caller, family_id: str, user_id: str) -> dict:
    """One person's last few weeks, habit by habit, for their page: each logged
    day (done / rest), why they rested, and how much they did. Starts on a
    Monday so the app can lay it out as whole weeks."""
    if family_id != c.family_id:
        raise HTTPException(404, "Family not found")
    _same_family(c, user_id)
    today = datetime.now(ZoneInfo(DEFAULT_TZ)).date()
    start = today - timedelta(days=today.weekday() + 7 * (HISTORY_WEEKS - 1))
    day_rows, amounts = [], []
    with connect() as conn:
        try:
            day_rows = conn.execute(
                "SELECT habit, day, kind, note FROM habit_days WHERE user_id = %s AND day >= %s",
                (user_id, start)).fetchall()
        except psycopg.errors.UndefinedColumn:  # no habit_days.note yet
            conn.rollback()
            day_rows = [(*r, None) for r in conn.execute(
                "SELECT habit, day, kind FROM habit_days WHERE user_id = %s AND day >= %s",
                (user_id, start)).fetchall()]
        except psycopg.errors.UndefinedTable:
            conn.rollback()
        try:
            amounts = conn.execute(
                "SELECT habit, day, total FROM daily_totals WHERE family_id = %s AND user_id = %s AND day >= %s",
                (family_id, user_id, start)).fetchall()
        except psycopg.errors.UndefinedTable:
            conn.rollback()

    habits: dict[str, dict] = {}
    for h, d, kind, note in day_rows:
        entry = habits.setdefault(h, {})
        entry.setdefault("days", {})[d.isoformat()] = kind
        if note:
            entry.setdefault("notes", {})[d.isoformat()] = note
    for h, d, total in amounts:
        habits.setdefault(h, {}).setdefault("amounts", {})[d.isoformat()] = total
    return {"userId": user_id, "today": today.isoformat(), "from": start.isoformat(), "habits": habits}
