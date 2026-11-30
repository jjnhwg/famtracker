"""FastAPI app + routes. Every route lives under /api so CloudFront can send
/api/* to the ECS container and everything else to the S3 website — one
origin, first-party cookies, no CORS needed.
"""

from __future__ import annotations

import datetime as dt
import logging
import os
import secrets
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Response, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import rewards, supabase_auth
from .auth import (
    Actor,
    actor_for_token,
    clear_cookies,
    current_actor,
    current_owner,
    hash_password,
    member_link,
    new_access_token,
    optional_actor,
    set_member_cookie,
    set_owner_cookie,
    verify_password,
)
from .config import get_settings
from .database import get_db
from .models import (
    AuditLog,
    CheckIn,
    CheckInStatus,
    Family,
    FamilyMember,
    Frequency,
    Habit,
    Role,
    User,
)
from .schemas import (
    CalendarDay,
    RecentDay,
    CheckInIn,
    CheckInOut,
    CheckInPatch,
    CheckInResult,
    FamilyIn,
    FamilyOut,
    FeedItem,
    HabitIn,
    HabitOut,
    HabitPatch,
    LoginIn,
    MeOut,
    MemberAdded,
    MemberIn,
    MemberOut,
    MemberPatch,
    ProgressOut,
    SetupIn,
    SetupStatus,
    StreakOut,
    SupabaseSignInIn,
    TodayOut,
    WeekMinutes,
)

log = logging.getLogger("famtracker")
settings = get_settings()


def run_migrations() -> None:
    from alembic import command
    from alembic.config import Config

    backend_dir = Path(__file__).resolve().parent.parent
    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    command.upgrade(cfg, "head")


@asynccontextmanager
async def lifespan(_: FastAPI):
    if os.getenv("RUN_MIGRATIONS", "true").lower() in {"1", "true", "yes"}:
        run_migrations()
    yield


app = FastAPI(title="Family Habit Tracker", lifespan=lifespan)
if settings.cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

api = APIRouter(prefix="/api")


# --------------------------------------------------------------- health ----


@app.get("/", include_in_schema=False)
@app.get("/health", include_in_schema=False)
def root_health() -> dict:
    return {"status": "ok"}


@api.get("/health")
def health(db: Session = Depends(get_db)) -> dict:
    db.execute(text("SELECT 1"))
    return {"status": "ok"}


# -------------------------------------------------------------- helpers ----


def _audit(db: Session, actor: Actor, family_id: int, action: str, **details) -> None:
    db.add(AuditLog(family_id=family_id, actor_id=actor.user.id, action=action, details=details))


def _require_family(actor: Actor, family_id: int) -> None:
    if actor.family_id != family_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Family not found")


def _get_habit(db: Session, actor: Actor, habit_id: int) -> Habit:
    habit = db.get(Habit, habit_id)
    if not habit or habit.family_id != actor.family_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Habit not found")
    return habit


def _entries(db: Session, habit: Habit) -> dict[dt.date, CheckIn]:
    rows = db.scalars(select(CheckIn).where(CheckIn.habit_id == habit.id)).all()
    return {c.date: c for c in rows}


def _me(actor: Actor) -> MeOut:
    return MeOut(
        kind=actor.role.value,
        user_id=actor.user.id,
        name=actor.user.name,
        family_id=actor.family_id,
        member_token=actor.user.access_token if not actor.is_owner else None,
    )


def _clock(habit: Habit, now_utc: dt.datetime | None = None) -> tuple[dt.date, bool]:
    """(today, grace_open) in the assigned member's time zone."""
    now_local = rewards.local_now(habit.assigned_user.timezone, now_utc)
    return now_local.date(), rewards.grace_is_open(now_local, habit.grace_hours)


