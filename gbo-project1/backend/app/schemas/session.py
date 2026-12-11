from pydantic import BaseModel, ConfigDict, Field


class SessionCreate(BaseModel):
    user_id: str = Field(min_length=1)
    token: str = Field(min_length=64, max_length=64)
    csrf: str = Field(min_length=48, max_length=48)
    expires: int = Field(gt=0)


class SessionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: str
    expires: int
