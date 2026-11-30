from __future__ import annotations

import datetime as dt
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, Field, field_validator, model_validator

from .models import CheckInStatus, Frequency, Role


def _check_tz(v: str) -> str:
    try:
        ZoneInfo(v)
    except Exception as e:  # noqa: BLE001
        raise ValueError(f"Unknown time zone: {v}") from e
    return v


# ---------------------------------------------------------------- auth ----


class SetupIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=200)
    family_name: str = Field(min_length=1, max_length=80)
    timezone: str = "America/Los_Angeles"
    setup_token: str | None = None

    _tz = field_validator("timezone")(_check_tz)

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v:
            raise ValueError("Enter a valid email")
        return v


class SupabaseSignInIn(BaseModel):
    access_token: str = Field(min_length=20, max_length=8192)
    timezone: str = "America/Los_Angeles"  # used only when this creates the account

    _tz = field_validator("timezone")(_check_tz)


class LoginIn(BaseModel):
    email: str
    password: str


class SetupStatus(BaseModel):
    needs_setup: bool
    setup_token_required: bool


class MeOut(BaseModel):
    kind: Literal["owner", "member", "viewer"]
    user_id: int
    name: str
    family_id: int | None
    member_token: str | None = None  # so "/" can forward a member to their link


# ------------------------------------------------------------- families ----


class FamilyIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    your_name: str | None = Field(default=None, min_length=1, max_length=80)  # what members will call you
    timezone: str | None = None

    @field_validator("timezone")
    @classmethod
    def _tz(cls, v: str | None) -> str | None:
        return None if v is None else _check_tz(v)


class MemberIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    role: Literal["member", "viewer"] = "member"
    timezone: str | None = None  # defaults to the owner's
    phone: str | None = Field(default=None, max_length=32)

    @field_validator("timezone")
    @classmethod
    def _tz(cls, v: str | None) -> str | None:
        return _check_tz(v) if v else v


class MemberPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    timezone: str | None = None
    phone: str | None = Field(default=None, max_length=32)

    @field_validator("timezone")
    @classmethod
    def _tz(cls, v: str | None) -> str | None:
        return _check_tz(v) if v else v


class MemberOut(BaseModel):
    id: int
    name: str
    role: Role
    timezone: str
    phone: str | None = None
    link: str | None = None  # owner only


class StreakOut(BaseModel):
    current: int
    best: int
    unit: Literal["days", "weeks"]


class TodayOut(BaseModel):
    date: dt.date
    status: str  # done | excused | missed | pending | before_start
    minutes: int | None = None
    checkin_id: int | None = None
    created_by: int | None = None  # who logged today (members can only undo their own)
    can_log_yesterday: bool  # grace window open and yesterday not logged
    week_done: int | None = None  # weekly habits
    week_required: int | None = None


class HabitIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    assigned_user_id: int
    frequency: Frequency = Frequency.daily
    times_per_week: int | None = Field(default=None, ge=1, le=7)
    target_minutes: int | None = Field(default=None, ge=1, le=1440)
    start_date: dt.date | None = None  # defaults to today in the member's tz
    grace_hours: int = Field(default=0, ge=0, le=12)

    @model_validator(mode="after")
    def _weekly(self) -> HabitIn:
        if self.frequency == Frequency.weekly and not self.times_per_week:
            raise ValueError("Weekly habits need times_per_week")
        if self.frequency == Frequency.daily:
            self.times_per_week = None
        return self


class HabitPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    target_minutes: int | None = Field(default=None, ge=1, le=1440)
    grace_hours: int | None = Field(default=None, ge=0, le=12)
    active: bool | None = None


class HabitOut(BaseModel):
    id: int
    family_id: int
    title: str
    assigned_user_id: int
    assigned_name: str
    timezone: str
    frequency: Frequency
    times_per_week: int | None
    target_minutes: int | None
    start_date: dt.date
    grace_hours: int
    active: bool
    streak: StreakOut
    today: TodayOut
    recent: list[RecentDay]  # the last 7 days, oldest first, ending today


class RecentDay(BaseModel):
    date: dt.date
    status: str  # same values as CalendarDay.status


class FeedItem(BaseModel):
    checkin_id: int
    habit_id: int
    habit_title: str
    user_name: str
    date: dt.date
    status: CheckInStatus
    minutes: int | None
    note: str | None
    text: str
    created_at: dt.datetime


class FamilyOut(BaseModel):
    id: int
    name: str
    you: MeOut
    members: list[MemberOut]
    habits: list[HabitOut]
    feed: list[FeedItem]


class MemberAdded(BaseModel):
    member: MemberOut
    link: str


# ------------------------------------------------------------- checkins ----


class CheckInIn(BaseModel):
    date: dt.date | None = None  # default: today in the member's tz
    status: CheckInStatus = CheckInStatus.done
    minutes: int | None = Field(default=None, ge=0, le=1440)
    note: str | None = Field(default=None, max_length=500)


class CheckInPatch(BaseModel):
    status: CheckInStatus | None = None
    minutes: int | None = Field(default=None, ge=0, le=1440)
    note: str | None = Field(default=None, max_length=500)


class CheckInOut(BaseModel):
    id: int
    habit_id: int
    date: dt.date
    status: CheckInStatus
    minutes: int | None
    note: str | None
    created_by: int
    created_at: dt.datetime


class CheckInResult(BaseModel):
    checkin: CheckInOut
    habit: HabitOut
    message: str  # e.g. "Nice! 🎉 Day 6 in a row"


# ------------------------------------------------------------- progress ----


class CalendarDay(BaseModel):
    date: dt.date
    status: str
    minutes: int | None = None
    checkin_id: int | None = None


class WeekMinutes(BaseModel):
    week_start: dt.date
    minutes: int


class ProgressOut(BaseModel):
    habit: HabitOut
    month: str  # YYYY-MM
    days: list[CalendarDay]
    weekly_minutes: list[WeekMinutes]
    done_this_month: int