def habit_out(db: Session, habit: Habit, now_utc: dt.datetime | None = None) -> HabitOut:
    checkins = _entries(db, habit)
    statuses = {d: c.status.value for d, c in checkins.items()}
    today, grace_open = _clock(habit, now_utc)
    streaks = rewards.compute_streaks(
        statuses,
        frequency=habit.frequency.value,
        start_date=habit.start_date,
        today=today,
        grace_open=grace_open,
        times_per_week=habit.times_per_week,
    )
    yesterday = today - dt.timedelta(days=1)
    today_ci = checkins.get(today)
    week_done = week_required = None
    if habit.frequency == Frequency.weekly:
        wp = rewards.week_progress(statuses, habit.start_date, rewards.week_start(today), habit.times_per_week or 1)
        week_done, week_required = wp.done, wp.required
    recent = [
        RecentDay(
            date=d,
            status=rewards.day_status(
                d, statuses, frequency=habit.frequency.value, start_date=habit.start_date,
                today=today, grace_open=grace_open,
            ),
        )
        for d in (today - dt.timedelta(days=i) for i in range(6, -1, -1))
    ]
    return HabitOut(
        id=habit.id,
        family_id=habit.family_id,
        title=habit.title,
        assigned_user_id=habit.assigned_user_id,
        assigned_name=habit.assigned_user.name,
        timezone=habit.assigned_user.timezone,
        frequency=habit.frequency,
        times_per_week=habit.times_per_week,
        target_minutes=habit.target_minutes,
        start_date=habit.start_date,
        grace_hours=habit.grace_hours,
        active=habit.active,
        streak=StreakOut(current=streaks.current, best=streaks.best, unit=streaks.unit),
        today=TodayOut(
            date=today,
            status=rewards.day_status(
                today, statuses, frequency=habit.frequency.value, start_date=habit.start_date, today=today
            ),
            minutes=today_ci.minutes if today_ci else None,
            checkin_id=today_ci.id if today_ci else None,
            created_by=today_ci.created_by if today_ci else None,
            can_log_yesterday=(
                habit.active and grace_open and yesterday >= habit.start_date and yesterday not in checkins
            ),
            week_done=week_done,
            week_required=week_required,
        ),
        recent=recent,
    )


def _member_out(user: User, role: Role, include_link: bool) -> MemberOut:
    return MemberOut(
        id=user.id,
        name=user.name,
        role=role,
        timezone=user.timezone,
        phone=user.phone if include_link else None,
        link=member_link(user.access_token) if include_link and user.access_token else None,
    )


def _feed(db: Session, family_id: int, limit: int = 30) -> list[FeedItem]:
    rows = db.execute(
        select(CheckIn, Habit, User)
        .join(Habit, CheckIn.habit_id == Habit.id)
        .join(User, Habit.assigned_user_id == User.id)
        .where(Habit.family_id == family_id, CheckIn.status != CheckInStatus.missed)
        .order_by(CheckIn.updated_at.desc())
        .limit(limit)
    ).all()
    items = []
    for ci, habit, user in rows:
        if ci.status == CheckInStatus.done:
            txt = f"{user.name} did “{habit.title}”"
            if ci.minutes:
                txt += f" · {ci.minutes} min"
            txt += " 🎉"
        else:
            txt = f"{user.name} — “{habit.title}” excused"
        items.append(
            FeedItem(
                checkin_id=ci.id,
                habit_id=habit.id,
                habit_title=habit.title,
                user_name=user.name,
                date=ci.date,
                status=ci.status,
                minutes=ci.minutes,
                note=ci.note,
                text=txt,
                created_at=ci.updated_at,
            )
        )
    return items


def family_out(db: Session, actor: Actor) -> FamilyOut:
    family = db.get(Family, actor.family_id)
    if not family:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Family not found")
    members = [_member_out(m.user, m.role, include_link=actor.is_owner) for m in family.members]
    members.sort(key=lambda m: (m.role != Role.owner, m.name.lower()))
    habits = [h for h in family.habits if h.active or actor.is_owner]
    habits.sort(key=lambda h: (not h.active, h.assigned_user_id != actor.user.id, h.id))
    return FamilyOut(
        id=family.id,
        name=family.name,
        you=_me(actor),
        members=members,
        habits=[habit_out(db, h) for h in habits],
        feed=_feed(db, family.id),
    )


