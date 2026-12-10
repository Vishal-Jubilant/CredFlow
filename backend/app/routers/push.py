import asyncio
import json
import logging

from fastapi import APIRouter, Depends
from py_vapid import Vapid
from pywebpush import WebPushException, webpush
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import get_db
from app.dependencies import get_current_user
from app.models import Notification, PushSubscription, User
from app.schemas import (
    PushStatusOut,
    PushSubscriptionIn,
    PushUnsubscribeIn,
    VapidPublicKeyOut,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/push", tags=["push"])


def _build_vapid_instance(private_key: str) -> Vapid:
    return Vapid.from_string(private_key.strip())


def _deliver_webpush(subscription_info: dict, payload_json: str, private_key: str, subject: str) -> int:
    vapid = _build_vapid_instance(private_key)
    webpush(
        subscription_info=subscription_info,
        data=payload_json,
        vapid_private_key=vapid,
        vapid_claims={"sub": subject},
        ttl=60 * 60 * 12,
        timeout=10,
    )
    return 201


def _build_notification_copy(note: Notification) -> tuple[str, str]:
    actor = note.actor or {}
    actor_name = str(actor.get("name") or "CredFlow").strip()
    actor_role = str(actor.get("role") or "").strip()
    what = str(note.what or "Incentive request").strip()
    tail = str(note.tail or "").strip()

    if str(note.verb or "").startswith("submitted"):
        title = f"New Verification Request · {what}"
        body = f"{actor_name} sent {what} for review."
    else:
        role_note = f" ({actor_role})" if actor_role else ""
        title = f"{note.target_role.value} Approval Needed · {what}"
        body = f"{actor_name}{role_note} {note.verb} {what} {tail}".replace("  ", " ").strip()
    return title, body


async def _unread_count_for_user(db: AsyncSession, user: User) -> int:
    result = await db.execute(select(Notification).where(Notification.target_role == user.role))
    user_id_str = str(user.id)
    count = 0
    for row in result.scalars():
        if row.target_user_id is not None and row.target_user_id != user.id:
            continue
        if user_id_str not in (row.read_by or []):
            count += 1
    return count


async def send_push_for_notifications(db: AsyncSession, notifications: list[Notification]) -> None:
    if not notifications:
        return
    settings = get_settings()
    if not settings.vapid_public_key or not settings.vapid_private_key:
        return

    try:
        deliveries: list[tuple[PushSubscription, str]] = []
        unread_cache: dict[str, int] = {}

        for note in notifications:
            user_stmt = select(User).where(User.is_active.is_(True), User.role == note.target_role)
            if note.target_user_id is not None:
                user_stmt = user_stmt.where(User.id == note.target_user_id)
            target_users = list((await db.execute(user_stmt)).scalars())
            if not target_users:
                continue

            target_ids = [user.id for user in target_users]
            subs = list(
                (await db.execute(select(PushSubscription).where(PushSubscription.user_id.in_(target_ids)))).scalars()
            )
            if not subs:
                continue

            user_map = {user.id: user for user in target_users}
            title, body = _build_notification_copy(note)
            tag = f"credflow-{note.request_code or note.incentive_id or note.id}"

            for sub in subs:
                user = user_map.get(sub.user_id)
                if user is None:
                    continue
                cache_key = str(user.id)
                if cache_key not in unread_cache:
                    unread_cache[cache_key] = await _unread_count_for_user(db, user)
                payload = {
                    "title": title,
                    "body": body,
                    "tag": tag,
                    "url": "/?view=requests",
                    "badgeCount": max(1, unread_cache[cache_key]),
                    "requestCode": note.request_code,
                    "incentiveId": str(note.incentive_id) if note.incentive_id else None,
                }
                deliveries.append((sub, json.dumps(payload)))

        if not deliveries:
            return

        results = await asyncio.gather(
            *[
                asyncio.to_thread(
                    _deliver_webpush,
                    {"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}},
                    payload_json,
                    settings.vapid_private_key,
                    settings.vapid_subject,
                )
                for sub, payload_json in deliveries
            ],
            return_exceptions=True,
        )

        stale_ids = []
        for (sub, _), outcome in zip(deliveries, results):
            if isinstance(outcome, WebPushException):
                status_code = outcome.response.status_code if outcome.response is not None else None
                if status_code in (404, 410):
                    stale_ids.append(sub.id)
                else:
                    logger.warning("Web push failed (%s) for subscription %s", status_code, sub.id)
            elif isinstance(outcome, Exception):
                logger.warning("Web push error for subscription %s: %s", sub.id, outcome)

        if stale_ids:
            await db.execute(delete(PushSubscription).where(PushSubscription.id.in_(stale_ids)))
            await db.commit()
    except Exception as exc:
        logger.warning("Push notification dispatch skipped due to error: %s", exc)


@router.get("/vapid-public-key", response_model=VapidPublicKeyOut)
async def get_vapid_public_key():
    settings = get_settings()
    enabled = bool(settings.vapid_public_key and settings.vapid_private_key)
    return VapidPublicKeyOut(public_key=settings.vapid_public_key if enabled else "", enabled=enabled)


@router.get("/status", response_model=PushStatusOut)
async def get_push_status(db: AsyncSession = Depends(get_db), current: User = Depends(get_current_user)):
    result = await db.execute(select(PushSubscription.id).where(PushSubscription.user_id == current.id).limit(1))
    return PushStatusOut(subscribed=result.scalar_one_or_none() is not None)


@router.post("/subscribe", response_model=PushStatusOut)
async def subscribe_push(
    payload: PushSubscriptionIn,
    db: AsyncSession = Depends(get_db),
    current: User = Depends(get_current_user),
):
    existing = (
        await db.execute(select(PushSubscription).where(PushSubscription.endpoint == payload.endpoint))
    ).scalar_one_or_none()
    user_agent = (payload.user_agent or "")[:500]
    if existing is not None:
        existing.user_id = current.id
        existing.p256dh = payload.keys.p256dh
        existing.auth = payload.keys.auth
        existing.user_agent = user_agent
    else:
        db.add(
            PushSubscription(
                user_id=current.id,
                endpoint=payload.endpoint,
                p256dh=payload.keys.p256dh,
                auth=payload.keys.auth,
                user_agent=user_agent,
            )
        )
    await db.commit()
    return PushStatusOut(subscribed=True)


@router.post("/unsubscribe", response_model=PushStatusOut)
async def unsubscribe_push(
    payload: PushUnsubscribeIn,
    db: AsyncSession = Depends(get_db),
    current: User = Depends(get_current_user),
):
    await db.execute(
        delete(PushSubscription).where(
            PushSubscription.endpoint == payload.endpoint,
            PushSubscription.user_id == current.id,
        )
    )
    await db.commit()
    return PushStatusOut(subscribed=False)


@router.post("/test")
async def send_test_push(db: AsyncSession = Depends(get_db), current: User = Depends(get_current_user)):
    settings = get_settings()
    if not settings.vapid_public_key or not settings.vapid_private_key:
        return {"sent": 0, "failed": 0, "enabled": False}

    subs = list(
        (await db.execute(select(PushSubscription).where(PushSubscription.user_id == current.id))).scalars()
    )
    if not subs:
        return {"sent": 0, "failed": 0, "enabled": True}

    unread = await _unread_count_for_user(db, current)
    payload = json.dumps(
        {
            "title": "CredFlow Alerts Active",
            "body": f"Signed in as {current.name} ({current.role.value}). You will receive mobile request alerts here.",
            "tag": f"credflow-test-{current.id}",
            "url": "/?view=requests",
            "badgeCount": max(1, unread),
        }
    )
    results = await asyncio.gather(
        *[
            asyncio.to_thread(
                _deliver_webpush,
                {"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}},
                payload,
                settings.vapid_private_key,
                settings.vapid_subject,
            )
            for sub in subs
        ],
        return_exceptions=True,
    )
    sent = 0
    failed = 0
    stale_ids = []
    for sub, outcome in zip(subs, results):
        if isinstance(outcome, Exception):
            failed += 1
            if isinstance(outcome, WebPushException) and outcome.response is not None and outcome.response.status_code in (404, 410):
                stale_ids.append(sub.id)
        else:
            sent += 1
    if stale_ids:
        await db.execute(delete(PushSubscription).where(PushSubscription.id.in_(stale_ids)))
        await db.commit()
    return {"sent": sent, "failed": failed, "enabled": True}
