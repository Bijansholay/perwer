"""Request contracts for authentication and account administration."""

from pydantic import BaseModel, ConfigDict, Field


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class EmailBody(StrictModel):
    email: str = Field(min_length=3, max_length=320)


class LoginBody(EmailBody):
    password: str = Field(min_length=1, max_length=128)


class TokenPasswordBody(StrictModel):
    token: str = Field(min_length=20, max_length=256)
    password: str = Field(min_length=1, max_length=256)


class ChangePasswordBody(StrictModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=1, max_length=256)


class RejectBody(StrictModel):
    reason: str | None = Field(default=None, max_length=500)


class CreateAdminBody(EmailBody):
    pass
