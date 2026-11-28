from typing import Dict, Any
from fastapi import APIRouter, Depends, HTTPException
from pymongo.database import Database
from app.core.db import get_db
from app.api.deps import get_current_user, require_admin
from app.schemas.models import AppSettingsResponse, AppSettingsUpdate
from app.ai.budget import get_today_usage
from app.core.config import settings as app_cfg

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("", response_model=AppSettingsResponse)
def get_settings(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    record = db.app_settings.find_one({"_id": "app_settings"}) or {}
    return AppSettingsResponse(
        company_name=record.get("company_name", "Brightly"),
        support_brand=record.get("support_brand", "Brightly Support"),
        reply_tone=record.get("reply_tone", "friendly"),
        signature=record.get("signature", "Best regards,\nBrightly Support Team"),
        sla_urgent_minutes=record.get("sla_urgent_minutes", 60),
        sla_high_minutes=record.get("sla_high_minutes", 240),
        sla_medium_minutes=record.get("sla_medium_minutes", 480),
        sla_low_minutes=record.get("sla_low_minutes", 1440),
        manual_minutes_per_ticket=record.get("manual_minutes_per_ticket", 6),
        llm_calls_today=get_today_usage(),
        max_llm_calls_per_day=app_cfg.MAX_LLM_CALLS_PER_DAY
    )


@router.put("", response_model=AppSettingsResponse)
def update_settings(
    payload: AppSettingsUpdate,
    current_user: Dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db)
):
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    for field in ["sla_urgent_minutes", "sla_high_minutes", "sla_medium_minutes", "sla_low_minutes", "manual_minutes_per_ticket"]:
        val = updates.get(field)
        if val is not None and val < 1:
            raise HTTPException(status_code=400, detail=f"{field} must be at least 1")

    if updates:
        db.app_settings.update_one({"_id": "app_settings"}, {"$set": updates})
    return get_settings(current_user, db)
