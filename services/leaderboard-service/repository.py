"""The Leaderboard Service's tables and SQL."""

SCHEMA = """
CREATE TABLE IF NOT EXISTS weekly_totals (
    week_start  DATE NOT NULL,          -- the Monday of that week
    family_id   TEXT NOT NULL,
    user_id     TEXT NOT NULL,
    habit       TEXT NOT NULL,
    unit        TEXT NOT NULL,
    total       INT  NOT NULL,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (week_start, family_id, user_id, habit)
);
-- What each day added to weekly_totals, so undoing a day can take it back out.
CREATE TABLE IF NOT EXISTS daily_totals (
    day         DATE NOT NULL,
    family_id   TEXT NOT NULL,
    user_id     TEXT NOT NULL,
    habit       TEXT NOT NULL,
    total       INT  NOT NULL,
    PRIMARY KEY (day, family_id, user_id, habit)
);
-- Stage 4: daily targets, from GOAL_CHANGED.
CREATE TABLE IF NOT EXISTS goals (
    family_id     TEXT NOT NULL,
    user_id       TEXT NOT NULL,
    habit         TEXT NOT NULL,
    daily_target  INT  NOT NULL,
    unit          TEXT NOT NULL,
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (family_id, user_id, habit)
);
CREATE TABLE IF NOT EXISTS leaderboard_processed_events (
    event_id     TEXT PRIMARY KEY,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
"""

PROCESSED_TABLE = "leaderboard_processed_events"


def add_to_weekly_total(conn, week, family_id: str, user_id: str, habit: str, unit: str, amount: int) -> int:
    """Add `amount` to this week's total (creating the row if needed). Returns the new total."""
    row = conn.execute(
        "INSERT INTO weekly_totals (week_start, family_id, user_id, habit, unit, total) "
        "VALUES (%s, %s, %s, %s, %s, %s) "
        "ON CONFLICT (week_start, family_id, user_id, habit) "
        "DO UPDATE SET total = weekly_totals.total + EXCLUDED.total, updated_at = now() "
        "RETURNING total",
        (week, family_id, user_id, habit, unit, amount),
    ).fetchone()
    return row[0]


def add_to_daily_total(conn, day, family_id: str, user_id: str, habit: str, amount: int) -> None:
    conn.execute(
        "INSERT INTO daily_totals (day, family_id, user_id, habit, total) VALUES (%s, %s, %s, %s, %s) "
        "ON CONFLICT (day, family_id, user_id, habit) DO UPDATE SET total = daily_totals.total + EXCLUDED.total",
        (day, family_id, user_id, habit, amount),
    )


def undo_day(conn, day, week, family_id: str, user_id: str, habit: str) -> int:
    """Take `day`'s check-ins back out of its week's total. Returns how much was removed."""
    row = conn.execute(
        "DELETE FROM daily_totals WHERE day = %s AND family_id = %s AND user_id = %s AND habit = %s "
        "RETURNING total",
        (day, family_id, user_id, habit),
    ).fetchone()
    if not row:
        return 0
    key = (week, family_id, user_id, habit)
    conn.execute(
        "UPDATE weekly_totals SET total = total - %s, updated_at = now() "
        "WHERE week_start = %s AND family_id = %s AND user_id = %s AND habit = %s",
        (row[0], *key),
    )
    # Nothing left this week: drop the row, as if they'd never checked in.
    conn.execute(
        "DELETE FROM weekly_totals WHERE week_start = %s AND family_id = %s AND user_id = %s AND habit = %s "
        "AND total <= 0", key)
    return row[0]


def save_goal(conn, family_id: str, user_id: str, habit: str, daily_target: int, unit: str) -> None:
    conn.execute(
        "INSERT INTO goals (family_id, user_id, habit, daily_target, unit) VALUES (%s, %s, %s, %s, %s) "
        "ON CONFLICT (family_id, user_id, habit) DO UPDATE SET daily_target = EXCLUDED.daily_target, "
        "unit = EXCLUDED.unit, updated_at = now()",
        (family_id, user_id, habit, daily_target, unit),
    )
