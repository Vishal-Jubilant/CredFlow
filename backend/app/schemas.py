import uuid
from datetime import datetime
from pydantic import BaseModel, EmailStr, Field
from app.models import Role, IncentiveStage


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class LoginRequest(BaseModel):
    identifier: str
    password: str


class UserBase(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    emp_code: str = Field(min_length=1, max_length=40)
    email: EmailStr
    role: Role
    tint: str | None = None
    state: str = "done"
    task: str | None = None


class UserCreate(UserBase):
    password: str = Field(min_length=8)


class UserUpdate(BaseModel):
    name: str | None = None
    emp_code: str | None = None
    email: EmailStr | None = None
    role: Role | None = None
    tint: str | None = None
    state: str | None = None
    task: str | None = None
    password: str | None = Field(default=None, min_length=8)
    is_active: bool | None = None


class UserOut(UserBase):
    id: uuid.UUID
    is_active: bool
    created_at: datetime
    model_config = {"from_attributes": True}


class IncentiveCreate(BaseModel):
    client_name: str
    recipient: str
    partner: str
    incentive_type: str
    amount: float | None = None
    disbursed_date: str | None = None
    allocations: list[dict] = []
    recipient_id: uuid.UUID | None = None
    partner_id: uuid.UUID | None = None


class IncentiveUpdate(BaseModel):
    client_name: str | None = None
    recipient: str | None = None
    partner: str | None = None
    incentive_type: str | None = None
    amount: float | None = None
    disbursed_date: str | None = None
    allocations: list[dict] | None = None


class IncentiveOut(IncentiveCreate):
    id: uuid.UUID
    request_code: str | None
    state: str
    stage: IncentiveStage
    approval: dict
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}


class DecisionRequest(BaseModel):
    decision: str = Field(pattern="^(approved|declined)$")
    note: str = Field(default="", max_length=240)


class NotificationOut(BaseModel):
    id: uuid.UUID
    target_role: Role
    target_user_id: uuid.UUID | None
    incentive_id: uuid.UUID | None
    request_code: str | None
    actor: dict
    verb: str
    what: str
    tail: str
    view: str
    read_by: list
    created_at: datetime
    model_config = {"from_attributes": True}


class SettingsOut(BaseModel):
    workspace_name: str
    accent: str
    user_name: str
    verifier_dispatch_mode: str
    verifier_dispatch_day: int
    verifier_dispatch_date: str
