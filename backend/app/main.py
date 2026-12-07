from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import engine, SessionLocal
from app.models import Base, Role, User, WorkspaceSetting
from app.routers import auth, incentives, settings as settings_router, users
from app.security import hash_password

app_settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    async with SessionLocal() as db:
        from sqlalchemy import select

        result = await db.execute(select(User).where(User.emp_code == "EMP001"))
        if result.scalar_one_or_none() is None:
            db.add(User(name="Noah Castell", emp_code="EMP001", email="noah@credflow.app", password_hash=hash_password("Admin@123"), role=Role.ADMIN, tint="#f4c9b4", state="done", task="Admin · EMP001"))

        result = await db.execute(select(WorkspaceSetting).where(WorkspaceSetting.id == 1))
        if result.scalar_one_or_none() is None:
            db.add(WorkspaceSetting(id=1))
        await db.commit()

    yield


app = FastAPI(title=app_settings.app_name, version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=app_settings.cors_origin_list, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

app.include_router(auth.router, prefix="/api")
app.include_router(users.router, prefix="/api")
app.include_router(incentives.router, prefix="/api")
app.include_router(settings_router.router, prefix="/api")


@app.get("/api/health")
async def health():
    return {"status": "ok", "app": app_settings.app_name}
