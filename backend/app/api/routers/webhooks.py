import re
import uuid
import secrets
from datetime import datetime, timezone
from typing import Optional
from pydantic import BaseModel, EmailStr
from fastapi import APIRouter, Depends, Header, HTTPException, BackgroundTasks, status
from pymongo.database import Database
from app.core.db import get_db, get_next_ticket_reference
from app.core.config import settings
from app.schemas.common import Channel, TicketStatus, ProcessingStatus, SenderType, EventType
from app.workers.processor import run_process_ticket_task, run_regenerate_draft_task
from app.ai.pipeline import log_ticket_event

router = APIRouter(prefix="/webhooks", tags=["webhooks"])


class InboundEmailPayload(BaseModel):
    from_email: EmailStr
    from_name: Optional[str] = "Customer"
    subject: str
    text: str
    message_id: Optional[str] = None


@router.post("/inbound-email", status_code=status.HTTP_200_OK)
def inbound_email_webhook(
    payload: InboundEmailPayload,
    background_tasks: BackgroundTasks,
    x_webhook_secret: Optional[str] = Header(None, alias="X-Webhook-Secret"),
    db: Database = Depends(get_db)
):
    if not x_webhook_secret or not secrets.compare_digest(x_webhook_secret, settings.INBOUND_WEBHOOK_SECRET):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing webhook secret"
        )

    # Check for thread pattern [SP-####]
    match = re.search(r"\[(SP-\d+)\]", payload.subject, re.IGNORECASE)
    now = datetime.now(timezone.utc)

    if match:
        ref = match.group(1).upper()
        existing_ticket = db.tickets.find_one({"reference": ref})
        if existing_ticket:
            ticket_id = str(existing_ticket["_id"])
            msg_doc = {
                "_id": str(uuid.uuid4()),
                "ticket_id": ticket_id,
                "sender_type": SenderType.CUSTOMER.value,
                "sender_user_id": None,
                "sender_name": payload.from_name or "Customer",
                "body": payload.text,
                "is_internal_note": False,
                "created_at": now
            }
            db.messages.insert_one(msg_doc)

            # Reopen if resolved/closed or update to open
            db.tickets.update_one(
                {"_id": ticket_id},
                {"$set": {"status": TicketStatus.OPEN.value, "updated_at": now}}
            )

            log_ticket_event(db, ticket_id, EventType.CUSTOMER_REPLIED, "customer", {"via": "email"})
            background_tasks.add_task(run_regenerate_draft_task, ticket_id)

            return {
                "status": "threaded",
                "reference": ref,
                "ticket_id": ticket_id
            }

    # Otherwise create new ticket
    ticket_id = str(uuid.uuid4())
    ref = get_next_ticket_reference()

    ticket_doc = {
        "_id": ticket_id,
        "reference": ref,
        "subject": payload.subject,
        "customer_name": payload.from_name or "Customer",
        "customer_email": payload.from_email.lower(),
        "customer_order_ref": None,
        "channel": Channel.EMAIL.value,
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

    msg_doc = {
        "_id": str(uuid.uuid4()),
        "ticket_id": ticket_id,
        "sender_type": SenderType.CUSTOMER.value,
        "sender_user_id": None,
        "sender_name": payload.from_name or "Customer",
        "body": payload.text,
        "is_internal_note": False,
        "created_at": now
    }
    db.messages.insert_one(msg_doc)

    log_ticket_event(db, ticket_id, EventType.CREATED, "customer", {"channel": Channel.EMAIL.value})
    background_tasks.add_task(run_process_ticket_task, ticket_id)

    return {
        "status": "created",
        "reference": ref,
        "ticket_id": ticket_id
    }
