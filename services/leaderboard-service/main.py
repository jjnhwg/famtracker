"""Leaderboard Service — group "leaderboard-service".

Handles: HABIT_CHECKED_IN (add to this week's total), GOAL_CHANGED (save the daily target),
HABIT_UNDONE (take that day's check-ins back out of the total).
Ignores: HABIT_SKIPPED (a rest day adds nothing to a total).

  main.py        wiring: group name + which handler gets which event type
  handlers.py    what to do with each event
  repository.py  tables and SQL
"""

import os

import handlers
import repository
from consumer_loop import run, setup_logging

log = setup_logging("leaderboard-service")

if __name__ == "__main__":
    run(
        os.getenv("GROUP_ID", "leaderboard-service"),
        {"HABIT_CHECKED_IN": handlers.on_checked_in, "GOAL_CHANGED": handlers.on_goal_changed,
         "HABIT_UNDONE": handlers.on_undone},
        schema=repository.SCHEMA,
        log=log,
    )
