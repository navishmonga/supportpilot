import os
from typing import List
from pydantic_settings import BaseSettings
from pydantic import Field


class Settings(BaseSettings):
    APP_ENV: str = "development"
    DEMO_MODE: bool = True
    SECRET_KEY: str = "dev-secret-key-supportpilot-ultra-secure-key-32chars"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173,https://*.vercel.app,https://*.netlify.app"

    # MongoDB
    MONGODB_URI: str = ""
    MONGODB_DB: str = "supportpilot"

    # Google OAuth
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""

    # LLM (Gemini / Anthropic / Mock)
    LLM_PROVIDER: str = "gemini"
    GEMINI_API_KEY: str = ""
    GEMINI_GENERATION_MODEL: str = "gemini-3.1-flash-lite"
    GEMINI_EMBEDDING_MODEL: str = "gemini-embedding-001"

    # Anthropic
    ANTHROPIC_API_KEY: str = ""
    ANALYSIS_MODEL: str = "claude-haiku-4-5-20251001"
    DRAFT_MODEL: str = "claude-sonnet-5"
    LLM_MAX_RETRIES: int = 2
    LLM_TIMEOUT_SECONDS: int = 45
    MAX_LLM_CALLS_PER_DAY: int = 300

    # RAG / Embeddings
    EMBEDDING_PROVIDER: str = "gemini"
    EMBEDDING_MODEL: str = "gemini-embedding-001"
    RAG_TOP_K: int = 5
    RAG_MIN_SIMILARITY: float = 0.30
    CHUNK_SIZE_WORDS: int = 220
    CHUNK_OVERLAP_WORDS: int = 40

    # Webhooks
    INBOUND_WEBHOOK_SECRET: str = "demo-webhook-secret"

    model_config = {
        "env_file": ".env",
        "env_file_encoding": "utf-8",
        "extra": "ignore",
    }

    @property
    def cors_origin_list(self) -> List[str]:
        origins = []
        for origin in self.CORS_ORIGINS.split(","):
            cleaned = origin.strip()
            if cleaned and not cleaned.startswith("https://*"):
                origins.append(cleaned)
        return origins


settings = Settings()
