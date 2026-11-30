import os

os.environ["DATABASE_URL"] = "sqlite://"  # placeholder; tests use their own engine below
os.environ["RUN_MIGRATIONS"] = "false"
os.environ["PUBLIC_BASE_URL"] = "https://family.test"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    TestSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def _get_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture
def anon(client):
    """A second, cookie-less client sharing the same database (e.g. Mom's phone)."""
    return TestClient(app)


@pytest.fixture
def owner(client):
    r = client.post(
        "/api/auth/owner/setup",
        json={
            "name": "Justin",
            "email": "owner@example.com",
            "password": "correct horse",
            "family_name": "The Family",
            "timezone": "America/Los_Angeles",
        },
    )
    assert r.status_code == 200, r.text
    return r.json()
