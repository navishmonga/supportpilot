import os
import sys

# Ensure parent directory is in sys.path so 'from app...' resolves when run directly
current_dir = os.path.dirname(os.path.abspath(__file__))
parent_dir = os.path.dirname(current_dir)
if parent_dir not in sys.path:
    sys.path.insert(0, parent_dir)

from contextlib import asynccontextmanager
from fastapi import FastAPI, Response, status
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.core.db import init_db, get_client
from app.core.logging import logger
from app.workers.processor import run_startup_recovery_sweep
from app.api.routers import auth, tickets, public, webhooks, kb, analytics, agents, settings as settings_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting up SupportPilot API backend...")
    try:
        init_db()
        run_startup_recovery_sweep()
    except Exception as e:
        logger.error(f"Startup DB initialization failed (app will run degraded): {e}")
    yield
    logger.info("Shutting down SupportPilot API backend...")
    client = get_client()
    if client:
        client.close()


from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from app.core.limiter import limiter

app = FastAPI(
    title="SupportPilot API",
    description="Your AI copilot for customer support — triage in seconds, replies in one click.",
    version="1.0.0",
    lifespan=lifespan
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)

# CORS - supports local dev, explicit custom domains, plus all Vercel/Netlify preview/production domains
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=r"https://.*(\.vercel\.app|\.netlify\.app)",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Health endpoint
@app.get("/api/health")
def health_check(response: Response):
    db_status = "connected"
    try:
        client = get_client()
        if client:
            client.admin.command("ping")
        else:
            db_status = "unhealthy: db client not initialized"
    except Exception as e:
        db_status = f"unhealthy: {e}"

    if db_status != "connected":
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    active_provider = settings.LLM_PROVIDER
    if settings.LLM_PROVIDER == "gemini" and not settings.GEMINI_API_KEY:
        active_provider = "mock"
    elif settings.LLM_PROVIDER == "anthropic" and not settings.ANTHROPIC_API_KEY:
        active_provider = "mock"

    return {
        "status": "ok" if db_status == "connected" else "degraded",
        "db": db_status,
        "llm_provider": active_provider,
        "llm_model": settings.GEMINI_GENERATION_MODEL if settings.LLM_PROVIDER == "gemini" else settings.ANALYSIS_MODEL,
        "embedding_model": settings.EMBEDDING_MODEL,
        "google_oauth_configured": bool(settings.GOOGLE_CLIENT_ID),
        "demo_mode": settings.DEMO_MODE
    }


# Include Routers under /api
app.include_router(auth.router, prefix="/api")
app.include_router(tickets.router, prefix="/api")
app.include_router(public.router, prefix="/api")
app.include_router(webhooks.router, prefix="/api")
app.include_router(kb.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")
app.include_router(agents.router, prefix="/api")
app.include_router(settings_router.router, prefix="/api")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
