from datetime import date

from streaks import DONE, REST, Streak, checked_in, days_from, skipped, streak_from, undone

NOV = lambda d: date(2026, 11, d)  # noqa: E731


def log(*steps, days=None):
    """Apply steps like ("in", 3), ("skip", 4), ("undo", 3) in order; return the streak."""
    days = dict(days or {})
    for what, d in steps:
        days = {"in": checked_in, "skip": skipped, "undo": undone}[what](days, NOV(d))
    return streak_from(days)


# ---------------------------------------------------------- check-ins ----

def test_first_checkin_starts_at_one():
    assert log(("in", 1)) == Streak(1, 1, NOV(1))


def test_days_in_a_row_add_up():
    assert log(("in", 27), ("in", 28), ("in", 29)) == Streak(3, 3, NOV(29))


def test_same_day_twice_counts_once():
    assert log(*[("in", 29)] * 8) == Streak(1, 1, NOV(29))


def test_gap_resets_to_one_but_keeps_best():
    assert log(("in", 20), ("in", 21), ("in", 23)) == Streak(1, 2, NOV(23))


def test_month_boundary():
    assert streak_from({NOV(30): DONE, date(2026, 12, 1): DONE}) == Streak(2, 2, date(2026, 12, 1))


def test_nothing_logged_is_no_streak():
    assert streak_from({}) is None


# -------------------------------------------------------------- skips ----

def test_skip_keeps_streak_alive_without_adding():
    s = log(("in", 9), ("in", 10), ("skip", 11))
    assert s == Streak(2, 2, NOV(11), last_was_skip=True)
    assert log(("in", 9), ("in", 10), ("skip", 11), ("in", 12)) == Streak(3, 3, NOV(12))


def test_two_rest_days_in_a_row_still_bridge():
    assert log(("in", 10), ("skip", 11), ("skip", 12), ("in", 13)).current == 2


def test_skip_after_a_gap_means_streak_was_already_broken():
    s = log(("in", 9), ("in", 10), ("skip", 13))
    assert (s.current, s.best) == (0, 2)
    assert log(("in", 9), ("in", 10), ("skip", 13), ("in", 14)).current == 1


def test_skip_for_a_day_already_done_keeps_it_done():
    assert log(("in", 10), ("skip", 10)) == Streak(1, 1, NOV(10))


def test_did_it_anyway_on_a_rest_day_counts():
    assert log(("in", 10), ("skip", 11), ("in", 11)) == Streak(2, 2, NOV(11))


def test_first_event_ever_is_a_skip():
    assert log(("skip", 1)).current == 0
    assert log(("skip", 1), ("in", 2)).current == 1


# --------------------------------------------------------------- undo ----

def test_undo_today_restores_yesterday():
    assert log(("in", 27), ("in", 28), ("in", 29), ("undo", 29)) == Streak(2, 2, NOV(28))


def test_undo_also_takes_back_a_new_best():
    assert log(("in", 28), ("in", 29), ("undo", 29)).best == 1


def test_undo_the_only_day_leaves_nothing():
    assert log(("in", 29), ("undo", 29)) is None


def test_undo_clears_the_whole_day_rest_then_done():
    assert log(("in", 28), ("skip", 29), ("in", 29), ("undo", 29)) == Streak(1, 1, NOV(28))


def test_undo_twice_is_the_same_as_once():
    assert log(("in", 28), ("in", 29), ("undo", 29), ("undo", 29)) == Streak(1, 1, NOV(28))


# ------------------------------------------------------ editing past days ----

def test_filling_in_a_forgotten_day_joins_the_streak_back_up():
    broken = log(("in", 26), ("in", 27), ("in", 29))
    assert broken.current == 1
    assert log(("in", 26), ("in", 27), ("in", 29), ("in", 28)) == Streak(4, 4, NOV(29))


def test_a_forgotten_day_can_become_a_rest_day():
    assert log(("in", 27), ("in", 29), ("skip", 28)) == Streak(2, 2, NOV(29))


def test_taking_back_an_earlier_day_breaks_the_streak():
    assert log(("in", 27), ("in", 28), ("in", 29), ("undo", 28)) == Streak(1, 1, NOV(29))


def test_changing_an_earlier_done_day_to_rest():
    assert log(("in", 27), ("in", 28), ("in", 29), ("undo", 28), ("skip", 28)) == Streak(2, 2, NOV(29))


def test_late_check_in_for_an_old_day_keeps_last_date():
    assert log(("in", 29), ("in", 20)).last_date == NOV(29)


# ---------------------------------------- streaks saved before history ----

def test_history_from_an_old_streak():
    assert days_from(Streak(3, 5, NOV(29))) == {NOV(27): DONE, NOV(28): DONE, NOV(29): DONE}


def test_history_from_an_old_streak_ending_in_a_rest_day():
    assert days_from(Streak(2, 5, NOV(29), last_was_skip=True)) == {NOV(27): DONE, NOV(28): DONE, NOV(29): REST}


def test_old_best_is_kept_after_history_starts():
    old = Streak(3, 9, NOV(28))
    assert streak_from(checked_in(days_from(old), NOV(29)), best_floor=old.best) == Streak(4, 9, NOV(29))
