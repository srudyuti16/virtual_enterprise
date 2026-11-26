from typing import List
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Virtual Enterprise OS Application Settings."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_ENV: str = Field(default="development", description="Environment: development, test, production")
    DEBUG: bool = Field(default=True, description="Debug mode")

    # PostgreSQL Database Settings
    POSTGRES_USER: str = Field(default="veos_admin")
    POSTGRES_PASSWORD: str = Field(default="veos_secret_password")
    POSTGRES_DB: str = Field(default="veos_db")
    POSTGRES_HOST: str = Field(default="localhost")
    POSTGRES_PORT: int = Field(default=5432)

    DATABASE_URL: str = Field(
        default="postgresql+asyncpg://veos_admin:veos_secret_password@localhost:5432/veos_db",
        description="Async SQLAlchemy Database URL",
    )

    # Server Configuration
    BACKEND_HOST: str = Field(default="0.0.0.0")
    BACKEND_PORT: int = Field(default=8000)
    SECRET_KEY: str = Field(default="veos_dev_secret_key_change_in_production_99a8b7c6d5e4f3a2")
    CORS_ORIGINS: List[str] = Field(
        default=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"]
    )

    # LLM Provider Configuration
    LLM_PROVIDER: str = Field(default="auto", description="LLM provider: auto, ollama, mock")
    OLLAMA_BASE_URL: str = Field(default="http://localhost:11434", description="Ollama API base URL")
    OLLAMA_MODEL: str = Field(default="llama3.1:latest", description="Default Ollama model name")
    LLM_TIMEOUT_SECONDS: int = Field(default=90, description="HTTP timeout for LLM inference in seconds")
    LLM_FALLBACK_TO_MOCK: bool = Field(default=True, description="Fallback to autonomous mock provider if Ollama is unreachable")


settings = Settings()
