from typing import List, Dict, Any
from fastapi import APIRouter, Depends
from pymongo.database import Database
from app.core.db import get_db
from app.api.deps import get_current_user
from app.schemas.models import AgentWithStats, AgentAvailabilityUpdate
from app.schemas.common import TicketStatus

router = APIRouter(prefix="/agents", tags=["agents"])


@router.get("", response_model=List[AgentWithStats])
def list_agents(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    users = list(db.users.find({"role": {"$in": ["agent", "admin"]}}))
    result = []
    for u in users:
        u_id = str(u["_id"])
        open_count = db.tickets.count_documents({
            "assignee_id": u_id,
            "status": {"$in": [TicketStatus.NEW.value, TicketStatus.OPEN.value, TicketStatus.PENDING_CUSTOMER.value]}
        })
        result.append(AgentWithStats(
            id=u_id,
            email=u["email"],
            name=u["name"],
            role=u["role"],
            is_available=u.get("is_available", True),
            avatar_color=u.get("avatar_color", "#10B981"),
            created_at=u.get("created_at"),
            open_ticket_count=open_count
        ))
    return result


@router.patch("/me/availability", response_model=Dict[str, Any])
def update_my_availability(
    payload: AgentAvailabilityUpdate,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    user_id = str(current_user["_id"])
    db.users.update_one(
        {"_id": user_id},
        {"$set": {"is_available": payload.is_available}}
    )
    return {"message": "Availability updated", "is_available": payload.is_available}