def _checkin_out(ci: CheckIn) -> CheckInOut:
    return CheckInOut(
        id=ci.id,
        habit_id=ci.habit_id,
        date=ci.date,
        status=ci.status,
        minutes=ci.minutes,
        note=ci.note,
        created_by=ci.created_by,
        created_at=ci.created_at,
    )


def _celebration(h: HabitOut, logged_date: dt.date, status_: CheckInStatus) -> str:
    if status_ == CheckInStatus.excused:
        return "Marked as excused"
    if status_ == CheckInStatus.missed:
        return "Marked as missed"
    if logged_date < h.today.date:
        return "Got it — yesterday counts ✅"
    if h.frequency == Frequency.weekly:
        return f"Nice! 🎉 {h.today.week_done} of {h.today.week_required} this week"
    if h.streak.current >= 2:
        return f"Nice! 🎉 Day {h.streak.current} in a row"
    return "Nice! 🎉 You did it today"


# ---------------------------------------------------------------- auth ----


def _owner_exists(db: Session) -> bool:
    return db.scalars(select(User.id).where(User.email.is_not(None)).limit(1)).first() is not None


@api.get("/auth/setup-status", response_model=SetupStatus)
def setup_status(db: Session = Depends(get_db)):
    return SetupStatus(needs_setup=not _owner_exists(db), setup_token_required=bool(settings.setup_token))


@api.post("/auth/owner/setup", response_model=MeOut)
def owner_setup(body: SetupIn, response: Response, db: Session = Depends(get_db)):
    """First run only: create the owner account and their family."""
    if _owner_exists(db):
        raise HTTPException(status.HTTP_409_CONFLICT, "This site is already set up. Sign in instead.")
    if settings.setup_token and not secrets.compare_digest(body.setup_token or "", settings.setup_token):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Wrong setup code")
    owner = User(
        name=body.name.strip(),
        email=body.email,
        password_hash=hash_password(body.password),
        timezone=body.timezone,
    )
    db.add(owner)
    db.flush()
    family = Family(name=body.family_name.strip(), invite_code=secrets.token_urlsafe(8), owner_id=owner.id)
    db.add(family)
    db.flush()
    db.add(FamilyMember(family_id=family.id, user_id=owner.id, role=Role.owner))
    db.commit()
    set_owner_cookie(response, owner)
    return MeOut(kind="owner", user_id=owner.id, name=owner.name, family_id=family.id)


@api.post("/auth/owner/login", response_model=MeOut)
def owner_login(body: LoginIn, response: Response, db: Session = Depends(get_db)):
    user = db.scalars(select(User).where(User.email == body.email.strip().lower())).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong email or password")
    set_owner_cookie(response, user)
    m = db.scalars(select(FamilyMember).where(FamilyMember.user_id == user.id)).first()
    return MeOut(kind="owner", user_id=user.id, name=user.name, family_id=m.family_id if m else None)


# Organizer sign-in: Supabase Auth sends the email and confirms the address;
# we trade its access token for our own session. Anyone can start a group, so
# a new email creates the account and "Name your group" comes next.


@api.post("/auth/supabase", response_model=MeOut)
def supabase_sign_in(body: SupabaseSignInIn, response: Response, db: Session = Depends(get_db)):
    if not supabase_auth.configured():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Sign-in isn't set up on this server yet.")
    try:
        who = supabase_auth.user_for_token(body.access_token)
    except Exception:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Couldn't reach the sign-in service. Please try again.")
    if not who:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "This sign-in link has expired. Ask for a new one.")
    user = db.scalars(select(User).where(User.email == who.email)).first()
    if not user:
        user = User(name="", email=who.email, timezone=body.timezone)
        db.add(user)
        db.flush()
    m = db.scalars(select(FamilyMember).where(FamilyMember.user_id == user.id)).first()
    db.commit()
    set_owner_cookie(response, user)
    return MeOut(kind="owner", user_id=user.id, name=user.name, family_id=m.family_id if m else None)


