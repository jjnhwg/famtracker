"""Streak Service — group "habit-streak-service". Updates each person's current
and best streak for each of their habits.

The group was "streak-service" while there was one streak per person. Per-habit
streaks got a new group name, so it starts with no saved offsets and reads the
topic from the earliest event Kafka still has, rebuilding habit_streaks.

Handles: HABIT_CHECKED_IN (walked today), HABIT_SKIPPED (planned rest day),
HABIT_UNDONE (take back a day's check-ins and rest day).
Any of them can carry a "date": an edit to an earlier day.
Ignores: GOAL_CHANGED (a target change doesn't affect streaks).

  main.py        wiring: group name + which handler gets which event type
  handlers.py    what to do with each event
  repository.py  tables and SQL
  streaks.py     pure streak math (no Kafka, no database), tested in tests/
"""

import os

import handlers
import repository
from consumer_loop import run, setup_logging

log = setup_logging("streak-service")

if __name__ == "__main__":
    run(
        os.getenv("GROUP_ID", "habit-streak-service"),
        {"HABIT_CHECKED_IN": handlers.on_checked_in, "HABIT_SKIPPED": handlers.on_skipped,
         "HABIT_UNDONE": handlers.on_undone},
        schema=repository.SCHEMA,
        log=log,
    )
