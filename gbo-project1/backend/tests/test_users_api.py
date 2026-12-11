import pytest
from datetime import datetime, timezone

from sqlalchemy import select

from app.core.security import password_matches
from app.models.audit import Audit
from app.models.branch import Branch
from app.models.user import User
from app.models.session import Session


async def create_target_member(db_session):
    now = datetime.now(timezone.utc)

    branch = Branch(
        id="patch-test-branch",
        name="Филиал для PATCH",
        city="Шымкент",
        address="Тестовая улица, 40",
        manager="Тестовый менеджер",
        phone="+77000000000",
        status="active",
        created_at=now,
    )

    user = User(
        id="patch-test-member",
        email="patch-test-member@example.com",
        username="patch-test-member",
        name="Patch Test Member",
        password="not-used-in-auth-tests",
        role="member",
        branch_id=branch.id,
        active=True,
        created_at=now,
    )

    db_session.add(branch)
    db_session.add(user)
    await db_session.flush()

    session = Session(
        token="patch-test-session-token",
        user_id=user.id,
        csrf="patch-test-csrf",
        expires=9999999999999,
    )

    db_session.add(session)
    await db_session.flush()

    return user


@pytest.mark.asyncio
async def test_admin_can_list_users(admin_client):
    response = await admin_client.get("/api/users")

    assert response.status_code == 200
    assert isinstance(response.json(), list)

    assert any(
        item["email"] == "test-admin@example.com"
        for item in response.json()
    )


@pytest.mark.asyncio
async def test_admin_can_create_member_and_audit_it(
    admin_client,
    db_session,
):
    branch = Branch(
        id="test-users-branch-001",
        name="Филиал для Users API",
        city="Шымкент",
        address="Тестовая улица, 30",
        manager="Тестовый менеджер",
        phone="+77000000000",
        status="active",
        created_at=__import__("datetime").datetime.now(
            __import__("datetime").timezone.utc
        ),
    )

    db_session.add(branch)
    await db_session.flush()

    payload = {
        "email": "new-member@example.com",
        "username": "NewMember",
        "name": "Новый сотрудник",
        "password": "StrongTestPassword123",
        "role": "member",
        "branch_id": branch.id,
    }

    response = await admin_client.post(
        "/api/users",
        json=payload,
    )

    assert response.status_code == 201

    data = response.json()

    assert data["email"] == "new-member@example.com"
    assert data["username"] == "newmember"
    assert data["name"] == "Новый сотрудник"
    assert data["role"] == "member"
    assert data["branch_id"] == branch.id
    assert data["active"] is True
    assert "password" not in data

    created_user = await db_session.get(User, data["id"])

    assert created_user is not None
    assert created_user.password != payload["password"]
    assert password_matches(
        payload["password"],
        created_user.password,
    )

    result = await db_session.execute(
        select(Audit).where(
            Audit.action == "user.create",
            Audit.branch_id == branch.id,
        )
    )

    audit = result.scalar_one_or_none()

    assert audit is not None
    assert audit.actor == "Test Administrator"
    assert "new-member@example.com" in audit.description


@pytest.mark.asyncio
async def test_admin_cannot_create_member_without_branch(admin_client):
    response = await admin_client.post(
        "/api/users",
        json={
            "email": "no-branch@example.com",
            "username": "no-branch",
            "name": "Без филиала",
            "password": "StrongTestPassword123",
            "role": "member",
        },
    )

    assert response.status_code == 400


@pytest.mark.asyncio
async def test_admin_cannot_create_member_with_nonexistent_branch(
    admin_client,
):
    response = await admin_client.post(
        "/api/users",
        json={
            "email": "missing-branch@example.com",
            "username": "missing-branch",
            "name": "Несуществующий филиал",
            "password": "StrongTestPassword123",
            "role": "member",
            "branch_id": "branch-does-not-exist",
        },
    )

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_admin_cannot_create_duplicate_email(
    admin_client,
    admin_user,
):
    response = await admin_client.post(
        "/api/users",
        json={
            "email": admin_user.email,
            "username": "duplicate-email",
            "name": "Дубликат Email",
            "password": "StrongTestPassword123",
            "role": "admin",
        },
    )

    assert response.status_code == 409


@pytest.mark.asyncio
async def test_member_cannot_list_users(member_client):
    response = await member_client.get("/api/users")

    assert response.status_code == 403


@pytest.mark.asyncio
async def test_member_cannot_create_users(member_client):
    response = await member_client.post(
        "/api/users",
        json={
            "email": "forbidden@example.com",
            "username": "forbidden",
            "name": "Запрещённый пользователь",
            "password": "StrongTestPassword123",
            "role": "member",
            "branch_id": "test-member-branch-001",
        },
    )

    assert response.status_code == 403


@pytest.mark.asyncio
async def test_member_cannot_update_users(member_client):
    response = await member_client.patch(
        "/api/users/test-member-001",
        json={"active": False},
    )

    assert response.status_code == 403


