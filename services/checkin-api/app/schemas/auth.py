from pydantic import BaseModel, Field, field_validator

from app.core.config import DEFAULT_TZ
from app.schemas.common import check_tz


class SignupRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=200)
    familyName: str = Field(min_length=1, max_length=80)
    timezone: str = DEFAULT_TZ

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v or "." not in v.split("@")[-1]:
            raise ValueError("Enter a valid email")
        return v

    _tz = field_validator("timezone")(check_tz)


class LoginRequest(BaseModel):
    email: str
    password: str
