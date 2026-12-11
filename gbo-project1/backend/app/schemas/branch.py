
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


BranchStatus = Literal["pending", "active", "rejected"]


class BranchCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    city: str = Field(min_length=1, max_length=255)
    address: str = Field(min_length=1, max_length=500)
    manager: str = Field(default="", max_length=255)
    phone: str = Field(default="", max_length=50)
    status: BranchStatus = "pending"


class BranchUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    city: str | None = Field(default=None, min_length=1, max_length=255)
    address: str | None = Field(default=None, min_length=1, max_length=500)
    manager: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=50)
    status: BranchStatus | None = None


class BranchResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    city: str
    address: str
    manager: str
    phone: str
    status: BranchStatus
    created_at: datetime
