from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import engine, SessionLocal
from app.models import Base
from app.routers import auth, incentives, push, settings as settings_router, users
from app.seed import ensure_seeded_defaults

app_settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    async with SessionLocal() as db:
        await ensure_seeded_defaults(db)

    yield


app = FastAPI(title=app_settings.app_name, version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=app_settings.cors_origin_list, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

app.include_router(auth.router, prefix="/api")
app.include_router(users.router, prefix="/api")
app.include_router(incentives.router, prefix="/api")
app.include_router(settings_router.router, prefix="/api")
app.include_router(push.router, prefix="/api")


@app.get("/api/health")
async def health():
    return {"status": "ok", "app": app_settings.app_name}
