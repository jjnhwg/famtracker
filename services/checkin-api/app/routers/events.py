"""Write side. Each route publishes one event to Kafka and answers 202."""

from fastapi import APIRouter, Depends

from app.dependencies import Caller, current_caller
from app.schemas.events import CheckInRequest, GoalRequest, Published, SkipRequest, UndoRequest
from app.services import events

router = APIRouter(tags=["events"])


@router.post("/checkins", status_code=202, response_model=Published)
def check_in(req: CheckInRequest, c: Caller = Depends(current_caller)):
    return events.check_in(c, req)  # → HABIT_CHECKED_IN


@router.post("/skips", status_code=202, response_model=Published)
def skip(req: SkipRequest, c: Caller = Depends(current_caller)):
    return events.skip(c, req)  # → HABIT_SKIPPED


@router.post("/undos", status_code=202, response_model=Published)
def undo(req: UndoRequest, c: Caller = Depends(current_caller)):
    return events.undo(c, req)  # → HABIT_UNDONE


@router.post("/goals", status_code=202, response_model=Published)
def change_goal(req: GoalRequest, c: Caller = Depends(current_caller)):
    return events.change_goal(c, req)  # → GOAL_CHANGED
