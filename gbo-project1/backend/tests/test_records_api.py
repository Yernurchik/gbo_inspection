import pytest

from app.models.record import Record


async def create_branch(admin_client):
    response = await admin_client.post(
        "/api/branches",
        json={
            "name": "Филиал для тестов записей",
            "city": "Шымкент",
            "address": "Тестовая улица, 15",
            "status": "active",
        },
    )

    assert response.status_code == 201
    return response.json()["id"]


@pytest.mark.asyncio
async def test_admin_can_create_get_and_update_record(
    admin_client,
    db_session,
):
    branch_id = await create_branch(admin_client)

    payload = {
        "branch_id": branch_id,
        "type": "equipment",
        "name": "Тестовый аппарат",
        "data": {
            "kind": "measurement",
            "model": "Model X",
            "inventory": "TEST-001",
            "serial": "SERIAL-001",
            "manufacturer": "Test Manufacturer",
            "status": "active",
        },
    }

    create_response = await admin_client.post(
        "/api/records",
        json=payload,
    )

    assert create_response.status_code == 201

    created = create_response.json()

    assert created["id"]
    assert created["branch_id"] == branch_id
    assert created["type"] == "equipment"
    assert created["name"] == payload["name"]
    assert created["data"]["kind"] == "measurement"
    assert created["data"]["inventory"] == "TEST-001"
    assert created["data"]["manufacturer"] == "Test Manufacturer"
    assert created["archived"] is False

    record = await db_session.get(Record, created["id"])
    assert record is not None
    assert record.branch_id == branch_id

    get_response = await admin_client.get(
        f"/api/records/{created['id']}"
    )

    assert get_response.status_code == 200
    assert get_response.json()["data"]["inventory"] == "TEST-001"
    assert get_response.json()["data"]["kind"] == "measurement"

    update_response = await admin_client.patch(
        f"/api/records/{created['id']}",
        json={
            "name": "Обновлённый аппарат",
            "data": {
                "kind": "measurement",
                "model": "Model Y",
                "inventory": "TEST-001",
                "manufacturer": "Updated Manufacturer",
                "status": "active",
            },
            "archived": True,
        },
    )

    assert update_response.status_code == 200

    updated = update_response.json()

    assert updated["name"] == "Обновлённый аппарат"
    assert updated["data"]["manufacturer"] == "Updated Manufacturer"
    assert updated["archived"] is True

    await db_session.refresh(record)

    assert record.name == "Обновлённый аппарат"
    assert record.archived is True


@pytest.mark.asyncio
async def test_admin_can_list_records(admin_client):
    branch_id = await create_branch(admin_client)

    create_response = await admin_client.post(
        "/api/records",
        json={
            "branch_id": branch_id,
            "type": "room",
            "name": "Тестовый кабинет",
            "data": {"floor": 2},
        },
    )

    assert create_response.status_code == 201

    response = await admin_client.get("/api/records")

    assert response.status_code == 200

    records = response.json()

    assert any(
        item["id"] == create_response.json()["id"]
        for item in records
    )


@pytest.mark.asyncio
async def test_member_can_create_and_get_record_in_own_branch(
    member_client,
):
    response = await member_client.post(
        "/api/records",
        json={
            "branch_id": "test-member-branch-001",
            "type": "equipment",
            "name": "Оборудование сотрудника",
            "data": {
                "kind": "measurement",
                "inventory": "MEMBER-001",
                "status": "active",
            },
        },
    )

    assert response.status_code == 201

    record_id = response.json()["id"]

    get_response = await member_client.get(
        f"/api/records/{record_id}"
    )

    assert get_response.status_code == 200
    assert get_response.json()["name"] == "Оборудование сотрудника"

    list_response = await member_client.get("/api/records")

    assert list_response.status_code == 200
    assert all(
        item["branch_id"] == "test-member-branch-001"
        for item in list_response.json()
    )


@pytest.mark.asyncio
async def test_member_cannot_create_record_in_another_branch(
    member_client,
):
    response = await member_client.post(
        "/api/records",
        json={
            "branch_id": "another-branch",
            "type": "equipment",
            "name": "Чужое оборудование",
            "data": {},
        },
    )

    assert response.status_code == 403


@pytest.mark.asyncio
async def test_record_endpoints_require_authentication(client):
    responses = [
        await client.get("/api/records"),
        await client.get("/api/records/nonexistent-record"),
        await client.post(
            "/api/records",
            json={
                "branch_id": "branch",
                "type": "equipment",
                "name": "Без авторизации",
                "data": {},
            },
        ),
    ]

    assert all(response.status_code == 401 for response in responses)


