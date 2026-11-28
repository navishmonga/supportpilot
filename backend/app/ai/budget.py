from datetime import datetime, timezone
from app.core.db import get_db
from app.core.config import settings
from app.core.logging import logger


def get_today_key() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def get_today_usage() -> int:
    db = get_db()
    day = get_today_key()
    record = db.llm_usage.find_one({"day": day})
    return record.get("calls", 0) if record else 0


def check_and_increment() -> bool:
    """
    Atomically increments today's LLM call count if within budget.
    Returns True if call is permitted, False if budget exceeded.
    """
    db = get_db()
    day = get_today_key()

    # Ensure document exists for today
    db.llm_usage.update_one(
        {"day": day},
        {"$setOnInsert": {"calls": 0}},
        upsert=True
    )

    result = db.llm_usage.find_one_and_update(
        {"day": day, "calls": {"$lt": settings.MAX_LLM_CALLS_PER_DAY}},
        {"$inc": {"calls": 1}}
    )

    if result is None:
        current = get_today_usage()
        logger.warning(
            f"Daily LLM budget cap exceeded ({current}/{settings.MAX_LLM_CALLS_PER_DAY}). "
            f"Falling back to MockLLMProvider."
        )
        return False

    return True
