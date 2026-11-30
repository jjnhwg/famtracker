"""The Streak Service's tables and SQL. Nothing else in this service writes SQL."""

from streaks import Streak

SCHEMA = """
CREATE TABLE IF NOT EXISTS streaks (
    user_id           TEXT PRIMARY KEY,
    current_streak    INT  NOT NULL,
    best_streak       INT  NOT NULL,
    last_checkin_date DATE NOT NULL,
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Stage 4: added for HABIT_SKIPPED. A default keeps existing rows valid.
ALTER TABLE streaks ADD COLUMN IF NOT EXISTS last_was_skip BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS streak_processed_events (
    event_id     TEXT PRIMARY KEY,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
"""

PROCESSED_TABLE = "streak_processed_events"


def lock_streak(conn, user_id: str) -> Streak | None:
    """Read the user's streak and lock the row until the transaction ends."""
    row = conn.execute(
        "SELECT current_streak, best_streak, last_checkin_date, last_was_skip "
        "FROM streaks WHERE user_id = %s FOR UPDATE",
        (user_id,),
    ).fetchone()
    return Streak(*row) if row else None


def save_streak(conn, user_id: str, s: Streak) -> None:
    conn.execute(
        "INSERT INTO streaks (user_id, current_streak, best_streak, last_checkin_date, last_was_skip, updated_at) "
        "VALUES (%s, %s, %s, %s, %s, now()) "
        "ON CONFLICT (user_id) DO UPDATE SET current_streak = EXCLUDED.current_streak, "
        "best_streak = EXCLUDED.best_streak, last_checkin_date = EXCLUDED.last_checkin_date, "
        "last_was_skip = EXCLUDED.last_was_skip, updated_at = now()",
        (user_id, s.current, s.best, s.last_date, s.last_was_skip),
    )
