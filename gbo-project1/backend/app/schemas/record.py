import json
from datetime import datetime
from typing import Any, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
)


RecordType = Literal["equipment", "personnel", "room"]


class RecordCreate(BaseModel):
    branch_id: str = Field(min_length=1, max_length=100)
    type: RecordType
    name: str = Field(min_length=1, max_length=200)
    data: dict[str, Any] = Field(default_factory=dict)
    archived: bool = False


class RecordUpdate(BaseModel):
    branch_id: str | None = Field(default=None, min_length=1, max_length=100)
    type: RecordType | None = None
    name: str | None = Field(default=None, min_length=1, max_length=200)
    data: dict[str, Any] | None = None
    archived: bool | None = None


class RecordResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    branch_id: str
    type: RecordType
    name: str
    data: dict[str, Any]
    archived: bool
    created_at: datetime
    updated_at: datetime

    @field_validator("data", mode="before")
    @classmethod
    def parse_data(cls, value):
        if isinstance(value, str):
            try:
                value = json.loads(value)
            except json.JSONDecodeError as error:
                raise ValueError(
                    "Некорректный JSON в данных записи"
                ) from error

        if not isinstance(value, dict):
            raise ValueError(
                "Данные записи должны быть JSON-объектом"
            )

        return value
