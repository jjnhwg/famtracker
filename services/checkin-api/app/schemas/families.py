from pydantic import BaseModel, Field, field_validator

from app.schemas.common import check_tz


class AddMemberRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    timezone: str | None = None  # defaults to the organizer's

    @field_validator("timezone")
    @classmethod
    def _tz(cls, v: str | None) -> str | None:
        return check_tz(v) if v else v
