import pytest
from sqlalchemy import select

from app.core import storage
from app.models.file import FileModel


PDF_CONTENT = b"%PDF-1.4\nTest PDF document\n%%EOF"


async def create_room(admin_client):
    branch_response = await admin_client.post(
        "/api/branches",
        json={
            "name": "Филиал для файлов",
            "city": "Шымкент",
            "address": "Тестовая улица, 20",
            "status": "active",
        },
    )
    assert branch_response.status_code == 201

    branch_id = branch_response.json()["id"]

    record_response = await admin_client.post(
        "/api/records",
        json={
            "branch_id": branch_id,
            "type": "room",
            "name": "Кабинет для документов",
            "data": {},
        },
    )
    assert record_response.status_code == 201

    return branch_id, record_response.json()["id"]


@pytest.mark.asyncio
async def test_admin_can_upload_and_download_pdf(
    admin_client,
    db_session,
    monkeypatch,
    tmp_path,
):
    monkeypatch.setattr(storage, "UPLOAD_DIRECTORY", tmp_path)

    branch_id, record_id = await create_room(admin_client)

    upload_response = await admin_client.post(
        "/api/files",
        data={
            "owner_type": "record",
            "owner_id": record_id,
            "category": "contract",
            "expires": "2027-12-31",
        },
        files={
            "files": (
                "contract.pdf",
                PDF_CONTENT,
                "application/pdf",
            ),
        },
    )

    assert upload_response.status_code == 201
    assert upload_response.json()["count"] == 1

    result = await db_session.execute(
        select(FileModel).where(
            FileModel.owner_id == record_id
        )
    )
    saved_file = result.scalar_one()

    assert saved_file.branch_id == branch_id
    assert saved_file.name == "contract.pdf"
    assert saved_file.category == "contract"
    assert saved_file.mime == "application/pdf"
    assert saved_file.expires == "2027-12-31"
    assert saved_file.size == len(PDF_CONTENT)

    stored_path = tmp_path / saved_file.storage_name
    assert stored_path.is_file()
    assert stored_path.read_bytes() == PDF_CONTENT

    inline_response = await admin_client.get(
        f"/api/files/{saved_file.id}"
    )

    assert inline_response.status_code == 200
    assert inline_response.content == PDF_CONTENT
    assert inline_response.headers["content-type"] == "application/pdf"
    assert inline_response.headers["content-disposition"].startswith("inline")
    assert inline_response.headers["cache-control"] == "no-store"
    assert inline_response.headers["x-content-type-options"] == "nosniff"
    assert inline_response.headers["content-security-policy"] == "frame-ancestors 'none'"

    download_response = await admin_client.get(
        f"/api/files/{saved_file.id}?download"
    )

    assert download_response.status_code == 200
    assert download_response.content == PDF_CONTENT
    assert download_response.headers["content-disposition"].startswith(
        "attachment"
    )


@pytest.mark.asyncio
async def test_upload_rejects_fake_pdf(
    admin_client,
    monkeypatch,
    tmp_path,
):
    monkeypatch.setattr(storage, "UPLOAD_DIRECTORY", tmp_path)

    _, record_id = await create_room(admin_client)

    response = await admin_client.post(
        "/api/files",
        data={
            "owner_type": "record",
            "owner_id": record_id,
            "category": "contract",
        },
        files={
            "files": (
                "fake.pdf",
                b"This is not a PDF",
                "application/pdf",
            ),
        },
    )

    assert response.status_code == 400
    assert "Разрешены PDF" in response.json()["detail"]
    assert list(tmp_path.iterdir()) == []


@pytest.mark.asyncio
async def test_file_download_requires_authentication(
    client,
):
    response = await client.get("/api/files/nonexistent-file")

    assert response.status_code == 401


@pytest.mark.asyncio
async def test_upload_requires_authentication(
    client,
):
    response = await client.post(
        "/api/files",
        data={
            "owner_type": "record",
            "owner_id": "record",
            "category": "contract",
        },
        files={
            "files": (
                "contract.pdf",
                PDF_CONTENT,
                "application/pdf",
            ),
        },
    )

    assert response.status_code == 401
