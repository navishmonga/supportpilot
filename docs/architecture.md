# SupportPilot — System Architecture

SupportPilot is an AI-powered customer support copilot designed for small teams. It automates ticket triage, priority scoring, sentiment analysis, smart queue routing, and knowledge-grounded reply drafting with a strict human-in-the-loop guardrail.

---

## 1. High-Level Architecture Diagram

```mermaid
flowchart TB
  subgraph Intake [Customer Intake Channels]
    W[Customer Web Form /submit] -->|HTTP POST| API[FastAPI Application]
    E[Inbound Email Webhook] -->|Signed Webhook| API
  end

  subgraph Backend [FastAPI Backend Engine]
    API --> DB[(MongoDB Atlas)]
    API --> BG[Background Task Processor]
    
    subgraph AIPipeline [AI Copilot Pipeline]
      BG --> AN[Triage Engine - Anthropic Claude / Mock]
      AN --> RT[Queue Router & Least-Loaded Agent Assignment]
      RT --> SLA[SLA Due Calculator]
      SLA --> RAG[RAG Vector Retriever - 384d Cosine Similarity]
      RAG --> DR[Draft Generator - Grounded in KB Chunks]
    end

    AN -->|Category, Priority, Sentiment, Entities| DB
    RT -->|Queue & Assignee| DB
    SLA -->|SLA Due Date| DB
    DR -->|Pending AI Draft + Citations| DB
  end

  subgraph Client [Agent & Admin Workspace]
    UI[React 18 + Vite + Tailwind CSS] <-->|JWT Authenticated REST| API
  end
```

---

## 2. Request Lifecycle for Inbound Tickets

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant API as FastAPI /api
    participant DB as MongoDB Atlas
    participant Worker as Background Processor
    participant AI as Claude / Mock LLM
    participant Agent as Support Agent UI

    Customer->>API: POST /api/public/tickets (Subject, Message)
    API->>DB: Insert ticket (status='new', processing_status='pending')
    API->>DB: Insert initial customer message
    API-->>Customer: 201 Created (Ref: SP-1071)
    API->)Worker: Trigger async process_ticket(ticket_id)
    
    Worker->>AI: analyze_ticket(subject, body)
    AI-->>Worker: {category, priority, sentiment, summary, entities}
    Worker->>DB: Update ticket triage fields & log event 'ai_analyzed'
    Worker->>DB: Route to queue & least-loaded agent; set SLA
    
    Worker->>DB: Retrieve top-k KB chunks (cosine similarity ≥ 0.30)
    Worker->>AI: draft_reply(chunks, thread, tone, signature)
    AI-->>Worker: {reply_body, confidence, sources_used, missing_info}
    Worker->>DB: Insert ai_drafts row (status='pending')
    Worker->>DB: Update ticket processing_status='done'

    Agent->>API: GET /api/tickets/SP-1071
    API-->>Agent: Full ticket + AI analysis + pending draft with citations
    Agent->>API: POST /api/tickets/SP-1071/messages (Send reply)
    API->>DB: Evaluate similarity to draft (difflib SequenceMatcher)
    API->>DB: Mark draft 'accepted_as_is' | 'edited' | 'rewritten'
    API->>DB: Update ticket status='pending_customer'
```

---

## 3. Database Collection Model (MongoDB)

| Collection | Key Fields | Purpose |
|---|---|---|
| `users` | `_id`, `email`, `password_hash`, `role`, `is_available`, `avatar_color` | Agent and admin directory |
| `queues` | `_id`, `name`, `slug`, `categories` | Support queues (Billing, Technical, Feedback, General) |
| `queue_members` | `queue_id`, `user_id` | M:N assignment mappings |
| `tickets` | `reference` (SP-####), `subject`, `customer_email`, `status`, `category`, `priority`, `sentiment`, `sla_first_response_due_at`, `assignee_id` | Core ticket entities |
| `messages` | `ticket_id`, `sender_type`, `body`, `is_internal_note`, `created_at` | Conversation thread history |
| `ai_drafts` | `ticket_id`, `body`, `confidence`, `sources`, `status`, `similarity_to_sent` | Generated drafts and human usage analytics |
| `ai_feedback` | `ticket_id`, `field`, `ai_value`, `human_value`, `user_id` | Human corrections tracking |
| `ticket_events` | `ticket_id`, `type`, `actor`, `payload`, `created_at` | Audit trail timeline |
| `kb_documents` | `title`, `source_type`, `content`, `status`, `chunk_count` | Ingested documentation |
| `kb_chunks` | `document_id`, `chunk_index`, `content`, `embedding` (384-dim) | Chunks for vector similarity retrieval |
| `app_settings` | `company_name`, `support_brand`, `reply_tone`, `sla_*_minutes`, `manual_minutes_per_ticket` | Global system configurations |
| `llm_usage` | `day` (YYYY-MM-DD), `calls` | Daily budget protection counter |
