"""Environment-backed settings for the API."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    model_path: str = "models/mast_warning_model.joblib"
    database_url: str = "sqlite:///./mast_warning.db"
    cors_origins: str = "http://localhost:5173,http://localhost:3000"
    max_upload_mb: int = 25
    store_uploads: bool = False
    retention_days: int = 90
    app_env: str = "development"
    jwt_secret: str = ""
    jwt_kid: str = "primary"
    jwt_keyring: str = "{}"
    session_days: int = 3
    cookie_secure: bool = False
    frontend_base_url: str = "http://localhost:5173"
    allowed_origins: str = "http://localhost:5173,http://localhost:3000"
    super_admin_email: str = ""
    super_admin_password: str = ""
    redis_url: str = "redis://localhost:6379/0"
    trusted_proxy_ips: str = "127.0.0.1,::1"
    email_provider: str = "console"
    resend_api_key: str | None = None
    mail_from: str = ""
    mail_reply_to: str = ""
    setup_token_hours: int = 48
    reset_token_hours: int = 1

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def allowed_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]

    @property
    def trusted_proxy_ip_list(self) -> list[str]:
        return [ip.strip() for ip in self.trusted_proxy_ips.split(",") if ip.strip()]

    @property
    def sqlalchemy_database_url(self) -> str:
        # Use psycopg 3 even when a deployment provides the common short URL form.
        if self.database_url.startswith("postgres://"):
            return self.database_url.replace("postgres://", "postgresql+psycopg://", 1)
        if self.database_url.startswith("postgresql://"):
            return self.database_url.replace("postgresql://", "postgresql+psycopg://", 1)
        return self.database_url


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()

# Compatibility for the original starter modules that imported MODEL_PATH.
MODEL_PATH = settings.model_path
