import asyncio
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import SessionLocal
from app.models import Role, User, WorkspaceSetting
from app.security import hash_password

DEFAULT_SEED_USERS = (
    {
        "name": "Admin",
        "emp_code": "Admin",
        "email": "admin@credflow.app",
        "password": "Admin@123",
        "role": Role.ADMIN,
        "tint": "#f4c9b4",
        "state": "done",
        "task": "Admin · Admin",
    },
    {
        "name": "Noah Castell",
        "emp_code": "EMP001",
        "email": "noah@credflow.app",
        "password": "Admin@123",
        "role": Role.ADMIN,
        "tint": "#f4c9b4",
        "state": "done",
        "task": "Admin · EMP001",
    },
    {
        "name": "Manager",
        "emp_code": "123",
        "email": "manager@credflow.app",
        "password": "MANAGER",
        "role": Role.ADMIN,
        "tint": "#cdeccf",
        "state": "done",
        "task": "Admin · 123",
    },
)


async def ensure_seeded_defaults(db: AsyncSession) -> list[dict]:
    """Idempotently seed default admin accounts and workspace settings."""
    created_users: list[dict] = []
    for entry in DEFAULT_SEED_USERS:
        result = await db.execute(
            select(User).where(
                or_(
                    func.lower(User.emp_code) == entry["emp_code"].lower(),
                    func.lower(User.email) == entry["email"].lower(),
                )
            )
        )
        if result.scalars().first() is None:
            db.add(
                User(
                    name=entry["name"],
                    emp_code=entry["emp_code"],
                    email=entry["email"],
                    password_hash=hash_password(entry["password"]),
                    role=entry["role"],
                    tint=entry["tint"],
                    state=entry["state"],
                    task=entry["task"],
                )
            )
            created_users.append(entry)

    result = await db.execute(select(WorkspaceSetting).where(WorkspaceSetting.id == 1))
    if result.scalars().first() is None:
        db.add(WorkspaceSetting(id=1))
    await db.commit()
    return created_users


async def seed() -> list[dict]:
    async with SessionLocal() as db:
        return await ensure_seeded_defaults(db)


if __name__ == "__main__":
    asyncio.run(seed())
