import threading
from datetime import datetime, timedelta, timezone
from pymongo.database import Database
from app.core.db import get_db
from app.ai.pipeline import process_ticket, regenerate_draft
from app.core.logging import logger


def run_process_ticket_task(ticket_id: str):
    db = get_db()
    process_ticket(db, ticket_id)


def run_regenerate_draft_task(ticket_id: str):
    db = get_db()
    regenerate_draft(db, ticket_id)


def _recover_ticket(ticket_id: str):
    try:
        db = get_db()
        process_ticket(db, ticket_id)
    except Exception as err:
        logger.error(f"Error recovering ticket {ticket_id}: {err}")


def run_startup_recovery_sweep():
    """
    On app startup, find tickets with processing_status in ('pending', 'processing')
    and updated_at < now() - 3 minutes, and re-run their processing in background threads.
    """
    try:
        db = get_db()
        stuck_threshold = datetime.now(timezone.utc) - timedelta(minutes=3)
        stuck_tickets = list(db.tickets.find({
            "processing_status": {"$in": ["pending", "processing"]},
            "$or": [
                {"updated_at": {"$lt": stuck_threshold}},
                {"updated_at": None}
            ]
        }))

        if stuck_tickets:
            logger.info(f"Startup recovery sweep: Found {len(stuck_tickets)} stuck tickets. Re-queueing in background...")
            for t in stuck_tickets:
                ticket_id = str(t["_id"])
                thread = threading.Thread(target=_recover_ticket, args=(ticket_id,), daemon=True)
                thread.start()
    except Exception as e:
        logger.error(f"Error in startup recovery sweep: {e}")
