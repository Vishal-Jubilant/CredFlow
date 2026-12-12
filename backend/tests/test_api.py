import io
import uuid
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from openpyxl import load_workbook
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database import get_db
from app.main import app
from app.models import Base, Role, User
from app.security import hash_password


@pytest_asyncio.fixture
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
    assert len((await client.get("/api/incentives", headers=auth(admin_token))).json()) == 1
    assert len((await client.get("/api/incentives", headers=auth(verifier_token))).json()) == 1
    assert len((await client.get("/api/incentives", headers=auth(user_token))).json()) == 1
    assert len((await client.get("/api/incentives", headers=auth(partner_token))).json()) == 0
    assert len((await client.get("/api/incentives", headers=auth(other_partner_token))).json()) == 0
    assert len((await client.get("/api/incentives", headers=auth(md_token))).json()) == 0
    assert len((await client.get("/api/incentives", headers=auth(accounts_token))).json()) == 0

    verifier_notes = await client.get("/api/incentives/notifications", headers=auth(verifier_token))
    assert verifier_notes.status_code == 200 and len(verifier_notes.json()) == 1
    notification_id = verifier_notes.json()[0]["id"]
    assert (await client.post(f"/api/incentives/notifications/{notification_id}/read", headers=auth(user_token))).status_code == 404
    assert (await client.post(f"/api/incentives/notifications/{notification_id}/read", headers=auth(verifier_token))).status_code == 204

    assert (await client.post(f"/api/incentives/{incentive_id}/decision", headers=auth(partner_token), json={"decision": "approved"})).status_code == 403
    verifier_decision = await client.post(f"/api/incentives/{incentive_id}/decision", headers=auth(verifier_token), json={"decision": "approved", "note": "Verified"})
    assert verifier_decision.status_code == 200, verifier_decision.text
    assert verifier_decision.json()["stage"] == "partner_pending"
    assert len((await client.get("/api/incentives", headers=auth(partner_token))).json()) == 1
    assert len((await client.get("/api/incentives", headers=auth(other_partner_token))).json()) == 0
    assert len((await client.get("/api/incentives", headers=auth(md_token))).json()) == 0
    assert len((await client.get("/api/incentives", headers=auth(accounts_token))).json()) == 0

    wrong_partner_decision = await client.post(f"/api/incentives/{incentive_id}/decision", headers=auth(other_partner_token), json={"decision": "approved"})
    assert wrong_partner_decision.status_code == 403
    partner_decision = await client.post(f"/api/incentives/{incentive_id}/decision", headers=auth(partner_token), json={"decision": "approved"})
    assert partner_decision.status_code == 200 and partner_decision.json()["stage"] == "md_pending"
    assert len((await client.get("/api/incentives", headers=auth(md_token))).json()) == 1
    assert len((await client.get("/api/incentives", headers=auth(accounts_token))).json()) == 0

    md_decision = await client.post(f"/api/incentives/{incentive_id}/decision", headers=auth(md_token), json={"decision": "approved"})
    assert md_decision.status_code == 200 and md_decision.json()["stage"] == "accounts_pending"
    assert len((await client.get("/api/incentives", headers=auth(accounts_token))).json()) == 1

    paid = await client.post(f"/api/incentives/{incentive_id}/decision", headers=auth(accounts_token), json={"decision": "approved"})
    assert paid.status_code == 200
    assert paid.json()["stage"] == "accounts_paid"
    assert paid.json()["state"] == "paid"

    assert len((await client.get("/api/incentives", headers=auth(admin_token))).json()) == 1
    assert (await client.get("/api/incentives", headers=auth(user_token))).json()[0]["state"] == "paid"

    # Declined item must stay invisible to all downstream roles.
    declined_res = await client.post("/api/incentives", headers=auth(admin_token), json=payload)
    declined_id = declined_res.json()["id"]
    await client.post(f"/api/incentives/{declined_id}/decision", headers=auth(verifier_token), json={"decision": "declined", "note": "Rejected at verification"})
    assert len((await client.get("/api/incentives", headers=auth(partner_token))).json()) == 1
    assert len((await client.get("/api/incentives", headers=auth(md_token))).json()) == 1
    assert len((await client.get("/api/incentives", headers=auth(accounts_token))).json()) == 1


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


