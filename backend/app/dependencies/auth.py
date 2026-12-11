import hmac
import time

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.database import get_db
from app.models.session import Session
from app.models.user import User
from app.services.session import SessionService


async def get_current_session(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> Session:
    # Получаем токен из cookie
    raw_token = request.cookies.get(settings.SESSION_COOKIE_NAME)

    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Войдите в систему",
        )

    service = SessionService(db)
    session = await service.get_by_token(raw_token)

    if session is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Сессия недействительна",
        )

    # Проверяем срок действия сессии
    if session.expires <= int(time.time() * 1000):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Сессия истекла",
        )

    user = session.user

    # Проверяем активность пользователя
    if not user.active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Пользователь заблокирован",
        )

    # Для сотрудников проверяем филиал
    if user.role != "admin":
        if user.branch is None or user.branch.status != "active":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Филиал не активен",
            )

    # CSRF проверка для всех изменяющих запросов
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        csrf_token = request.headers.get("X-CSRF-Token")

        if not csrf_token or not hmac.compare_digest(
            csrf_token,
            session.csrf,
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Недействительный CSRF-токен",
            )

    return session


async def get_current_user(
    session: Session = Depends(get_current_session),
) -> User:
    return session.user
