from datetime import date

from streaks import Streak, apply_checkin, apply_skip

NOV = lambda d: date(2026, 11, d)  # noqa: E731


# ---------------------------------------------------------- check-ins ----

def test_first_checkin_starts_at_one():
    assert apply_checkin(None, NOV(1)) == Streak(1, 1, NOV(1))


def test_next_day_adds_one():
    assert apply_checkin(Streak(4, 6, NOV(28)), NOV(29)) == Streak(5, 6, NOV(29))


def test_new_best():
    assert apply_checkin(Streak(6, 6, NOV(28)), NOV(29)) == Streak(7, 7, NOV(29))


def test_same_day_twice_counts_once():
    s = apply_checkin(None, NOV(29))
    for _ in range(7):  # 8 walks on one day
        s = apply_checkin(s, NOV(29))
    assert s == Streak(1, 1, NOV(29))


def test_gap_resets_to_one_but_keeps_best():
    assert apply_checkin(Streak(5, 9, NOV(20)), NOV(23)) == Streak(1, 9, NOV(23))


def test_late_event_for_an_older_day_changes_nothing():
    prev = Streak(5, 9, NOV(29))
    assert apply_checkin(prev, NOV(27)) == prev


def test_month_boundary():
    assert apply_checkin(Streak(3, 3, NOV(30)), date(2026, 12, 1)) == Streak(4, 4, date(2026, 12, 1))


# -------------------------------------------------------------- skips ----

def test_skip_keeps_streak_alive_without_adding():
    s = apply_skip(Streak(4, 6, NOV(10)), NOV(11))
    assert (s.current, s.best, s.last_date, s.last_was_skip) == (4, 6, NOV(11), True)
    # walk the day after the rest day → streak continues
    assert apply_checkin(s, NOV(12)) == Streak(5, 6, NOV(12))


def test_two_rest_days_in_a_row_still_bridge():
    s = apply_skip(apply_skip(Streak(4, 6, NOV(10)), NOV(11)), NOV(12))
    assert apply_checkin(s, NOV(13)).current == 5


def test_skip_after_a_gap_means_streak_was_already_broken():
    s = apply_skip(Streak(4, 6, NOV(10)), NOV(13))
    assert (s.current, s.best) == (0, 6)
    assert apply_checkin(s, NOV(14)).current == 1


def test_skip_for_a_day_already_walked_changes_nothing():
    prev = Streak(4, 6, NOV(10))
    assert apply_skip(prev, NOV(10)) == prev


def test_walked_anyway_on_a_skipped_day_counts():
    s = apply_skip(Streak(4, 6, NOV(10)), NOV(11))
    assert apply_checkin(s, NOV(11)) == Streak(5, 6, NOV(11))


def test_first_event_ever_is_a_skip():
    s = apply_skip(None, NOV(1))
    assert (s.current, s.best) == (0, 0)
    assert apply_checkin(s, NOV(2)).current == 1
