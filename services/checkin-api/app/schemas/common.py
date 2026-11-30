"""Types and validators shared by several schemas."""

from typing import Literal
from zoneinfo import ZoneInfo

Habit = Literal["walk", "reading", "water"]
UNITS = {"walk": "minutes", "reading": "pages", "water": "glasses"}


def check_tz(tz: str) -> str:
    try:
        ZoneInfo(tz)
    except Exception as e:  # noqa: BLE001
        raise ValueError(f"Unknown time zone: {tz}") from e
    return tz
