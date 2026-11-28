import uuid
import difflib
import re
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, BackgroundTasks, status
from pymongo.database import Database
from app.core.db import get_db
from app.core.config import settings
from app.api.deps import get_current_user
from app.schemas.models import (
    TicketListResponse, TicketListItem, TicketDetailResponse,
    TicketPatch, MessageCreate, MessageResponse, CustomerReplyRequest,
    AssigneeInfo, AIDraftResponse, TicketEventResponse, ChunkSource
)
from app.schemas.common import (
    TicketStatus, ProcessingStatus, SenderType, DraftStatus, EventType, SLAState
)
from app.services.sla_service import compute_sla_state, compute_sla_due
from app.services.email_sender import default_email_sender
from app.workers.processor import run_process_ticket_task, run_regenerate_draft_task
from app.ai.pipeline import log_ticket_event

router = APIRouter(prefix="/tickets", tags=["tickets"])


def format_ticket_item(t: Dict[str, Any], user_map: Dict[str, Any]) -> TicketListItem:
    t_id = str(t["_id"])
    assignee_id = t.get("assignee_id")
    assignee_info = None
    if assignee_id and assignee_id in user_map:
        u = user_map[assignee_id]
        assignee_info = AssigneeInfo(
            id=assignee_id,
            name=u.get("name", "Agent"),
            avatar_color=u.get("avatar_color", "#10B981")
        )

    sla_st = compute_sla_state(t)

    return TicketListItem(
        id=t_id,
        reference=t.get("reference", "SP-0000"),
        subject=t.get("subject", ""),
        summary=t.get("summary"),
        customer_name=t.get("customer_name", "Customer"),
        customer_email=t.get("customer_email", ""),
        customer_order_ref=t.get("customer_order_ref"),
        channel=t.get("channel", "web_form"),
        status=t.get("status", "new"),
        processing_status=t.get("processing_status", "done"),
        processing_error=t.get("processing_error"),
        category=t.get("category"),
        priority=t.get("priority"),
        sentiment=t.get("sentiment"),
        sentiment_score=t.get("sentiment_score"),
        language=t.get("language"),
        ai_confidence=t.get("ai_confidence"),
        requires_human_review=t.get("requires_human_review", False),
        review_reason=t.get("review_reason"),
        is_spam=t.get("is_spam", False),
        queue_id=t.get("queue_id"),
        assignee=assignee_info,
        sla_first_response_due_at=t.get("sla_first_response_due_at"),
        sla_state=sla_st,
        first_responded_at=t.get("first_responded_at"),
        resolved_at=t.get("resolved_at"),
        analyzed_at=t.get("analyzed_at"),
        created_at=t.get("created_at"),
        updated_at=t.get("updated_at")
    )


@router.get("", response_model=TicketListResponse)
def list_tickets(
    q: Optional[str] = None,
    status: Optional[List[str]] = Query(None),
    priority: Optional[List[str]] = Query(None),
    category: Optional[List[str]] = Query(None),
    sentiment: Optional[List[str]] = Query(None),
    queue_id: Optional[str] = None,
    assignee_id: Optional[str] = None,
    needs_review: Optional[bool] = None,
    sla_state: Optional[str] = None,
    include_spam: bool = False,
    sort: str = "created_at",
    order: str = "desc",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    query_filter: Dict[str, Any] = {}

    if not include_spam:
        query_filter["is_spam"] = False

    if q:
        regex = re.compile(re.escape(q), re.IGNORECASE)
        query_filter["$or"] = [
            {"subject": regex},
            {"summary": regex},
            {"customer_name": regex},
            {"customer_email": regex},
            {"reference": regex}
        ]

    if status:
        flat_status = []
        for s in status:
            if s == "open_only":
                flat_status.extend(["new", "open", "pending_customer"])
            elif "," in s:
                flat_status.extend([item.strip() for item in s.split(",") if item.strip()])
            else:
                flat_status.append(s)
        query_filter["status"] = {"$in": flat_status}
    if priority:
        query_filter["priority"] = {"$in": priority}
    if category:
        query_filter["category"] = {"$in": category}
    if sentiment:
        query_filter["sentiment"] = {"$in": sentiment}
    if queue_id:
        query_filter["queue_id"] = queue_id

    if assignee_id:
        if assignee_id == "me":
            query_filter["assignee_id"] = str(current_user["_id"])
        elif assignee_id == "unassigned":
            query_filter["assignee_id"] = None
        else:
            query_filter["assignee_id"] = assignee_id

    if needs_review is not None:
        query_filter["requires_human_review"] = needs_review

    # Sorting
    direction = 1 if order == "asc" else -1
    sort_field = "created_at"
    if sort == "priority":
        sort_field = "priority"
    elif sort == "sla_due":
        sort_field = "sla_first_response_due_at"

    # Fetch candidate documents if SLA filter is needed, otherwise paginate in DB
    if sla_state:
        raw_tickets = list(db.tickets.find(query_filter).sort(sort_field, direction))
        sla_matched = [t for t in raw_tickets if compute_sla_state(t).value == sla_state]
        total = len(sla_matched)
        start_idx = (page - 1) * page_size
        page_tickets = sla_matched[start_idx : start_idx + page_size]
    else:
        total = db.tickets.count_documents(query_filter)
        page_tickets = list(
            db.tickets.find(query_filter)
            .sort(sort_field, direction)
            .skip((page - 1) * page_size)
            .limit(page_size)
        )

    # Fetch only users needed for the current page
    assignee_ids = list({t.get("assignee_id") for t in page_tickets if t.get("assignee_id")})
    if assignee_ids:
        users = list(db.users.find({"_id": {"$in": assignee_ids}}))
        user_map = {str(u["_id"]): u for u in users}
    else:
        user_map = {}

    items = [format_ticket_item(t, user_map) for t in page_tickets]

    return TicketListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size
    )


