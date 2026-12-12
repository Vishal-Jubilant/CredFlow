import calendar
import math
import re
import uuid
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user, require_roles
from app.models import Incentive, IncentiveStage, Notification, Role, User, WorkspaceSetting
from app.routers.push import send_push_for_notifications
from app.schemas import BulkDispatchRequest, DecisionRequest, IncentiveCreate, IncentiveExportRequest, IncentiveOut, IncentiveUpdate, NotificationOut, VerifierAllocationUpdate
from app.services.excel_export import DEFAULT_RATES, _daily_tier_rate, build_incentive_report_xlsx, build_pending_report_xlsx

router = APIRouter(prefix="/incentives", tags=["incentives"])

_EXTRA_APPROVAL_FIELDS = {
    "reward_amount": "rewardAmount",
    "rate_pct": "ratePct",
    "daily_int_month": "dailyIntMonth",
    "tint": "tint",
}


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _parse_disbursed_base_date(disbursed_date: str | None, fallback: datetime) -> datetime:
    clean = str(disbursed_date or "").strip()
    for fmt in ("%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(clean, fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            continue
    if clean:
        try:
            parsed = datetime.fromisoformat(clean.replace("Z", "+00:00"))
            return parsed.astimezone(timezone.utc) if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
        except ValueError:
            pass
    return fallback


def _compute_verifier_release_at(mode: str | None, base: datetime, dispatch_day: int = 1) -> datetime | None:
    if not mode or mode == "immediately":
        return None
    if mode == "20_days":
        target = base + timedelta(days=20)
        return target.replace(hour=0, minute=0, second=0, microsecond=0)
    if mode == "monthwise":
        day = dispatch_day if 1 <= dispatch_day <= 31 else 1
        year = base.year + (1 if base.month == 12 else 0)
        month = 1 if base.month == 12 else base.month + 1
        last_day = calendar.monthrange(year, month)[1]
        return datetime(year, month, min(day, last_day), 0, 0, 0, tzinfo=timezone.utc)
    return None


def _resolve_scheduled_release(
    dispatch_mode: str | None,
    disbursed_date: str | None,
    dispatch_day: int,
    now: datetime,
) -> tuple[bool, datetime | None, bool]:
    """Returns (is_scheduled, future_release_at, is_past_schedule) from Disbursed Date."""
    if not dispatch_mode or dispatch_mode == "immediately":
        return False, None, False
    base_dt = _parse_disbursed_base_date(disbursed_date, now)
    candidate_dt = _compute_verifier_release_at(dispatch_mode, base_dt, dispatch_day)
    if candidate_dt is None:
        return False, None, False
    if candidate_dt > now:
        return True, candidate_dt, False
    return True, None, True


async def _resolve_user(
    db: AsyncSession,
    user_id: uuid.UUID | None,
    name: str | None,
    preferred_role: Role | None = None,
) -> User | None:
    if user_id is not None:
        result = await db.execute(select(User).where(User.id == user_id))
        found = result.scalar_one_or_none()
        if found is not None:
            return found
    clean_name = (name or "").strip().lower()
    if not clean_name:
        return None
    if preferred_role is not None:
        result = await db.execute(
            select(User).where(User.role == preferred_role, func.lower(User.name) == clean_name)
        )
        found = result.scalar_one_or_none()
        if found is not None:
            return found
    result = await db.execute(select(User).where(func.lower(User.name) == clean_name))
    return result.scalars().first()


def _create_verifier_notification(item: Incentive) -> Notification:
    approval = item.approval or {}
    actor = approval.get("createdBy") or {"id": str(item.created_by_id or ""), "name": "Admin", "empCode": ""}
    subject = item.client_name or item.recipient or "Incentive record"
    return Notification(
        target_role=Role.VERIFIER,
        incentive_id=item.id,
        request_code=item.request_code,
        actor={**actor, "role": "Admin"},
        verb="submitted for verification:",
        what=subject,
        tail="Review and approve to send it to the assigned Partner.",
        view="request",
        read_by=[],
    )


async def _resolve_dispatch_settings(db: AsyncSession, preferred_mode: str | None = None) -> tuple[str, int]:
    """Resolves normalized Verifier dispatch mode and day from workspace settings."""
    ws_settings = (await db.execute(select(WorkspaceSetting).where(WorkspaceSetting.id == 1))).scalar_one_or_none()
    raw_mode = preferred_mode or (ws_settings.verifier_dispatch_mode if ws_settings else "immediately")
    dispatch_mode = "monthwise" if raw_mode == "monthwise" else ("20_days" if raw_mode == "20_days" else "immediately")
    dispatch_day = ws_settings.verifier_dispatch_day if ws_settings else 1
    return dispatch_mode, dispatch_day


async def _build_target_meta(
    db: AsyncSession,
    user_id: uuid.UUID | None,
    name: str,
    preferred_role: Role,
) -> tuple[uuid.UUID | None, dict]:
    """Resolves a target User record and builds the stored approval target metadata."""
    resolved = await _resolve_user(db, user_id, name, preferred_role)
    resolved_id = resolved.id if resolved else user_id
    meta = {
        "id": str(resolved.id) if resolved else (str(user_id) if user_id else None),
        "name": resolved.name if resolved else name,
        "empCode": resolved.emp_code if resolved else "",
    }
    return resolved_id, meta


async def release_scheduled(db: AsyncSession) -> None:
    """Atomically transitions due VERIFIER_SCHEDULED records to VERIFIER_PENDING without duplicate notifications."""
    result = await db.execute(select(Incentive).where(Incentive.stage == IncentiveStage.VERIFIER_SCHEDULED))
    candidates = list(result.scalars())
    if not candidates:
        return
    now = _utcnow()
    did_release = False
    released_notes: list[Notification] = []
    for item in candidates:
        scheduled = item.approval.get("scheduledFor") if item.approval else None
        if not scheduled:
            continue
        try:
            due = datetime.fromisoformat(scheduled.replace("Z", "+00:00"))
        except ValueError:
            continue
        if due <= now:
            next_approval = {**item.approval, "stage": "verifier_pending", "sentToVerifierAt": now.isoformat()}
            upd = await db.execute(
                update(Incentive)
                .where(Incentive.id == item.id, Incentive.stage == IncentiveStage.VERIFIER_SCHEDULED)
                .values(
                    stage=IncentiveStage.VERIFIER_PENDING,
                    state="pending",
                    approval=next_approval,
                )
                .execution_options(synchronize_session=False)
            )
            if getattr(upd, "rowcount", 0) == 1:
                did_release = True
                item.stage = IncentiveStage.VERIFIER_PENDING
                item.state = "pending"
                item.approval = next_approval
                existing_note = (
                    await db.execute(
                        select(Notification.id).where(
                            Notification.incentive_id == item.id,
                            Notification.target_role == Role.VERIFIER,
                            Notification.verb == "submitted for verification:",
                        ).limit(1)
                    )
                ).scalar_one_or_none()
                if existing_note is None:
                    note = _create_verifier_notification(item)
                    db.add(note)
                    released_notes.append(note)
    if did_release:
        await db.commit()
    if released_notes:
        await send_push_for_notifications(db, released_notes)


def visible_incentives(query_role: Role, user_id: uuid.UUID, db_query):
    return db_query


def _matches_partner(item: Incentive, user: User) -> bool:
    target_id = (item.approval or {}).get("partnerTarget", {}).get("id")
    if item.partner_id is not None:
        return item.partner_id == user.id
    if target_id:
        return target_id == str(user.id)
    return str(item.partner or "").strip().casefold() == user.name.strip().casefold()


def _matches_recipient(item: Incentive, user: User) -> bool:
    target_id = (item.approval or {}).get("recipientTarget", {}).get("id")
    if item.recipient_id is not None:
        return item.recipient_id == user.id
    if target_id:
        return target_id == str(user.id)
    return str(item.recipient or "").strip().casefold() == user.name.strip().casefold()


_PARTNER_VISIBLE_STAGES = {
    IncentiveStage.PARTNER_PENDING,
    IncentiveStage.PARTNER_DECLINED,
    IncentiveStage.MD_PENDING,
    IncentiveStage.MD_DECLINED,
    IncentiveStage.ACCOUNTS_PENDING,
    IncentiveStage.ACCOUNTS_DECLINED,
    IncentiveStage.ACCOUNTS_PAID,
    IncentiveStage.MD_APPROVED,
}

_MD_VISIBLE_STAGES = {
    IncentiveStage.MD_PENDING,
    IncentiveStage.MD_DECLINED,
    IncentiveStage.ACCOUNTS_PENDING,
    IncentiveStage.ACCOUNTS_DECLINED,
    IncentiveStage.ACCOUNTS_PAID,
    IncentiveStage.MD_APPROVED,
}

_ACCOUNTS_VISIBLE_STAGES = {
    IncentiveStage.ACCOUNTS_PENDING,
    IncentiveStage.ACCOUNTS_DECLINED,
    IncentiveStage.ACCOUNTS_PAID,
    IncentiveStage.MD_APPROVED,
}


@router.get("", response_model=list[IncentiveOut])
async def list_incentives(db: AsyncSession = Depends(get_db), current: User = Depends(get_current_user)):
    await release_scheduled(db)
    result = await db.execute(select(Incentive).order_by(Incentive.created_at.desc()))
    items = list(result.scalars())
    if current.role == Role.ADMIN:
        return items
    if current.role == Role.VERIFIER:
        return [item for item in items if item.stage != IncentiveStage.VERIFIER_SCHEDULED]
    if current.role == Role.PARTNER:
        return [item for item in items if item.stage in _PARTNER_VISIBLE_STAGES and _matches_partner(item, current)]
    if current.role == Role.MD:
        return [item for item in items if item.stage in _MD_VISIBLE_STAGES]
    if current.role == Role.ACCOUNTS:
        return [
            item
            for item in items
            if item.stage in _ACCOUNTS_VISIBLE_STAGES
            or (item.stage != IncentiveStage.VERIFIER_SCHEDULED and _matches_recipient(item, current))
        ]
    return [
        item
        for item in items
        if item.stage != IncentiveStage.VERIFIER_SCHEDULED and _matches_recipient(item, current)
    ]


@router.post("", response_model=IncentiveOut, status_code=status.HTTP_201_CREATED)
async def create_incentive(payload: IncentiveCreate, db: AsyncSession = Depends(get_db), current: User = Depends(require_roles(Role.ADMIN))):
    now = _utcnow()
    dispatch_mode, dispatch_day = await _resolve_dispatch_settings(db)
    is_scheduled, scheduled_dt, is_past_schedule = _resolve_scheduled_release(
        dispatch_mode, payload.disbursed_date, dispatch_day, now
    )

    recipient_id, recipient_meta = await _build_target_meta(db, payload.recipient_id, payload.recipient, Role.USER)
    partner_id, partner_meta = await _build_target_meta(db, payload.partner_id, payload.partner, Role.PARTNER)

    stage = IncentiveStage.VERIFIER_SCHEDULED if is_scheduled else IncentiveStage.VERIFIER_PENDING
    state = "scheduled" if is_scheduled else "pending"
    approval = {
        "flowVersion": 2,
        "requestCode": "",
        "stage": stage.value,
        "dispatchMode": dispatch_mode,
        "scheduledFor": scheduled_dt.isoformat() if scheduled_dt else None,
        "pastSchedule": is_past_schedule,
        "sentToVerifierAt": None if is_scheduled else now.isoformat(),
        "createdBy": {"id": str(current.id), "name": current.name, "empCode": current.emp_code},
        "createdAt": now.isoformat(),
        "recipientTarget": recipient_meta,
        "partnerTarget": partner_meta,
        "verifierAction": None, "partnerAction": None, "mdAction": None, "accountsAction": None,
    }
    raw_data = payload.model_dump()
    for py_key, json_key in _EXTRA_APPROVAL_FIELDS.items():
        val = raw_data.pop(py_key, None)
        if val is not None:
            approval[json_key] = val

    if recipient_id and not raw_data.get("recipient_id"):
        raw_data["recipient_id"] = recipient_id
    if partner_id and not raw_data.get("partner_id"):
        raw_data["partner_id"] = partner_id
    raw_data["created_by_id"] = current.id

    item = Incentive(**raw_data, stage=stage, state=state, approval=approval)
    db.add(item)
    await db.flush()
    item.request_code = f"REQ-{item.created_at.strftime('%Y%m%d')}-{str(item.id)[:6].upper()}"
    approval["requestCode"] = item.request_code
    item.approval = approval
    created_note = None
    if not is_scheduled:
        created_note = _create_verifier_notification(item)
        db.add(created_note)
    await db.commit()
    await db.refresh(item)
    if created_note is not None:
        await send_push_for_notifications(db, [created_note])
    return item


@router.post("/dispatch-now", response_model=list[IncentiveOut])
async def dispatch_scheduled_now(
    payload: BulkDispatchRequest,
    db: AsyncSession = Depends(get_db),
    current: User = Depends(require_roles(Role.ADMIN)),
):
    result = await db.execute(
        select(Incentive).where(
            Incentive.id.in_(payload.incentive_ids),
            Incentive.stage == IncentiveStage.VERIFIER_SCHEDULED,
        )
    )
    items = list(result.scalars())
    if not items:
        return []
    now = _utcnow()
    released_notes: list[Notification] = []
    for item in items:
        item.stage = IncentiveStage.VERIFIER_PENDING
        item.state = "pending"
        approval = dict(item.approval or {})
        approval["stage"] = IncentiveStage.VERIFIER_PENDING.value
        approval["scheduledFor"] = None
        approval["pastSchedule"] = False
        approval["sentToVerifierAt"] = now.isoformat()
        item.approval = approval
        note = _create_verifier_notification(item)
        db.add(note)
        released_notes.append(note)
    await db.commit()
    for item in items:
        await db.refresh(item)
    await send_push_for_notifications(db, released_notes)
    return items


@router.post("/export")
async def export_incentives_report(
    payload: IncentiveExportRequest,
    db: AsyncSession = Depends(get_db),
    current: User = Depends(require_roles(Role.ADMIN)),
):
    if payload.incentive_ids is not None:
        if not payload.incentive_ids:
            items: list[Incentive] = []
        else:
            result = await db.execute(select(Incentive).where(Incentive.id.in_(payload.incentive_ids)))
            by_id = {item.id: item for item in result.scalars()}
            items = [by_id[item_id] for item_id in payload.incentive_ids if item_id in by_id]
    else:
        result = await db.execute(select(Incentive).order_by(Incentive.created_at.desc()))
        items = list(result.scalars())

    stamp = _utcnow().strftime("%Y%m%d_%H%M")
    if payload.report_type == "pending_report":
        content = build_pending_report_xlsx(items)
        filename = f"Pending_Incentive_Report_{stamp}.xlsx"
    else:
        content = build_incentive_report_xlsx(items)
        filename = f"Incentive_Report_{stamp}.xlsx"

    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.patch("/{incentive_id}", response_model=IncentiveOut)
async def update_incentive(incentive_id: uuid.UUID, payload: IncentiveUpdate, db: AsyncSession = Depends(get_db), current: User = Depends(require_roles(Role.ADMIN))):
    result = await db.execute(select(Incentive).where(Incentive.id == incentive_id))
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Incentive not found")
    if item.stage not in {IncentiveStage.VERIFIER_SCHEDULED, IncentiveStage.VERIFIER_PENDING}:
        raise HTTPException(status_code=403, detail="Approved, in-review, or settled incentives cannot be modified")
    data = payload.model_dump(exclude_unset=True)
    approval = dict(item.approval or {})
    for py_key, json_key in _EXTRA_APPROVAL_FIELDS.items():
        if py_key in data:
            val = data.pop(py_key)
            if val is None:
                approval.pop(json_key, None)
            else:
                approval[json_key] = val

    for key, value in data.items():
        setattr(item, key, value)

    if any(k in data for k in ("recipient", "recipient_id")):
        resolved_recipient_id, recipient_meta = await _build_target_meta(db, item.recipient_id, item.recipient, Role.USER)
        if resolved_recipient_id:
            item.recipient_id = resolved_recipient_id
        approval["recipientTarget"] = recipient_meta
    if any(k in data for k in ("partner", "partner_id")):
        resolved_partner_id, partner_meta = await _build_target_meta(db, item.partner_id, item.partner, Role.PARTNER)
        if resolved_partner_id:
            item.partner_id = resolved_partner_id
        approval["partnerTarget"] = partner_meta
    promoted_note = None
    if item.stage == IncentiveStage.VERIFIER_SCHEDULED and "disbursed_date" in data:
        now = _utcnow()
        dispatch_mode, dispatch_day = await _resolve_dispatch_settings(db, approval.get("dispatchMode"))
        still_scheduled, scheduled_dt, is_past_schedule = _resolve_scheduled_release(
            dispatch_mode, item.disbursed_date, dispatch_day, now
        )
        if still_scheduled:
            approval["scheduledFor"] = scheduled_dt.isoformat() if scheduled_dt else None
            approval["pastSchedule"] = is_past_schedule
        else:
            item.stage = IncentiveStage.VERIFIER_PENDING
            item.state = "pending"
            approval["stage"] = IncentiveStage.VERIFIER_PENDING.value
            approval["scheduledFor"] = None
            approval["pastSchedule"] = False
            approval["sentToVerifierAt"] = now.isoformat()
            item.approval = approval
            promoted_note = _create_verifier_notification(item)
            db.add(promoted_note)

    item.approval = approval
    await db.commit()
    await db.refresh(item)
    if promoted_note is not None:
        await send_push_for_notifications(db, [promoted_note])
    return item


@router.delete("/{incentive_id}", status_code=204)
async def delete_incentive(incentive_id: uuid.UUID, db: AsyncSession = Depends(get_db), current: User = Depends(require_roles(Role.ADMIN))):
    result = await db.execute(select(Incentive).where(Incentive.id == incentive_id))
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Incentive not found")
    await db.delete(item)
    await db.commit()


_STAGE_TRANSITIONS = {
    Role.VERIFIER: (IncentiveStage.VERIFIER_PENDING, IncentiveStage.VERIFIER_DECLINED, IncentiveStage.PARTNER_PENDING, "verifierAction", Role.PARTNER),
    Role.PARTNER: (IncentiveStage.PARTNER_PENDING, IncentiveStage.PARTNER_DECLINED, IncentiveStage.MD_PENDING, "partnerAction", Role.MD),
    Role.MD: (IncentiveStage.MD_PENDING, IncentiveStage.MD_DECLINED, IncentiveStage.ACCOUNTS_PENDING, "mdAction", Role.ACCOUNTS),
    Role.ACCOUNTS: (IncentiveStage.ACCOUNTS_PENDING, IncentiveStage.ACCOUNTS_DECLINED, IncentiveStage.ACCOUNTS_PAID, "accountsAction", None),
}


def _allocation_signature(allocations: list[dict] | None, is_daily_int: bool) -> list[tuple]:
    signature: list[tuple] = []
    for alloc in allocations or []:
        company = re.sub(r"\s+", " ", str(alloc.get("company") or "").strip()).casefold()
        principal = round(float(alloc.get("principal") or 0), 2)
        if is_daily_int:
            daily_interest = round(float(alloc.get("dailyInterest") or 0), 2)
            no_of_days = int(alloc.get("noOfDays") or 0)
            signature.append((company, principal, daily_interest, no_of_days))
        else:
            signature.append((company, principal))
    return signature


def _normalize_verifier_allocations(
    raw_allocations: list[dict],
    incentive_type: str,
    existing_rate_pct: float | None,
) -> tuple[list[dict], float, float, float]:
    is_daily_int = incentive_type == "Daily Int"
    base_rate = float(existing_rate_pct) if existing_rate_pct is not None else DEFAULT_RATES.get(incentive_type, 0.05)
    cleaned: list[dict] = []
    seen_companies: set[str] = set()
    total_principal = 0.0
    total_interest = 0.0
    total_reward = 0.0

    for idx, raw in enumerate(raw_allocations):
        if not isinstance(raw, dict):
            raise HTTPException(status_code=422, detail="Each allocation entry must be an object.")
        company = re.sub(r"\s+", " ", str(raw.get("company") or "").strip())[:60]
        if not company:
            raise HTTPException(status_code=422, detail="Select or enter a company name for every allocation.")
        company_key = company.casefold()
        if company_key in seen_companies:
            raise HTTPException(status_code=422, detail="Each share must use a different company.")
        seen_companies.add(company_key)

        try:
            principal = round(float(raw.get("principal") or 0), 2)
        except (TypeError, ValueError) as exc:
            raise HTTPException(status_code=422, detail="Enter a valid principal amount greater than 0.") from exc
        if not math.isfinite(principal) or principal <= 0:
            raise HTTPException(status_code=422, detail="Enter a principal amount greater than 0 for every allocation.")

        alloc_id = str(raw.get("id") or f"alloc-{idx + 1}")[:60]
        total_principal += principal

        if is_daily_int:
            try:
                daily_interest = round(float(raw.get("dailyInterest") or 0), 2)
                no_of_days = int(raw.get("noOfDays") or 0)
            except (TypeError, ValueError) as exc:
                raise HTTPException(status_code=422, detail="Enter valid Daily Interest and No. of Days.") from exc
            if not math.isfinite(daily_interest) or daily_interest < 300 or no_of_days < 1:
                raise HTTPException(status_code=422, detail="Enter Daily Interest (min ₹300) and No. of Days (1 or more) for every allocation.")
            tier_rate = _daily_tier_rate(daily_interest)
            total_interest += daily_interest * no_of_days
            total_reward += round(daily_interest * no_of_days * (tier_rate / 100.0), 2)
            cleaned.append(
                {
                    "id": alloc_id,
                    "company": company,
                    "principal": principal,
                    "dailyInterest": daily_interest,
                    "noOfDays": no_of_days,
                }
            )
        else:
            cleaned.append(
                {
                    "id": alloc_id,
                    "company": company,
                    "principal": principal,
                }
            )

    total_principal = round(total_principal, 2)
    if is_daily_int:
        net_reward = round(total_reward, 2)
        effective_rate = round((net_reward / total_interest) * 100, 2) if total_interest > 0 else 2.5
    else:
        effective_rate = base_rate
        net_reward = round(total_principal * (effective_rate / 100.0), 2)

    return cleaned, total_principal, net_reward, effective_rate


async def _apply_stage_decision(
    db: AsyncSession,
    item: Incentive,
    current: User,
    decision: str,
    note: str = "",
) -> Notification | None:
    step = _STAGE_TRANSITIONS.get(current.role)
    if not step or item.stage != step[0]:
        raise HTTPException(status_code=403, detail="This role cannot act on this stage")
    if current.role == Role.PARTNER:
        if item.partner_id and item.partner_id != current.id:
            raise HTTPException(status_code=403, detail="This request is assigned to another partner")
        assigned_partner = str((item.approval or {}).get("partnerTarget", {}).get("name", item.partner)).strip().casefold()
        if not item.partner_id and assigned_partner != current.name.strip().casefold():
            raise HTTPException(status_code=403, detail="This request is assigned to another partner")
    approved = decision == "approved"
    now = _utcnow()
    action = {
        "decision": decision,
        "by": {"id": str(current.id), "name": current.name, "empCode": current.emp_code},
        "at": now.isoformat(),
        "note": note.strip(),
    }
    item.approval = {**dict(item.approval or {}), "stage": (step[2].value if approved else step[1].value), step[3]: action}
    item.stage = step[2] if approved else step[1]
    item.state = "paid" if approved and current.role == Role.ACCOUNTS else "declined" if not approved else "eligible" if current.role in {Role.MD, Role.PARTNER} else "pending"

    prev_notes = await db.execute(
        select(Notification).where(Notification.incentive_id == item.id, Notification.target_role == current.role)
    )
    current_id = str(current.id)
    for old_note in prev_notes.scalars():
        read_by = list(old_note.read_by or [])
        if current_id not in read_by:
            read_by.append(current_id)
            old_note.read_by = read_by

    next_note = None
    if approved and step[4]:
        next_note = Notification(
            target_role=step[4],
            target_user_id=item.partner_id if step[4] == Role.PARTNER else None,
            incentive_id=item.id,
            request_code=item.request_code,
            actor={**action["by"], "role": current.role.value},
            verb="approved",
            what=item.client_name,
            tail=f"and forwarded to {step[4].value}",
            view="request",
            read_by=[],
        )
        db.add(next_note)
    return next_note


@router.patch("/{incentive_id}/verifier-edit", response_model=IncentiveOut)
async def verifier_edit_incentive(
    incentive_id: uuid.UUID,
    payload: VerifierAllocationUpdate,
    db: AsyncSession = Depends(get_db),
    current: User = Depends(require_roles(Role.VERIFIER)),
):
    result = await db.execute(select(Incentive).where(Incentive.id == incentive_id))
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Incentive not found")
    if item.stage != IncentiveStage.VERIFIER_PENDING:
        raise HTTPException(status_code=403, detail="Only requests pending verification can be edited by Verifier")

    approval = dict(item.approval or {})
    incentive_type = item.incentive_type or "Fresh - Own"
    is_daily_int = incentive_type == "Daily Int"
    raw_rate = approval.get("ratePct")
    existing_rate = float(raw_rate) if raw_rate is not None and not is_daily_int else None

    cleaned_allocs, total_principal, net_reward, effective_rate = _normalize_verifier_allocations(
        payload.allocations,
        incentive_type,
        existing_rate,
    )

    old_sig = _allocation_signature(item.allocations, is_daily_int)
    new_sig = _allocation_signature(cleaned_allocs, is_daily_int)
    allocations_changed = old_sig != new_sig

    item.allocations = cleaned_allocs
    item.amount = total_principal
    approval["rewardAmount"] = net_reward
    approval["ratePct"] = effective_rate
    if allocations_changed:
        approval["verifierEdit"] = {
            "by": {"id": str(current.id), "name": current.name, "empCode": current.emp_code},
            "at": _utcnow().isoformat(),
        }
    item.approval = approval

    next_note = None
    if payload.approve:
        next_note = await _apply_stage_decision(db, item, current, "approved", payload.note)

    await db.commit()
    await db.refresh(item)
    if next_note is not None:
        await send_push_for_notifications(db, [next_note])
    return item


@router.post("/{incentive_id}/decision", response_model=IncentiveOut)
async def decide(incentive_id: uuid.UUID, payload: DecisionRequest, db: AsyncSession = Depends(get_db), current: User = Depends(get_current_user)):
    result = await db.execute(select(Incentive).where(Incentive.id == incentive_id))
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Incentive not found")
    next_note = await _apply_stage_decision(db, item, current, payload.decision, payload.note)
    await db.commit()
    await db.refresh(item)
    if next_note is not None:
        await send_push_for_notifications(db, [next_note])
    return item


@router.get("/notifications", response_model=list[NotificationOut])
async def list_notifications(db: AsyncSession = Depends(get_db), current: User = Depends(get_current_user)):
    await release_scheduled(db)
    result = await db.execute(select(Notification).where(Notification.target_role == current.role).order_by(Notification.created_at.desc()))
    items = list(result.scalars())
    return [item for item in items if item.target_user_id is None or item.target_user_id == current.id]


@router.post("/notifications/read-all", status_code=204)
async def mark_all_notifications_read(db: AsyncSession = Depends(get_db), current: User = Depends(get_current_user)):
    result = await db.execute(select(Notification).where(Notification.target_role == current.role))
    current_id = str(current.id)
    for note in result.scalars():
        if note.target_user_id is not None and note.target_user_id != current.id:
            continue
        read_by = list(note.read_by or [])
        if current_id not in read_by:
            read_by.append(current_id)
            note.read_by = read_by
    await db.commit()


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
