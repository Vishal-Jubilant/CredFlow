from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import require_roles
from app.models import Role, User, WorkspaceSetting
from app.schemas import SettingsOut

router = APIRouter(prefix="/settings", tags=["settings"])


async def get_settings(db: AsyncSession) -> WorkspaceSetting:
    result = await db.execute(select(WorkspaceSetting).where(WorkspaceSetting.id == 1))
    settings = result.scalar_one_or_none()
    if settings is None:
        settings = WorkspaceSetting(id=1)
        db.add(settings)
        await db.commit()
        await db.refresh(settings)
    return settings


@router.get("", response_model=SettingsOut)
async def read_settings(db: AsyncSession = Depends(get_db), current: User = Depends(require_roles(Role.ADMIN))):
    return await get_settings(db)


@router.put("", response_model=SettingsOut)
async def update_settings(payload: SettingsOut, db: AsyncSession = Depends(get_db), current: User = Depends(require_roles(Role.ADMIN))):
    settings = await get_settings(db)
    for key, value in payload.model_dump().items():
        setattr(settings, key, value)
    await db.commit()
    await db.refresh(settings)
    return settings