@api.post("/auth/logout")
def logout(response: Response) -> dict:
    clear_cookies(response)
    return {"ok": True}


@api.get("/me", response_model=MeOut | None)
def me(actor: Actor | None = Depends(optional_actor)):
    return _me(actor) if actor else None


@api.get("/m/{access_token}", response_model=FamilyOut)
def open_private_link(access_token: str, response: Response, db: Session = Depends(get_db)):
    """Member opens their private link → cookie is set, home data returned."""
    actor = actor_for_token(db, access_token)
    if not actor:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND,
            "This link doesn't work anymore. Ask your family organizer to send you a new one.",
        )
    set_member_cookie(response, access_token)
    return family_out(db, actor)


# ------------------------------------------------------------- families ----


@api.post("/families", response_model=FamilyOut)
def create_family(body: FamilyIn, actor: Actor = Depends(current_owner), db: Session = Depends(get_db)):
    if actor.family_id is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "You already have a family (one per owner for now)")
    if body.your_name:
        actor.user.name = body.your_name.strip()
    if body.timezone:
        actor.user.timezone = body.timezone
    if not actor.user.name:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Tell us what people should call you")
    family = Family(name=body.name.strip(), invite_code=secrets.token_urlsafe(8), owner_id=actor.user.id)
    db.add(family)
    db.flush()
    db.add(FamilyMember(family_id=family.id, user_id=actor.user.id, role=Role.owner))
    db.commit()
    actor.family_id = family.id
    return family_out(db, actor)


@api.get("/families/{family_id}", response_model=FamilyOut)
def get_family(family_id: int, actor: Actor = Depends(current_actor), db: Session = Depends(get_db)):
    _require_family(actor, family_id)
    return family_out(db, actor)


@api.post("/families/{family_id}/members", response_model=MemberAdded)
def add_member(
    family_id: int, body: MemberIn, actor: Actor = Depends(current_owner), db: Session = Depends(get_db)
):
    _require_family(actor, family_id)
    user = User(
        name=body.name.strip(),
        timezone=body.timezone or actor.user.timezone,
        phone=body.phone or None,
        access_token=new_access_token(),
    )
    db.add(user)
    db.flush()
    role = Role(body.role)
    db.add(FamilyMember(family_id=family_id, user_id=user.id, role=role))
    _audit(db, actor, family_id, "member.add", user_id=user.id, name=user.name, role=role.value)
    db.commit()
    return MemberAdded(member=_member_out(user, role, include_link=True), link=member_link(user.access_token))


def _get_member(db: Session, actor: Actor, member_id: int) -> tuple[User, FamilyMember]:
    m = db.get(FamilyMember, (actor.family_id, member_id))
    if not m:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Member not found")
    return m.user, m


@api.patch("/members/{member_id}", response_model=MemberOut)
def update_member(
    member_id: int, body: MemberPatch, actor: Actor = Depends(current_owner), db: Session = Depends(get_db)
):
    user, m = _get_member(db, actor, member_id)
    changes = body.model_dump(exclude_unset=True)
    for k, v in changes.items():
        setattr(user, k, v.strip() if isinstance(v, str) else v)
    _audit(db, actor, actor.family_id, "member.update", user_id=user.id, changes=changes)
    db.commit()
    return _member_out(user, m.role, include_link=True)


@api.post("/members/{member_id}/reset-link", response_model=MemberAdded)
def reset_link(member_id: int, actor: Actor = Depends(current_owner), db: Session = Depends(get_db)):
    user, m = _get_member(db, actor, member_id)
    if m.role == Role.owner:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "The owner signs in with a password, not a link")
    user.access_token = new_access_token()  # old link stops working immediately
    _audit(db, actor, actor.family_id, "member.reset_link", user_id=user.id)
    db.commit()
    return MemberAdded(member=_member_out(user, m.role, include_link=True), link=member_link(user.access_token))


