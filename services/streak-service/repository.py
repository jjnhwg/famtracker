"""The Streak Service's tables and SQL. Nothing else in this service writes SQL."""

from streaks import UNKNOWN, Streak

# One streak per person PER HABIT: walking every day doesn't keep a reading
# streak alive. (The old per-person `streaks` table is left in place, unused.)
SCHEMA = """
CREATE TABLE IF NOT EXISTS habit_streaks (
    user_id           TEXT NOT NULL,
    habit             TEXT NOT NULL,
    current_streak    INT  NOT NULL,
    best_streak       INT  NOT NULL,
    last_checkin_date DATE NOT NULL,
    last_was_skip     BOOLEAN NOT NULL DEFAULT false,
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, habit)
);
-- The streak as it stood before last_checkin_date, so that day can be undone.
-- before_known = false: not recorded. before_last_date NULL: there was no streak.
ALTER TABLE habit_streaks ADD COLUMN IF NOT EXISTS before_known BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE habit_streaks ADD COLUMN IF NOT EXISTS before_current INT;
ALTER TABLE habit_streaks ADD COLUMN IF NOT EXISTS before_best INT;
ALTER TABLE habit_streaks ADD COLUMN IF NOT EXISTS before_last_date DATE;
ALTER TABLE habit_streaks ADD COLUMN IF NOT EXISTS before_last_was_skip BOOLEAN;

-- Its own processed list: the per-habit table is rebuilt by replaying the
-- topic, and the old list would wrongly mark every replayed event a duplicate.
CREATE TABLE IF NOT EXISTS habit_streak_processed_events (
    event_id     TEXT PRIMARY KEY,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
"""

PROCESSED_TABLE = "habit_streak_processed_events"


def lock_streak(conn, user_id: str, habit: str) -> Streak | None:
    """Read this person's streak for one habit and lock the row until the transaction ends."""
    row = conn.execute(
        "SELECT current_streak, best_streak, last_checkin_date, last_was_skip, before_known, "
        "before_current, before_best, before_last_date, before_last_was_skip "
        "FROM habit_streaks WHERE user_id = %s AND habit = %s FOR UPDATE",
        (user_id, habit),
    ).fetchone()
    if not row:
        return None
    *now, known, b_cur, b_best, b_last, b_skip = row
    before = UNKNOWN if not known else None if b_last is None else Streak(b_cur, b_best, b_last, b_skip)
    return Streak(*now, before=before)


def save_streak(conn, user_id: str, habit: str, s: Streak) -> None:
    b = s.before
    known = b is not UNKNOWN
    b = b if isinstance(b, Streak) else None
    conn.execute(
        "INSERT INTO habit_streaks "
        "(user_id, habit, current_streak, best_streak, last_checkin_date, last_was_skip, before_known, "
        "before_current, before_best, before_last_date, before_last_was_skip, updated_at) "
        "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, now()) "
        "ON CONFLICT (user_id, habit) DO UPDATE SET current_streak = EXCLUDED.current_streak, "
        "best_streak = EXCLUDED.best_streak, last_checkin_date = EXCLUDED.last_checkin_date, "
        "last_was_skip = EXCLUDED.last_was_skip, before_known = EXCLUDED.before_known, "
        "before_current = EXCLUDED.before_current, before_best = EXCLUDED.before_best, "
        "before_last_date = EXCLUDED.before_last_date, before_last_was_skip = EXCLUDED.before_last_was_skip, "
        "updated_at = now()",
        (user_id, habit, s.current, s.best, s.last_date, s.last_was_skip, known,
         b and b.current, b and b.best, b and b.last_date, b and b.last_was_skip),
    )


def delete_streak(conn, user_id: str, habit: str) -> None:
    """Undoing the very first day of a habit: there was no streak before it."""
    conn.execute("DELETE FROM habit_streaks WHERE user_id = %s AND habit = %s", (user_id, habit))