@pytest.mark.asyncio
async def test_directory_case_insensitive_login_and_scheduled_dispatch(client: AsyncClient) -> None:
    emp_token = await token_for(client, "adm001", "AdminPass123!")
    user_token = await token_for(client, "usr001", "UserPass123!")

    directory = await client.get("/api/users/directory", headers=auth(user_token))
    assert directory.status_code == 200 and len(directory.json()) == 7

    me = await client.get("/api/auth/me", headers=auth(emp_token))
    assert me.status_code == 200
    assert (await client.delete(f"/api/users/{me.json()['id']}", headers=auth(emp_token))).status_code == 400

    await client.put("/api/settings", headers=auth(emp_token), json={
        "workspace_name": "CredFlow", "accent": "#1d7347", "user_name": "Test Admin",
        "verifier_dispatch_mode": "monthwise", "verifier_dispatch_day": 15, "verifier_dispatch_date": "",
    })
    scheduled = await client.post("/api/incentives", headers=auth(emp_token), json={
        "client_name": "Scheduled Deal", "recipient": "Recipient One", "partner": "Partner One",
        "incentive_type": "Daily Int", "amount": 10000, "reward_amount": 375, "rate_pct": 7.5,
        "daily_int_month": "December", "allocations": [{"id": "a1", "company": "JC", "principal": 10000, "dailyInterest": 500, "noOfDays": 10}],
    })
    assert scheduled.status_code == 201, scheduled.text
    data = scheduled.json()
    assert data["stage"] == "verifier_scheduled"
    assert data["state"] == "scheduled"
    assert data["approval"]["rewardAmount"] == 375
    assert data["approval"]["dailyIntMonth"] == "December"
    assert (await client.post("/api/incentives/notifications/read-all", headers=auth(user_token))).status_code == 204


@pytest.mark.asyncio
async def test_monthwise_dispatch_uses_disbursed_date_not_save_date(client: AsyncClient, monkeypatch: pytest.MonkeyPatch) -> None:
    from datetime import datetime, timezone
    from app.routers import incentives as incentives_router

    monkeypatch.setattr(incentives_router, "_utcnow", lambda: datetime(2026, 12, 9, 10, 0, 0, tzinfo=timezone.utc))

    admin_token = await token_for(client, "admin@example.com", "AdminPass123!")
    await client.put("/api/settings", headers=auth(admin_token), json={
        "workspace_name": "CredFlow", "accent": "#1d7347", "user_name": "Test Admin",
        "verifier_dispatch_mode": "monthwise", "verifier_dispatch_day": 15, "verifier_dispatch_date": "",
    })

    # Same-month disbursed date (yesterday 08-12-2026) -> schedules for 15-01-2027.
    dec_deal = await client.post("/api/incentives", headers=auth(admin_token), json={
        "client_name": "Dec Deal", "recipient": "Recipient One", "partner": "Partner One",
        "incentive_type": "Fresh - Own", "disbursed_date": "2026-12-08",
    })
    assert dec_deal.status_code == 201
    assert dec_deal.json()["stage"] == "verifier_scheduled"
    assert dec_deal.json()["approval"]["scheduledFor"] == "2027-01-15T00:00:00+00:00"

    # Past-month disbursed date (28-11-2026) created on 09-12-2026 -> schedules for THIS month's 15th (15-12-2026), NOT Jan 2027.
    nov_deal = await client.post("/api/incentives", headers=auth(admin_token), json={
        "client_name": "Nov Deal", "recipient": "Recipient One", "partner": "Partner One",
        "incentive_type": "Fresh - Own", "disbursed_date": "2026-11-28",
    })
    assert nov_deal.status_code == 201
    assert nov_deal.json()["stage"] == "verifier_scheduled"
    assert nov_deal.json()["approval"]["scheduledFor"] == "2026-12-15T00:00:00+00:00"

    # Earlier-month disbursed date (10-09-2026 -> Oct dispatch already passed relative to 09-12-2026) stays held as scheduled for manual dispatch.
    sep_deal = await client.post("/api/incentives", headers=auth(admin_token), json={
        "client_name": "Sep Deal", "recipient": "Recipient One", "partner": "Partner One",
        "incentive_type": "Fresh - Own", "disbursed_date": "2026-09-10",
    })
    assert sep_deal.status_code == 201
    assert sep_deal.json()["stage"] == "verifier_scheduled"
    assert sep_deal.json()["approval"]["scheduledFor"] is None
    assert sep_deal.json()["approval"]["pastSchedule"] is True

    verifier_token = await token_for(client, "verifier@example.com", "VerifierPass123!")
    assert len((await client.get("/api/incentives", headers=auth(verifier_token))).json()) == 0
    assert (
        await client.post("/api/incentives/dispatch-now", headers=auth(verifier_token), json={"incentive_ids": [sep_deal.json()["id"]]})
    ).status_code == 403

    dispatched = await client.post(
        "/api/incentives/dispatch-now",
        headers=auth(admin_token),
        json={"incentive_ids": [sep_deal.json()["id"], nov_deal.json()["id"]]},
    )
    assert dispatched.status_code == 200
    assert len(dispatched.json()) == 2
    assert all(row["stage"] == "verifier_pending" and row["state"] == "pending" for row in dispatched.json())

    # Verifier receives the 2 selected items, while Dec Deal remains scheduled for Jan 2027.
    assert len((await client.get("/api/incentives", headers=auth(verifier_token))).json()) == 2
    assert len((await client.get("/api/incentives/notifications", headers=auth(verifier_token))).json()) == 2


