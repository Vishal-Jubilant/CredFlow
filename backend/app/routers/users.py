import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies import get_current_user, require_roles
from app.models import Incentive, Notification, Role, User
from app.schemas import UserCreate, UserOut, UserUpdate
from app.security import hash_password

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/directory", response_model=list[UserOut])
async def list_directory(db: AsyncSession = Depends(get_db), current: User = Depends(get_current_user)):
    result = await db.execute(select(User).where(User.is_active.is_(True)).order_by(User.created_at))
    return list(result.scalars())


@router.get("", response_model=list[UserOut])
async def list_users(db: AsyncSession = Depends(get_db), current: User = Depends(require_roles(Role.ADMIN))):
    result = await db.execute(select(User).order_by(User.created_at))
    return list(result.scalars())


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
async def create_user(payload: UserCreate, db: AsyncSession = Depends(get_db), current: User = Depends(require_roles(Role.ADMIN))):
    clean_email = str(payload.email).strip().lower()
    clean_emp_code = payload.emp_code.strip()
    existing = await db.execute(
        select(User).where(
            or_(
                func.lower(User.email) == clean_email,
                func.lower(User.emp_code) == clean_emp_code.lower(),
            )
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email or employee code already exists")
    user_data = payload.model_dump(exclude={"password"})
    user_data["email"] = clean_email
    user_data["emp_code"] = clean_emp_code
    user_data["name"] = payload.name.strip()
    user = User(**user_data, password_hash=hash_password(payload.password))
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


@router.patch("/{user_id}", response_model=UserOut)
async def update_user(user_id: uuid.UUID, payload: UserUpdate, db: AsyncSession = Depends(get_db), current: User = Depends(require_roles(Role.ADMIN))):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    data = payload.model_dump(exclude_unset=True)
    if "email" in data and data["email"] is not None:
        data["email"] = str(data["email"]).strip().lower()
    if "emp_code" in data and data["emp_code"] is not None:
        data["emp_code"] = data["emp_code"].strip()
    if "name" in data and data["name"] is not None:
        data["name"] = data["name"].strip()

    conflict_clauses = []
    if data.get("email"):
        conflict_clauses.append(func.lower(User.email) == data["email"])
    if data.get("emp_code"):
        conflict_clauses.append(func.lower(User.emp_code) == data["emp_code"].lower())
    if conflict_clauses:
        conflict = await db.execute(
            select(User).where(User.id != user_id, or_(*conflict_clauses))
        )
        if conflict.scalar_one_or_none():
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email or employee code already exists")

    password = data.pop("password", None)
    if password:
        user.password_hash = hash_password(password)
    for key, value in data.items():
        setattr(user, key, value)
    await db.commit()
    await db.refresh(user)
    return user


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(user_id: uuid.UUID, db: AsyncSession = Depends(get_db), current: User = Depends(require_roles(Role.ADMIN))):
    if user_id == current.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot delete the currently signed-in account")
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    user_id_str = str(user_id)
    linked_incentives = await db.execute(
        select(Incentive).where(
            or_(Incentive.recipient_id == user_id, Incentive.partner_id == user_id)
        )
    )
    for item in linked_incentives.scalars():
        approval = dict(item.approval or {})
        updated_approval = False
        for target_key in ("recipientTarget", "partnerTarget"):
            target = approval.get(target_key)
            if isinstance(target, dict) and str(target.get("id") or "") == user_id_str:
                approval[target_key] = {**target, "id": None}
                updated_approval = True
        if updated_approval:
            item.approval = approval
    await db.execute(update(Incentive).where(Incentive.created_by_id == user_id).values(created_by_id=None))
    await db.execute(update(Incentive).where(Incentive.recipient_id == user_id).values(recipient_id=None))
    await db.execute(update(Incentive).where(Incentive.partner_id == user_id).values(partner_id=None))
    await db.execute(update(Notification).where(Notification.target_user_id == user_id).values(target_user_id=None))
    await db.delete(user)
    await db.commit()
