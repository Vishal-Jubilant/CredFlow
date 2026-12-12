import math
import uuid
from datetime import datetime
from pydantic import BaseModel, EmailStr, Field, field_validator
from app.models import Role, IncentiveStage


def _clean_required_text(value: str, label: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{label} cannot be empty or blank whitespace")
    return cleaned


def _check_non_negative_finite(
    value: float | None,
    label: str,
    max_val: float | None = None,
) -> float | None:
    if value is None:
        return None
    if not math.isfinite(value) or value < 0:
        raise ValueError(f"{label} must be a finite non-negative number")
    if max_val is not None and value > max_val:
        raise ValueError(f"{label} must be less than or equal to {max_val}")
    return value


def _check_password_non_blank(value: str | None) -> str | None:
    if value is None:
        return None
    if not value.strip():
        raise ValueError("Password cannot be blank whitespace")
    return value


def _validate_allocations_list(allocations: list[dict] | None) -> list[dict] | None:
    if allocations is None:
        return None
    for idx, entry in enumerate(allocations):
        if not isinstance(entry, dict):
            raise ValueError(f"Allocation #{idx + 1} must be an object")
        for num_field in ("principal", "dailyInterest", "noOfDays"):
            raw = entry.get(num_field)
            if raw is None or raw == "":
                continue
            try:
                val = float(raw)
            except (TypeError, ValueError) as exc:
                raise ValueError(f"Allocation #{idx + 1} {num_field} must be numeric") from exc
            if not math.isfinite(val) or val < 0:
                raise ValueError(f"Allocation #{idx + 1} {num_field} cannot be negative")
    return allocations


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

    @field_validator("name", "emp_code")
    @classmethod
    def _validate_non_blank_identity(cls, value: str, info) -> str:
        return _clean_required_text(value, info.field_name)


class UserCreate(UserBase):
    password: str = Field(min_length=8)

    @field_validator("password")
    @classmethod
    def _validate_password_not_blank(cls, value: str) -> str:
        return _check_password_non_blank(value) or value


class UserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    emp_code: str | None = Field(default=None, min_length=1, max_length=40)
    email: EmailStr | None = None
    role: Role | None = None
    tint: str | None = None
    state: str | None = None
    task: str | None = None
    password: str | None = Field(default=None, min_length=8)
    is_active: bool | None = None

    @field_validator("name", "emp_code")
    @classmethod
    def _validate_optional_identity(cls, value: str | None, info) -> str | None:
        return None if value is None else _clean_required_text(value, info.field_name)

    @field_validator("password")
    @classmethod
    def _validate_optional_password(cls, value: str | None) -> str | None:
        return _check_password_non_blank(value)


class UserOut(UserBase):
    id: uuid.UUID
    is_active: bool
    created_at: datetime
    model_config = {"from_attributes": True}


class IncentiveCreate(BaseModel):
    client_name: str = Field(min_length=1, max_length=255)
    recipient: str = Field(min_length=1, max_length=255)
    partner: str = Field(min_length=1, max_length=255)
    incentive_type: str = Field(min_length=1, max_length=80)
    amount: float | None = None
    disbursed_date: str | None = None
    allocations: list[dict] = []
    recipient_id: uuid.UUID | None = None
    partner_id: uuid.UUID | None = None
    reward_amount: float | None = None
    rate_pct: float | None = None
    daily_int_month: str | None = None
    tint: str | None = None

    @field_validator("client_name", "recipient", "partner", "incentive_type")
    @classmethod
    def _validate_required_strings(cls, value: str, info) -> str:
        return _clean_required_text(value, info.field_name)

    @field_validator("amount", "reward_amount")
    @classmethod
    def _validate_amounts(cls, value: float | None, info) -> float | None:
        return _check_non_negative_finite(value, info.field_name)

    @field_validator("rate_pct")
    @classmethod
    def _validate_rate(cls, value: float | None) -> float | None:
        return _check_non_negative_finite(value, "rate_pct", max_val=100.0)

    @field_validator("allocations")
    @classmethod
    def _validate_allocs(cls, value: list[dict]) -> list[dict]:
        return _validate_allocations_list(value) or []


class IncentiveUpdate(BaseModel):
    client_name: str | None = Field(default=None, min_length=1, max_length=255)
    recipient: str | None = Field(default=None, min_length=1, max_length=255)
    partner: str | None = Field(default=None, min_length=1, max_length=255)
    incentive_type: str | None = Field(default=None, min_length=1, max_length=80)
    amount: float | None = None
    disbursed_date: str | None = None
    allocations: list[dict] | None = None
    recipient_id: uuid.UUID | None = None
    partner_id: uuid.UUID | None = None
    reward_amount: float | None = None
    rate_pct: float | None = None
    daily_int_month: str | None = None
    tint: str | None = None

    @field_validator("client_name", "recipient", "partner", "incentive_type")
    @classmethod
    def _validate_optional_strings(cls, value: str | None, info) -> str | None:
        return None if value is None else _clean_required_text(value, info.field_name)

    @field_validator("amount", "reward_amount")
    @classmethod
    def _validate_optional_amounts(cls, value: float | None, info) -> float | None:
        return _check_non_negative_finite(value, info.field_name)

    @field_validator("rate_pct")
    @classmethod
    def _validate_optional_rate(cls, value: float | None) -> float | None:
        return _check_non_negative_finite(value, "rate_pct", max_val=100.0)

    @field_validator("allocations")
    @classmethod
    def _validate_optional_allocs(cls, value: list[dict] | None) -> list[dict] | None:
        return _validate_allocations_list(value)


class IncentiveOut(BaseModel):
    id: uuid.UUID
    request_code: str | None
    client_name: str
    recipient: str
    partner: str
    incentive_type: str
    amount: float | None = None
    disbursed_date: str | None = None
    allocations: list[dict] = []
    recipient_id: uuid.UUID | None = None
    partner_id: uuid.UUID | None = None
    state: str
    stage: IncentiveStage
    approval: dict
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}


