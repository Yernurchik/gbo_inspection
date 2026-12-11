import logging
import logging.config
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from redis.exceptions import RedisError
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.core.config import settings
from app.core.redis_client import (
    check_redis_connection,
    close_redis_connection,
)
from app.core.rate_limit import login_rate_limiter

from app.routers.auth import router as auth_router
from app.routers.branches import router as branches_router
from app.routers.files import router as files_router
from app.routers.monitoring import router as monitoring_router
from app.routers.records import router as records_router
from app.routers.state import router as state_router
from app.routers.users import router as users_router


def configure_logging() -> None:
    level = settings.LOG_LEVEL.upper()

    if level not in {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}:
        raise ValueError("Invalid LOG_LEVEL configuration")

    logging.config.dictConfig(
        {
            "version": 1,
            "disable_existing_loggers": False,
            "formatters": {
                "standard": {
                    "format": (
                        "%(asctime)s | %(levelname)s | "
                        "%(name)s | %(message)s"
                    ),
                    "datefmt": "%Y-%m-%d %H:%M:%S",
                },
            },
            "handlers": {
                "console": {
                    "class": "logging.StreamHandler",
                    "stream": "ext://sys.stdout",
                    "formatter": "standard",
                    "level": level,
                },
            },
            "root": {
                "handlers": ["console"],
                "level": level,
            },
            "loggers": {
                "uvicorn": {
                    "handlers": ["console"],
                    "level": level,
                    "propagate": False,
                },
                "uvicorn.error": {
                    "handlers": ["console"],
                    "level": level,
                    "propagate": False,
                },
                "uvicorn.access": {
                    "handlers": [],
                    "level": "WARNING",
                    "propagate": False,
                    "disabled": True,
                },
                "gbo.api": {
                    "handlers": ["console"],
                    "level": level,
                    "propagate": False,
                },
            },
        }
    )


configure_logging()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await check_redis_connection()
    try:
        yield
    finally:
        await close_redis_connection()


logger = logging.getLogger("gbo.api")


app = FastAPI(
    title=settings.APP_NAME,
    description="Backend API for GBO Registry",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs" if settings.ENABLE_API_DOCS else None,
    redoc_url="/redoc" if settings.ENABLE_API_DOCS else None,
    openapi_url="/openapi.json" if settings.ENABLE_API_DOCS else None,
)

@app.exception_handler(Exception)
async def unexpected_exception_handler(
    request: Request,
    exc: Exception,
):
    logger.error(
        "Unhandled exception: %s %s | exception_type=%s",
        request.method,
        request.url.path,
        type(exc).__name__,
    )

    headers = {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Permissions-Policy": (
            "camera=(), microphone=(), geolocation=()"
        ),
        "Content-Security-Policy": "frame-ancestors 'none'",
    }

    if settings.SECURE_COOKIE:
        headers["Strict-Transport-Security"] = (
            "max-age=31536000; includeSubDomains"
        )

    return JSONResponse(
        status_code=500,
        content={
            "detail": "Внутренняя ошибка сервера"
        },
        headers=headers,
    )


app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=[
        host.strip()
        for host in settings.TRUSTED_HOSTS.split(",")
        if host.strip()
    ],
)


# Сначала регистрируем ограничитель входа.
@app.middleware("http")
async def login_rate_limit(request: Request, call_next):
    if (
        request.method == "POST"
        and request.url.path == "/api/login"
    ):
        client_ip = (
            request.client.host
            if request.client is not None
            else "unknown"
        )

        try:
            allowed, retry_after = await login_rate_limiter.check(
                client_ip
            )
        except RedisError:
            return JSONResponse(
                status_code=503,
                content={
                    "detail": (
                        "Сервис авторизации временно недоступен. "
                        "Попробуйте позже."
                    )
                },
                headers={
                    "Retry-After": "5",
                    "Cache-Control": "no-store",
                },
            )

        if not allowed:
            return JSONResponse(
                status_code=429,
                content={
                    "detail": (
                        "Слишком много попыток входа. "
                        "Повторите попытку позже."
                    )
                },
                headers={
                    "Retry-After": str(retry_after),
                    "Cache-Control": "no-store",
                },
            )

    return await call_next(request)


# Регистрируем защитные заголовки последними,
# чтобы они оборачивали в том числе ответы HTTP 429.
@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)

    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = (
        "strict-origin-when-cross-origin"
    )
    response.headers["Permissions-Policy"] = (
        "camera=(), microphone=(), geolocation=()"
    )
    response.headers["Content-Security-Policy"] = (
        "frame-ancestors 'none'"
    )

    if settings.SECURE_COOKIE:
        response.headers["Strict-Transport-Security"] = (
            "max-age=31536000; includeSubDomains"
        )

    return response


@app.middleware("http")
async def request_logging(request: Request, call_next):
    if (
        not settings.LOG_REQUESTS
        or request.url.path == "/health"
    ):
        return await call_next(request)

    started_at = time.perf_counter()

    try:
        response = await call_next(request)
    except Exception:
        duration_ms = (time.perf_counter() - started_at) * 1000
        logger.error(
            "HTTP %s %s failed (%.2f ms)",
            request.method,
            request.url.path,
            duration_ms,
        )
        raise

    duration_ms = (time.perf_counter() - started_at) * 1000

    log_method = (
        logger.error
        if response.status_code >= 500
        else logger.warning
        if response.status_code >= 400
        else logger.info
    )

    log_method(
        "HTTP %s %s -> %s (%.2f ms)",
        request.method,
        request.url.path,
        response.status_code,
        duration_ms,
    )

    return response


app.include_router(state_router)
app.include_router(records_router)
app.include_router(auth_router)
app.include_router(branches_router)
app.include_router(users_router)
app.include_router(files_router)
app.include_router(monitoring_router)


@app.get("/")
async def root():
    return {
        "message": "GBO Registry API",
        "status": "running",
    }


@app.get("/health")
async def health():
    return {"status": "healthy"}
