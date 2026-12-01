"""Pure streak math: no Kafka, no database, easy to test."""

from dataclasses import dataclass, field, replace
from datetime import date, timedelta

# `Streak.before` when it wasn't recorded (rows saved before undo existed, or
# right after an undo): that day can't be undone.
UNKNOWN = object()


@dataclass(frozen=True)
class Streak:
    current: int
    best: int
    last_date: date              # the last day that's "covered" (checked in or skipped)
    last_was_skip: bool = False  # was that day a skip (rest day)?
    # How the streak stood before last_date's first event, so undoing that day
    # can put it back: a Streak, None (there was no streak yet), or UNKNOWN.
    before: "Streak | None | object" = field(default=UNKNOWN, compare=False, repr=False)


def apply_checkin(prev: Streak | None, day: date) -> Streak:
    """New streak after a check-in on `day`.

    - first check-in ever        → 1
    - same day again             → unchanged (two walks today is still one day)
      ...unless today was marked skipped and she walked anyway → counts (+1)
    - the day after the last one → +1
    - a gap of 2+ days           → back to 1
    - an older day (late event)  → unchanged (we never rewind a streak)
    """
    if prev is None:
        return Streak(current=1, best=1, last_date=day)
    if day < prev.last_date:
        return prev
    if day == prev.last_date:
        if not prev.last_was_skip:
            return prev
        current = prev.current + 1
        return Streak(current=current, best=max(prev.best, current), last_date=day)
    current = prev.current + 1 if day == prev.last_date + timedelta(days=1) else 1
    return Streak(current=current, best=max(prev.best, current), last_date=day)


def apply_skip(prev: Streak | None, day: date) -> Streak:
    """New streak after `day` is marked as a planned rest day (HABIT_SKIPPED).

    A skip keeps the streak alive without adding to it:
    - the day after the last covered day → streak unchanged, carries on tomorrow
    - after a gap                        → the streak was already broken: 0
    - a day already covered              → unchanged
    """
    if prev is None:
        return Streak(current=0, best=0, last_date=day, last_was_skip=True)
    if day <= prev.last_date:
        return prev
    if day == prev.last_date + timedelta(days=1):
        return replace(prev, last_date=day, last_was_skip=True)
    return Streak(current=0, best=prev.best, last_date=day, last_was_skip=True)


def remember_before(prev: Streak | None, new: Streak) -> Streak:
    """Keep `new.before` pointing at the streak as it was when new.last_date began.

    A second event on the same day (a rest day, then a walk anyway) keeps the
    snapshot from the first one, so undo clears the whole day.
    """
    if new is prev:
        return new
    if prev is not None and new.last_date == prev.last_date:
        return replace(new, before=prev.before)
    return replace(new, before=None if prev is None else replace(prev, before=UNKNOWN))


def apply_undo(prev: Streak | None, day: date) -> Streak | None:
    """Streak after `day`'s check-ins and rest day are taken back (HABIT_UNDONE).

    - `day` is the last covered day → back to how it stood before it
      (None: there was no streak before, so the row goes away)
    - any other day, or no snapshot → unchanged (returns `prev` itself)
    """
    if prev is None or prev.last_date != day or prev.before is UNKNOWN:
        return prev
    return prev.before