@pytest.mark.asyncio
async def test_web_push_subscription_lifecycle_and_dispatch(client: AsyncClient, monkeypatch: pytest.MonkeyPatch) -> None:
    import json
    from types import SimpleNamespace
    from app.routers import push as push_router

    monkeypatch.setattr(
        push_router,
        "get_settings",
        lambda: SimpleNamespace(
            vapid_public_key="BTestPublicKey123",
            vapid_private_key="TestPrivateKey123",
            vapid_subject="mailto:test@credflow.app",
        ),
    )

    delivered: list[dict] = []

    def fake_deliver(subscription_info: dict, payload_json: str, private_key: str, subject: str) -> int:
        delivered.append({
            "endpoint": subscription_info["endpoint"],
            "payload": json.loads(payload_json),
            "subject": subject,
        })
        return 201

    monkeypatch.setattr(push_router, "_deliver_webpush", fake_deliver)

    vapid_res = await client.get("/api/push/vapid-public-key")
    assert vapid_res.status_code == 200
    assert vapid_res.json() == {"public_key": "BTestPublicKey123", "enabled": True}

    assert (
        await client.post(
            "/api/push/subscribe",
            json={"endpoint": "https://push.example/sub1", "keys": {"p256dh": "k1", "auth": "a1"}},
        )
    ).status_code == 401

    admin_token = await token_for(client, "admin@example.com", "AdminPass123!")
    verifier_token = await token_for(client, "verifier@example.com", "VerifierPass123!")
    partner_token = await token_for(client, "partner@example.com", "PartnerPass123!")

    sub_payload = {
        "endpoint": "https://push.example/device-1",
        "keys": {"p256dh": "p256dh-key", "auth": "auth-secret"},
        "user_agent": "CredFlowTestBrowser",
    }
    assert (await client.post("/api/push/subscribe", headers=auth(verifier_token), json=sub_payload)).json() == {
        "subscribed": True
    }
    assert (await client.get("/api/push/status", headers=auth(verifier_token))).json() == {"subscribed": True}

    created = await client.post(
        "/api/incentives",
        headers=auth(admin_token),
        json={
            "client_name": "Push Alert Loan",
            "recipient": "Recipient One",
            "partner": "Partner One",
            "incentive_type": "Standard",
        },
    )
    assert created.status_code == 201
    assert len(delivered) == 1
    assert delivered[0]["endpoint"] == "https://push.example/device-1"
    assert "Push Alert Loan" in delivered[0]["payload"]["title"]
    assert delivered[0]["payload"]["badgeCount"] >= 1

    # Switching accounts on the same browser cleanly rebinds the endpoint to Partner.
    assert (await client.post("/api/push/subscribe", headers=auth(partner_token), json=sub_payload)).json() == {
        "subscribed": True
    }
    assert (await client.get("/api/push/status", headers=auth(verifier_token))).json() == {"subscribed": False}
    assert (await client.get("/api/push/status", headers=auth(partner_token))).json() == {"subscribed": True}

    assert (
        await client.post(
            "/api/push/unsubscribe",
            headers=auth(partner_token),
            json={"endpoint": "https://push.example/device-1"},
        )
    ).json() == {"subscribed": False}
    assert (await client.get("/api/push/status", headers=auth(partner_token))).json() == {"subscribed": False}


