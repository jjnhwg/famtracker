"""Read side: what the consumer services saved in Postgres."""

from fastapi import APIRouter, Depends

from app.dependencies import Caller, current_caller
from app.schemas.common import Habit
from app.services import stats

router = APIRouter(tags=["stats"])


@router.get("/streaks/{user_id}")
def get_streak(user_id: str, habit: Habit | None = None, c: Caller = Depends(current_caller)) -> dict:
    return stats.get_streak(c, user_id, habit)


@router.get("/families/{family_id}/leaderboard")
def leaderboard(family_id: str, habit: Habit = "walk", c: Caller = Depends(current_caller)) -> dict:
    return stats.leaderboard(c, family_id, habit)


@router.get("/families/{family_id}/summary")
def summary(family_id: str, c: Caller = Depends(current_caller)) -> dict:
    return stats.summary(c, family_id)


@router.get("/families/{family_id}/members/{user_id}/history")
def history(family_id: str, user_id: str, c: Caller = Depends(current_caller)) -> dict:
    return stats.history(c, family_id, user_id)
