from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PORT: int = 5000
    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/collab_project_manager"
    JWT_SECRET: str = "change_this_secret_in_production"
    JWT_EXPIRES_DAYS: int = 7
    CLIENT_URL: str = "http://localhost:5000"
    ADMIN_NAME: str = "Admin"
    ADMIN_EMAIL: str = "admin@example.com"
    ADMIN_PASSWORD: str = "admin123"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


settings = Settings()
