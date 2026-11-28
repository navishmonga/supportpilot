# SupportPilot — Manual QA Checklist

A 25-item end-to-end verification checklist covering authentication, intake, triage, drafting, knowledge base, analytics, and admin controls.

---

## 1. Authentication & Roles
- [x] **QA-01:** Admin login succeeds with `admin@supportpilot.demo` / `Demo@1234`.
- [x] **QA-02:** Agent login succeeds with `maya@supportpilot.demo` / `Demo@1234`.
- [x] **QA-03:** Invalid credentials return descriptive error message (401).
- [x] **QA-04:** Agent is prevented from updating settings (PUT /api/settings returns 403).
- [x] **QA-05:** Agent is prevented from uploading/deleting KB docs (returns 403).
- [x] **QA-06:** Availability toggle updates agent status and shows glowing green pulse indicator.

## 2. Public Intake & Webhooks
- [x] **QA-07:** Public form at `/submit` accepts valid customer ticket and displays `SP-####` confirmation.
- [x] **QA-08:** Form rejects messages under 10 characters with helpful validation microcopy.
- [x] **QA-09:** Inbound email webhook creates new ticket when subject lacks threading tags.
- [x] **QA-10:** Inbound email webhook appends message to existing ticket when subject includes `[SP-####]`.

## 3. AI Triage Pipeline
- [x] **QA-11:** Ticket shows shimmering "AI is reading this ticket..." placeholder while analyzing.
- [x] **QA-12:** AI assigns correct category, priority, sentiment, and 1-2 sentence summary.
- [x] **QA-13:** Ticket is routed to appropriate queue based on category.
- [x] **QA-14:** Ticket is assigned to least-loaded available agent in the target queue.
- [x] **QA-15:** SLA due date is calculated correctly from priority target minutes.
- [x] **QA-16:** Adversarial prompt injections are flagged with `requires_human_review = true` without leaking prompts.

## 4. Knowledge Base & Grounded Drafting
- [x] **QA-17:** AI draft reply cites exact KB articles with visible similarity percentages.
- [x] **QA-18:** Missing information callout appears when query topic is absent from documentation.
- [x] **QA-19:** "Use Draft" copies suggested reply into the response composer.
- [x] **QA-20:** Sending an unmodified draft records status as `accepted_as_is` (similarity ≥ 0.98).
- [x] **QA-21:** Sending an edited draft records status as `edited` (similarity ≥ 0.60).
- [x] **QA-22:** Customer reply simulation appends message and triggers draft regeneration.
- [x] **QA-23:** Admin can upload markdown/PDF documents and test retrieval in the sandbox.

## 5. Analytics & Settings
- [x] **QA-24:** Monitoring dashboard displays all 6 KPI cards, volume chart, sentiment wave, and queue tables without errors.
- [x] **QA-25:** Settings page updates company name, tone, and SLA targets, reflecting immediately in subsequent draft generations.