@pytest.mark.asyncio
async def test_admin_cannot_update_another_admin(
    admin_client,
    admin_user,
):
    response = await admin_client.patch(
        f"/api/users/{admin_user.id}",
        json={"active": False},
    )

    assert response.status_code == 403


@pytest.mark.asyncio
async def test_admin_cannot_update_nonexistent_user(admin_client):
    response = await admin_client.patch(
        "/api/users/user-does-not-exist",
        json={"active": False},
    )

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_admin_cannot_send_empty_user_update(admin_client, db_session):
    target = await create_target_member(db_session)
    response = await admin_client.patch(
        f"/api/users/{target.id}",
        json={},
    )

    assert response.status_code == 400


@pytest.mark.parametrize(
    "field,value",
    [
        ("email", "changed@example.com"),
        ("name", "Новое имя"),
        ("role", "admin"),
        ("branch_id", "another-branch"),
    ],
)
@pytest.mark.asyncio
async def test_admin_cannot_update_forbidden_user_fields(
    admin_client,
    db_session,
    field,
    value,
):
    target = await create_target_member(db_session)
    response = await admin_client.patch(
        f"/api/users/{target.id}",
        json={field: value},
    )

    assert response.status_code == 400


@pytest.mark.asyncio
async def test_admin_can_update_username_and_audit_it(
    admin_client,
    db_session,
):
    target = await create_target_member(db_session)

    response = await admin_client.patch(
        f"/api/users/{target.id}",
        json={"username": "  NewUserName  "},
    )

    assert response.status_code == 200
    assert response.json()["username"] == "newusername"
    assert "password" not in response.json()

    await db_session.refresh(target)
    assert target.username == "newusername"

    result = await db_session.execute(
        select(Audit).where(
            Audit.action == "user.username.update",
            Audit.branch_id == target.branch_id,
        )
    )
    audit = result.scalar_one_or_none()

    assert audit is not None
    assert audit.actor == "Test Administrator"


@pytest.mark.asyncio
async def test_admin_cannot_update_username_to_duplicate(
    admin_client,
    db_session,
):
    target = await create_target_member(db_session)

    another_user = User(
        id="another-patch-member",
        email="another-patch-member@example.com",
        username="taken-name",
        name="Another Member",
        password="not-used",
        role="member",
        branch_id=target.branch_id,
        active=True,
        created_at=datetime.now(timezone.utc),
    )
    db_session.add(another_user)
    await db_session.flush()

    response = await admin_client.patch(
        f"/api/users/{target.id}",
        json={"username": "taken-name"},
    )

    assert response.status_code == 409


@pytest.mark.asyncio
async def test_admin_can_change_password_and_revoke_sessions(
    admin_client,
    db_session,
):
    target = await create_target_member(db_session)
    new_password = "NewStrongPassword456"

    response = await admin_client.patch(
        f"/api/users/{target.id}",
        json={"password": new_password},
    )

    assert response.status_code == 200
    assert "password" not in response.json()

    await db_session.refresh(target)

    assert target.password != new_password
    assert password_matches(new_password, target.password)

    sessions = await db_session.execute(
        select(Session).where(Session.user_id == target.id)
    )
    assert sessions.scalars().all() == []

    result = await db_session.execute(
        select(Audit).where(
            Audit.action == "user.password.update",
            Audit.branch_id == target.branch_id,
        )
    )
    audit = result.scalar_one_or_none()

    assert audit is not None
    assert audit.actor == "Test Administrator"


@pytest.mark.asyncio
async def test_admin_can_deactivate_user_and_revoke_sessions(
    admin_client,
    db_session,
):
    target = await create_target_member(db_session)

    response = await admin_client.patch(
        f"/api/users/{target.id}",
        json={"active": False},
    )

    assert response.status_code == 200
    assert response.json()["active"] is False

    await db_session.refresh(target)
    assert target.active is False

    sessions = await db_session.execute(
        select(Session).where(Session.user_id == target.id)
    )
    assert sessions.scalars().all() == []

    result = await db_session.execute(
        select(Audit).where(
            Audit.action == "user.status.update",
            Audit.branch_id == target.branch_id,
        )
    )
    audit = result.scalar_one_or_none()

    assert audit is not None
    assert audit.actor == "Test Administrator"
    assert "отключён" in audit.description


@pytest.mark.asyncio
async def test_user_service_delete_removes_user_sessions_and_creates_audit(
    db_session,
):
    from app.services.user import UserService

    target = await create_target_member(db_session)
    service = UserService(db_session)

    deleted = await service.delete(
        target.id,
        actor="Test Administrator",
    )

    assert deleted is True

    user_result = await db_session.execute(
        select(User).where(User.id == target.id)
    )
    assert user_result.scalar_one_or_none() is None

    session_result = await db_session.execute(
        select(Session).where(Session.user_id == target.id)
    )
    assert session_result.scalars().all() == []

    audit_result = await db_session.execute(
        select(Audit).where(
            Audit.action == "user.delete",
            Audit.branch_id == target.branch_id,
        )
    )
    audit = audit_result.scalar_one_or_none()

    assert audit is not None
    assert audit.actor == "Test Administrator"
    assert target.email in audit.description


