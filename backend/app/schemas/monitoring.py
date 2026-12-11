
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class MonitoringCreate(BaseModel):
    branch_id: str
    equipment_id: str
    room_id: str
    period: str = Field(
        min_length=7,
        max_length=7,
        pattern=r"^\d{4}-(0[1-9]|1[0-2])$",
    )
    location: str = Field(min_length=1, max_length=1000)
    condition: Literal["good", "attention", "faulty"]
    notes: str = Field(default="", max_length=5000)


class MonitoringSubmit(BaseModel):
    equipment_id: str = Field(min_length=1, max_length=255)
    room_id: str = Field(min_length=1, max_length=255)
    period: str = Field(
        min_length=7,
        max_length=7,
        pattern=r"^\d{4}-(0[1-9]|1[0-2])$",
    )
    condition: Literal["good", "attention", "faulty"]
    location: str = Field(min_length=1, max_length=1000)
    notes: str = Field(default="", max_length=5000)


class MonitoringUpdate(BaseModel):
    room_id: str | None = None
    period: str | None = None
    location: str | None = None
    condition: Literal["good", "attention", "faulty"] | None = None
    notes: str | None = Field(default=None, max_length=5000)


class MonitoringResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    branch_id: str
    equipment_id: str
    room_id: str
    period: str
    location: str
    condition: str
    notes: str
    author_id: str | None
    author_name: str
    created_at: datetime
