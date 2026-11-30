import datetime as dt
from zoneinfo import ZoneInfo

import pytest

from app.rewards import (
    BEFORE_START,
    DONE,
    EXCUSED,
    FUTURE,
    MISSED,
    NONE,
    PENDING,
    compute_streaks,
    day_status,
    grace_is_open,
    local_now,
    month_days,
    week_progress,
    week_start,
    weekly_minutes,
)

D = dt.date
START = D(2026, 11, 1)  # a Sunday


def days(*specs):
    """days((1, DONE), (2, EXCUSED)) -> {Nov 1: done, Nov 2: excused}"""
    return {D(2026, 11, d): s for d, s in specs}


def done_range(first, last):
    return {D(2026, 11, d): DONE for d in range(first, last + 1)}


def daily(entries, today, grace_open=False, start=START):
    return compute_streaks(entries, frequency="daily", start_date=start, today=today, grace_open=grace_open)


# ------------------------------------------------------------ daily ----


class TestDailyStreak:
    def test_no_checkins(self):
        s = daily({}, today=START)
        assert (s.current, s.best, s.unit) == (0, 0, "days")

    def test_first_day_done(self):
        s = daily(days((1, DONE)), today=START)
        assert (s.current, s.best) == (1, 1)

    def test_consecutive_days(self):
        s = daily(done_range(1, 6), today=D(2026, 11, 6))
        assert (s.current, s.best) == (6, 6)

    def test_today_not_done_yet_does_not_break_streak(self):
        s = daily(done_range(1, 5), today=D(2026, 11, 6))
        assert (s.current, s.best) == (5, 5)

    def test_missed_yesterday_breaks_streak(self):
        s = daily(done_range(1, 4), today=D(2026, 11, 6))  # nothing on the 5th
        assert (s.current, s.best) == (0, 4)

    def test_streak_restarts_after_miss(self):
        entries = {**done_range(1, 4), **done_range(6, 8)}
        s = daily(entries, today=D(2026, 11, 8))
        assert (s.current, s.best) == (3, 4)

    def test_best_streak_is_kept_from_the_past(self):
        entries = {**done_range(1, 10), **done_range(12, 13)}
        s = daily(entries, today=D(2026, 11, 13))
        assert (s.current, s.best) == (2, 10)

    def test_excused_day_bridges_without_counting(self):
        entries = {**done_range(1, 3), **days((4, EXCUSED)), **done_range(5, 6)}
        s = daily(entries, today=D(2026, 11, 6))
        assert (s.current, s.best) == (5, 5)  # 1,2,3,5,6 — the excused 4th doesn't add

    def test_several_excused_days_in_a_row(self):
        entries = {**done_range(1, 2), **days((3, EXCUSED), (4, EXCUSED), (5, EXCUSED)), **done_range(6, 6)}
        s = daily(entries, today=D(2026, 11, 6))
        assert s.current == 3

    def test_excused_today_keeps_streak(self):
        entries = {**done_range(1, 5), **days((6, EXCUSED))}
        s = daily(entries, today=D(2026, 11, 6))
        assert s.current == 5

    def test_explicit_missed_today_breaks_streak(self):
        entries = {**done_range(1, 5), **days((6, MISSED))}
        s = daily(entries, today=D(2026, 11, 6))
        assert (s.current, s.best) == (0, 5)

    def test_explicit_missed_in_past_breaks_streak(self):
        entries = {**done_range(1, 3), **days((4, MISSED)), **done_range(5, 6)}
        s = daily(entries, today=D(2026, 11, 6))
        assert (s.current, s.best) == (2, 3)

    def test_grace_window_keeps_yesterday_pending(self):
        # 8am on the 7th, grace until 10am: the 6th isn't missed yet.
        entries = done_range(1, 5)
        assert daily(entries, today=D(2026, 11, 7), grace_open=True).current == 5
        # Once grace closes, the 6th counts as missed.
        assert daily(entries, today=D(2026, 11, 7), grace_open=False).current == 0

    def test_grace_does_not_rescue_two_days_ago(self):
        entries = done_range(1, 4)  # 5th and 6th empty
        assert daily(entries, today=D(2026, 11, 7), grace_open=True).current == 0

    def test_checkins_before_start_date_are_ignored(self):
        entries = {D(2026, 10, 30): DONE, D(2026, 10, 31): DONE, **done_range(1, 2)}
        assert daily(entries, today=D(2026, 11, 2)).current == 2

    def test_start_date_in_future(self):
        s = daily({}, today=D(2026, 10, 25))
        assert (s.current, s.best) == (0, 0)

    def test_streak_across_month_boundary(self):
        entries = {D(2026, 10, 30): DONE, D(2026, 10, 31): DONE, D(2026, 11, 1): DONE}
        s = daily(entries, today=D(2026, 11, 1), start=D(2026, 10, 30))
        assert s.current == 3

    def test_long_streak(self):
        start = D(2025, 1, 1)
        today = D(2026, 11, 18)
        entries = {start + dt.timedelta(days=i): DONE for i in range((today - start).days + 1)}
        s = daily(entries, today=today, start=start)
        assert s.current == s.best == (today - start).days + 1


