import uuid
from collections.abc import AsyncIterator

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database import get_db
from app.main import app
from app.models import Base, Role, User
from app.security import hash_password


@pytest.fixture
async def client() -> AsyncIterator[AsyncClient]:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    users = [
        User(id=uuid.uuid4(), name="Test Admin", emp_code="ADM001", email="admin@example.com", password_hash=hash_password("AdminPass123!"), role=Role.ADMIN),
        User(id=uuid.uuid4(), name="Verifier One", emp_code="VER001", email="verifier@example.com", password_hash=hash_password("VerifierPass123!"), role=Role.VERIFIER),
        User(id=uuid.uuid4(), name="Partner One", emp_code="PAR001", email="partner@example.com", password_hash=hash_password("PartnerPass123!"), role=Role.PARTNER),
        User(id=uuid.uuid4(), name="Partner Two", emp_code="PAR002", email="partner2@example.com", password_hash=hash_password("PartnerTwoPass123!"), role=Role.PARTNER),
        User(id=uuid.uuid4(), name="Director One", emp_code="MD001", email="md@example.com", password_hash=hash_password("DirectorPass123!"), role=Role.MD),
        User(id=uuid.uuid4(), name="Accounts One", emp_code="ACC001", email="accounts@example.com", password_hash=hash_password("AccountsPass123!"), role=Role.ACCOUNTS),
        User(id=uuid.uuid4(), name="Recipient One", emp_code="USR001", email="user@example.com", password_hash=hash_password("UserPass123!"), role=Role.USER),
    ]
    async with session_factory() as session:
        session.add_all(users)
        await session.commit()

    async def override_get_db() -> AsyncIterator[AsyncSession]:
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as test_client:
        test_client.test_users = users
        yield test_client
    app.dependency_overrides.clear()
    await engine.dispose()


async def token_for(client: AsyncClient, email: str, password: str) -> str:
    response = await client.post("/api/auth/login", json={"identifier": email, "password": password})
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


def auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_health_and_authentication(client: AsyncClient) -> None:
    assert (await client.get("/api/health")).json()["status"] == "ok"
    assert (await client.get("/api/auth/me")).status_code == 401
    assert (await client.post("/api/auth/login", json={"identifier": "admin@test.local", "password": "wrong"})).status_code == 401

    token = await token_for(client, "admin@example.com", "AdminPass123!")
    me = await client.get("/api/auth/me", headers=auth(token))
    assert me.status_code == 200
    assert me.json()["role"] == "Admin"
    assert "password_hash" not in me.json()


@pytest.mark.asyncio
async def test_admin_user_management_and_role_permissions(client: AsyncClient) -> None:
    admin_token = await token_for(client, "admin@example.com", "AdminPass123!")
    user_token = await token_for(client, "user@example.com", "UserPass123!")

    assert (await client.get("/api/users", headers=auth(user_token))).status_code == 403
    listed = await client.get("/api/users", headers=auth(admin_token))
    assert listed.status_code == 200
    assert len(listed.json()) == 7

    created = await client.post("/api/users", headers=auth(admin_token), json={
        "name": "New Verifier", "emp_code": "VER002", "email": "verifier2@example.com",
        "role": "Verifier", "password": "NewVerifier123!",
    })
    assert created.status_code == 201, created.text
    user_id = created.json()["id"]
    assert (await client.patch(f"/api/users/{user_id}", headers=auth(admin_token), json={"name": "Updated Verifier"})).json()["name"] == "Updated Verifier"
    duplicate = await client.post("/api/users", headers=auth(admin_token), json={
        "name": "Duplicate", "emp_code": "VER002", "email": "duplicate@example.com",
        "role": "Verifier", "password": "NewVerifier123!",
    })
    assert duplicate.status_code == 409
    assert (await client.delete(f"/api/users/{user_id}", headers=auth(admin_token))).status_code == 204


