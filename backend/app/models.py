"""SQLAlchemy models — Phase 1 (no money yet).

Reward tables (RewardRule, StreakBonus, Period) arrive in Phase 2 with their
own Alembic migration.
"""

from __future__ import annotations

import datetime as dt
import enum

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def utcnow() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


class Role(str, enum.Enum):
    owner = "owner"
    member = "member"
    viewer = "viewer"


class Frequency(str, enum.Enum):
    daily = "daily"
    weekly = "weekly"  # X times per week


class CheckInStatus(str, enum.Enum):
    done = "done"
    missed = "missed"  # only ever stored explicitly by the owner / period lock
    excused = "excused"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    timezone: Mapped[str] = mapped_column(String(64), default="America/Los_Angeles")
    # Members/viewers: the private link token. Resettable. Null for the owner.
    access_token: Mapped[str | None] = mapped_column(String(64), unique=True, index=True, nullable=True)
    # Owner only.
    email: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    memberships: Mapped[list[FamilyMember]] = relationship(back_populates="user")


class Family(Base):
    __tablename__ = "families"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    invite_code: Mapped[str] = mapped_column(String(32), unique=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    members: Mapped[list[FamilyMember]] = relationship(back_populates="family", cascade="all, delete-orphan")
    habits: Mapped[list[Habit]] = relationship(back_populates="family", cascade="all, delete-orphan")


class FamilyMember(Base):
    __tablename__ = "family_members"

    family_id: Mapped[int] = mapped_column(ForeignKey("families.id"), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    role: Mapped[Role] = mapped_column(Enum(Role, native_enum=False, length=16))

    family: Mapped[Family] = relationship(back_populates="members")
    user: Mapped[User] = relationship(back_populates="memberships")


class Habit(Base):
    __tablename__ = "habits"

    id: Mapped[int] = mapped_column(primary_key=True)
    family_id: Mapped[int] = mapped_column(ForeignKey("families.id"), index=True)
    assigned_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    frequency: Mapped[Frequency] = mapped_column(Enum(Frequency, native_enum=False, length=16))
    times_per_week: Mapped[int | None] = mapped_column(Integer, nullable=True)  # weekly only
    target_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    start_date: Mapped[dt.date] = mapped_column(Date)
    # Late check-ins for yesterday are allowed until this many hours past midnight.
    grace_hours: Mapped[int] = mapped_column(Integer, default=0)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    accepted_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)  # Phase 2
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    family: Mapped[Family] = relationship(back_populates="habits")
    assigned_user: Mapped[User] = relationship()
    checkins: Mapped[list[CheckIn]] = relationship(back_populates="habit", cascade="all, delete-orphan")


class CheckIn(Base):
    __tablename__ = "checkins"
    # One row per habit per day: a second tap updates, never double-counts.
    __table_args__ = (UniqueConstraint("habit_id", "date", name="uq_checkin_habit_date"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    habit_id: Mapped[int] = mapped_column(ForeignKey("habits.id"), index=True)
    date: Mapped[dt.date] = mapped_column(Date)
    status: Mapped[CheckInStatus] = mapped_column(Enum(CheckInStatus, native_enum=False, length=16))
    minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    photo_url: Mapped[str | None] = mapped_column(String(500), nullable=True)  # Phase 3
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    habit: Mapped[Habit] = relationship(back_populates="checkins")
    creator: Mapped[User] = relationship()


class AuditLog(Base):
    """Owner edits are logged (who changed what) so things stay fair."""

    __tablename__ = "audit_log"

    id: Mapped[int] = mapped_column(primary_key=True)
    family_id: Mapped[int] = mapped_column(ForeignKey("families.id"), index=True)
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    action: Mapped[str] = mapped_column(String(64))
    details: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