# --------------------------------------------------------------- habits ----


@api.post("/families/{family_id}/habits", response_model=HabitOut)
def create_habit(
    family_id: int, body: HabitIn, actor: Actor = Depends(current_owner), db: Session = Depends(get_db)
):
    _require_family(actor, family_id)
    m = db.get(FamilyMember, (family_id, body.assigned_user_id))
    if not m:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That person isn't in this family")
    if m.role == Role.viewer:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Viewers can't be assigned habits")
    start = body.start_date or rewards.local_now(m.user.timezone).date()
    habit = Habit(
        family_id=family_id,
        assigned_user_id=m.user_id,
        title=body.title.strip(),
        frequency=body.frequency,
        times_per_week=body.times_per_week,
        target_minutes=body.target_minutes,
        start_date=start,
        grace_hours=body.grace_hours,
        active=True,
    )
    db.add(habit)
    db.flush()
    _audit(db, actor, family_id, "habit.create", habit_id=habit.id, title=habit.title)
    db.commit()
    db.refresh(habit)
    return habit_out(db, habit)


@api.get("/habits/{habit_id}", response_model=HabitOut)
def get_habit(habit_id: int, actor: Actor = Depends(current_actor), db: Session = Depends(get_db)):
    return habit_out(db, _get_habit(db, actor, habit_id))


@api.patch("/habits/{habit_id}", response_model=HabitOut)
def update_habit(
    habit_id: int, body: HabitPatch, actor: Actor = Depends(current_owner), db: Session = Depends(get_db)
):
    habit = _get_habit(db, actor, habit_id)
    changes = body.model_dump(exclude_unset=True)
    for k, v in changes.items():
        setattr(habit, k, v.strip() if isinstance(v, str) else v)
    _audit(db, actor, habit.family_id, "habit.update", habit_id=habit.id, changes=changes)
    db.commit()
    return habit_out(db, habit)


# ------------------------------------------------------------- checkins ----


@api.post("/habits/{habit_id}/checkins", response_model=CheckInResult)
def check_in(
    habit_id: int, body: CheckInIn, actor: Actor = Depends(current_actor), db: Session = Depends(get_db)
):
    habit = _get_habit(db, actor, habit_id)
    today, grace_open = _clock(habit)
    day = body.date or today

    if actor.is_owner:
        if day > today:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Can't check in for a future day")
    else:
        if actor.role == Role.viewer or habit.assigned_user_id != actor.user.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "This isn't your habit to check in")
        if not habit.active:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "This habit is paused")
        if body.status != CheckInStatus.done:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the organizer can excuse a day")
        allowed = {today} | ({today - dt.timedelta(days=1)} if grace_open else set())
        if day not in allowed:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "You can only check in for today")
    if day < habit.start_date:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That's before this habit started")

    # Double check-in on the same day → update, never double-count.
    ci = db.scalars(select(CheckIn).where(CheckIn.habit_id == habit.id, CheckIn.date == day)).first()
    if ci is None:
        ci = CheckIn(habit_id=habit.id, date=day, status=body.status, created_by=actor.user.id)
        db.add(ci)
    ci.status = body.status
    if body.minutes is not None:
        ci.minutes = body.minutes
    if body.note is not None:
        ci.note = body.note.strip() or None

    if actor.is_owner and habit.assigned_user_id != actor.user.id:
        _audit(
            db, actor, habit.family_id, "checkin.set", habit_id=habit.id, date=day.isoformat(),
            status=body.status.value, minutes=body.minutes,
        )
    try:
        db.commit()
    except IntegrityError:  # two taps raced; the other one won — update it
        db.rollback()
        ci = db.scalars(select(CheckIn).where(CheckIn.habit_id == habit.id, CheckIn.date == day)).one()
        ci.status = body.status
        if body.minutes is not None:
            ci.minutes = body.minutes
        db.commit()

    h = habit_out(db, habit)
    return CheckInResult(checkin=_checkin_out(ci), habit=h, message=_celebration(h, day, ci.status))


