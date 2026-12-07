import asyncio
from sqlalchemy import select

from app.database import SessionLocal
from app.models import Role, User, WorkspaceSetting
from app.security import hash_password


async def seed():
    async with SessionLocal() as db:
        result = await db.execute(select(User).where(User.emp_code == "EMP001"))
        if result.scalar_one_or_none() is None:
            db.add(User(name="Noah Castell", emp_code="EMP001", email="noah@credflow.app", password_hash=hash_password("Admin@123"), role=Role.ADMIN, tint="#f4c9b4", state="done", task="Admin · EMP001"))
        result = await db.execute(select(WorkspaceSetting).where(WorkspaceSetting.id == 1))
        if result.scalar_one_or_none() is None:
            db.add(WorkspaceSetting(id=1))
        await db.commit()


if __name__ == "__main__":
    asyncio.run(seed())
