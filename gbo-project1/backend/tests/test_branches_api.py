
from datetime import datetime, timezone

import pytest
from sqlalchemy import select

from app.models.audit import Audit
from app.models.branch import Branch
from app.models.file import FileModel
from app.models.monitoring import Monitoring
from app.models.record import Record
from app.models.user import User


def now_utc():
    return datetime.now(timezone.utc)


async def create_branch(admin_client, name, address="Тестовая улица, 50"):
    response = await admin_client.post(
        "/api/branches",
        json={
            "name": name,
            "city": "Шымкент",
            "address": address,
            "status": "active",
        },
    )

    assert response.status_code == 201
    return response.json()["id"]


def create_record(record_id, branch_id, record_type, name, timestamp):
    return Record(
        id=record_id,
        branch_id=branch_id,
        type=record_type,
        name=name,
        data="{}",
        archived=False,
        created_at=timestamp,
        updated_at=timestamp,
    )


@pytest.mark.asyncio
async def test_admin_can_list_branches(admin_client):
    response = await admin_client.get("/api/branches")

    assert response.status_code == 200
    assert isinstance(response.json(), list)


@pytest.mark.asyncio
async def test_admin_can_create_branch(admin_client, db_session):
    payload = {
        "name": "Тестовый филиал",
        "city": "Шымкент",
        "address": "Тестовая улица, 10",
        "manager": "Тестовый менеджер",
        "phone": "+77000000000",
        "status": "active",
    }

    response = await admin_client.post(
        "/api/branches",
        json=payload,
    )

    assert response.status_code == 201

    data = response.json()

    assert data["name"] == payload["name"]
    assert data["city"] == payload["city"]
    assert data["status"] == "active"
    assert data["id"]

    branch = await db_session.get(Branch, data["id"])
    assert branch is not None

    result = await db_session.execute(
        select(Audit).where(
            Audit.branch_id == data["id"],
            Audit.action == "branch.create",
        )
    )
    audit = result.scalar_one_or_none()

    assert audit is not None
    assert audit.actor == "Test Administrator"
    assert "Тестовый филиал" in audit.description


@pytest.mark.asyncio
async def test_admin_cannot_create_branch_without_csrf(admin_client):
    admin_client.headers.pop("X-CSRF-Token", None)

    response = await admin_client.post(
        "/api/branches",
        json={
            "name": "CSRF Test",
            "city": "Шымкент",
            "address": "Test address",
            "status": "active",
        },
    )

    assert response.status_code == 403


@pytest.mark.asyncio
async def test_admin_can_update_branch_and_audit_it(
    admin_client,
    db_session,
):
    branch_id = await create_branch(
        admin_client,
        "Филиал до обновления",
        "Старая улица, 1",
    )

    response = await admin_client.patch(
        f"/api/branches/{branch_id}",
        json={
            "name": "Обновлённый филиал",
            "status": "active",
        },
    )

    assert response.status_code == 200
    assert response.json()["name"] == "Обновлённый филиал"
    assert response.json()["status"] == "active"

    branch = await db_session.get(Branch, branch_id)
    assert branch is not None
    assert branch.name == "Обновлённый филиал"

    result = await db_session.execute(
        select(Audit).where(
            Audit.branch_id == branch_id,
            Audit.action == "branch.update",
        )
    )
    audit = result.scalar_one_or_none()

    assert audit is not None
    assert audit.actor == "Test Administrator"
    assert "name" in audit.description
    assert "status" in audit.description


@pytest.mark.asyncio
async def test_admin_cannot_update_missing_branch(admin_client):
    response = await admin_client.patch(
        "/api/branches/nonexistent-test-branch",
        json={"name": "Новое имя"},
    )

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_admin_cannot_send_empty_branch_update(admin_client):
    branch_id = await create_branch(
        admin_client,
        "Филиал для пустого PATCH",
        "Тестовая улица, 2",
    )

    response = await admin_client.patch(
        f"/api/branches/{branch_id}",
        json={},
    )

    assert response.status_code == 400


@pytest.mark.asyncio
async def test_member_cannot_list_branches(member_client):
    response = await member_client.get("/api/branches")

    assert response.status_code == 403


@pytest.mark.asyncio
async def test_member_cannot_create_branch(member_client):
    response = await member_client.post(
        "/api/branches",
        json={
            "name": "Запрещённый филиал",
            "city": "Шымкент",
            "address": "Тестовая улица, 20",
            "status": "active",
        },
    )

    assert response.status_code == 403


@pytest.mark.asyncio
async def test_member_cannot_update_branch(member_client):
    response = await member_client.patch(
        "/api/branches/existing-test-branch",
        json={
            "name": "Изменённое название",
        },
    )

    assert response.status_code == 403