@router.get("/{id}", response_model=TicketDetailResponse)
def get_ticket(
    id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    ticket = db.tickets.find_one({"$or": [{"_id": id}, {"reference": id}]})
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    t_id = str(ticket["_id"])
    user_map = {}
    assignee_id = ticket.get("assignee_id")
    if assignee_id:
        u = db.users.find_one({"_id": assignee_id})
        if u:
            user_map[str(u["_id"])] = u

    base_item = format_ticket_item(ticket, user_map)

    # Queue name lookup
    queue_name = None
    if ticket.get("queue_id"):
        q_doc = db.queues.find_one({"_id": ticket["queue_id"]})
        if q_doc:
            queue_name = q_doc.get("name")

    # Messages
    raw_messages = list(db.messages.find({"ticket_id": t_id}).sort("created_at", 1))
    messages = [
        MessageResponse(
            id=str(m["_id"]),
            ticket_id=t_id,
            sender_type=m["sender_type"],
            sender_user_id=m.get("sender_user_id"),
            sender_name=m["sender_name"],
            body=m["body"],
            is_internal_note=m.get("is_internal_note", False),
            created_at=m["created_at"]
        )
        for m in raw_messages
    ]

    # Latest pending draft
    latest_pending_draft = db.ai_drafts.find_one(
        {"ticket_id": t_id, "status": DraftStatus.PENDING.value},
        sort=[("created_at", -1)]
    )
    draft_resp = None
    if latest_pending_draft:
        raw_sources = latest_pending_draft.get("sources", [])
        norm_sources = []
        for s in raw_sources:
            if isinstance(s, dict):
                norm_sources.append(
                    ChunkSource(
                        chunk_id=s.get("chunk_id"),
                        document_id=s.get("document_id"),
                        document_title=s.get("document_title") or "Knowledge Base",
                        similarity=float(s.get("similarity", 0.0)),
                        snippet=s.get("snippet") or s.get("content") or "",
                        content=s.get("content") or s.get("snippet") or ""
                    )
                )
            else:
                norm_sources.append(s)

        draft_resp = AIDraftResponse(
            id=str(latest_pending_draft["_id"]),
            ticket_id=t_id,
            body=latest_pending_draft["body"],
            confidence=latest_pending_draft["confidence"],
            model=latest_pending_draft["model"],
            sources=norm_sources,
            missing_information=latest_pending_draft.get("missing_information", []),
            suggested_internal_note=latest_pending_draft.get("suggested_internal_note"),
            status=latest_pending_draft["status"],
            sent_message_id=latest_pending_draft.get("sent_message_id"),
            similarity_to_sent=latest_pending_draft.get("similarity_to_sent"),
            latency_ms=latest_pending_draft.get("latency_ms"),
            input_tokens=latest_pending_draft.get("input_tokens"),
            output_tokens=latest_pending_draft.get("output_tokens"),
            created_at=latest_pending_draft["created_at"]
        )

    # Events
    raw_events = list(db.ticket_events.find({"ticket_id": t_id}).sort("created_at", -1))
    events = [
        TicketEventResponse(
            id=str(e["_id"]),
            ticket_id=t_id,
            type=e["type"],
            actor=e["actor"],
            payload=e.get("payload", {}),
            created_at=e["created_at"]
        )
        for e in raw_events
    ]

    return TicketDetailResponse(
        **base_item.model_dump(),
        entities=ticket.get("entities", {}),
        messages=messages,
        latest_draft=draft_resp,
        events=events,
        queue_name=queue_name
    )


@router.patch("/{id}", response_model=TicketDetailResponse)
def update_ticket(
    id: str,
    payload: TicketPatch,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    ticket = db.tickets.find_one({"$or": [{"_id": id}, {"reference": id}]})
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    ticket_id = str(ticket["_id"])
    user_id = str(current_user["_id"])
    actor_name = current_user.get("name", "agent")
    now = datetime.now(timezone.utc)
    updates: Dict[str, Any] = {"updated_at": now}

    # Check for corrections and record feedback
    if payload.category is not None and payload.category.value != ticket.get("category"):
        ai_val = ticket.get("category")
        updates["category"] = payload.category.value
        db.ai_feedback.insert_one({
            "_id": str(uuid.uuid4()),
            "ticket_id": ticket_id,
            "field": "category",
            "ai_value": ai_val,
            "human_value": payload.category.value,
            "user_id": user_id,
            "created_at": now
        })
        log_ticket_event(db, ticket_id, EventType.FIELD_CORRECTED, actor_name, {
            "field": "category",
            "old": ai_val,
            "new": payload.category.value
        })

    if payload.priority is not None and payload.priority.value != ticket.get("priority"):
        ai_val = ticket.get("priority")
        updates["priority"] = payload.priority.value
        # Recompute SLA due date based on ticket.created_at
        app_settings = db.app_settings.find_one({"_id": "app_settings"}) or {}
        c_at = ticket.get("created_at") or now
        updates["sla_first_response_due_at"] = compute_sla_due(c_at, payload.priority, app_settings)

        db.ai_feedback.insert_one({
            "_id": str(uuid.uuid4()),
            "ticket_id": ticket_id,
            "field": "priority",
            "ai_value": ai_val,
            "human_value": payload.priority.value,
            "user_id": user_id,
            "created_at": now
        })
        log_ticket_event(db, ticket_id, EventType.FIELD_CORRECTED, actor_name, {
            "field": "priority",
            "old": ai_val,
            "new": payload.priority.value
        })

    if payload.sentiment is not None and payload.sentiment.value != ticket.get("sentiment"):
        ai_val = ticket.get("sentiment")
        updates["sentiment"] = payload.sentiment.value
        db.ai_feedback.insert_one({
            "_id": str(uuid.uuid4()),
            "ticket_id": ticket_id,
            "field": "sentiment",
            "ai_value": ai_val,
            "human_value": payload.sentiment.value,
            "user_id": user_id,
            "created_at": now
        })
        log_ticket_event(db, ticket_id, EventType.FIELD_CORRECTED, actor_name, {
            "field": "sentiment",
            "old": ai_val,
            "new": payload.sentiment.value
        })

    if payload.status is not None and payload.status.value != ticket.get("status"):
        updates["status"] = payload.status.value
        if payload.status == TicketStatus.RESOLVED:
            updates["resolved_at"] = now
        log_ticket_event(db, ticket_id, EventType.STATUS_CHANGED, actor_name, {
            "old": ticket.get("status"),
            "new": payload.status.value
        })

    if payload.assignee_id is not None:
        updates["assignee_id"] = payload.assignee_id
        assignee = db.users.find_one({"_id": payload.assignee_id})
        log_ticket_event(db, ticket_id, EventType.ASSIGNED, actor_name, {
            "assignee_name": assignee.get("name") if assignee else "Unassigned"
        })

    if payload.queue_id is not None:
        updates["queue_id"] = payload.queue_id
        q_doc = db.queues.find_one({"_id": payload.queue_id})
        log_ticket_event(db, ticket_id, EventType.ROUTED, actor_name, {
            "queue_name": q_doc.get("name") if q_doc else "General"
        })

    db.tickets.update_one({"_id": ticket_id}, {"$set": updates})
    return get_ticket(ticket_id, current_user, db)


@router.post("/{id}/messages", response_model=MessageResponse)
def add_message(
    id: str,
    payload: MessageCreate,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    ticket = db.tickets.find_one({"$or": [{"_id": id}, {"reference": id}]})
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    ticket_id = str(ticket["_id"])
    user_id = str(current_user["_id"])
    sender_name = current_user.get("name", "Agent")
    now = datetime.now(timezone.utc)
    msg_id = str(uuid.uuid4())

    msg_doc = {
        "_id": msg_id,
        "ticket_id": ticket_id,
        "sender_type": SenderType.AGENT.value,
        "sender_user_id": user_id,
        "sender_name": sender_name,
        "body": payload.body,
        "is_internal_note": payload.is_internal_note,
        "created_at": now
    }
    db.messages.insert_one(msg_doc)

    if payload.is_internal_note:
        log_ticket_event(db, ticket_id, EventType.NOTE_ADDED, sender_name, {})
    else:
        # Public agent reply
        updates: Dict[str, Any] = {
            "status": TicketStatus.PENDING_CUSTOMER.value,
            "updated_at": now
        }
        if not ticket.get("first_responded_at"):
            updates["first_responded_at"] = now

        db.tickets.update_one({"_id": ticket_id}, {"$set": updates})

        # Evaluate and classify pending draft outcome
        pending_draft = db.ai_drafts.find_one(
            {"ticket_id": ticket_id, "status": DraftStatus.PENDING.value},
            sort=[("created_at", -1)]
        )
        if pending_draft:
            draft_body = pending_draft.get("body", "")
            ratio = difflib.SequenceMatcher(None, draft_body, payload.body).ratio()
            if ratio >= 0.98:
                outcome = DraftStatus.ACCEPTED_AS_IS.value
            elif ratio >= 0.60:
                outcome = DraftStatus.EDITED.value
            else:
                outcome = DraftStatus.REWRITTEN.value

            db.ai_drafts.update_one(
                {"_id": pending_draft["_id"]},
                {"$set": {
                    "status": outcome,
                    "sent_message_id": msg_id,
                    "similarity_to_sent": round(float(ratio), 4)
                }}
            )

        # Simulate outbound email
        default_email_sender.send(
            to_email=ticket.get("customer_email", ""),
            to_name=ticket.get("customer_name", "Customer"),
            subject=f"Re: [{ticket.get('reference')}] {ticket.get('subject')}",
            body=payload.body
        )

        log_ticket_event(db, ticket_id, EventType.REPLY_SENT, sender_name, {"message_id": msg_id})

    return MessageResponse(
        id=msg_id,
        ticket_id=ticket_id,
        sender_type=SenderType.AGENT,
        sender_user_id=user_id,
        sender_name=sender_name,
        body=payload.body,
        is_internal_note=payload.is_internal_note,
        created_at=now
    )


@router.post("/{id}/draft", status_code=status.HTTP_202_ACCEPTED)
def regenerate_draft_endpoint(
    id: str,
    background_tasks: BackgroundTasks,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    ticket = db.tickets.find_one({"$or": [{"_id": id}, {"reference": id}]})
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    ticket_id = str(ticket["_id"])
    background_tasks.add_task(run_regenerate_draft_task, ticket_id)
    return {"message": "Draft regeneration scheduled"}


@router.post("/{id}/draft/discard", status_code=status.HTTP_200_OK)
def discard_draft(
    id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    ticket = db.tickets.find_one({"$or": [{"_id": id}, {"reference": id}]})
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    ticket_id = str(ticket["_id"])
    db.ai_drafts.update_many(
        {"ticket_id": ticket_id, "status": DraftStatus.PENDING.value},
        {"$set": {"status": DraftStatus.DISCARDED.value}}
    )
    return {"message": "Draft discarded"}


@router.post("/{id}/reanalyze", status_code=status.HTTP_202_ACCEPTED)
def reanalyze_ticket_endpoint(
    id: str,
    background_tasks: BackgroundTasks,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    ticket = db.tickets.find_one({"$or": [{"_id": id}, {"reference": id}]})
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    ticket_id = str(ticket["_id"])
    background_tasks.add_task(run_process_ticket_task, ticket_id)
    return {"message": "Ticket re-analysis scheduled"}


@router.post("/{id}/customer-reply", status_code=status.HTTP_200_OK)
def simulate_customer_reply(
    id: str,
    payload: CustomerReplyRequest,
    background_tasks: BackgroundTasks,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db)
):
    if not settings.DEMO_MODE:
        raise HTTPException(status_code=404, detail="Endpoint only available in demo mode")

    ticket = db.tickets.find_one({"$or": [{"_id": id}, {"reference": id}]})
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    ticket_id = str(ticket["_id"])
    now = datetime.now(timezone.utc)
    msg_id = str(uuid.uuid4())
    customer_name = ticket.get("customer_name", "Customer")

    msg_doc = {
        "_id": msg_id,
        "ticket_id": ticket_id,
        "sender_type": SenderType.CUSTOMER.value,
        "sender_user_id": None,
        "sender_name": customer_name,
        "body": payload.body,
        "is_internal_note": False,
        "created_at": now
    }
    db.messages.insert_one(msg_doc)

    db.tickets.update_one(
        {"_id": ticket_id},
        {"$set": {"status": TicketStatus.OPEN.value, "updated_at": now}}
    )

    log_ticket_event(db, ticket_id, EventType.CUSTOMER_REPLIED, customer_name, {"simulated": True})
    background_tasks.add_task(run_regenerate_draft_task, ticket_id)

    return {"message": "Customer reply simulated and draft regeneration scheduled"}
