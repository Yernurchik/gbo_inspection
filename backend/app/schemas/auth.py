from pydantic import BaseModel, Field, field_validator

from app.schemas.user import UserResponse, USERNAME_PATTERN


class LoginRequest(BaseModel):
    identifier: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=128)


class SetupRequest(BaseModel):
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

    @field_validator("username", mode="before")
    @classmethod
    def normalize_username(cls, value):
        if value is None:
            return None

        if isinstance(value, str):
            value = value.strip().lower()
            return value or None

        return value


class PasswordChangeRequest(BaseModel):
    current: str = Field(min_length=1, max_length=128)
    password: str = Field(min_length=10, max_length=128)


class AuthResponse(BaseModel):
    user: UserResponse
    csrf: str


class BootstrapResponse(BaseModel):
    needsSetup: bool
    user: UserResponse | None = None
    csrf: str | None = None
