"""Environment-backed settings for the API."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    model_path: str = "models/mast_warning_model.joblib"
    database_url: str = "sqlite:///./mast_warning.db"
    api_key: str | None = None
    cors_origins: str = "http://localhost:5173,http://localhost:3000"
    max_upload_mb: int = 25
    store_uploads: bool = False
    retention_days: int = 90

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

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
