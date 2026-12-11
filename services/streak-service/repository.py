"""The Streak Service's tables and SQL. Nothing else in this service writes SQL."""

from datetime import date

from streaks import Days, Kind, Streak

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
-- has_history: habit_days holds this habit's days. Rows saved before that
-- get their days filled in from the streak the first time they change.
-- best_floor: the best streak from before history was kept.
ALTER TABLE habit_streaks ADD COLUMN IF NOT EXISTS has_history BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE habit_streaks ADD COLUMN IF NOT EXISTS best_floor INT NOT NULL DEFAULT 0;

-- Each logged day: done, or a rest day. Not logged → no row.
CREATE TABLE IF NOT EXISTS habit_days (
    user_id  TEXT NOT NULL,
    habit    TEXT NOT NULL,
    day      DATE NOT NULL,
    kind     TEXT NOT NULL CHECK (kind IN ('done', 'rest')),
    PRIMARY KEY (user_id, habit, day)
);
-- note: why it's a rest day, if they said. The family sees it.
ALTER TABLE habit_days ADD COLUMN IF NOT EXISTS note TEXT;

-- Its own processed list: the per-habit table is rebuilt by replaying the
-- topic, and the old list would wrongly mark every replayed event a duplicate.
CREATE TABLE IF NOT EXISTS habit_streak_processed_events (
    event_id     TEXT PRIMARY KEY,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
"""

PROCESSED_TABLE = "habit_streak_processed_events"


def lock_streak(conn, user_id: str, habit: str) -> tuple[Streak, bool, int] | None:
    """This person's streak for one habit, locked until the transaction ends:
    (streak, has_history, best_floor), or None if there isn't one."""
    row = conn.execute(
        "SELECT current_streak, best_streak, last_checkin_date, last_was_skip, has_history, best_floor "
        "FROM habit_streaks WHERE user_id = %s AND habit = %s FOR UPDATE",
        (user_id, habit),
    ).fetchone()
    if not row:
        return None
    *s, has_history, floor = row
    return Streak(*s), has_history, floor


def load_days(conn, user_id: str, habit: str) -> Days:
    rows = conn.execute("SELECT day, kind FROM habit_days WHERE user_id = %s AND habit = %s",
                        (user_id, habit)).fetchall()
    return {d: k for d, k in rows}


def save_days(conn, user_id: str, habit: str, before: Days, after: Days) -> None:
    """Write only the days that changed."""
    for d in before.keys() - after.keys():
        conn.execute("DELETE FROM habit_days WHERE user_id = %s AND habit = %s AND day = %s", (user_id, habit, d))
    for d, k in after.items():
        if before.get(d) != k:
            set_day(conn, user_id, habit, d, k)


def set_day(conn, user_id: str, habit: str, day: date, kind: Kind) -> None:
    conn.execute(
        "INSERT INTO habit_days (user_id, habit, day, kind) VALUES (%s, %s, %s, %s) "
        "ON CONFLICT (user_id, habit, day) DO UPDATE SET kind = EXCLUDED.kind, "
        # A rest day that becomes a done day loses its reason.
        "note = CASE WHEN habit_days.kind = EXCLUDED.kind THEN habit_days.note END",
        (user_id, habit, day, kind),
    )


def set_note(conn, user_id: str, habit: str, day: date, note: str) -> None:
    """Why `day` is a rest day. Only rest days keep a note."""
    conn.execute(
        "UPDATE habit_days SET note = %s WHERE user_id = %s AND habit = %s AND day = %s AND kind = 'rest'",
        (note, user_id, habit, day),
    )


def save_streak(conn, user_id: str, habit: str, s: Streak, best_floor: int) -> None:
    conn.execute(
        "INSERT INTO habit_streaks (user_id, habit, current_streak, best_streak, last_checkin_date, "
        "last_was_skip, has_history, best_floor, updated_at) VALUES (%s, %s, %s, %s, %s, %s, true, %s, now()) "
        "ON CONFLICT (user_id, habit) DO UPDATE SET current_streak = EXCLUDED.current_streak, "
        "best_streak = EXCLUDED.best_streak, last_checkin_date = EXCLUDED.last_checkin_date, "
        "last_was_skip = EXCLUDED.last_was_skip, has_history = true, best_floor = EXCLUDED.best_floor, "
        "updated_at = now()",
        (user_id, habit, s.current, s.best, s.last_date, s.last_was_skip, best_floor),
    )


def delete_streak(conn, user_id: str, habit: str) -> None:
    """Every day taken back: as if the habit was never logged."""
    conn.execute("DELETE FROM habit_streaks WHERE user_id = %s AND habit = %s", (user_id, habit))
    conn.execute("DELETE FROM habit_days WHERE user_id = %s AND habit = %s", (user_id, habit))