# ----------------------------------------------------------- weekly ----


def weekly(entries, today, times=3, grace_open=False, start=START):
    return compute_streaks(
        entries, frequency="weekly", start_date=start, today=today, grace_open=grace_open, times_per_week=times
    )


class TestWeeklyStreak:
    # Nov 2026: weeks start Sun 1, 8, 15, 22, 29

    def test_unit_is_weeks(self):
        assert weekly({}, today=START).unit == "weeks"

    def test_current_week_met(self):
        s = weekly(days((1, DONE), (3, DONE), (5, DONE)), today=D(2026, 11, 5))
        assert (s.current, s.best) == (1, 1)

    def test_current_week_in_progress_does_not_break(self):
        entries = {**days((1, DONE), (2, DONE), (3, DONE)), **days((8, DONE))}
        s = weekly(entries, today=D(2026, 11, 10))
        assert s.current == 1

    def test_failed_past_week_breaks(self):
        entries = {**days((1, DONE), (2, DONE), (3, DONE)), **days((9, DONE))}  # 1 of 3 in week 2
        s = weekly(entries, today=D(2026, 11, 16))
        assert (s.current, s.best) == (0, 1)

    def test_consecutive_weeks(self):
        entries = days((1, DONE), (2, DONE), (3, DONE), (8, DONE), (10, DONE), (12, DONE), (15, DONE), (16, DONE), (20, DONE))
        s = weekly(entries, today=D(2026, 11, 21))
        assert (s.current, s.best) == (3, 3)

    def test_excused_days_lower_the_target(self):
        # Week of the 8th: sick 3 days → only 0 of 3 needed... target 3 - 3 = 0 → neutral
        entries = {**days((1, DONE), (2, DONE), (3, DONE)), **days((8, EXCUSED), (9, EXCUSED), (10, EXCUSED))}
        s = weekly(entries, today=D(2026, 11, 16))
        assert s.current == 1  # neutral week neither added nor broke

    def test_partial_excuse(self):
        # Week of the 8th: 1 excused → need 2, did 2
        entries = {**days((1, DONE), (2, DONE), (3, DONE)), **days((8, EXCUSED), (9, DONE), (11, DONE))}
        s = weekly(entries, today=D(2026, 11, 16))
        assert s.current == 2

    def test_first_week_is_prorated(self):
        # Starts Friday Nov 6 → only Fri & Sat that week; 3x/week target becomes 2.
        start = D(2026, 11, 6)
        entries = days((6, DONE), (7, DONE))
        s = weekly(entries, today=D(2026, 11, 8), start=start)
        assert s.current == 1

    def test_grace_keeps_last_week_open_on_sunday_morning(self):
        # Sunday the 8th, early morning: last week has 2 of 3, Saturday can still be logged.
        entries = days((1, DONE), (2, DONE))
        assert weekly(entries, today=D(2026, 11, 8), grace_open=True).best == 0
        assert weekly(entries, today=D(2026, 11, 8), grace_open=True).current == 0
        # and it's not counted as a failure yet: completing it now gives a streak of 1
        entries[D(2026, 11, 7)] = DONE
        assert weekly(entries, today=D(2026, 11, 8), grace_open=True).current == 1

    def test_week_progress_counts(self):
        wp = week_progress(days((1, DONE), (2, EXCUSED), (3, DONE)), START, START, 4)
        assert (wp.done, wp.required, wp.met) == (2, 3, False)


