"""Streaks, calendar, and (in Phase 2) pot math and period locking.

Everything here is pure: plain dates and dicts in, plain values out. No DB, no
clock — callers pass "now" in, which keeps it easy to test.

Rules (Phase 1):
- A "day" is a calendar day in the assigned member's time zone.
- Daily habits: the streak counts consecutive done days.
    * excused days neither break the streak nor add to it
    * today with no check-in yet is "pending" — it doesn't break the streak
    * yesterday is also pending while the grace window is open
      (e.g. grace_hours=10 → you can still log yesterday until 10:00 today)
    * any other past day without a check-in is "missed" and breaks the streak
- Weekly habits ("X times per week", weeks run Sunday–Saturday): the streak
  counts consecutive weeks that hit the target.
    * excused days lower that week's target by one each
    * the first week is prorated if the habit starts mid-week
    * the current week (and last week, during the grace window) is in
      progress and doesn't break the streak
"""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass
from zoneinfo import ZoneInfo

DONE = "done"
EXCUSED = "excused"
MISSED = "missed"
PENDING = "pending"
FUTURE = "future"
BEFORE_START = "before_start"
NONE = "none"  # weekly habits: a past day with no check-in isn't a failure on its own

Entries = dict[dt.date, str]  # date -> stored check-in status


# ---------------------------------------------------------------- time ----


def local_now(tz_name: str, now_utc: dt.datetime | None = None) -> dt.datetime:
    now_utc = now_utc or dt.datetime.now(dt.timezone.utc)
    return now_utc.astimezone(ZoneInfo(tz_name))


def grace_is_open(now_local: dt.datetime, grace_hours: int) -> bool:
    """True while yesterday can still be logged late."""
    if grace_hours <= 0:
        return False
    midnight = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    return now_local < midnight + dt.timedelta(hours=grace_hours)


def week_start(day: dt.date) -> dt.date:
    """Sunday on or before `day`."""
    return day - dt.timedelta(days=(day.weekday() + 1) % 7)


# -------------------------------------------------------------- streaks ----


@dataclass
class Streaks:
    current: int
    best: int
    unit: str  # "days" | "weeks"


def compute_streaks(
    entries: Entries,
    *,
    frequency: str,
    start_date: dt.date,
    today: dt.date,
    grace_open: bool = False,
    times_per_week: int | None = None,
) -> Streaks:
    if frequency == "weekly":
        return _weekly_streaks(entries, start_date, today, grace_open, times_per_week or 1)
    return _daily_streaks(entries, start_date, today, grace_open)


def _daily_streaks(entries: Entries, start: dt.date, today: dt.date, grace_open: bool) -> Streaks:
    run = best = 0
    yesterday = today - dt.timedelta(days=1)
    day = start
    while day <= today:
        status = entries.get(day)
        if status == DONE:
            run += 1
            best = max(best, run)
        elif status == EXCUSED:
            pass
        elif status is None and (day == today or (day == yesterday and grace_open)):
            pass  # still pending
        else:  # explicit "missed", or no check-in and the day is over
            run = 0
        day += dt.timedelta(days=1)
    return Streaks(current=run, best=best, unit="days")


@dataclass
class WeekProgress:
    week_start: dt.date
    done: int
    required: int  # after proration and excused days

    @property
    def met(self) -> bool:
        return self.done >= self.required


def week_progress(entries: Entries, start: dt.date, wk_start: dt.date, times_per_week: int) -> WeekProgress:
    days = [wk_start + dt.timedelta(days=i) for i in range(7)]
    active_days = [d for d in days if d >= start]
    done = sum(1 for d in active_days if entries.get(d) == DONE)
    excused = sum(1 for d in active_days if entries.get(d) == EXCUSED)
    required = max(0, min(times_per_week, len(active_days)) - excused)
    return WeekProgress(week_start=wk_start, done=done, required=required)


def _weekly_streaks(entries: Entries, start: dt.date, today: dt.date, grace_open: bool, times: int) -> Streaks:
    run = best = 0
    this_week = week_start(today)
    yesterday = today - dt.timedelta(days=1)
    # Last week is still "open" if it ended yesterday and grace hasn't closed.
    last_week_open = grace_open and week_start(yesterday) != this_week

    wk = week_start(start)
    while wk <= this_week:
        prog = week_progress(entries, start, wk, times)
        in_progress = wk == this_week or (last_week_open and wk == week_start(yesterday))
        if prog.required == 0:
            pass  # fully excused week: neutral
        elif prog.met:
            run += 1
            best = max(best, run)
        elif in_progress:
            pass
        else:
            run = 0
        wk += dt.timedelta(days=7)
    return Streaks(current=run, best=best, unit="weeks")


# ------------------------------------------------------------- calendar ----


def day_status(
    day: dt.date,
    entries: Entries,
    *,
    frequency: str,
    start_date: dt.date,
    today: dt.date,
    grace_open: bool = False,
) -> str:
    if day > today:
        return FUTURE
    if day < start_date:
        return BEFORE_START
    stored = entries.get(day)
    if stored:
        return stored
    if day == today or (grace_open and day == today - dt.timedelta(days=1)):
        return PENDING
    return MISSED if frequency == "daily" else NONE


def month_days(year: int, month: int) -> list[dt.date]:
    first = dt.date(year, month, 1)
    nxt = dt.date(year + (month == 12), month % 12 + 1, 1)
    return [first + dt.timedelta(days=i) for i in range((nxt - first).days)]


def weekly_minutes(
    minutes_by_day: dict[dt.date, int], today: dt.date, weeks: int = 8
) -> list[tuple[dt.date, int]]:
    """Total minutes per week (Sunday start) for the last `weeks` weeks, oldest first."""
    current = week_start(today)
    out = []
    for i in range(weeks - 1, -1, -1):
        wk = current - dt.timedelta(days=7 * i)
        total = sum(minutes_by_day.get(wk + dt.timedelta(days=d), 0) for d in range(7))
        out.append((wk, total))
    return out
