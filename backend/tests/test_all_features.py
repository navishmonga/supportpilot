import uuid
import difflib
from datetime import datetime, timedelta, timezone
from app.services.sla_service import compute_sla_due, compute_sla_state
from app.services.routing_service import route_ticket
from app.ai.chunking import split_text_into_chunks
from app.ai.pipeline import process_ticket
from app.ai.retriever import retrieve_relevant_chunks
from app.services.kb_service import ingest_document
from app.schemas.common import Priority, SLAState, TicketStatus, ProcessingStatus, Category


def test_auth(client):
    # Success admin login
    res = client.post("/api/auth/login", json={"email": "admin@supportpilot.demo", "password": "Demo@1234"})
    assert res.status_code == 200
    token = res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Success agent login
    agent_res = client.post("/api/auth/login", json={"email": "maya@supportpilot.demo", "password": "Demo@1234"})
    assert agent_res.status_code == 200
    agent_token = agent_res.json()["access_token"]
    agent_headers = {"Authorization": f"Bearer {agent_token}"}

    # Wrong password failure
    bad_res = client.post("/api/auth/login", json={"email": "admin@supportpilot.demo", "password": "WrongPassword"})
    assert bad_res.status_code == 401

    # Role enforcement: Agent cannot edit settings (PUT /api/settings requires admin)
    forbidden_res = client.put("/api/settings", json={"company_name": "Hacked"}, headers=agent_headers)
    assert forbidden_res.status_code == 403

    # Admin can edit settings
    ok_res = client.put("/api/settings", json={"company_name": "Brightly"}, headers=headers)
    assert ok_res.status_code == 200


def test_public_intake(client):
    # Valid submission
    payload = {
        "customer_name": "Test Customer",
        "customer_email": "test@customer.demo",
        "subject": "Need invoice copy for October",
        "message": "Hello, please provide invoice INV-9901 for our records.",
        "order_ref": "INV-9901"
    }
    res = client.post("/api/public/tickets", json={**payload, "subject": "Valid invoice request"})
    assert res.status_code == 201
    data = res.json()
    assert "reference" in data
    assert data["reference"].startswith("SP-")


def test_routing(db):
    queue, assigned_agent = route_ticket(db, "billing", is_spam=False)
    assert queue is not None
    assert queue["slug"] == "billing"
    assert assigned_agent is not None


def test_sla():
    now = datetime.now(timezone.utc)
    settings_dict = {"sla_urgent_minutes": 60, "sla_high_minutes": 240, "sla_medium_minutes": 480, "sla_low_minutes": 1440}

    # Urgent due in 60m
    due = compute_sla_due(now, Priority.URGENT, settings_dict)
    assert int((due - now).total_seconds() / 60) == 60

    # Met
    t_met = {
        "created_at": now - timedelta(hours=2),
        "sla_first_response_due_at": now + timedelta(hours=2),
        "first_responded_at": now - timedelta(hours=1),
        "status": "open"
    }
    assert compute_sla_state(t_met, now) == SLAState.MET

    # Breached
    t_breached = {
        "created_at": now - timedelta(hours=5),
        "sla_first_response_due_at": now - timedelta(hours=1),
        "first_responded_at": None,
        "status": "open"
    }
    assert compute_sla_state(t_breached, now) == SLAState.BREACHED

    # At Risk (<25% of window remaining)
    t_risk = {
        "created_at": now - timedelta(hours=3),
        "sla_first_response_due_at": now + timedelta(minutes=15),
        "first_responded_at": None,
        "status": "open"
    }
    assert compute_sla_state(t_risk, now) == SLAState.AT_RISK


def test_draft_outcome():
    draft = "Hi Alex, thank you for reaching out to Brightly Support. We can assist with your refund."
    sent_same = "Hi Alex, thank you for reaching out to Brightly Support. We can assist with your refund."
    ratio_same = difflib.SequenceMatcher(None, draft, sent_same).ratio()
    assert ratio_same >= 0.98

    sent_edited = "Hi Alex, thanks for contacting Brightly. We can help process your refund today."
    ratio_edited = difflib.SequenceMatcher(None, draft, sent_edited).ratio()
    assert 0.60 <= ratio_edited < 0.98

    sent_rewritten = "No problem."
    ratio_rewritten = difflib.SequenceMatcher(None, draft, sent_rewritten).ratio()
    assert ratio_rewritten < 0.60


def test_chunking():
    doc_title = "Billing FAQ"
    sample_text = (
        "# Invoices\n\n"
        "Here are instructions for downloading your invoice in PDF format. " * 15 + "\n\n"
        "## Payment Methods\n\n"
        "We support Visa, Mastercard, and Amex credit cards. " * 15
    )
    chunks = split_text_into_chunks(doc_title, sample_text)
    assert len(chunks) >= 2
    assert "Billing FAQ > Invoices" in chunks[0]["content"]


def test_pipeline_mock(db):
    t_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    test_ref = f"SP-T-{uuid.uuid4().hex[:6]}"
    db.tickets.insert_one({
        "_id": t_id,
        "reference": test_ref,
        "subject": "Charged twice on my credit card",
        "customer_name": "Test Runner",
        "customer_email": "runner@test.demo",
        "channel": "web_form",
        "status": "new",
        "processing_status": "pending",
        "created_at": now
    })
    db.messages.insert_one({
        "_id": str(uuid.uuid4()),
        "ticket_id": t_id,
        "sender_type": "customer",
        "sender_name": "Test Runner",
        "body": "Hi, I was charged twice for $72 on Oct 3rd. Please fix this.",
        "is_internal_note": False,
        "created_at": now
    })

    process_ticket(db, t_id)

    updated = db.tickets.find_one({"_id": t_id})
    assert updated["processing_status"] == ProcessingStatus.DONE.value
    assert updated["category"] == Category.BILLING.value
    assert updated["queue_id"] is not None
    assert updated["sla_first_response_due_at"] is not None

    draft = db.ai_drafts.find_one({"ticket_id": t_id, "status": "pending"})
    assert draft is not None
    assert "Test" in draft["body"]


def test_threading(client, db):
    # Find an existing ticket reference
    existing = db.tickets.find_one({"reference": {"$exists": True}})
    assert existing is not None
    ref = existing["reference"]
    t_id = str(existing["_id"])

    initial_msg_count = db.messages.count_documents({"ticket_id": t_id})

    # Send webhook with [SP-####]
    webhook_headers = {"X-Webhook-Secret": "demo-webhook-secret"}
    payload = {
        "from_email": "customer@reply.demo",
        "from_name": "Reply Customer",
        "subject": f"Re: [{ref}] Question update",
        "text": "Following up with additional details."
    }
    res = client.post("/api/webhooks/inbound-email", json=payload, headers=webhook_headers)
    assert res.status_code == 200
    assert res.json()["status"] == "threaded"

    new_msg_count = db.messages.count_documents({"ticket_id": t_id})
    assert new_msg_count == initial_msg_count + 1
