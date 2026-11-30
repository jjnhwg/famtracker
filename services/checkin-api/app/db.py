"""Postgres access for the Check-In API.

The API owns the account tables (users, families, family_members). It only
READS the tables the consumer services own (streaks, weekly_totals, goals).
"""

import logging
import time
from collections.abc import Iterator
from contextlib import contextmanager

import psycopg

from app.core.config import DATABASE_URL

log = logging.getLogger("checkin-api")

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,           -- e.g. u_8f3a21c4 (this is the userId in events)
    name          TEXT NOT NULL,
    email         TEXT UNIQUE,                -- organizers only
    password_hash TEXT,                       -- organizers only
    access_token  TEXT UNIQUE,                -- members only: their private link
    timezone      TEXT NOT NULL DEFAULT 'America/Los_Angeles',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS families (
    id          TEXT PRIMARY KEY,             -- e.g. fam_1c9e07 (the familyId in events)
    name        TEXT NOT NULL,
    owner_id    TEXT NOT NULL REFERENCES users(id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS family_members (
    family_id  TEXT NOT NULL REFERENCES families(id),
    user_id    TEXT NOT NULL REFERENCES users(id),
    role       TEXT NOT NULL CHECK (role IN ('owner', 'member')),
    PRIMARY KEY (family_id, user_id)
);
"""


@contextmanager
def connect() -> Iterator[psycopg.Connection]:
    with psycopg.connect(DATABASE_URL) as conn:  # commits on success, rolls back on error
        yield conn


def init_schema() -> None:
    for _ in range(30):
        try:
            with connect() as conn:
                conn.execute(SCHEMA)
            return
        except psycopg.OperationalError as e:
            log.warning("waiting for Postgres... (%s)", str(e).splitlines()[0])
            time.sleep(2)
    raise RuntimeError("Postgres never became available")
