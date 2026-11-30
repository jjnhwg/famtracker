"""All configuration comes from environment variables (12-factor style).

Locally you can put these in backend/.env (see .env.example). On AWS, ECS
injects them from the task definition, with secrets (SECRET_KEY, DB_PASSWORD)
pulled from AWS Secrets Manager.
"""

import os
from functools import lru_cache
from urllib.parse import quote_plus

try:  # optional convenience for local dev
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:  # pragma: no cover
    pass


def _bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


class Settings:
    def __init__(self) -> None:
        self.environment = os.getenv("ENVIRONMENT", "development")
        self.is_production = self.environment == "production"

        # Database: either a full DATABASE_URL, or DB_* parts. The parts form
        # lets ECS inject DB_PASSWORD straight from Secrets Manager.
        self.database_url = os.getenv("DATABASE_URL") or self._db_url_from_parts()

        # Signs the owner's session cookie. Must be set (and secret) in prod.
        self.secret_key = os.getenv("SECRET_KEY", "")
        if not self.secret_key:
            if self.is_production:
                raise RuntimeError("SECRET_KEY must be set in production")
            self.secret_key = "dev-insecure-secret-key-change-me"

        # Public URL of the website, used to build members' private links,
        # e.g. https://familyhabits.com -> https://familyhabits.com/m/<token>
        self.public_base_url = os.getenv("PUBLIC_BASE_URL", "http://localhost:5173").rstrip("/")

        # Cookies must be Secure behind HTTPS (CloudFront). Off for localhost.
        self.cookie_secure = _bool("COOKIE_SECURE", self.is_production)

        # First-run owner setup. If SETUP_TOKEN is set, the setup form must
        # include it, so nobody else can claim the site before you do.
        self.setup_token = os.getenv("SETUP_TOKEN", "")

        # Organizer sign-in via Supabase Auth: the project URL and its
        # anon/publishable key (public, the browser has it too).
        self.supabase_url = os.getenv("SUPABASE_URL", "").rstrip("/")
        self.supabase_anon_key = os.getenv("SUPABASE_ANON_KEY", "")

        # Only needed if the frontend is served from a different origin than
        # the API. With CloudFront routing /api/* to ECS, leave it empty.
        self.cors_origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]

    @staticmethod
    def _db_url_from_parts() -> str:
        host = os.getenv("DB_HOST")
        if not host:
            return "sqlite:///./famtracker.db"
        user = quote_plus(os.getenv("DB_USER", "postgres"))
        password = quote_plus(os.getenv("DB_PASSWORD", ""))
        port = os.getenv("DB_PORT", "5432")
        name = os.getenv("DB_NAME", "famtracker")
        return f"postgresql+psycopg://{user}:{password}@{host}:{port}/{name}"


@lru_cache
def get_settings() -> Settings:
    return Settings()
