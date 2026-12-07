"""Write-side requests, and the receipt returned once Kafka has the event."""

from datetime import date as Date
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import Habit, Unit


class ClientEvent(BaseModel):
    # Created by the phone ONCE per tap and resent unchanged on every retry,
    # so a retry after a lost reply carries the same eventId and the
    # consumers' duplicate check skips it. Missing → the API makes one.
    eventId: UUID | None = None


class CheckInRequest(ClientEvent):
    habit: Habit
    amount: int = Field(gt=0, le=1440)
    unit: Unit = None  # custom habits only (built-ins have a fixed unit)
    userId: str | None = None  # organizer only: log for a family member


class SkipRequest(ClientEvent):
    habit: Habit
    date: Date | None = None  # default: today
    reason: str | None = Field(default=None, max_length=200)
    userId: str | None = None


class UndoRequest(ClientEvent):
    """Take back today's answer for a habit: its check-ins and its rest day."""
    habit: Habit
    userId: str | None = None


class GoalRequest(ClientEvent):
    habit: Habit
    dailyTarget: int = Field(gt=0, le=1440)
    unit: Unit = None  # custom habits only, e.g. "minutes", "times"
    userId: str | None = None


class Published(BaseModel):
    eventId: str
    type: str
    partition: int
    offset: int