@pytest.mark.asyncio
async def test_incentive_approval_flow_notifications_and_visibility(client: AsyncClient) -> None:
    admin_token = await token_for(client, "admin@example.com", "AdminPass123!")
    verifier_token = await token_for(client, "verifier@example.com", "VerifierPass123!")
    partner_token = await token_for(client, "partner@example.com", "PartnerPass123!")
    other_partner_token = await token_for(client, "partner2@example.com", "PartnerTwoPass123!")
    md_token = await token_for(client, "md@example.com", "DirectorPass123!")
    accounts_token = await token_for(client, "accounts@example.com", "AccountsPass123!")
    user_token = await token_for(client, "user@example.com", "UserPass123!")
    ids = {user.emp_code: str(user.id) for user in client.test_users}

    payload = {
        "client_name": "Test Loan", "recipient": "Recipient One", "partner": "Partner One",
        "incentive_type": "Daily Int", "amount": 500, "allocations": [{"dailyInterest": 500, "noOfDays": 10}],
        "recipient_id": ids["USR001"], "partner_id": ids["PAR001"],
    }
    created = await client.post("/api/incentives", headers=auth(admin_token), json=payload)
    assert created.status_code == 201, created.text
    item = created.json()
    incentive_id = item["id"]
    assert item["stage"] == "verifier_pending"
    assert item["request_code"].startswith("REQ-")
    assert (await client.post("/api/incentives", headers=auth(user_token), json=payload)).status_code == 403
    assert len((await client.get("/api/incentives", headers=auth(user_token))).json()) == 1
    assert len((await client.get("/api/incentives", headers=auth(partner_token))).json()) == 1
    assert len((await client.get("/api/incentives", headers=auth(verifier_token))).json()) == 1
    assert len((await client.get("/api/incentives", headers=auth(other_partner_token))).json()) == 0

    verifier_notes = await client.get("/api/incentives/notifications", headers=auth(verifier_token))
    assert verifier_notes.status_code == 200 and len(verifier_notes.json()) == 1
    notification_id = verifier_notes.json()[0]["id"]
    assert (await client.post(f"/api/incentives/notifications/{notification_id}/read", headers=auth(user_token))).status_code == 404
    assert (await client.post(f"/api/incentives/notifications/{notification_id}/read", headers=auth(verifier_token))).status_code == 204

    assert (await client.post(f"/api/incentives/{incentive_id}/decision", headers=auth(partner_token), json={"decision": "approved"})).status_code == 403
    verifier_decision = await client.post(f"/api/incentives/{incentive_id}/decision", headers=auth(verifier_token), json={"decision": "approved", "note": "Verified"})
    assert verifier_decision.status_code == 200, verifier_decision.text
    assert verifier_decision.json()["stage"] == "partner_pending"
    wrong_partner_decision = await client.post(f"/api/incentives/{incentive_id}/decision", headers=auth(other_partner_token), json={"decision": "approved"})
    assert wrong_partner_decision.status_code == 403
    partner_decision = await client.post(f"/api/incentives/{incentive_id}/decision", headers=auth(partner_token), json={"decision": "approved"})
    assert partner_decision.status_code == 200 and partner_decision.json()["stage"] == "md_pending"
    md_decision = await client.post(f"/api/incentives/{incentive_id}/decision", headers=auth(md_token), json={"decision": "approved"})
    assert md_decision.status_code == 200 and md_decision.json()["stage"] == "accounts_pending"
    paid = await client.post(f"/api/incentives/{incentive_id}/decision", headers=auth(accounts_token), json={"decision": "approved"})
    assert paid.status_code == 200
    assert paid.json()["stage"] == "accounts_paid"
    assert paid.json()["state"] == "paid"

    assert len((await client.get("/api/incentives", headers=auth(admin_token))).json()) == 1
    assert (await client.get("/api/incentives", headers=auth(user_token))).json()[0]["state"] == "paid"


@pytest.mark.asyncio
async def test_settings_and_incentive_admin_crud(client: AsyncClient) -> None:
    admin_token = await token_for(client, "admin@example.com", "AdminPass123!")
    user_token = await token_for(client, "user@example.com", "UserPass123!")
    assert (await client.get("/api/settings", headers=auth(user_token))).status_code == 403
    settings = await client.get("/api/settings", headers=auth(admin_token))
    assert settings.status_code == 200
    updated = await client.put("/api/settings", headers=auth(admin_token), json={
        "workspace_name": "Test Workspace", "accent": "#008855", "user_name": "Admin",
        "verifier_dispatch_mode": "immediately", "verifier_dispatch_day": 1, "verifier_dispatch_date": "",
    })
    assert updated.status_code == 200 and updated.json()["workspace_name"] == "Test Workspace"

    created = await client.post("/api/incentives", headers=auth(admin_token), json={
        "client_name": "CRUD Loan", "recipient": "Recipient One", "partner": "Partner One", "incentive_type": "Standard",
    })
    assert created.status_code == 201
    incentive_id = created.json()["id"]
    patched = await client.patch(f"/api/incentives/{incentive_id}", headers=auth(admin_token), json={"client_name": "Updated Loan"})
    assert patched.status_code == 200 and patched.json()["client_name"] == "Updated Loan"
    assert (await client.delete(f"/api/incentives/{incentive_id}", headers=auth(admin_token))).status_code == 204
    assert (await client.delete(f"/api/incentives/{incentive_id}", headers=auth(admin_token))).status_code == 404
