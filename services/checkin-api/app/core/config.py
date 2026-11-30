"""Every setting the API reads from the environment, in one place."""

import os

KAFKA_BOOTSTRAP = os.getenv("KAFKA_BOOTSTRAP", "localhost:9092")
TOPIC = os.getenv("TOPIC", "habit-events")
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://famtracker:famtracker@localhost:5433/famtracker")
DEFAULT_TZ = os.getenv("TIMEZONE", "America/Los_Angeles")

SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-secret-change-me")
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"
PUBLIC_BASE_URL = os.getenv("PUBLIC_BASE_URL", "http://localhost:8001").rstrip("/")