@pytest.mark.asyncio
async def test_admin_can_delete_empty_branch_and_audit_it(
    admin_client,
    db_session,
):
    branch_id = await create_branch(
        admin_client,
        "Точка для удаления",
    )

    response = await admin_client.delete(f"/api/branches/{branch_id}")

    assert response.status_code == 200
    assert response.json() == {"deleted": True}
    assert await db_session.get(Branch, branch_id) is None

    result = await db_session.execute(
        select(Audit).where(
            Audit.branch_id == branch_id,
            Audit.action == "branch.delete",
        )
    )
    audit = result.scalar_one()

    assert audit.actor == "Test Administrator"
    assert "Точка для удаления" in audit.description


@pytest.mark.asyncio
async def test_admin_cannot_delete_branch_with_users(
    admin_client,
    db_session,
):
    branch_id = await create_branch(
        admin_client,
        "Точка с пользователем",
        "Тестовая улица, 51",
    )

    db_session.add(
        User(
            id="branch-delete-user",
            email="branch-delete-user@example.com",
            username="branch-delete-user",
            name="Пользователь точки",
            password="not-used",
            role="member",
            branch_id=branch_id,
            active=True,
            created_at=now_utc(),
        )
    )
    await db_session.flush()

    response = await admin_client.delete(f"/api/branches/{branch_id}")

    assert response.status_code == 409
    assert "пользователи" in response.json()["detail"]
    assert await db_session.get(Branch, branch_id) is not None


@pytest.mark.asyncio
async def test_admin_cannot_delete_branch_with_records(
    admin_client,
    db_session,
):
    branch_id = await create_branch(
        admin_client,
        "Точка с записями",
    )

    timestamp = now_utc()

    db_session.add(
        create_record(
            "branch-delete-record",
            branch_id,
            "equipment",
            "Тестовое оборудование",
            timestamp,
        )
    )
    await db_session.flush()

    response = await admin_client.delete(f"/api/branches/{branch_id}")

    assert response.status_code == 409
    assert "записи" in response.json()["detail"]
    assert await db_session.get(Branch, branch_id) is not None


@pytest.mark.asyncio
async def test_admin_cannot_delete_branch_with_files(
    admin_client,
    db_session,
):
    branch_id = await create_branch(
        admin_client,
        "Точка с файлами",
    )

    db_session.add(
        FileModel(
            id="branch-delete-file",
            branch_id=branch_id,
            owner_type="branch",
            owner_id=branch_id,
            name="test-document.pdf",
            category="document",
            expires="",
            mime="application/pdf",
            size=1024,
            storage_name="branch-delete-test-document.pdf",
            created_at=now_utc(),
        )
    )
    await db_session.flush()

    response = await admin_client.delete(f"/api/branches/{branch_id}")

    assert response.status_code == 409
    assert "файлы" in response.json()["detail"]
    assert await db_session.get(Branch, branch_id) is not None


@pytest.mark.asyncio
async def test_admin_cannot_delete_branch_with_monitoring(
    admin_client,
    db_session,
):
    branch_id = await create_branch(
        admin_client,
        "Точка с мониторингом",
    )

    other_branch_id = await create_branch(
        admin_client,
        "Другая точка для оборудования",
        "Тестовая улица, 52",
    )

    timestamp = now_utc()

    db_session.add_all(
        [
            create_record(
                "branch-monitoring-equipment",
                other_branch_id,
                "equipment",
                "Тестовое оборудование",
                timestamp,
            ),
            create_record(
                "branch-monitoring-room",
                other_branch_id,
                "room",
                "Тестовое помещение",
                timestamp,
            ),
        ]
    )
    await db_session.flush()

    db_session.add(
        Monitoring(
            id="branch-delete-monitoring",
            branch_id=branch_id,
            equipment_id="branch-monitoring-equipment",
            room_id="branch-monitoring-room",
            period="2026-12",
            location="Тестовое помещение",
            condition="Исправно",
            notes="Тестовый отчёт",
            author_id=None,
            author_name="Тестовый автор",
            created_at=timestamp,
        )
    )
    await db_session.flush()

    response = await admin_client.delete(f"/api/branches/{branch_id}")

    assert response.status_code == 409
    assert "отчёты мониторинга" in response.json()["detail"]
    assert await db_session.get(Branch, branch_id) is not None


@pytest.mark.asyncio
async def test_member_cannot_delete_branch(member_client):
    response = await member_client.delete(
        "/api/branches/test-member-branch-001"
    )

    assert response.status_code == 403


@pytest.mark.asyncio
async def test_admin_cannot_delete_missing_branch(admin_client):
    response = await admin_client.delete(
        "/api/branches/nonexistent-test-branch"
    )

    assert response.status_code == 404
