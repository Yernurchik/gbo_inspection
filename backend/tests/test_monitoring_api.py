
import pytest
from sqlalchemy import select

from app.models.monitoring import Monitoring


PNG_CONTENT = b"\x89PNG\r\n\x1a\n" + b"monitoring-test-image"


async def create_branch(admin_client):
    response = await admin_client.post(
        "/api/branches",
        json={
            "name": "Тестовый филиал мониторинга",
            "city": "Алматы",
            "address": "Тестовый адрес",
            "status": "active",
        },
    )

    assert response.status_code == 201, response.text
    return response.json()["id"]


async def create_record(
    admin_client,
    branch_id,
    record_type,
    name,
    data,
):
    response = await admin_client.post(
        "/api/records",
        json={
            "branch_id": branch_id,
            "type": record_type,
            "name": name,
            "data": data,
        },
    )

    assert response.status_code == 201, response.text
    return response.json()["id"]


async def create_equipment(admin_client, branch_id, name):
    return await create_record(
        admin_client,
        branch_id,
        "equipment",
        name,
        {
            "kind": "measurement",
            "model": "Model X",
            "inventory": "INV-TEST-001",
            "serial": "SERIAL-TEST-001",
            "manufacturer": "Test Manufacturer",
            "status": "active",
        },
    )


async def create_room(admin_client, branch_id, name="Тестовый кабинет"):
    return await create_record(
        admin_client,
        branch_id,
        "room",
        name,
        {
            "floor": 2,
        },
    )


def monitoring_payload(equipment_id, room_id):
    return {
        "equipment_id": equipment_id,
        "room_id": room_id,
        "period": "2026-12",
        "condition": "good",
        "location": "Тестовый кабинет",
        "notes": "Автоматический тест мониторинга",
    }


def monitoring_files(content=PNG_CONTENT, filename="monitoring.png"):
    return [
        (
            "photos",
            (filename, content, "image/png"),
        )
    ]


@pytest.mark.asyncio
async def test_admin_can_create_monitoring_report(
    admin_client,
    db_session,
):
    branch_id = await create_branch(admin_client)

    equipment_id = await create_equipment(
        admin_client,
        branch_id,
        "Тестовый аппарат",
    )

    room_id = await create_room(admin_client, branch_id)

    response = await admin_client.post(
        "/api/monitoring",
        data={
            "data": __import__("json").dumps(
                monitoring_payload(equipment_id, room_id),
                ensure_ascii=False,
            )
        },
        files=monitoring_files(),
    )

    assert response.status_code == 201, response.text

    result = await db_session.execute(
        select(Monitoring).where(
            Monitoring.equipment_id == equipment_id,
            Monitoring.period == "2026-12",
        )
    )

    monitoring = result.scalar_one_or_none()

    assert monitoring is not None
    assert monitoring.room_id == room_id
    assert monitoring.branch_id == branch_id


@pytest.mark.asyncio
async def test_monitoring_requires_authentication(client):
    response = await client.post(
        "/api/monitoring",
        data={"data": "{}"},
        files=monitoring_files(),
    )

    assert response.status_code == 401


@pytest.mark.asyncio
async def test_monitoring_rejects_invalid_json(admin_client):
    response = await admin_client.post(
        "/api/monitoring",
        data={"data": "{invalid-json"},
        files=monitoring_files(),
    )

    assert response.status_code == 400


@pytest.mark.asyncio
async def test_monitoring_rejects_fake_photo(admin_client):
    branch_id = await create_branch(admin_client)

    equipment_id = await create_equipment(
        admin_client,
        branch_id,
        "Аппарат для проверки изображения",
    )

    room_id = await create_room(
        admin_client,
        branch_id,
        "Кабинет проверки изображения",
    )

    response = await admin_client.post(
        "/api/monitoring",
        data={
            "data": __import__("json").dumps(
                monitoring_payload(equipment_id, room_id),
                ensure_ascii=False,
            )
        },
        files=monitoring_files(
            content=b"not-an-image",
            filename="fake.png",
        ),
    )

    assert response.status_code == 400
    assert "фотографии" in response.json()["detail"].lower()


@pytest.mark.asyncio
async def test_monitoring_rejects_duplicate_report(admin_client):
    branch_id = await create_branch(admin_client)

    equipment_id = await create_equipment(
        admin_client,
        branch_id,
        "Аппарат для проверки дубликата",
    )

    room_id = await create_room(
        admin_client,
        branch_id,
        "Кабинет проверки дубликата",
    )

    payload = monitoring_payload(equipment_id, room_id)

    first_response = await admin_client.post(
        "/api/monitoring",
        data={
            "data": __import__("json").dumps(
                payload,
                ensure_ascii=False,
            )
        },
        files=monitoring_files(),
    )

    assert first_response.status_code == 201, first_response.text

    second_response = await admin_client.post(
        "/api/monitoring",
        data={
            "data": __import__("json").dumps(
                payload,
                ensure_ascii=False,
            )
        },
        files=monitoring_files(),
    )

    assert second_response.status_code == 409