@pytest.mark.asyncio
async def test_user_service_cannot_delete_admin(
    db_session,
    admin_user,
):
    from app.services.user import UserService

    service = UserService(db_session)

    with pytest.raises(ValueError, match="администратора"):
        await service.delete(
            admin_user.id,
            actor="Test Administrator",
        )

    result = await db_session.execute(
        select(User).where(User.id == admin_user.id)
    )
    assert result.scalar_one_or_none() is not None


@pytest.mark.asyncio
async def test_user_service_delete_returns_false_for_missing_user(
    db_session,
):
    from app.services.user import UserService

    service = UserService(db_session)

    deleted = await service.delete(
        "nonexistent-user-id",
        actor="Test Administrator",
    )

    assert deleted is False


@pytest.mark.asyncio
async def test_user_delete_preserves_monitoring_report_and_author_name(
    db_session,
):
    from datetime import datetime, timezone

    from app.models.branch import Branch
    from app.models.monitoring import Monitoring
    from app.models.record import Record
    from app.services.user import UserService

    now = datetime.now(timezone.utc)

    branch = Branch(
        id="delete-author-branch",
        name="Тестовый филиал",
        city="Шымкент",
        address="Тестовый адрес",
        status="active",
        created_at=now,
    )

    user = User(
        id="delete-author-user",
        email="delete-author@example.com",
        username="delete-author",
        name="Автор отчёта",
        password="not-used",
        role="member",
        branch_id=branch.id,
        active=True,
        created_at=now,
    )

    equipment = Record(
        id="delete-author-equipment",
        branch_id=branch.id,
        type="equipment",
        name="Тестовое оборудование",
        data="{}",
        archived=False,
        created_at=now,
        updated_at=now,
    )

    room = Record(
        id="delete-author-room",
        branch_id=branch.id,
        type="room",
        name="Тестовое помещение",
        data="{}",
        archived=False,
        created_at=now,
        updated_at=now,
    )

    db_session.add_all([branch, user, equipment, room])
    await db_session.flush()

    report = Monitoring(
        id="delete-author-report",
        branch_id=branch.id,
        equipment_id=equipment.id,
        room_id=room.id,
        period="2026-12",
        location="Тестовая локация",
        condition="good",
        notes="Исторический отчёт",
        author_id=user.id,
        author_name=user.name,
        created_at=now,
    )

    db_session.add(report)
    await db_session.flush()

    service = UserService(db_session)

    deleted = await service.delete(
        user.id,
        actor="Test Administrator",
    )

    assert deleted is True

    saved_report = await db_session.get(
        Monitoring,
        "delete-author-report",
    )

    assert saved_report is not None
    assert saved_report.author_id is None
    assert saved_report.author_name == "Автор отчёта"
    assert saved_report.notes == "Исторический отчёт"


@pytest.mark.asyncio
async def test_state_includes_historical_monitoring_author_name(
    admin_client,
    db_session,
):
    from datetime import datetime, timezone

    from app.models.branch import Branch
    from app.models.monitoring import Monitoring
    from app.models.record import Record

    now = datetime.now(timezone.utc)

    branch = Branch(
        id="state-author-branch",
        name="Филиал истории",
        city="Шымкент",
        address="Тестовый адрес",
        status="active",
        created_at=now,
    )

    equipment = Record(
        id="state-author-equipment",
        branch_id=branch.id,
        type="equipment",
        name="Оборудование",
        data="{}",
        archived=False,
        created_at=now,
        updated_at=now,
    )

    room = Record(
        id="state-author-room",
        branch_id=branch.id,
        type="room",
        name="Помещение",
        data="{}",
        archived=False,
        created_at=now,
        updated_at=now,
    )

    db_session.add_all([branch, equipment, room])
    await db_session.flush()

    report = Monitoring(
        id="state-author-report",
        branch_id=branch.id,
        equipment_id=equipment.id,
        room_id=room.id,
        period="2026-12",
        location="Тестовая локация",
        condition="good",
        notes="Исторический отчёт",
        author_id=None,
        author_name="Удалённый автор",
        created_at=now,
    )

    db_session.add(report)
    await db_session.flush()

    response = await admin_client.get("/api/state")

    assert response.status_code == 200

    state = response.json()
    saved_report = next(
        item
        for item in state["monitoring"]
        if item["id"] == "state-author-report"
    )

    assert saved_report["author_id"] is None
    assert saved_report["author_name"] == "Удалённый автор"
    assert saved_report["notes"] == "Исторический отчёт"
