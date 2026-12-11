from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class AuditCreate(BaseModel):
    actor: str | None = None
    branch_id: str | None = None
    action: str = Field(min_length=1, max_length=255)
    description: str = ""


class AuditResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    actor: str | None
    branch_id: str | None
    action: str
    description: str
    created_at: datetime
