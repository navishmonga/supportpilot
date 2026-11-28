from pymongo import MongoClient, ASCENDING, DESCENDING, TEXT, ReturnDocument
from pymongo.database import Database
from app.core.config import settings
from app.core.logging import logger
from typing import Optional

_client: Optional[MongoClient] = None


def get_client() -> MongoClient:
    global _client
    if _client is None:
        # Configuration aligned with mongodb-connection skill guidelines
        _client = MongoClient(
            settings.MONGODB_URI,
            maxPoolSize=50,
            minPoolSize=5,
            maxIdleTimeMS=300000,
            connectTimeoutMS=10000,
            serverSelectionTimeoutMS=5000,
            appName="SupportPilot",
        )
    return _client


def get_db() -> Database:
    client = get_client()
    return client[settings.MONGODB_DB]


def get_next_ticket_reference() -> str:
    db = get_db()
    # Ensure baseline sequence starts at 1000 if not present
    db.counters.update_one(
        {"_id": "ticket_reference"},
        {"$setOnInsert": {"seq": 1000}},
        upsert=True
    )
    counter = db.counters.find_one_and_update(
        {"_id": "ticket_reference"},
        {"$inc": {"seq": 1}},
        return_document=ReturnDocument.AFTER
    )
    seq = counter.get("seq", 1001)
    return f"SP-{seq}"


def init_db():
    """Ensure all required collections and indexes exist."""
    db = get_db()
    logger.info("Initializing MongoDB collections and indexes...")

    # Initialize sequence counter if absent
    if not db.counters.find_one({"_id": "ticket_reference"}):
        db.counters.insert_one({"_id": "ticket_reference", "seq": 1000})

    # Users
    db.users.create_index([("email", ASCENDING)], unique=True)
    db.users.create_index([("role", ASCENDING)])
    db.users.create_index([("is_available", ASCENDING)])

    # Queues
    db.queues.create_index([("slug", ASCENDING)], unique=True)

    # Tickets
    db.tickets.create_index([("reference", ASCENDING)], unique=True)
    db.tickets.create_index([("status", ASCENDING)])
    db.tickets.create_index([("assignee_id", ASCENDING)])
    db.tickets.create_index([("queue_id", ASCENDING)])
    db.tickets.create_index([("priority", ASCENDING)])
    db.tickets.create_index([("category", ASCENDING)])
    db.tickets.create_index([("processing_status", ASCENDING)])
    db.tickets.create_index([("created_at", DESCENDING)])
    db.tickets.create_index([("sla_first_response_due_at", ASCENDING)])
    try:
        # Drop existing text index if it had default language override
        for idx in db.tickets.list_indexes():
            if "subject_text_summary_text" in idx.get("name", ""):
                db.tickets.drop_index(idx["name"])
        db.tickets.create_index(
            [("subject", TEXT), ("summary", TEXT)],
            default_language="none",
            language_override="_no_lang_override"
        )
    except Exception as e:
        logger.warning(f"Text index on tickets note: {e}")

    # Messages
    db.messages.create_index([("ticket_id", ASCENDING), ("created_at", ASCENDING)])

    # AI Drafts
    db.ai_drafts.create_index([("ticket_id", ASCENDING), ("created_at", DESCENDING)])
    db.ai_drafts.create_index([("ticket_id", ASCENDING), ("status", ASCENDING)])

    # AI Feedback
    db.ai_feedback.create_index([("ticket_id", ASCENDING), ("created_at", DESCENDING)])

    # Ticket Events
    db.ticket_events.create_index([("ticket_id", ASCENDING), ("created_at", ASCENDING)])

    # KB Documents & Chunks
    db.kb_documents.create_index([("created_at", DESCENDING)])
    db.kb_chunks.create_index([("document_id", ASCENDING), ("chunk_index", ASCENDING)])

    # LLM Usage
    db.llm_usage.create_index([("day", ASCENDING)], unique=True)

    # Initialize default settings if not present
    if not db.app_settings.find_one({"_id": "app_settings"}):
        db.app_settings.insert_one({
            "_id": "app_settings",
            "company_name": "Brightly",
            "support_brand": "Brightly Support",
            "reply_tone": "friendly",
            "signature": "Best regards,\nBrightly Support Team",
            "sla_urgent_minutes": 60,
            "sla_high_minutes": 240,
            "sla_medium_minutes": 480,
            "sla_low_minutes": 1440,
            "manual_minutes_per_ticket": 6,
        })
    logger.info("MongoDB initialization completed successfully.")
