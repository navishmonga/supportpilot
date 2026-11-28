from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any
from app.schemas.common import Priority, SLAState, TicketStatus


def compute_sla_due(created_at: datetime, priority: Priority, settings: Dict[str, Any]) -> datetime:
    minutes_map = {
        Priority.URGENT: settings.get("sla_urgent_minutes", 60),
        Priority.HIGH: settings.get("sla_high_minutes", 240),
        Priority.MEDIUM: settings.get("sla_medium_minutes", 480),
        Priority.LOW: settings.get("sla_low_minutes", 1440),
    }
    minutes = minutes_map.get(priority, 480)
    return created_at + timedelta(minutes=minutes)


def compute_sla_state(ticket: Dict[str, Any], now: Optional[datetime] = None) -> SLAState:
    if ticket.get("is_spam") or ticket.get("status") == TicketStatus.CLOSED:
        return SLAState.NONE

    due_at = ticket.get("sla_first_response_due_at")
    created_at = ticket.get("created_at")
    if not due_at or not created_at:
        return SLAState.NONE

    if now is None:
        now = datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    if due_at.tzinfo is None:
        due_at = due_at.replace(tzinfo=timezone.utc)
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=timezone.utc)

    first_responded_at = ticket.get("first_responded_at")
    if first_responded_at:
        if first_responded_at.tzinfo is None:
            first_responded_at = first_responded_at.replace(tzinfo=timezone.utc)
        if first_responded_at <= due_at:
            return SLAState.MET
        else:
            return SLAState.BREACHED

    # No response yet
    if now > due_at:
        return SLAState.BREACHED

    total_window = (due_at - created_at).total_seconds()
    remaining = (due_at - now).total_seconds()

    if total_window > 0 and (remaining / total_window) < 0.25:
        return SLAState.AT_RISK

    return SLAState.ON_TRACK
