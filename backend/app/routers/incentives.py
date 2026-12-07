import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user, require_roles
from app.models import Incentive, IncentiveStage, Notification, Role, User
from app.schemas import DecisionRequest, IncentiveCreate, IncentiveOut, IncentiveUpdate, NotificationOut

router = APIRouter(prefix="/incentives", tags=["incentives"])


async def release_scheduled(db: AsyncSession) -> None:
    result = await db.execute(select(Incentive).where(Incentive.stage == IncentiveStage.VERIFIER_SCHEDULED))
    now = datetime.now(timezone.utc)
    for item in result.scalars():
        scheduled = item.approval.get("scheduledFor") if item.approval else None
        if scheduled:
            try:
                due = datetime.fromisoformat(scheduled.replace("Z", "+00:00"))
            except ValueError:
                continue
            if due <= now:
                item.stage = IncentiveStage.VERIFIER_PENDING
                item.state = "pending"
                item.approval = {**item.approval, "stage": "verifier_pending", "sentToVerifierAt": now.isoformat()}
    await db.commit()


def visible_incentives(query_role: Role, user_id: uuid.UUID, db_query):
    return db_query


@router.get("", response_model=list[IncentiveOut])
async def list_incentives(db: AsyncSession = Depends(get_db), current: User = Depends(get_current_user)):
    await release_scheduled(db)
    result = await db.execute(select(Incentive).order_by(Incentive.created_at.desc()))
    items = list(result.scalars())
    if current.role == Role.ADMIN or current.role == Role.MD:
        return items
    if current.role == Role.VERIFIER:
        return [item for item in items if item.stage != IncentiveStage.VERIFIER_SCHEDULED]
    if current.role == Role.PARTNER:
        return [item for item in items if item.partner_id == current.id or (item.approval or {}).get("partnerTarget", {}).get("id") == str(current.id)]
    if current.role == Role.ACCOUNTS:
        return [item for item in items if item.stage in {IncentiveStage.ACCOUNTS_PENDING, IncentiveStage.ACCOUNTS_DECLINED, IncentiveStage.ACCOUNTS_PAID, IncentiveStage.MD_APPROVED} or item.recipient_id == current.id]
    return [item for item in items if item.recipient_id == current.id or (item.approval or {}).get("recipientTarget", {}).get("id") == str(current.id)]


@router.post("", response_model=IncentiveOut, status_code=status.HTTP_201_CREATED)
async def create_incentive(payload: IncentiveCreate, db: AsyncSession = Depends(get_db), current: User = Depends(require_roles(Role.ADMIN))):
    now = datetime.now(timezone.utc)
    approval = {
        "flowVersion": 2,
        "requestCode": "",
        "stage": "verifier_pending",
        "dispatchMode": "immediately",
        "scheduledFor": None,
        "sentToVerifierAt": now.isoformat(),
        "createdBy": {"id": str(current.id), "name": current.name, "empCode": current.emp_code},
        "createdAt": now.isoformat(),
        "recipientTarget": {"id": str(payload.recipient_id) if payload.recipient_id else None, "name": payload.recipient, "empCode": ""},
        "partnerTarget": {"id": str(payload.partner_id) if payload.partner_id else None, "name": payload.partner, "empCode": ""},
        "verifierAction": None, "partnerAction": None, "mdAction": None, "accountsAction": None,
    }
    item = Incentive(**payload.model_dump(), stage=IncentiveStage.VERIFIER_PENDING, state="pending", approval=approval)
    db.add(item)
    await db.flush()
    item.request_code = f"REQ-{item.created_at.strftime('%Y%m%d')}-{str(item.id)[:6].upper()}"
    approval["requestCode"] = item.request_code
    item.approval = approval
    db.add(Notification(target_role=Role.VERIFIER, incentive_id=item.id, request_code=item.request_code, actor=approval["createdBy"], verb="approved", what=payload.client_name, tail="and forwarded to Verifier", view="request", read_by=[]))
    await db.commit()
    await db.refresh(item)
    return item


@router.patch("/{incentive_id}", response_model=IncentiveOut)
async def update_incentive(incentive_id: uuid.UUID, payload: IncentiveUpdate, db: AsyncSession = Depends(get_db), current: User = Depends(require_roles(Role.ADMIN))):
    result = await db.execute(select(Incentive).where(Incentive.id == incentive_id))
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Incentive not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, key, value)
    await db.commit()
    await db.refresh(item)
    return item