# ------------------------------------------------------- day status ----


class TestDayStatus:
    kw = dict(frequency="daily", start_date=START, today=D(2026, 11, 10))

    def test_statuses(self):
        e = days((3, DONE), (4, EXCUSED))
        assert day_status(D(2026, 10, 31), e, **self.kw) == BEFORE_START
        assert day_status(D(2026, 11, 3), e, **self.kw) == DONE
        assert day_status(D(2026, 11, 4), e, **self.kw) == EXCUSED
        assert day_status(D(2026, 11, 5), e, **self.kw) == MISSED
        assert day_status(D(2026, 11, 10), e, **self.kw) == PENDING
        assert day_status(D(2026, 11, 11), e, **self.kw) == FUTURE

    def test_yesterday_pending_during_grace(self):
        assert day_status(D(2026, 11, 9), {}, **self.kw, grace_open=True) == PENDING
        assert day_status(D(2026, 11, 9), {}, **self.kw, grace_open=False) == MISSED

    def test_weekly_empty_past_day_is_not_red(self):
        kw = {**self.kw, "frequency": "weekly"}
        assert day_status(D(2026, 11, 5), {}, **kw) == NONE


# ------------------------------------------------------ time & misc ----


class TestTime:
    def test_local_now_uses_member_timezone(self):
        # 05:00 UTC on Nov 18 is still Nov 17 in Los Angeles.
        utc = dt.datetime(2026, 11, 18, 5, 0, tzinfo=dt.timezone.utc)
        assert local_now("America/Los_Angeles", utc).date() == D(2026, 11, 17)
        assert local_now("Asia/Seoul", utc).date() == D(2026, 11, 18)

    @pytest.mark.parametrize(
        "hour,grace,expected",
        [(0, 0, False), (9, 10, True), (9, 9, False), (10, 10, False), (23, 12, False), (0, 1, True)],
    )
    def test_grace_is_open(self, hour, grace, expected):
        now = dt.datetime(2026, 11, 18, hour, 59, tzinfo=ZoneInfo("America/Los_Angeles"))
        if hour == 9 and grace == 9:
            now = now.replace(minute=0)
        assert grace_is_open(now, grace) is expected

    def test_week_start_is_sunday(self):
        assert week_start(D(2026, 11, 1)) == D(2026, 11, 1)  # Sunday
        assert week_start(D(2026, 11, 7)) == D(2026, 11, 1)  # Saturday
        assert week_start(D(2026, 11, 4)) == D(2026, 11, 1)

    def test_month_days(self):
        assert len(month_days(2026, 2)) == 28
        assert len(month_days(2028, 2)) == 29
        assert month_days(2026, 12)[-1] == D(2026, 12, 31)

    def test_weekly_minutes(self):
        mins = {D(2026, 11, 1): 20, D(2026, 11, 3): 30, D(2026, 11, 9): 25}
        out = weekly_minutes(mins, today=D(2026, 11, 10), weeks=3)
        assert out == [(D(2026, 10, 25), 0), (D(2026, 11, 1), 50), (D(2026, 11, 8), 25)]
