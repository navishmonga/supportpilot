import re
import uuid
from datetime import datetime, timezone
from typing import Dict, Any, Optional
from bson import ObjectId
from pymongo.database import Database
from app.ai.providers import get_llm_provider
from app.ai.providers.base import DraftContext
from app.ai.retriever import retrieve_relevant_chunks
from app.services.routing_service import route_ticket
from app.services.sla_service import compute_sla_due
from app.schemas.common import ProcessingStatus, TicketStatus, DraftStatus, EventType
from app.core.logging import logger


def sanitize_text(text: str) -> str:
    # Strip HTML tags
    clean = re.sub(r"<[^>]+>", " ", text)
    # Collapse multiple whitespace
    clean = re.sub(r"\s+", " ", clean).strip()
    return clean


def log_ticket_event(db: Database, ticket_id: str, event_type: EventType, actor: str, payload: Dict[str, Any] = None):
    event_doc = {
        "_id": str(uuid.uuid4()),
        "ticket_id": ticket_id,
        "type": event_type.value if hasattr(event_type, "value") else str(event_type),
        "actor": actor,
        "payload": payload or {},
        "created_at": datetime.now(timezone.utc)
    }
    db.ticket_events.insert_one(event_doc)


def process_ticket(db: Database, ticket_id: str):
    logger.info(f"Starting AI triage pipeline for ticket {ticket_id}")
    ticket = db.tickets.find_one({"_id": ticket_id})
    if not ticket:
        logger.error(f"Ticket {ticket_id} not found in database")
        return

    # 1. Set processing status
    db.tickets.update_one(
        {"_id": ticket_id},
        {"$set": {"processing_status": ProcessingStatus.PROCESSING.value, "updated_at": datetime.now(timezone.utc)}}
    )

    try:
        # Load messages
        messages = list(db.messages.find({"ticket_id": ticket_id}).sort("created_at", 1))
        customer_msgs = [m for m in messages if m.get("sender_type") == "customer"]
        latest_cust_msg = customer_msgs[-1]["body"] if customer_msgs else ticket.get("subject", "")

        sanitized_body = sanitize_text(latest_cust_msg)

        # Load settings
        app_settings = db.app_settings.find_one({"_id": "app_settings"}) or {}
        company_name = app_settings.get("company_name", "Brightly")

        # 2. Analyze
        provider = get_llm_provider()
        analysis = provider.analyze_ticket(
            subject=ticket.get("subject", ""),
            customer_name=ticket.get("customer_name", "Customer"),
            body=sanitized_body,
            company_name=company_name
        )

        now = datetime.now(timezone.utc)

        # 3. Update ticket with analysis
        db.tickets.update_one(
            {"_id": ticket_id},
            {"$set": {
                "category": analysis.category.value,
                "priority": analysis.priority.value,
                "sentiment": analysis.sentiment.value,
                "sentiment_score": analysis.sentiment_score,
                "summary": analysis.summary,
                "language": analysis.language,
                "ai_confidence": analysis.confidence,
                "requires_human_review": analysis.requires_human_review,
                "review_reason": analysis.review_reason,
                "is_spam": analysis.is_spam,
                "entities": analysis.entities,
                "analyzed_at": now,
                "updated_at": now
            }}
        )

        log_ticket_event(db, ticket_id, EventType.AI_ANALYZED, "ai", {
            "category": analysis.category.value,
            "priority": analysis.priority.value,
            "sentiment": analysis.sentiment.value,
            "confidence": analysis.confidence,
            "requires_human_review": analysis.requires_human_review
        })

        # 4. Routing & SLA
        queue, assigned_agent = route_ticket(db, analysis.category.value, is_spam=analysis.is_spam)
        queue_id = str(queue["_id"]) if queue else None
        assignee_id = str(assigned_agent["_id"]) if assigned_agent else None

        ticket_created_at = ticket.get("created_at") or now
        sla_due = compute_sla_due(ticket_created_at, analysis.priority, app_settings)

        status = TicketStatus.OPEN.value if assignee_id else TicketStatus.NEW.value
        if analysis.is_spam:
            status = TicketStatus.CLOSED.value

        db.tickets.update_one(
            {"_id": ticket_id},
            {"$set": {
                "queue_id": queue_id,
                "assignee_id": assignee_id,
                "sla_first_response_due_at": sla_due,
                "status": status,
                "updated_at": now
            }}
        )

        if queue:
            log_ticket_event(db, ticket_id, EventType.ROUTED, "ai", {
                "queue_name": queue.get("name", "General"),
                "queue_id": queue_id
            })

        if assigned_agent:
            log_ticket_event(db, ticket_id, EventType.ASSIGNED, "system", {
                "assignee_name": assigned_agent.get("name"),
                "assignee_id": assignee_id
            })

        # 5. Skip drafting if spam
        if analysis.is_spam:
            db.tickets.update_one(
                {"_id": ticket_id},
                {"$set": {"processing_status": ProcessingStatus.DONE.value}}
            )
            logger.info(f"Ticket {ticket_id} identified as spam and closed without draft.")
            return

        # 6. Retrieve RAG chunks
        query_text = f"{ticket.get('subject', '')}\n{sanitized_body[:1000]}"
        retrieved_chunks = retrieve_relevant_chunks(db, query_text)

        # 7. Draft reply
        draft_ctx = DraftContext(
            reference=ticket.get("reference", "SP-1001"),
            subject=ticket.get("subject", ""),
            customer_name=ticket.get("customer_name", "Customer"),
            category=analysis.category.value,
            priority=analysis.priority.value,
            sentiment=analysis.sentiment.value,
            language=analysis.language,
            retrieved_chunks=retrieved_chunks,
            thread_messages=messages,
            company_name=company_name,
            support_brand=app_settings.get("support_brand", "Brightly Support"),
            reply_tone=app_settings.get("reply_tone", "friendly"),
            signature=app_settings.get("signature", "Best regards,\nBrightly Support Team")
        )

        try:
            draft_provider = get_llm_provider()
            draft_res = draft_provider.draft_reply(draft_ctx)
            draft_doc = {
                "_id": str(uuid.uuid4()),
                "ticket_id": ticket_id,
                "body": draft_res.reply_body,
                "confidence": draft_res.confidence.value,
                "model": draft_res.model,
                "sources": retrieved_chunks,
                "missing_information": draft_res.missing_information,
                "suggested_internal_note": draft_res.suggested_internal_note,
                "status": DraftStatus.PENDING.value,
                "sent_message_id": None,
                "similarity_to_sent": None,
                "latency_ms": draft_res.latency_ms,
                "input_tokens": draft_res.input_tokens,
                "output_tokens": draft_res.output_tokens,
                "created_at": datetime.now(timezone.utc)
            }
            db.ai_drafts.insert_one(draft_doc)

            log_ticket_event(db, ticket_id, EventType.DRAFT_GENERATED, "ai", {
                "confidence": draft_res.confidence.value,
                "sources_count": len(retrieved_chunks)
            })
        except Exception as draft_err:
            logger.error(f"Failed drafting reply for ticket {ticket_id}: {draft_err}")
            log_ticket_event(db, ticket_id, EventType.PROCESSING_FAILED, "ai", {
                "step": "draft",
                "error": str(draft_err)
            })

        # 8. Mark done
        db.tickets.update_one(
            {"_id": ticket_id},
            {"$set": {
                "processing_status": ProcessingStatus.DONE.value,
                "processing_error": None,
                "updated_at": datetime.now(timezone.utc)
            }}
        )
        logger.info(f"Triage and drafting completed for ticket {ticket_id}")

    except Exception as e:
        logger.exception(f"AI Pipeline failed on ticket {ticket_id}: {e}")
        db.tickets.update_one(
            {"_id": ticket_id},
            {"$set": {
                "processing_status": ProcessingStatus.FAILED.value,
                "processing_error": str(e),
                "updated_at": datetime.now(timezone.utc)
            }}
        )
        log_ticket_event(db, ticket_id, EventType.PROCESSING_FAILED, "system", {"error": str(e)})