def _get_checkin(db: Session, actor: Actor, checkin_id: int) -> CheckIn:
    ci = db.get(CheckIn, checkin_id)
    if not ci or ci.habit.family_id != actor.family_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Check-in not found")
    return ci


@api.patch("/checkins/{checkin_id}", response_model=CheckInOut)
def edit_checkin(
    checkin_id: int, body: CheckInPatch, actor: Actor = Depends(current_owner), db: Session = Depends(get_db)
):
    ci = _get_checkin(db, actor, checkin_id)
    changes = body.model_dump(exclude_unset=True)
    before = {k: getattr(ci, k) for k in changes}
    for k, v in changes.items():
        setattr(ci, k, v)
    _audit(
        db, actor, ci.habit.family_id, "checkin.edit", checkin_id=ci.id, date=ci.date.isoformat(),
        before={k: (v.value if hasattr(v, "value") else v) for k, v in before.items()},
        after={k: (v.value if hasattr(v, "value") else v) for k, v in changes.items()},
    )
    db.commit()
    return _checkin_out(ci)


@api.delete("/checkins/{checkin_id}")
def delete_checkin(checkin_id: int, actor: Actor = Depends(current_actor), db: Session = Depends(get_db)) -> dict:
    """Undo: clears the day back to 'no check-in'.

    The owner can undo anything. A member can undo their own "I did it" for
    today (or yesterday during the grace window) — e.g. after an accidental tap.
    """
    ci = _get_checkin(db, actor, checkin_id)
    if actor.is_owner:
        _audit(
            db, actor, ci.habit.family_id, "checkin.delete", checkin_id=ci.id, habit_id=ci.habit_id,
            date=ci.date.isoformat(), status=ci.status.value,
        )
    else:
        today, grace_open = _clock(ci.habit)
        allowed = {today} | ({today - dt.timedelta(days=1)} if grace_open else set())
        if (
            ci.habit.assigned_user_id != actor.user.id
            or ci.created_by != actor.user.id
            or ci.status != CheckInStatus.done
            or ci.date not in allowed
        ):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Ask your family organizer to change this day")
    db.delete(ci)
    db.commit()
    return {"ok": True}


# ------------------------------------------------------------- progress ----


@api.get("/habits/{habit_id}/progress", response_model=ProgressOut)
def progress(
    habit_id: int,
    month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    actor: Actor = Depends(current_actor),
    db: Session = Depends(get_db),
):
    habit = _get_habit(db, actor, habit_id)
    today, grace_open = _clock(habit)
    year, mon = (int(month[:4]), int(month[5:])) if month else (today.year, today.month)
    if not 1 <= mon <= 12:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Bad month")
    checkins = _entries(db, habit)
    statuses = {d: c.status.value for d, c in checkins.items()}
    days = []
    for d in rewards.month_days(year, mon):
        ci = checkins.get(d)
        days.append(
            CalendarDay(
                date=d,
                status=rewards.day_status(
                    d, statuses, frequency=habit.frequency.value, start_date=habit.start_date,
                    today=today, grace_open=grace_open,
                ),
                minutes=ci.minutes if ci else None,
                checkin_id=ci.id if ci else None,
            )
        )
    minutes_by_day = {
        d: (c.minutes or 0) for d, c in checkins.items() if c.status == CheckInStatus.done
    }
    return ProgressOut(
        habit=habit_out(db, habit),
        month=f"{year:04d}-{mon:02d}",
        days=days,
        weekly_minutes=[WeekMinutes(week_start=w, minutes=m) for w, m in rewards.weekly_minutes(minutes_by_day, today)],
        done_this_month=sum(1 for d in days if d.status == rewards.DONE),
    )


app.include_router(api)
