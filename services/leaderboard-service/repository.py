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


def save_goal(conn, family_id: str, user_id: str, habit: str, daily_target: int, unit: str) -> None:
    conn.execute(
        "INSERT INTO goals (family_id, user_id, habit, daily_target, unit) VALUES (%s, %s, %s, %s, %s) "
        "ON CONFLICT (family_id, user_id, habit) DO UPDATE SET daily_target = EXCLUDED.daily_target, "
        "unit = EXCLUDED.unit, updated_at = now()",
        (family_id, user_id, habit, daily_target, unit),
    )
