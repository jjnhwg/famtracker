"""Pure streak math: no Kafka, no database, easy to test."""

from dataclasses import dataclass, replace
from datetime import date, timedelta


@dataclass(frozen=True)
class Streak:
    current: int
    best: int
    last_date: date              # the last day that's "covered" (checked in or skipped)
    last_was_skip: bool = False  # was that day a skip (rest day)?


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
