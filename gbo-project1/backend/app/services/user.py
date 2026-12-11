
from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories import (
    UserRepository,
    SessionRepository,
    AuditRepository,
)
from app.schemas import UserCreate, UserUpdate
from app.core.security import password_hash


class UserService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repository = UserRepository(db)
        self.session_repository = SessionRepository(db)
        self.audit_repository = AuditRepository(db)

    async def get_all(self):
        return await self.repository.get_all()

    async def get_by_id(self, user_id: str):
        return await self.repository.get_by_id(user_id)

    async def get_by_email(self, email: str):
        return await self.repository.get_by_email(email.lower())

    async def get_by_username(self, username: str):
        return await self.repository.get_by_username(username.lower())

    async def get_by_branch(self, branch_id: str):
        return await self.repository.get_by_branch(branch_id)

    async def create(self, data: UserCreate, actor: str):
        email = data.email.strip().lower()
        username = data.username.strip().lower() if data.username else None

        existing_email = await self.repository.get_by_email(email)

        if existing_email:
            raise ValueError("Пользователь с таким email уже существует")

        if username:
            existing_username = await self.repository.get_by_username(username)

            if existing_username:
                raise ValueError("Такой username уже занят")

        user_data = {
            "id": str(uuid4()),
            "email": email,
            "username": username,
            "name": data.name.strip(),
            "password": password_hash(data.password),
            "role": data.role,
            "branch_id": data.branch_id,
            "active": True,
            "created_at": datetime.now(timezone.utc),
        }

        try:
            user = await self.repository.create(user_data)

            await self.audit_repository.create({
                "actor": actor,
                "branch_id": user.branch_id,
                "action": "user.create",
                "description": f"Создан пользователь: {user.email}",
                "created_at": datetime.now(timezone.utc),
            })

            await self.db.commit()
            return user

        except Exception:
            await self.db.rollback()
            raise

    async def update(
        self,
        user_id: str,
        data: UserUpdate,
        actor: str,
    ):
        user = await self.repository.get_by_id(user_id)

        if user is None:
            return None

        update_data = data.model_dump(exclude_unset=True)

        if "email" in update_data:
            email = update_data["email"]
            if email is None:
                raise ValueError("Email не может быть пустым")
            email = email.strip().lower()
            existing_email = await self.repository.get_by_email(email)
            if existing_email and existing_email.id != user_id:
                raise ValueError("Этот email уже используется")
            update_data["email"] = email

        if "username" in update_data:
            username = update_data["username"]
            if username is not None:
                username = username.strip().lower()
                existing_username = await self.repository.get_by_username(
                    username
                )
                if existing_username and existing_username.id != user_id:
                    raise ValueError("Этот username уже занят")
            update_data["username"] = username

        if "name" in update_data and update_data["name"] is not None:
            update_data["name"] = update_data["name"].strip()

        if "password" in update_data:
            password = update_data.pop("password")
            if password is not None:
                update_data["password"] = password_hash(password)

        try:
            updated_user = await self.repository.update(user, update_data)

            if {"password", "active"} & data.model_fields_set:
                await self.session_repository.delete_by_user(user_id)

            audit_events = []

            if "username" in data.model_fields_set:
                audit_events.append({
                    "action": "user.username.update",
                    "description": (
                        f"Изменён username пользователя: {updated_user.email}"
                    ),
                })

            if "password" in data.model_fields_set:
                audit_events.append({
                    "action": "user.password.update",
                    "description": (
                        f"Изменён пароль пользователя: {updated_user.email}"
                    ),
                })

            if "active" in data.model_fields_set:
                audit_events.append({
                    "action": "user.status.update",
                    "description": (
                        f"Изменён статус пользователя {updated_user.email}: "
                        f"{'активен' if updated_user.active else 'отключён'}"
                    ),
                })

            for event in audit_events:
                await self.audit_repository.create({
                    "actor": actor,
                    "branch_id": updated_user.branch_id,
                    **event,
                    "created_at": datetime.now(timezone.utc),
                })

            await self.db.commit()
            return updated_user

        except Exception:
            await self.db.rollback()
            raise

    async def delete(self, user_id: str, actor: str) -> bool:
        user = await self.repository.get_by_id(user_id)

        if user is None:
            return False

        if user.role == "admin":
            raise ValueError("Удаление учётной записи администратора запрещено")

        try:
            await self.session_repository.delete_by_user(user_id)

            await self.audit_repository.create({
                "actor": actor,
                "branch_id": user.branch_id,
                "action": "user.delete",
                "description": f"Удалён пользователь: {user.email}",
                "created_at": datetime.now(timezone.utc),
            })

            await self.repository.delete(user)

            await self.db.commit()
            return True

        except Exception:
            await self.db.rollback()
            raise

