"""Streak Service — group "streak-service". Updates each user's current and best streak.

Handles: HABIT_CHECKED_IN (walked today), HABIT_SKIPPED (planned rest day).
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
        os.getenv("GROUP_ID", "streak-service"),
        {"HABIT_CHECKED_IN": handlers.on_checked_in, "HABIT_SKIPPED": handlers.on_skipped},
        schema=repository.SCHEMA,
        log=log,
    )
