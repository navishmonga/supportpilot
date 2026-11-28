from typing import Optional, Tuple, Dict, Any, List
from pymongo.database import Database
from app.schemas.common import Category, TicketStatus


def route_ticket(db: Database, category: Optional[str], is_spam: bool = False) -> Tuple[Optional[Dict[str, Any]], Optional[Dict[str, Any]]]:
    """
    Returns (assigned_queue, assigned_agent) based on category and load.
    """
    if is_spam or not category:
        queue = db.queues.find_one({"slug": "general"})
    else:
        queue = db.queues.find_one({"categories": category})
        if not queue:
            queue = db.queues.find_one({"slug": "general"})

    if not queue:
        # Fallback to any queue
        queue = db.queues.find_one()

    if not queue:
        return None, None

    # Find member user IDs of this queue
    queue_id = str(queue["_id"])
    memberships = list(db.queue_members.find({"queue_id": queue_id}))
    member_user_ids = [m["user_id"] for m in memberships]

    if not member_user_ids:
        # If no explicit members, check if any agents exist
        candidates = list(db.users.find({
            "is_available": True,
            "role": {"$in": ["agent", "admin"]}
        }))
    else:
        candidates = list(db.users.find({
            "_id": {"$in": member_user_ids},
            "is_available": True,
            "role": {"$in": ["agent", "admin"]}
        }))

    if not candidates:
        return queue, None

    # Count active tickets (new, open, pending_customer) for each candidate
    candidate_scores: List[Tuple[int, str, Dict[str, Any]]] = []
    for user in candidates:
        user_id = str(user["_id"])
        open_count = db.tickets.count_documents({
            "assignee_id": user_id,
            "status": {"$in": [TicketStatus.NEW.value, TicketStatus.OPEN.value, TicketStatus.PENDING_CUSTOMER.value]}
        })
        candidate_scores.append((open_count, user.get("name", ""), user))

    # Sort by fewest open tickets, then alphabetical by name
    candidate_scores.sort(key=lambda x: (x[0], x[1]))
    assigned_agent = candidate_scores[0][2]
    return queue, assigned_agent
