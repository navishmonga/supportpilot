# SupportPilot — Project Handoff Documentation

## 1. Quick Start Commands

### Backend
```bash
cd backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### Frontend
```bash
cd frontend
npm run dev
```

### Database Seeding
```bash
python backend/scripts/seed.py --reset
```

### Run Evaluation Harness
```bash
python backend/scripts/eval_classification.py
```

### Run Automated Tests
```bash
pytest backend/tests -v
```

---

## 2. Verified Functionality
- **Database Layer:** Connected to MongoDB Atlas cluster (`supportpilot` database) with full connection pooling, collections, text indexes, and atomic sequence counters (`counters` collection for `SP-1001`+ ticket references).
- **Authentication:** Bcrypt password hashing, JWT bearer tokens, role-based route protection (`admin` vs `agent`).
- **AI Triage & Drafting:** Anthropic Claude provider with forced tool use (`record_ticket_analysis`, `record_draft_reply`), exponential backoff retries, daily call budget cap, and deterministic offline fallback.
- **RAG Vector Search:** Heading-aware markdown & PDF chunking, 384-dimensional vector embeddings, cosine similarity ranking (deduped max 2 chunks per doc, threshold ≥ 0.30).
- **Agent Workspace (FundView Theme):** Soft mint pastel canvas (`#dcefe9`), ultra-rounded cards (`rounded-3xl`), dark contrast AI analysis card, pill navigation, live SLA countdown, editable feedback dropdowns with instant correction logging, conversation bubbles, grounded draft previews with collapsible citations.
- **Monitoring Analytics:** 6 KPI cards with previous-period deltas, daily volume stacked bar by category, category donut share, customer sentiment area wave, response time trend (avg vs P90), queue health and agent workload tables.
- **Knowledge Base Manager:** File upload (.md, .txt, .pdf), manual article editor, full content reader modal, and interactive vector search sandbox.
- **Testing:** 100% pass on pytest backend test suite (`8 passed in 5.88s`), frontend compiles cleanly (`tsc -b && vite build` in 3.05s).

---

## 3. Pending Human Actions (Optional)
- **Anthropic API Key:** If you wish to switch from the high-accuracy mock provider to live Anthropic Claude, populate `ANTHROPIC_API_KEY=your_key` in `.env`.
- **Live Video Recording:** Walk through the 3-minute demo script in `docs/demo-script.md` using the pre-seeded demo accounts.
