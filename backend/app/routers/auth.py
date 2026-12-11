
import time

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.database import get_db
from app.dependencies.auth import get_current_session
from app.models.session import Session
from app.schemas.auth import (
    AuthResponse,
    BootstrapResponse,
    LoginRequest,
    PasswordChangeRequest,
    SetupRequest,
)
from app.services.auth import AuthService


router = APIRouter(prefix="/api", tags=["Authentication"])


def set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        secure=settings.SECURE_COOKIE,
        samesite="strict",
        path="/",
        max_age=settings.SESSION_MAX_AGE,
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(
        key=settings.SESSION_COOKIE_NAME,
        httponly=True,
        secure=settings.SECURE_COOKIE,
        samesite="strict",
        path="/",
    )


@router.get("/bootstrap", response_model=BootstrapResponse)
async def bootstrap(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    service = AuthService(db)

    session = None
    user = None

    raw_token = request.cookies.get(settings.SESSION_COOKIE_NAME)

    if raw_token:
        session = await service.sessions.get_by_token(raw_token)

        if session is not None:
            if session.expires <= int(time.time() * 1000):
                session = None
            else:
                user = session.user

                if not user.active:
                    session = None
                    user = None

                elif user.role != "admin":
                    if user.branch is None or user.branch.status != "active":
                        session = None
                        user = None

    return await service.bootstrap(user, session)


@router.post("/login", response_model=AuthResponse)
async def login(
    data: LoginRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    service = AuthService(db)

    try:
        user, session, raw_token = await service.login(
            identifier=data.identifier,
            password=data.password,
        )

    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(error),
        )

    except PermissionError as error:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(error),
        )

    set_session_cookie(response, raw_token)

    return {
        "user": service.safe_user(user),
        "csrf": session.csrf,
    }


@router.post(
    "/setup",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
)
async def setup(
    data: SetupRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    service = AuthService(db)

    try:
        user, session, raw_token = await service.setup(
            email=data.email,
            username=data.username,
            name=data.name,
            password=data.password,
        )

    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        )

    except PermissionError as error:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(error),
        )

    set_session_cookie(response, raw_token)

    return {
        "user": service.safe_user(user),
        "csrf": session.csrf,
    }


@router.post("/password")
async def change_password(
    data: PasswordChangeRequest,
    session: Session = Depends(get_current_session),
    db: AsyncSession = Depends(get_db),
):
    service = AuthService(db)

    try:
        await service.change_password(
            session=session,
            current_password=data.current,
            new_password=data.password,
        )

    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(error),
        )

    return {"ok": True}


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    session: Session = Depends(get_current_session),
    db: AsyncSession = Depends(get_db),
):
    service = AuthService(db)

    raw_token = request.cookies.get(settings.SESSION_COOKIE_NAME)

    if raw_token is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Сессия не найдена",
        )

    await service.logout(raw_token)
    clear_session_cookie(response)

    return {"ok": True}
