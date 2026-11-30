"""Notification Service — group "notification-service", run as 2 copies.

Handles all three event types and tells the family. It stores nothing, so it
has no eventId list: after a badly timed crash a notification can go out twice
(at least once). We accept that: a duplicate text is annoying, not wrong data.

  main.py      wiring: group name + which handler gets which event type
  handlers.py  what to say for each event
"""

import os

import handlers
from consumer_loop import run, setup_logging

log = setup_logging("notification-service")

if __name__ == "__main__":
    run(
        os.getenv("GROUP_ID", "notification-service"),
        {
            "HABIT_CHECKED_IN": handlers.on_checked_in,
            "HABIT_SKIPPED": handlers.on_skipped,
            "GOAL_CHANGED": handlers.on_goal_changed,
        },
        schema=None,
        log=log,
    )
