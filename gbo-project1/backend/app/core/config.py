from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    DATABASE_URL: str

    APP_NAME: str = "GBO Registry API"
    DEBUG: bool = False
    ENABLE_API_DOCS: bool = False
    TRUSTED_HOSTS: str = "localhost,127.0.0.1"

    # Первичное создание администратора.
    ALLOW_INITIAL_SETUP: bool = False

    # Настройки cookie.
    SECURE_COOKIE: bool = False
    SESSION_COOKIE_NAME: str = "gbo_session"
    SESSION_MAX_AGE: int = 43200

    # Ограничение попыток входа.
    LOGIN_MAX_ATTEMPTS: int = 30
    LOGIN_WINDOW_SECONDS: int = 900
    RATE_LIMIT_REDIS_URL: str = "redis://valkey:6379/0"

    # Настройки логирования.
    LOG_LEVEL: str = "INFO"
    LOG_REQUESTS: bool = True

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()