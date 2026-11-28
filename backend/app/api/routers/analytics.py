from typing import Optional, Dict, Any, List
from fastapi import APIRouter, Depends, Query
from pymongo.database import Database
from app.core.db import get_db
from app.api.deps import get_current_user
from app.services.analytics_service import (
    parse_date_range, get_analytics_overview, get_volume_by_day,
    get_category_mix, get_sentiment_trend, get_response_time_trend,
    get_ai_performance, get_queues_and_agents_health
)

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/overview")
def overview(
    from_date: Optional[str] = Query(None, alias="from"),
    to_date: Optional[str] = Query(None, alias="to"),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    f_d, t_d, prev_f, prev_t = parse_date_range(from_date, to_date)
    return get_analytics_overview(db, f_d, t_d, prev_f, prev_t)


@router.get("/volume")
def volume(
    from_date: Optional[str] = Query(None, alias="from"),
    to_date: Optional[str] = Query(None, alias="to"),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    f_d, t_d, _, _ = parse_date_range(from_date, to_date)
    return get_volume_by_day(db, f_d, t_d)


@router.get("/categories")
def categories(
    from_date: Optional[str] = Query(None, alias="from"),
    to_date: Optional[str] = Query(None, alias="to"),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    f_d, t_d, _, _ = parse_date_range(from_date, to_date)
    return get_category_mix(db, f_d, t_d)


@router.get("/sentiment")
def sentiment(
    from_date: Optional[str] = Query(None, alias="from"),
    to_date: Optional[str] = Query(None, alias="to"),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    f_d, t_d, _, _ = parse_date_range(from_date, to_date)
    return get_sentiment_trend(db, f_d, t_d)


@router.get("/response-time")
def response_time(
    from_date: Optional[str] = Query(None, alias="from"),
    to_date: Optional[str] = Query(None, alias="to"),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    f_d, t_d, _, _ = parse_date_range(from_date, to_date)
    return get_response_time_trend(db, f_d, t_d)


@router.get("/ai-performance")
def ai_performance(
    from_date: Optional[str] = Query(None, alias="from"),
    to_date: Optional[str] = Query(None, alias="to"),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    f_d, t_d, _, _ = parse_date_range(from_date, to_date)
    return get_ai_performance(db, f_d, t_d)


@router.get("/queues")
def queues_health(
    from_date: Optional[str] = Query(None, alias="from"),
    to_date: Optional[str] = Query(None, alias="to"),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    f_d, t_d, _, _ = parse_date_range(from_date, to_date)
    return get_queues_and_agents_health(db, f_d, t_d)