def regenerate_draft(db: Database, ticket_id: str):
    """Regenerates draft reply only using current message thread."""
    ticket = db.tickets.find_one({"_id": ticket_id})
    if not ticket:
        return

    # Mark existing pending drafts as discarded
    db.ai_drafts.update_many(
        {"ticket_id": ticket_id, "status": DraftStatus.PENDING.value},
        {"$set": {"status": DraftStatus.DISCARDED.value}}
    )

    messages = list(db.messages.find({"ticket_id": ticket_id}).sort("created_at", 1))
    customer_msgs = [m for m in messages if m.get("sender_type") == "customer"]
    latest_cust_msg = customer_msgs[-1]["body"] if customer_msgs else ticket.get("subject", "")

    app_settings = db.app_settings.find_one({"_id": "app_settings"}) or {}
    company_name = app_settings.get("company_name", "Brightly")

    query_text = f"{ticket.get('subject', '')}\n{latest_cust_msg[:1000]}"
    retrieved_chunks = retrieve_relevant_chunks(db, query_text)

    provider = get_llm_provider()
    draft_ctx = DraftContext(
        reference=ticket.get("reference", "SP-1001"),
        subject=ticket.get("subject", ""),
        customer_name=ticket.get("customer_name", "Customer"),
        category=ticket.get("category", "general_inquiry"),
        priority=ticket.get("priority", "medium"),
        sentiment=ticket.get("sentiment", "neutral"),
        language=ticket.get("language", "en"),
        retrieved_chunks=retrieved_chunks,
        thread_messages=messages,
        company_name=company_name,
        support_brand=app_settings.get("support_brand", "Brightly Support"),
        reply_tone=app_settings.get("reply_tone", "friendly"),
        signature=app_settings.get("signature", "Best regards,\nBrightly Support Team")
    )

    try:
        draft_res = provider.draft_reply(draft_ctx)
        draft_doc = {
            "_id": str(uuid.uuid4()),
            "ticket_id": ticket_id,
            "body": draft_res.reply_body,
            "confidence": draft_res.confidence.value,
            "model": draft_res.model,
            "sources": retrieved_chunks,
            "missing_information": draft_res.missing_information,
            "suggested_internal_note": draft_res.suggested_internal_note,
            "status": DraftStatus.PENDING.value,
            "sent_message_id": None,
            "similarity_to_sent": None,
            "latency_ms": draft_res.latency_ms,
            "input_tokens": draft_res.input_tokens,
            "output_tokens": draft_res.output_tokens,
            "created_at": datetime.now(timezone.utc)
        }
        db.ai_drafts.insert_one(draft_doc)

        log_ticket_event(db, ticket_id, EventType.DRAFT_GENERATED, "ai", {
            "action": "regenerated",
            "confidence": draft_res.confidence.value
        })
    except Exception as draft_err:
        logger.error(f"Failed drafting reply during regeneration for ticket {ticket_id}: {draft_err}")
        log_ticket_event(db, ticket_id, EventType.PROCESSING_FAILED, "ai", {
            "step": "regenerate_draft",
            "error": str(draft_err)
        })