class DecisionRequest(BaseModel):
    decision: str = Field(pattern="^(approved|declined)$")
    note: str = Field(default="", max_length=240)


class VerifierAllocationUpdate(BaseModel):
    allocations: list[dict] = Field(min_length=1)
    approve: bool = False
    note: str = Field(default="", max_length=240)


class BulkDispatchRequest(BaseModel):
    incentive_ids: list[uuid.UUID] = Field(min_length=1, max_length=200)


class IncentiveExportRequest(BaseModel):
    report_type: str = Field(pattern="^(incentive_report|pending_report)$")
    incentive_ids: list[uuid.UUID] | None = Field(default=None, max_length=2000)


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
    workspace_name: str = Field(min_length=1, max_length=255)
    accent: str = Field(min_length=1, max_length=20)
    user_name: str = Field(min_length=1, max_length=120)
    verifier_dispatch_mode: str = Field(pattern="^(immediately|monthwise|20_days)$")
    verifier_dispatch_day: int = Field(ge=1, le=31)
    verifier_dispatch_date: str = ""

    @field_validator("workspace_name", "accent", "user_name")
    @classmethod
    def _validate_settings_strings(cls, value: str, info) -> str:
        return _clean_required_text(value, info.field_name)


class VapidPublicKeyOut(BaseModel):
    public_key: str
    enabled: bool


class PushSubscriptionKeys(BaseModel):
    p256dh: str = Field(min_length=1, max_length=255)
    auth: str = Field(min_length=1, max_length=255)


class PushSubscriptionIn(BaseModel):
    endpoint: str = Field(min_length=1, max_length=2000)
    keys: PushSubscriptionKeys
    user_agent: str | None = Field(default="", max_length=500)


class PushUnsubscribeIn(BaseModel):
    endpoint: str = Field(min_length=1, max_length=2000)


class PushStatusOut(BaseModel):
    subscribed: bool
