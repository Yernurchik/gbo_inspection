from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class FileCreate(BaseModel):
    branch_id: str
    owner_type: str = Field(min_length=1, max_length=100)
    owner_id: str
    name: str = Field(min_length=1, max_length=255)
    category: str = Field(min_length=1, max_length=100)
    expires: str = ""
    mime: str = Field(min_length=1, max_length=255)
    size: int = Field(ge=0)
    storage_name: str = Field(min_length=1, max_length=255)


class FileUpdate(BaseModel):
    branch_id: str | None = None
    owner_type: str | None = None
    owner_id: str | None = None
    name: str | None = Field(default=None, min_length=1, max_length=255)
    category: str | None = Field(default=None, min_length=1, max_length=100)
    expires: str | None = None


class FileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    branch_id: str
    owner_type: str
    owner_id: str
    name: str
    category: str
    expires: str
    mime: str
    size: int
    storage_name: str
    created_at: datetime