@router.delete("/{incentive_id}", status_code=204)
async def delete_incentive(incentive_id: uuid.UUID, db: AsyncSession = Depends(get_db), current: User = Depends(require_roles(Role.ADMIN))):
    result = await db.execute(select(Incentive).where(Incentive.id == incentive_id))
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Incentive not found")
    await db.delete(item)
    await db.commit()


@router.post("/{incentive_id}/decision", response_model=IncentiveOut)
async def decide(incentive_id: uuid.UUID, payload: DecisionRequest, db: AsyncSession = Depends(get_db), current: User = Depends(get_current_user)):
    result = await db.execute(select(Incentive).where(Incentive.id == incentive_id))
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Incentive not found")
    expected = {
        Role.VERIFIER: (IncentiveStage.VERIFIER_PENDING, IncentiveStage.VERIFIER_DECLINED, IncentiveStage.PARTNER_PENDING, "verifierAction", Role.PARTNER),
        Role.PARTNER: (IncentiveStage.PARTNER_PENDING, IncentiveStage.PARTNER_DECLINED, IncentiveStage.MD_PENDING, "partnerAction", Role.MD),
        Role.MD: (IncentiveStage.MD_PENDING, IncentiveStage.MD_DECLINED, IncentiveStage.ACCOUNTS_PENDING, "mdAction", Role.ACCOUNTS),
        Role.ACCOUNTS: (IncentiveStage.ACCOUNTS_PENDING, IncentiveStage.ACCOUNTS_DECLINED, IncentiveStage.ACCOUNTS_PAID, "accountsAction", None),
    }
    step = expected.get(current.role)
    if not step or item.stage != step[0]:
        raise HTTPException(status_code=403, detail="This role cannot act on this stage")
    if current.role == Role.PARTNER:
        if item.partner_id and item.partner_id != current.id:
            raise HTTPException(status_code=403, detail="This request is assigned to another partner")
        assigned_partner = str((item.approval or {}).get("partnerTarget", {}).get("name", item.partner)).strip().casefold()
        if not item.partner_id and assigned_partner != current.name.strip().casefold():
            raise HTTPException(status_code=403, detail="This request is assigned to another partner")
    approved = payload.decision == "approved"
    now = datetime.now(timezone.utc)
    action = {"decision": payload.decision, "by": {"id": str(current.id), "name": current.name, "empCode": current.emp_code}, "at": now.isoformat(), "note": payload.note.strip()}
    item.approval = {**item.approval, "stage": (step[2].value if approved else step[1].value), step[3]: action}
    item.stage = step[2] if approved else step[1]
    item.state = "paid" if approved and current.role == Role.ACCOUNTS else "declined" if not approved else "eligible" if current.role in {Role.MD, Role.PARTNER} else "pending"
    if approved and step[4]:
        db.add(Notification(target_role=step[4], target_user_id=item.partner_id if step[4] == Role.PARTNER else None, incentive_id=item.id, request_code=item.request_code, actor=action["by"], verb="approved", what=item.client_name, tail=f"and forwarded to {step[4].value}", view="request", read_by=[]))
    await db.commit()
    await db.refresh(item)
    return item


@router.get("/notifications", response_model=list[NotificationOut])
async def list_notifications(db: AsyncSession = Depends(get_db), current: User = Depends(get_current_user)):
    await release_scheduled(db)
    result = await db.execute(select(Notification).where(Notification.target_role == current.role).order_by(Notification.created_at.desc()))
    items = list(result.scalars())
    return [item for item in items if item.target_user_id is None or item.target_user_id == current.id]


@router.post("/notifications/{notification_id}/read", status_code=204)
async def mark_notification_read(notification_id: uuid.UUID, db: AsyncSession = Depends(get_db), current: User = Depends(get_current_user)):
    result = await db.execute(select(Notification).where(Notification.id == notification_id))
    note = result.scalar_one_or_none()
    if note is None:
        raise HTTPException(status_code=404, detail="Notification not found")
    if note.target_role != current.role or (note.target_user_id is not None and note.target_user_id != current.id):
        raise HTTPException(status_code=404, detail="Notification not found")
    read_by = list(note.read_by or [])
    current_id = str(current.id)
    if current_id not in read_by:
        read_by.append(current_id)
    note.read_by = read_by
    await db.commit()
