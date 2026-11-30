"""Types and validators shared by several schemas."""

from typing import Annotated
from zoneinfo import ZoneInfo

from pydantic import AfterValidator

# The three built-in habits keep their fixed units. Anything else is a custom
# habit the person named themselves ("Stretch", "Practice piano"); its name is
# its key, and its unit comes with the request.
UNITS = {"walk": "minutes", "reading": "pages", "water": "glasses"}
DEFAULT_UNIT = "times"


def _habit(v: str) -> str:
    v = " ".join(v.split())  # trim and collapse inner whitespace
    if not v:
        raise ValueError("Give the habit a name")
    if len(v) > 40:
        raise ValueError("Keep the habit name under 40 characters")
    return v.lower() if v.lower() in UNITS else v  # "Walk" → the built-in "walk"


def _unit(v: str | None) -> str | None:
    if v is None:
        return None
    v = " ".join(v.split()).lower()
    if not v or len(v) > 20:
        raise ValueError("The unit should be 1–20 characters, like minutes or times")
    return v


Habit = Annotated[str, AfterValidator(_habit)]
Unit = Annotated[str | None, AfterValidator(_unit)]


def unit_for(habit: str, unit: str | None) -> str:
    """Built-in habits always use their own unit; custom ones use what was sent."""
    return UNITS.get(habit) or unit or DEFAULT_UNIT


def check_tz(tz: str) -> str:
    try:
        ZoneInfo(tz)
    except Exception as e:  # noqa: BLE001
        raise ValueError(f"Unknown time zone: {tz}") from e
    return tz
