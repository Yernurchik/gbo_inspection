
from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.security import password_hash, password_matches
from app.models.session import Session
from app.models.user import User
from app.services.session import SessionService
from app.repositories.audit import AuditRepository


class AuthService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.sessions = SessionService(db)
        self.audit_repository = AuditRepository(db)

    async def bootstrap(self, user=None, session=None):
        needs_setup = False

        if settings.ALLOW_INITIAL_SETUP:
            result = await self.db.execute(
                select(func.count()).select_from(User)
            )

            needs_setup = result.scalar_one() == 0

        return {
            "needsSetup": needs_setup,
            "user": self.safe_user(user) if user else None,
            "csrf": session.csrf if session else None,
        }

    async def login(self, identifier: str, password: str):
        identifier = identifier.strip().lower()

        if "@" in identifier:
            query = (
                select(User)
                .options(selectinload(User.branch))
                .where(func.lower(User.email) == identifier)
            )
        else:
            query = (
                select(User)
                .options(selectinload(User.branch))
                .where(func.lower(User.username) == identifier)
            )

        result = await self.db.execute(query)
        user = result.scalar_one_or_none()

        if user is None or not password_matches(password, user.password):
            raise ValueError("Неверный логин или пароль")

        if not user.active:
            raise PermissionError("Учётная запись отключена")

        if user.role != "admin":
            if user.branch is None or user.branch.status != "active":
                raise PermissionError(
                    "Доступ к точке закрыт. Обратитесь к администратору."
                )

        session, raw_token = await self.sessions.create(user.id)

        await self.db.commit()

        return user, session, raw_token

    async def setup(
        self,
        email: str,
        username: str | None,
        name: str,
        password: str,
    ):
        if not settings.ALLOW_INITIAL_SETUP:
            raise PermissionError("Первичная настройка отключена")

        try:
            result = await self.db.execute(
                select(func.count()).select_from(User)
            )

            if result.scalar_one() > 0:
                raise PermissionError("Администратор уже существует")

            email = email.strip().lower()
            username = username.strip().lower() if username else None
            name = name.strip()

            if not email or not name:
                raise ValueError("Заполните обязательные поля")

            if len(password) < 10:
                raise ValueError(
                    "Пароль должен содержать минимум 10 символов"
                )

            existing_query = select(User).where(
                func.lower(User.email) == email
            )

            if username:
                existing_query = select(User).where(
                    (func.lower(User.email) == email)
                    | (func.lower(User.username) == username)
                )

            existing = await self.db.execute(existing_query)

            if existing.scalar_one_or_none():
                raise ValueError(
                    "Пользователь с таким email или логином уже существует"
                )

            user = User(
                id=str(uuid4()),
                email=email,
                username=username,
                name=name,
                password=password_hash(password),
                role="admin",
                branch_id=None,
                active=True,
            )

            self.db.add(user)
            await self.db.flush()

            session, raw_token = await self.sessions.create(user.id)

            await self.db.commit()

            return user, session, raw_token

        except Exception:
            await self.db.rollback()
            raise

    async def change_password(
        self,
        session: Session,
        current_password: str,
        new_password: str,
    ) -> None:
        try:
            result = await self.db.execute(
                select(User).where(User.id == session.user_id)
            )

            user = result.scalar_one_or_none()

            if user is None:
                raise ValueError("Пользователь не найден")

            if not password_matches(current_password, user.password):
                raise ValueError("Текущий пароль указан неверно")

            if len(new_password) < 10:
                raise ValueError(
                    "Новый пароль должен содержать минимум 10 символов"
                )

            if password_matches(new_password, user.password):
                raise ValueError(
                    "Новый пароль должен отличаться от текущего"
                )

            user.password = password_hash(new_password)

            await self.sessions.delete_other_by_user(
                user_id=user.id,
                current_token_hash=session.token,
            )

            await self.audit_repository.create({
                "actor": user.name,
                "branch_id": user.branch_id,
                "action": "user.password.change",
                "description": (
                    f"Пользователь {user.email} изменил свой пароль"
                ),
                "created_at": datetime.now(timezone.utc),
            })

            await self.db.commit()

        except Exception:
            await self.db.rollback()
            raise

    async def logout(self, raw_token: str):
        await self.sessions.delete(raw_token)
        await self.db.commit()

    @staticmethod
    def safe_user(user: User) -> dict:
        return {
            "id": user.id,
            "email": user.email,
            "username": user.username,
            "name": user.name,
            "role": user.role,
            "branch_id": user.branch_id,
            "active": user.active,
            "created_at": user.created_at,
        }
