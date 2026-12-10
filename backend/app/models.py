import enum
import uuid
from datetime import datetime
from sqlalchemy import Boolean, DateTime, Enum, Float, ForeignKey, Integer, JSON, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class Role(str, enum.Enum):
    ADMIN = "Admin"
    VERIFIER = "Verifier"
    PARTNER = "Partner"
    MD = "MD"
    ACCOUNTS = "Accounts"
    USER = "User"


class IncentiveStage(str, enum.Enum):
    VERIFIER_SCHEDULED = "verifier_scheduled"
    VERIFIER_PENDING = "verifier_pending"
    VERIFIER_DECLINED = "verifier_declined"
    PARTNER_PENDING = "partner_pending"
    PARTNER_DECLINED = "partner_declined"
    MD_PENDING = "md_pending"
    MD_DECLINED = "md_declined"
    MD_APPROVED = "md_approved"
    ACCOUNTS_PENDING = "accounts_pending"
    ACCOUNTS_DECLINED = "accounts_declined"
    ACCOUNTS_PAID = "accounts_paid"


class User(Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    emp_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[Role] = mapped_column(Enum(Role, values_callable=lambda obj: [e.value for e in obj]), nullable=False)
    tint: Mapped[str | None] = mapped_column(String(20))
    state: Mapped[str] = mapped_column(String(20), default="done")
    task: Mapped[str | None] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class Incentive(Base):
    __tablename__ = "incentives"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    request_code: Mapped[str | None] = mapped_column(String(80), unique=True)
    client_name: Mapped[str] = mapped_column(String(255), nullable=False)
    recipient: Mapped[str] = mapped_column(String(255), nullable=False)
    partner: Mapped[str] = mapped_column(String(255), nullable=False)
    incentive_type: Mapped[str] = mapped_column(String(80), nullable=False)
    amount: Mapped[float | None] = mapped_column(Float)
    disbursed_date: Mapped[str | None] = mapped_column(String(40))
    state: Mapped[str] = mapped_column(String(30), default="pending")
    stage: Mapped[IncentiveStage] = mapped_column(Enum(IncentiveStage, values_callable=lambda obj: [e.value for e in obj]), nullable=False)
    allocations: Mapped[list] = mapped_column(JSON, default=list)
    approval: Mapped[dict] = mapped_column(JSON, default=dict)
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"))
    recipient_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"))
    partner_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    target_role: Mapped[Role] = mapped_column(Enum(Role, values_callable=lambda obj: [e.value for e in obj]), nullable=False)
    target_user_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"))
    incentive_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("incentives.id", ondelete="CASCADE"))
    request_code: Mapped[str | None] = mapped_column(String(80))
    actor: Mapped[dict] = mapped_column(JSON, default=dict)
    verb: Mapped[str] = mapped_column(String(80), nullable=False)
    what: Mapped[str] = mapped_column(String(255), nullable=False)
    tail: Mapped[str] = mapped_column(String(255), default="")
    view: Mapped[str] = mapped_column(String(40), default="request")
    read_by: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class WorkspaceSetting(Base):
    __tablename__ = "workspace_settings"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    workspace_name: Mapped[str] = mapped_column(String(255), default="CredFlow")
    accent: Mapped[str] = mapped_column(String(20), default="#1d7347")
    user_name: Mapped[str] = mapped_column(String(120), default="Noah Castell")
    verifier_dispatch_mode: Mapped[str] = mapped_column(String(40), default="immediately")
    verifier_dispatch_day: Mapped[int] = mapped_column(Integer, default=1)
    verifier_dispatch_date: Mapped[str] = mapped_column(String(40), default="")


class PushSubscription(Base):
    __tablename__ = "push_subscriptions"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    endpoint: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    p256dh: Mapped[str] = mapped_column(String(255), nullable=False)
    auth: Mapped[str] = mapped_column(String(255), nullable=False)
    user_agent: Mapped[str] = mapped_column(String(500), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
