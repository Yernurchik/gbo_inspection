from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

UserRole = Literal["admin", "member"]

USERNAME_PATTERN = r"^[a-z0-9][a-z0-9._-]{2,31}$"


class UserCreate(BaseModel):
    email: str = Field(
        min_length=5,
        max_length=254,
        pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$",
    )
    username: str | None = Field(
        default=None,
        min_length=3,
        max_length=32,
        pattern=USERNAME_PATTERN,
    )
    name: str = Field(min_length=1, max_length=160)
    password: str = Field(min_length=10, max_length=128)
    role: UserRole = "member"
    branch_id: str | None = None

    @field_validator("username", mode="before")
    @classmethod
    def normalize_username(cls, value):
        if value is None:
            return None

        if isinstance(value, str):
            value = value.strip().lower()
            return value or None

        return value


class UserUpdate(BaseModel):
    email: str | None = Field(
        default=None,
        min_length=5,
        max_length=254,
        pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$",
    )
    username: str | None = Field(
        default=None,
        min_length=3,
        max_length=32,
        pattern=USERNAME_PATTERN,
    )
    name: str | None = Field(default=None, min_length=1, max_length=160)
    password: str | None = Field(default=None, min_length=10, max_length=128)
    role: UserRole | None = None
    branch_id: str | None = None
    active: bool | None = None

    @field_validator("username", mode="before")
    @classmethod
    def normalize_username(cls, value):
        if value is None:
            return None

        if isinstance(value, str):
            value = value.strip().lower()
            return value or None

        return value


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    username: str | None
    name: str
    role: UserRole
    branch_id: str | None
    active: bool
    created_at: datetime