@pytest.mark.asyncio
async def test_admin_excel_exports(client: AsyncClient) -> None:
    admin_token = await token_for(client, "admin@example.com", "AdminPass123!")
    verifier_token = await token_for(client, "verifier@example.com", "VerifierPass123!")
    partner_token = await token_for(client, "partner@example.com", "PartnerPass123!")

    # Non-Admin roles are forbidden from exporting workbooks.
    assert (await client.post("/api/incentives/export", json={"report_type": "incentive_report"})).status_code == 401
    assert (
        await client.post(
            "/api/incentives/export",
            headers=auth(verifier_token),
            json={"report_type": "incentive_report"},
        )
    ).status_code == 403
    assert (
        await client.post(
            "/api/incentives/export",
            headers=auth(partner_token),
            json={"report_type": "pending_report"},
        )
    ).status_code == 403

    r1 = await client.post(
        "/api/incentives",
        headers=auth(admin_token),
        json={
            "client_name": "Ramuu",
            "recipient": "Ajith Kumar",
            "partner": "Partner One",
            "incentive_type": "Fresh - Partner",
            "disbursed_date": "2026-12-09",
            "amount": 100000,
            "rate_pct": 0.025,
            "allocations": [{"company": "ARDENT", "principal": 100000}],
        },
    )
    assert r1.status_code == 201, r1.text
    id1 = r1.json()["id"]

    r2 = await client.post(
        "/api/incentives",
        headers=auth(admin_token),
        json={
            "client_name": "Suriya",
            "recipient": "Ajith Kumar",
            "partner": "Partner One",
            "incentive_type": "Daily Int",
            "disbursed_date": "2026-12-09",
            "amount": 200000,
            "daily_int_month": "December",
            "allocations": [{"company": "ARDENT", "principal": 200000, "dailyInterest": 500, "noOfDays": 10}],
        },
    )
    assert r2.status_code == 201, r2.text
    id2 = r2.json()["id"]

    r3 = await client.post(
        "/api/incentives",
        headers=auth(admin_token),
        json={
            "client_name": "Deva Client",
            "recipient": "Deva",
            "partner": "Partner One",
            "incentive_type": "Fresh - Own",
            "disbursed_date": "2026-12-09",
            "amount": 50000,
            "rate_pct": 0.05,
            "allocations": [{"company": "SS", "principal": 50000}],
        },
    )
    assert r3.status_code == 201, r3.text
    id3 = r3.json()["id"]

    # Decline one extra record so Pending Report verifies exclusion of declined items.
    r4 = await client.post(
        "/api/incentives",
        headers=auth(admin_token),
        json={
            "client_name": "Declined Client",
            "recipient": "Deva",
            "partner": "Partner One",
            "incentive_type": "Ardent",
            "disbursed_date": "2026-12-09",
            "amount": 25000,
            "allocations": [{"company": "SS", "principal": 25000}],
        },
    )
    assert r4.status_code == 201, r4.text
    id4 = r4.json()["id"]
    dec_res = await client.post(
        f"/api/incentives/{id4}/decision",
        headers=auth(verifier_token),
        json={"decision": "declined", "note": "No match"},
    )
    assert dec_res.status_code == 200

    # 1. Incentive Report (multi-sheet per recipient with formulas & Grand Total box).
    inc_res = await client.post(
        "/api/incentives/export",
        headers=auth(admin_token),
        json={"report_type": "incentive_report", "incentive_ids": [id1, id2, id3]},
    )
    assert inc_res.status_code == 200
    assert inc_res.headers["content-type"].startswith(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    assert 'filename="Incentive_Report_' in inc_res.headers["content-disposition"]

    wb_inc = load_workbook(io.BytesIO(inc_res.content), data_only=False)
    assert wb_inc.sheetnames == ["Ajith Kumar", "Deva"]
    ws_ajith = wb_inc["Ajith Kumar"]
    assert ws_ajith["A1"].value == "AJITH KUMAR - 1,00,000"
    assert ws_ajith["A2"].fill.fgColor.rgb.endswith("00FFFF")
    assert [ws_ajith.cell(row=2, column=c).value for c in range(1, 7)] == [
        "S.No", "DATE", "NAME", "LOAN AMOUNT", "ARDENT", "CLIENT",
    ]
    assert ws_ajith["D4"].value == "=SUM(D3:D3)"
    assert ws_ajith["A7"].fill.fgColor.rgb.endswith("FFD966")
    assert ws_ajith["E8"].value == "=E3*0.00025"
    assert ws_ajith["F8"].value == "=SUM(E8:E8)"
    assert ws_ajith["C12"].value == "DAILY INTEREST"
    assert ws_ajith["E14"].value == 500
    assert ws_ajith["F14"].value == 10
    assert ws_ajith["G14"].value == 0.075
    assert ws_ajith["H19"].value == "=E19*F19*G19"
    assert ws_ajith["I19"].value == "=SUM(H19)"
    assert ws_ajith["L18"].value == "Grand total"
    assert ws_ajith["L18"].fill.fgColor.rgb.endswith("B4C6E7")
    assert ws_ajith["M19"].value == "=F9"
    assert ws_ajith["M20"].value == "=I20"
    assert ws_ajith["M21"].value == "=SUM(M19:M20)"

    # 2. Pending Report (single merged sheet excluding declined records).
    pend_res = await client.post(
        "/api/incentives/export",
        headers=auth(admin_token),
        json={"report_type": "pending_report", "incentive_ids": [id1, id2, id3, id4]},
    )
    assert pend_res.status_code == 200
    assert 'filename="Pending_Incentive_Report_' in pend_res.headers["content-disposition"]

    wb_pend = load_workbook(io.BytesIO(pend_res.content), data_only=False)
    assert wb_pend.sheetnames == ["Pending Incentives"]
    ws_p = wb_pend["Pending Incentives"]
    assert ws_p["A1"].fill.fgColor.rgb.endswith("1F4E78")
    assert [ws_p.cell(row=1, column=c).value for c in range(1, 10)] == [
        "S.No", "Loan Date", "Month", "Client Name", "Company Name", "Recipient", "Type", "Loan Amount", "Incentive",
    ]
    # Only 3 non-declined rows (Ramuu & Suriya both ARDENT -> E2:E3 merged, Deva Client -> SS at row 4).
    assert ws_p["D2"].value == "RAMUU"
    assert ws_p["D3"].value == "SURIYA"
    assert ws_p["C3"].value == "December"
    assert ws_p["D4"].value == "DEVA CLIENT"
    assert ws_p["A5"].value == "Total"
    assert ws_p["H5"].value == "=SUM(H2:H4)"
    assert ws_p["I5"].value == "=SUM(I2:I4)"
    merged = {str(rng) for rng in ws_p.merged_cells.ranges}
    assert "E2:E3" in merged
    assert "A5:G5" in merged

    # 3. Empty selection returns clean valid workbooks without failing.
    empty_res = await client.post(
        "/api/incentives/export",
        headers=auth(admin_token),
        json={"report_type": "pending_report", "incentive_ids": []},
    )
    assert empty_res.status_code == 200
    wb_empty = load_workbook(io.BytesIO(empty_res.content), data_only=False)
    assert wb_empty["Pending Incentives"]["A2"].value == "Total"


@pytest.mark.asyncio
async def test_verifier_allocation_edit_and_approve_flow(client: AsyncClient) -> None:
    admin_token = await token_for(client, "admin@example.com", "AdminPass123!")
    verifier_token = await token_for(client, "verifier@example.com", "VerifierPass123!")
    partner_token = await token_for(client, "partner@example.com", "PartnerPass123!")

    created = await client.post(
        "/api/incentives",
        headers=auth(admin_token),
        json={
            "client_name": "Lakshmi Pack",
            "recipient": "Recipient One",
            "partner": "Partner One",
            "incentive_type": "Fresh - Own",
            "amount": 100000,
            "rate_pct": 0.05,
            "reward_amount": 50.0,
            "disbursed_date": "2026-12-10",
            "allocations": [{"id": "a1", "company": "RE", "principal": 100000}],
        },
    )
    assert created.status_code == 201
    inc_id = created.json()["id"]

    # Non-verifier roles cannot call /verifier-edit.
    assert (
        await client.patch(
            f"/api/incentives/{inc_id}/verifier-edit",
            headers=auth(admin_token),
            json={"allocations": [{"id": "a1", "company": "RE", "principal": 200000}]},
        )
    ).status_code == 403

    # Unchanged allocations with approve=True forwards to Partner WITHOUT setting verifierEdit.
    created_unchanged = await client.post(
        "/api/incentives",
        headers=auth(admin_token),
        json={
            "client_name": "No Edit Client",
            "recipient": "Recipient One",
            "partner": "Partner One",
            "incentive_type": "Fresh - Own",
            "amount": 100000,
            "rate_pct": 0.05,
            "reward_amount": 50.0,
            "disbursed_date": "2026-12-10",
            "allocations": [{"id": "u1", "company": "RE", "principal": 100000}],
        },
    )
    unchanged_id = created_unchanged.json()["id"]
    unchanged_res = await client.patch(
        f"/api/incentives/{unchanged_id}/verifier-edit",
        headers=auth(verifier_token),
        json={"allocations": [{"id": "u1", "company": "RE", "principal": 100000}], "approve": True},
    )
    assert unchanged_res.status_code == 200
    assert unchanged_res.json()["stage"] == "partner_pending"
    assert unchanged_res.json()["approval"].get("verifierEdit") is None

    # Save Changes without approving keeps verifier_pending, updates totals/reward, and marks verifierEdit.
    saved = await client.patch(
        f"/api/incentives/{inc_id}/verifier-edit",
        headers=auth(verifier_token),
        json={
            "allocations": [
                {"id": "a1", "company": "RE", "principal": 150000},
                {"id": "a2", "company": "ACE", "principal": 50000},
            ],
            "approve": False,
        },
    )
    assert saved.status_code == 200
    saved_body = saved.json()
    assert saved_body["stage"] == "verifier_pending"
    assert saved_body["amount"] == 200000.0
    assert saved_body["approval"]["rewardAmount"] == 100.0
    assert saved_body["approval"]["verifierEdit"]["by"]["name"] == "Verifier One"

    # Save & Approve forwards to Partner and preserves verifierEdit marker.
    approved = await client.patch(
        f"/api/incentives/{inc_id}/verifier-edit",
        headers=auth(verifier_token),
        json={
            "allocations": [
                {"id": "a1", "company": "RE", "principal": 200000},
                {"id": "a2", "company": "ACE", "principal": 100000},
            ],
            "approve": True,
        },
    )
    assert approved.status_code == 200
    approved_body = approved.json()
    assert approved_body["stage"] == "partner_pending"
    assert approved_body["amount"] == 300000.0
    assert approved_body["approval"]["rewardAmount"] == 150.0
    assert approved_body["approval"]["verifierAction"]["decision"] == "approved"
    assert approved_body["approval"]["verifierEdit"]["by"]["name"] == "Verifier One"

    # Once forwarded to Partner, Verifier can no longer edit that request.
    assert (
        await client.patch(
            f"/api/incentives/{inc_id}/verifier-edit",
            headers=auth(verifier_token),
            json={"allocations": [{"id": "a1", "company": "RE", "principal": 1000}]},
        )
    ).status_code == 403

    # Assigned Partner sees the edited record and its updated totals/marker.
    partner_items = (await client.get("/api/incentives", headers=auth(partner_token))).json()
    partner_item = next(row for row in partner_items if row["id"] == inc_id)
    assert partner_item["amount"] == 300000.0
    assert partner_item["approval"]["verifierEdit"]["by"]["name"] == "Verifier One"


@pytest.mark.asyncio
async def test_seed_creates_default_admin_login_idempotently() -> None:
    from sqlalchemy import select
    from app.seed import ensure_seeded_defaults

    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async def override_get_db() -> AsyncIterator[AsyncSession]:
        async with session_factory() as session:
            yield session

    async with session_factory() as session:
        created_first = await ensure_seeded_defaults(session)
        assert any(u["emp_code"] == "Admin" and u["role"] == Role.ADMIN for u in created_first)
        created_second = await ensure_seeded_defaults(session)
        assert created_second == []
        admins = (await session.execute(select(User).where(User.emp_code == "Admin"))).scalars().all()
        assert len(admins) == 1
        assert admins[0].role == Role.ADMIN

    app.dependency_overrides[get_db] = override_get_db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as test_client:
            res_emp = await test_client.post("/api/auth/login", json={"identifier": "Admin", "password": "Admin@123"})
            assert res_emp.status_code == 200, res_emp.text
            me = await test_client.get("/api/auth/me", headers=auth(res_emp.json()["access_token"]))
            assert me.status_code == 200
            assert me.json()["role"] == "Admin"
            assert me.json()["emp_code"] == "Admin"

            res_email = await test_client.post("/api/auth/login", json={"identifier": "admin@credflow.app", "password": "Admin@123"})
            assert res_email.status_code == 200
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()


def test_ensure_env_file_generates_secret_and_vapid_keys(tmp_path, monkeypatch: pytest.MonkeyPatch) -> None:
    import sys
    from pathlib import Path
    from py_vapid import Vapid

    repo_root = str(Path(__file__).resolve().parents[2])
    if repo_root not in sys.path:
        sys.path.insert(0, repo_root)
    import start

    env_path = tmp_path / ".env"
    monkeypatch.setattr(start, "ENV_FILE", env_path)

    # 1. Fresh creation generates SECRET_KEY and valid VAPID keys.
    start._ensure_env_file()
    created_map = start._parse_env_map(env_path.read_text(encoding="utf-8").splitlines())
    assert created_map["SECRET_KEY"] and created_map["SECRET_KEY"] != "change-this-in-production"
    assert len(created_map["VAPID_PUBLIC_KEY"]) == 87
    assert len(created_map["VAPID_PRIVATE_KEY"]) == 43
    assert created_map["VAPID_SUBJECT"] == "mailto:admin@credflow.app"
    Vapid.from_string(created_map["VAPID_PRIVATE_KEY"])

    # 2. Repeated run leaves existing keys untouched.
    original_content = env_path.read_text(encoding="utf-8")
    start._ensure_env_file()
    assert env_path.read_text(encoding="utf-8") == original_content

    # 3. Existing .env missing VAPID keys backfills them without altering DATABASE_URL.
    env_path.write_text(
        "SECRET_KEY=custom-secret\nDATABASE_URL=postgresql+asyncpg://postgres:1234@localhost:5432/credflow\n",
        encoding="utf-8",
    )
    start._ensure_env_file()
    backfilled = start._parse_env_map(env_path.read_text(encoding="utf-8").splitlines())
    assert backfilled["SECRET_KEY"] == "custom-secret"
    assert backfilled["DATABASE_URL"] == "postgresql+asyncpg://postgres:1234@localhost:5432/credflow"
    assert len(backfilled["VAPID_PUBLIC_KEY"]) == 87
    assert len(backfilled["VAPID_PRIVATE_KEY"]) == 43
    assert backfilled["VAPID_SUBJECT"] == "mailto:admin@credflow.app"


@pytest.mark.asyncio
async def test_validation_concurrency_partner_recreation_and_export_ordering(client: AsyncClient, tmp_path) -> None:
    import asyncio
    from datetime import datetime, timedelta, timezone
    from sqlalchemy import func, select
    from app.models import Incentive, IncentiveStage, Notification

    admin_token = await token_for(client, "admin@example.com", "AdminPass123!")
    verifier_token = await token_for(client, "verifier@example.com", "VerifierPass123!")
    partner_token = await token_for(client, "partner@example.com", "PartnerPass123!")
    md_token = await token_for(client, "md@example.com", "DirectorPass123!")
    accounts_token = await token_for(client, "accounts@example.com", "AccountsPass123!")

    # 1. Whitespace user create/update rejected before DB write (no 500 corrupt rows).
    ws_create = await client.post("/api/users", headers=auth(admin_token), json={
        "name": "   ", "emp_code": "   ", "email": "ws@example.com", "role": "User", "password": "        ",
    })
    assert ws_create.status_code == 422
    assert (await client.get("/api/users", headers=auth(admin_token))).status_code == 200

    usr = next(u for u in client.test_users if u.emp_code == "USR001")
    ws_patch = await client.patch(f"/api/users/{usr.id}", headers=auth(admin_token), json={"name": "  ", "emp_code": ""})
    assert ws_patch.status_code == 422

    # 2. Settings day bounds & negative/blank incentive payloads rejected with 422.
    assert (await client.put("/api/settings", headers=auth(admin_token), json={
        "workspace_name": "CredFlow", "accent": "#1d7347", "user_name": "Admin",
        "verifier_dispatch_mode": "monthwise", "verifier_dispatch_day": 99, "verifier_dispatch_date": "",
    })).status_code == 422
    assert (await client.post("/api/incentives", headers=auth(admin_token), json={
        "client_name": "   ", "recipient": "Recipient One", "partner": "Partner One",
        "incentive_type": "Fresh - Own", "amount": -10,
    })).status_code == 422

    # 3. Paid / approved incentives cannot be mutated via PATCH /api/incentives/{id}.
    paid_deal = (await client.post("/api/incentives", headers=auth(admin_token), json={
        "client_name": "Paid Protected", "recipient": "Recipient One", "partner": "Partner One",
        "incentive_type": "Fresh - Own", "amount": 50000, "disbursed_date": "2026-12-05",
        "allocations": [{"id": "p1", "company": "JC", "principal": 50000}],
    })).json()
    pid = paid_deal["id"]
    await client.post(f"/api/incentives/{pid}/decision", headers=auth(verifier_token), json={"decision": "approved"})
    assert (await client.patch(f"/api/incentives/{pid}", headers=auth(admin_token), json={"amount": 999999})).status_code == 403
    await client.post(f"/api/incentives/{pid}/decision", headers=auth(partner_token), json={"decision": "approved"})
    await client.post(f"/api/incentives/{pid}/decision", headers=auth(md_token), json={"decision": "approved"})
    await client.post(f"/api/incentives/{pid}/decision", headers=auth(accounts_token), json={"decision": "approved"})
    assert (await client.patch(f"/api/incentives/{pid}", headers=auth(admin_token), json={"client_name": "Tampered"})).status_code == 403

    # 4. Recreating a deleted Partner keeps pending deals assigned to that name visible.
    temp_partner = (await client.post("/api/users", headers=auth(admin_token), json={
        "name": "Temp Partner", "emp_code": "TMPPAR1", "email": "tmppar1@example.com",
        "role": "Partner", "password": "Password123!",
    })).json()
    tp_deal = (await client.post("/api/incentives", headers=auth(admin_token), json={
        "client_name": "Reassign Deal", "recipient": "Recipient One", "partner": "Temp Partner",
        "incentive_type": "Fresh - Own", "amount": 10000, "disbursed_date": "2026-11-30",
        "partner_id": temp_partner["id"], "allocations": [{"id": "t1", "company": "JC", "principal": 10000}],
    })).json()
    await client.post(f"/api/incentives/{tp_deal['id']}/decision", headers=auth(verifier_token), json={"decision": "approved"})
    assert (await client.delete(f"/api/users/{temp_partner['id']}", headers=auth(admin_token))).status_code == 204
    await client.post("/api/users", headers=auth(admin_token), json={
        "name": "Temp Partner", "emp_code": "TMPPAR2", "email": "tmppar2@example.com",
        "role": "Partner", "password": "Password123!",
    })
    tp2_token = await token_for(client, "TMPPAR2", "Password123!")
    tp2_visible = (await client.get("/api/incentives", headers=auth(tp2_token))).json()
    assert any(row["id"] == tp_deal["id"] for row in tp2_visible)

    # 5. Pending Report sorts same-company rows chronologically (25-11-2026 before 30-11-2026).
    await client.post("/api/incentives", headers=auth(admin_token), json={
        "client_name": "Earlier Deal", "recipient": "Recipient One", "partner": "Partner One",
        "incentive_type": "Fresh - Own", "amount": 20000, "disbursed_date": "2026-11-25",
        "allocations": [{"id": "e1", "company": "JC", "principal": 20000}],
    })
    pend_res = await client.post("/api/incentives/export", headers=auth(admin_token), json={"report_type": "pending_report"})
    assert pend_res.status_code == 200
    ws_p = load_workbook(io.BytesIO(pend_res.content), data_only=False)["Pending Incentives"]
    dates = [ws_p.cell(row=r, column=2).value for r in range(2, ws_p.max_row)]
    assert dates == ["25-11-2026", "30-11-2026"]

    # 6. Concurrent list + notifications fetch on multi-connection DB releases due scheduled item with 1 notification.
    db_path = tmp_path / "race.db"
    race_engine = create_async_engine(f"sqlite+aiosqlite:///{db_path}")
    async with race_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    race_sf = async_sessionmaker(race_engine, class_=AsyncSession, expire_on_commit=False)
    due_id = uuid.uuid4()
    past_due = (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat()
    async with race_sf() as session:
        session.add(User(
            id=uuid.uuid4(), name="Race Verifier", emp_code="RVER1", email="racever@example.com",
            password_hash=hash_password("VerifierPass123!"), role=Role.VERIFIER,
        ))
        session.add(Incentive(
            id=due_id, request_code="REQ-RACE-1", client_name="Chrono Deal",
            recipient="Recipient One", partner="Partner One", incentive_type="Fresh - Own",
            amount=20000, disbursed_date="2026-11-25", state="scheduled",
            stage=IncentiveStage.VERIFIER_SCHEDULED,
            allocations=[{"id": "r1", "company": "JC", "principal": 20000}],
            approval={"flowVersion": 2, "stage": "verifier_scheduled", "scheduledFor": past_due, "createdBy": {"id": "race-admin", "name": "Test Admin"}},
        ))
        await session.commit()

    prev_override = app.dependency_overrides.get(get_db)

    async def race_get_db() -> AsyncIterator[AsyncSession]:
        async with race_sf() as session:
            yield session

    app.dependency_overrides[get_db] = race_get_db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as race_client:
            rv_tok = await token_for(race_client, "racever@example.com", "VerifierPass123!")
            r_list, r_notes = await asyncio.gather(
                race_client.get("/api/incentives", headers=auth(rv_tok)),
                race_client.get("/api/incentives/notifications", headers=auth(rv_tok)),
            )
            assert r_list.status_code == 200 and r_notes.status_code == 200
            assert len(r_list.json()) == 1
        async with race_sf() as session:
            cnt = (await session.execute(select(func.count(Notification.id)).where(Notification.incentive_id == due_id))).scalar_one()
            assert cnt == 1
    finally:
        if prev_override is not None:
            app.dependency_overrides[get_db] = prev_override
        await race_engine.dispose()
