"""Pure streak math: no Kafka, no database, easy to test.

The Streak Service keeps each habit's day-by-day history (a day is "done" or
"rest"; a missing day wasn't logged) and works the streak out from it. That
way any recent day can be changed after the fact (logged late, marked as a
rest day, or taken back) and the streak comes out right.
"""

from dataclasses import dataclass
from datetime import date, timedelta
from typing import Literal

DONE, REST = "done", "rest"
Kind = Literal["done", "rest"]
Days = dict[date, Kind]


@dataclass(frozen=True)
class Streak:
    current: int
    best: int
    last_date: date              # the last day that's "covered" (checked in or skipped)
    last_was_skip: bool = False  # was that day a skip (rest day)?


def checked_in(days: Days, day: date) -> Days:
    """She did it on `day`. Doing it on a rest day turns it into a done day."""
    return {**days, day: DONE}


def skipped(days: Days, day: date) -> Days:
    """`day` is a planned rest day, unless it's already done (that's kept)."""
    return days if days.get(day) == DONE else {**days, day: REST}


def undone(days: Days, day: date) -> Days:
    """Take back `day`'s check-ins and its rest day."""
    return {d: k for d, k in days.items() if d != day}


def streak_from(days: Days, best_floor: int = 0) -> Streak | None:
    """The streak as of the last logged day.

    - each done day in a row adds 1
    - a rest day keeps the streak alive without adding to it
    - a day with nothing logged breaks it: the next done day starts again at 1
      (a rest day straight after a gap starts at 0)
    best_floor: the best streak from before history was kept, so it isn't lost.
    None: nothing logged at all.
    """
    if not days:
        return None
    current = best = 0
    prev = None
    for d in sorted(days):
        if prev is None or d != prev + timedelta(days=1):
            current = 0
        if days[d] == DONE:
            current += 1
        best = max(best, current)
        prev = d
    return Streak(current=current, best=max(best, best_floor), last_date=prev, last_was_skip=days[prev] == REST)


def days_from(s: Streak) -> Days:
    """Best guess at the history behind a streak saved before history was kept:
    the current run, ending on its last day."""
    days: Days = {}
    end = s.last_date
    if s.last_was_skip:
        days[end] = REST
        end -= timedelta(days=1)
    for i in range(s.current):
        days[end - timedelta(days=i)] = DONE
    return days
