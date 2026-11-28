import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, BackgroundTasks, status, Request
from pymongo.database import Database
from app.core.db import get_db, get_next_ticket_reference
from app.core.limiter import limiter
from app.schemas.models import TicketPublicCreate
from app.schemas.common import Channel, TicketStatus, ProcessingStatus, SenderType, EventType
from app.workers.processor import run_process_ticket_task
from app.ai.pipeline import log_ticket_event

router = APIRouter(prefix="/public", tags=["public"])


@router.post("/tickets", status_code=status.HTTP_201_CREATED)
@limiter.limit("10/minute")
def submit_ticket(
    request: Request,
    payload: TicketPublicCreate,
    background_tasks: BackgroundTasks,
    db: Database = Depends(get_db)
):
    ticket_id = str(uuid.uuid4())
    ref = get_next_ticket_reference()
    now = datetime.now(timezone.utc)

    ticket_doc = {
        "_id": ticket_id,
        "reference": ref,
        "subject": payload.subject,
        "customer_name": payload.customer_name,
        "customer_email": payload.customer_email.lower(),
        "customer_order_ref": payload.order_ref,
        "channel": Channel.WEB_FORM.value,
        "status": TicketStatus.NEW.value,
        "processing_status": ProcessingStatus.PENDING.value,
        "processing_error": None,
        "category": None,
        "priority": None,
        "sentiment": None,
        "sentiment_score": None,
        "summary": None,
        "language": None,
        "ai_confidence": None,
        "requires_human_review": False,
        "review_reason": None,
        "is_spam": False,
        "entities": {},
        "queue_id": None,
        "assignee_id": None,
        "sla_first_response_due_at": None,
        "first_responded_at": None,
        "resolved_at": None,
        "analyzed_at": None,
        "created_at": now,
        "updated_at": now
    }
    db.tickets.insert_one(ticket_doc)

    message_id = str(uuid.uuid4())
    msg_doc = {
        "_id": message_id,
        "ticket_id": ticket_id,
        "sender_type": SenderType.CUSTOMER.value,
        "sender_user_id": None,
        "sender_name": payload.customer_name,
        "body": payload.message,
        "is_internal_note": False,
        "created_at": now
    }
    db.messages.insert_one(msg_doc)

    log_ticket_event(db, ticket_id, EventType.CREATED, "customer", {"channel": Channel.WEB_FORM.value})

    # Trigger async AI processing
    background_tasks.add_task(run_process_ticket_task, ticket_id)

    return {
        "reference": ref,
        "message": "Thanks! We've received your request."
    }