@pytest.mark.asyncio
async def test_admin_can_delete_record_and_audit_actor(
    admin_client,
    db_session,
):
    from sqlalchemy import select

    from app.models.audit import Audit

    branch_id = await create_branch(admin_client)

    create_response = await admin_client.post(
        "/api/records",
        json={
            "branch_id": branch_id,
            "type": "equipment",
            "name": "Оборудование для удаления",
            "data": {
                "kind": "measurement",
                "inventory": "DELETE-001",
                "status": "active",
            },
        },
    )

    assert create_response.status_code == 201
    record_id = create_response.json()["id"]

    response = await admin_client.delete(
        f"/api/records/{record_id}"
    )

    assert response.status_code == 200
    assert response.json() == {"deleted": True}
    assert await db_session.get(Record, record_id) is None

    result = await db_session.execute(
        select(Audit).where(
            Audit.action == "record.delete",
            Audit.branch_id == branch_id,
        )
    )
    audit = result.scalar_one_or_none()

    assert audit is not None
    assert audit.actor == "Test Administrator"
    assert "Оборудование для удаления" in audit.description


@pytest.mark.asyncio
async def test_record_delete_is_blocked_when_monitoring_exists(
    admin_client,
    db_session,
):
    from datetime import datetime, timezone

    from app.models.monitoring import Monitoring

    branch_id = await create_branch(admin_client)

    equipment_response = await admin_client.post(
        "/api/records",
        json={
            "branch_id": branch_id,
            "type": "equipment",
            "name": "Оборудование с отчётом",
            "data": {
                "kind": "measurement",
                "inventory": "DELETE-002",
                "status": "active",
            },
        },
    )

    room_response = await admin_client.post(
        "/api/records",
        json={
            "branch_id": branch_id,
            "type": "room",
            "name": "Помещение для отчёта",
            "data": {},
        },
    )

    assert equipment_response.status_code == 201
    assert room_response.status_code == 201

    equipment_id = equipment_response.json()["id"]
    room_id = room_response.json()["id"]

    db_session.add(
        Monitoring(
            id="test-delete-monitoring",
            branch_id=branch_id,
            equipment_id=equipment_id,
            room_id=room_id,
            period="2026-12",
            location="Тестовая локация",
            condition="good",
            notes="Связанный отчёт",
            author_id=None,
            author_name="Автор отчёта",
            created_at=datetime.now(timezone.utc),
        )
    )
    await db_session.flush()

    response = await admin_client.delete(
        f"/api/records/{equipment_id}"
    )

    assert response.status_code == 409
    assert "связаны отчёты" in response.json()["detail"]

    assert await db_session.get(Record, equipment_id) is not None


@pytest.mark.asyncio
async def test_record_delete_is_blocked_when_files_exist(
    admin_client,
    db_session,
):
    from datetime import datetime, timezone

    from app.models.file import FileModel

    branch_id = await create_branch(admin_client)

    create_response = await admin_client.post(
        "/api/records",
        json={
            "branch_id": branch_id,
            "type": "equipment",
            "name": "Оборудование с документом",
            "data": {
                "kind": "measurement",
                "inventory": "DELETE-003",
                "status": "active",
            },
        },
    )

    assert create_response.status_code == 201
    record_id = create_response.json()["id"]

    db_session.add(
        FileModel(
            id="test-delete-file",
            branch_id=branch_id,
            owner_type="record",
            owner_id=record_id,
            name="Документ.pdf",
            category="other",
            expires="",
            mime="application/pdf",
            size=100,
            storage_name="test-delete-file.pdf",
            created_at=datetime.now(timezone.utc),
        )
    )
    await db_session.flush()

    response = await admin_client.delete(
        f"/api/records/{record_id}"
    )

    assert response.status_code == 409
    assert "прикреплены файлы" in response.json()["detail"]

    assert await db_session.get(Record, record_id) is not None


@pytest.mark.asyncio
async def test_member_cannot_delete_record_from_another_branch(
    member_client,
    db_session,
):
    from datetime import datetime, timezone

    from app.models.branch import Branch

    now = datetime.now(timezone.utc)

    branch = Branch(
        id="foreign-delete-branch",
        name="Чужой филиал",
        city="Шымкент",
        address="Тестовый адрес",
        status="active",
        created_at=now,
    )

    record = Record(
        id="foreign-delete-record",
        branch_id=branch.id,
        type="equipment",
        name="Чужое оборудование",
        data="{}",
        archived=False,
        created_at=now,
        updated_at=now,
    )

    db_session.add_all([branch, record])
    await db_session.flush()

    response = await member_client.delete(
        f"/api/records/{record.id}"
    )

    assert response.status_code == 403
    assert await db_session.get(Record, record.id) is not None
