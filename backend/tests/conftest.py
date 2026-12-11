import os

from pydantic_settings import BaseSettings
from sqlalchemy.engine import make_url


class OriginalConfig(BaseSettings):
    DATABASE_URL: str

    model_config = {
        "env_file": ".env",
        "extra": "ignore",
    }


original_url = make_url(OriginalConfig().DATABASE_URL)
test_url = original_url.set(database="gbo_registry_pytest")

if test_url.database != "gbo_registry_pytest":
    raise RuntimeError("Unsafe test database configuration")

os.environ["DATABASE_URL"] = test_url.render_as_string(
    hide_password=False
)

from collections.abc import AsyncIterator

import pytest
import pytest_asyncio

from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.db.database import get_db
from app.main import app


@pytest_asyncio.fixture(scope="function")
async def test_engine():
    url = make_url(os.environ["DATABASE_URL"])

    if url.database != "gbo_registry_pytest":
        raise RuntimeError("Tests must use gbo_registry_pytest")

    engine = create_async_engine(
        url,
        pool_pre_ping=True,
    )

    yield engine

    await engine.dispose()


@pytest_asyncio.fixture
async def db_session(test_engine) -> AsyncIterator[AsyncSession]:
    async with test_engine.connect() as connection:
        transaction = await connection.begin()

        session = AsyncSession(
            bind=connection,
            expire_on_commit=False,
            join_transaction_mode="create_savepoint",
        )

        try:
            yield session
        finally:
            await session.close()
            await transaction.rollback()


@pytest_asyncio.fixture
async def client(db_session):
    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db

    transport = ASGITransport(app=app)

    async with AsyncClient(
        transport=transport,
        base_url="http://localhost",
    ) as test_client:
        yield test_client

    app.dependency_overrides.pop(get_db, None)


from datetime import datetime, timezone
import secrets
import time

import pytest_asyncio

from app.core.config import settings
from app.models.session import Session
from app.models.user import User
from app.services.session import SessionService


@pytest_asyncio.fixture
async def admin_user(db_session):
    user = User(
        id="test-admin-001",
        email="test-admin@example.com",
        username="test-admin",
        name="Test Administrator",
        password="not-used-in-auth-tests",
        role="admin",
        branch_id=None,
        active=True,
        created_at=datetime.now(timezone.utc),
    )

    db_session.add(user)
    await db_session.flush()

    return user


@pytest_asyncio.fixture
async def admin_client(client, db_session, admin_user):
    raw_token = secrets.token_hex(32)
    csrf_token = secrets.token_hex(24)

    session = Session(
        token=SessionService.hash_token(raw_token),
        user_id=admin_user.id,
        csrf=csrf_token,
        expires=int(time.time() * 1000)
        + settings.SESSION_MAX_AGE * 1000,
    )

    db_session.add(session)
    await db_session.flush()

    client.cookies.set(
        settings.SESSION_COOKIE_NAME,
        raw_token,
    )
    client.headers["X-CSRF-Token"] = csrf_token

    yield client


from app.models.branch import Branch


@pytest_asyncio.fixture
async def member_client(client, db_session):
    now = datetime.now(timezone.utc)

    branch = Branch(
        id="test-member-branch-001",
        name="Филиал сотрудника",
        city="Шымкент",
        address="Тестовая улица, 10",
        manager="Тестовый менеджер",
        phone="+77000000000",
        status="active",
        created_at=now,
    )

    db_session.add(branch)
    await db_session.flush()

    user = User(
        id="test-member-001",
        email="test-member@example.com",
        username="test-member",
        name="Test Member",
        password="not-used-in-auth-tests",
        role="member",
        branch_id=branch.id,
        active=True,
        created_at=now,
    )

    db_session.add(user)
    await db_session.flush()

    raw_token = secrets.token_hex(32)
    csrf_token = secrets.token_hex(24)

    session = Session(
        token=SessionService.hash_token(raw_token),
        user_id=user.id,
        csrf=csrf_token,
        expires=int(time.time() * 1000)
        + settings.SESSION_MAX_AGE * 1000,
    )

    db_session.add(session)
    await db_session.flush()

    client.cookies.set(
        settings.SESSION_COOKIE_NAME,
        raw_token,
    )
    client.headers["X-CSRF-Token"] = csrf_token

    yield client
