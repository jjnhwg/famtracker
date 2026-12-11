"""Check-In API — the only service that takes requests from users.

Layout (requests flow top to bottom):
  routers/       HTTP only: path, status code, cookies. Calls a service.
  schemas/       Pydantic shapes of request and response bodies.
  services/      The actual work: SQL queries, building and publishing events.
  dependencies   Who is calling (Depends(current_caller)).
  kafka / db     Connections to Kafka and Postgres.
  core/          Config and security helpers (passwords, ids, cookies).

Endpoints:
  routers/auth      POST /auth/signup | /auth/login | /auth/logout, GET /me, PUT|DELETE /me/face, GET /m/{token}
  routers/groups    GET /groups, POST /groups/switch | /accounts  (members in several groups)
  routers/families  GET /families/{id}, POST /families/{id}/members, POST /members/{id}/reset-link
  routers/events    POST /checkins | /skips | /goals         → publish to habit-events → 202
  routers/stats     GET /streaks/{userId}, GET /families/{familyId}/leaderboard | /summary
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.db import init_schema
from app.routers import auth, events, families, groups, stats


@asynccontextmanager
async def lifespan(_app):
    init_schema()
    yield


app = FastAPI(title="Check-In API", lifespan=lifespan)
app.include_router(auth.router)
app.include_router(families.router)
app.include_router(groups.router)
app.include_router(events.router)
app.include_router(stats.router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
