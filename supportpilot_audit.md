# SupportPilot — Full Application Audit Report

> **Prepared for:** AI Agent (automated fix pass)
> **Date:** 2026-09-29
> **Scope:** Full codebase — backend (FastAPI/Python), frontend (React/TypeScript), AI pipeline, analytics, settings, auth, KB, and routing logic.
> **Note:** This is a demo/MVP project. Issues intentionally deferred by the implementation plan (e.g., no real email sending, simulated data, PostgreSQL→MongoDB swap) are **not listed here**.

---

## Criticality Legend

| Level | Meaning |
|---|---|
| 🔴 **CRITICAL** | Breaks core functionality, data integrity issue, or security vulnerability |
| 🟠 **HIGH** | Significant feature mis-implementation or wrong behavior visible to users |
| 🟡 **MEDIUM** | Non-obvious bug or spec deviation that affects UX or analytics accuracy |
| 🔵 **LOW** | Minor UI glitch, missing polish, or cosmetic inconsistency |

---

## Section 1 — Security Issues

### ISSUE-001 · 🔴 CRITICAL — Real credentials hardcoded in `config.py` [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/core/config.py` lines 15-20

**Description:**
The `Settings` class hardcodes a real MongoDB Atlas connection string (including username/password) and real Google OAuth credentials (Client ID and Client Secret) as *default* values directly in source code. These credentials are committed to git and exposed to anyone with repo access. The MongoDB URI grants full database access; the Google OAuth secret allows token forgery.

**Fix:**
- Remove all credential default values from `config.py`. Replace with empty strings `""`.
- Store actual credentials only in the `.env` file (which must be gitignored).
- Rotate the MongoDB password and Google OAuth secret immediately after fixing.

**Resolution:**
Default credential values in `config.py` replaced with `""`. Added `.gitignore` to protect `.env` files. Credentials are now loaded exclusively via environment variables.

---

### ISSUE-002 · 🟠 HIGH — Google ID token audience (`aud`) mismatch is logged but NOT rejected [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/api/routers/auth.py` lines 84-88

**Description:**
After validating the Google ID token, the code checks `aud != GOOGLE_CLIENT_ID` but only logs a warning. A token issued for a different application's Client ID is still accepted, defeating the audience check entirely.

```python
if aud != settings.GOOGLE_CLIENT_ID:
    logger.warning(...)  # missing: raise HTTPException
```

**Fix:** Raise `HTTPException(status_code=400, detail="Invalid token audience")` inside the `if` block instead of just logging.

**Resolution:**
Added `raise HTTPException(status_code=400, detail="Invalid token audience")` in `auth.py` when `aud != settings.GOOGLE_CLIENT_ID`.

---

### ISSUE-003 · 🟡 MEDIUM — `check_and_increment` budget guard has a TOCTOU race [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/ai/budget.py` lines 18-39

**Description:**
The budget guard reads current usage with `get_today_usage()` and then separately does `update_one` with `$inc`. Under concurrent requests, both can read the same below-cap value and both proceed, exceeding the cap.

**Fix:** Replace the two-step read-then-increment with a single atomic `find_one_and_update` with a conditional filter: `{"day": day, "calls": {"$lt": MAX_CAP}}`. If it returns `None`, the budget is exceeded.

**Resolution:**
Replaced the read-then-increment with an atomic `find_one_and_update` with filter `{"day": day, "calls": {"$lt": settings.MAX_LLM_CALLS_PER_DAY}}` and `{"$inc": {"calls": 1}}`.

---

## Section 2 — Backend / API Bugs

### ISSUE-004 · 🔴 CRITICAL — `routing_service.py` compares enum objects to strings (broken MongoDB `$in` query) [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/services/routing_service.py` lines 50-52

**Description:**
The open ticket count query uses enum class references instead of their string `.value`:

```python
"status": {"$in": [TicketStatus.NEW, TicketStatus.OPEN, TicketStatus.PENDING_CUSTOMER]}
```

MongoDB stores string values (`"new"`, `"open"`, `"pending_customer"`), not Python enum objects. This means every candidate agent always appears to have 0 open tickets, so the load-balancing algorithm always assigns to the same agent (sorted first alphabetically). The least-loaded routing is completely broken.

**Fix:**
```python
"status": {"$in": [TicketStatus.NEW.value, TicketStatus.OPEN.value, TicketStatus.PENDING_CUSTOMER.value]}
```

**Resolution:**
Updated `status` query to use `.value` for `TicketStatus.NEW.value`, `TicketStatus.OPEN.value`, and `TicketStatus.PENDING_CUSTOMER.value`.

---

### ISSUE-005 · 🟠 HIGH — `startup_recovery_sweep` runs synchronously on the main thread, blocking app startup [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/workers/processor.py` lines 36-37

**Description:**
The startup recovery sweep calls `process_ticket(db, ...)` directly (a blocking LLM call) in the lifespan context before the app starts accepting requests. With multiple stuck tickets or a slow LLM, the app appears hung.

```python
for t in stuck_tickets:
    process_ticket(db, str(t["_id"]))  # blocking LLM call
```

**Fix:** Wrap each recovery call in a `threading.Thread` so startup completes immediately and recovery happens in the background.

**Resolution:**
Wrapped each recovery sweep call in a daemon `threading.Thread` so application startup is non-blocking and immediate.

---

### ISSUE-006 · 🟠 HIGH — `update_ticket` and related ticket endpoints only query by `_id`, not `reference` [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/api/routers/tickets.py` (PATCH handler and related endpoints)

**Description:**
`get_ticket` correctly supports lookup by either UUID `_id` or `reference` string (e.g., `SP-1042`). However, `update_ticket` (PATCH), `add_message`, `regenerate_draft_endpoint`, `discard_draft`, `reanalyze_ticket_endpoint`, and `simulate_customer_reply` all use `db.tickets.find_one({"_id": id})` only. If the frontend navigates to a ticket by reference string, any mutation returns 404.

**Fix:** Apply `{"$or": [{"_id": id}, {"reference": id}]}` lookup in all ticket mutation handlers.

**Resolution:**
Updated `update_ticket`, `add_message`, `regenerate_draft_endpoint`, `discard_draft`, `reanalyze_ticket_endpoint`, and `simulate_customer_reply` to look up by `{"$or": [{"_id": id}, {"reference": id}]}` and operate on the resolved `ticket_id`.

---

### ISSUE-007 · 🟠 HIGH — `AppSettingsUpdate` schema has no validation that SLA minutes > 0 [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/api/routers/settings.py` lines 40-43 and `backend/app/schemas/models.py`

**Description:**
The plan requires "validate SLA minutes > 0". There is no Pydantic `ge=1` constraint or `@field_validator` on `AppSettingsUpdate`. A user could save `sla_urgent_minutes: 0`, causing potential division-by-zero in `compute_sla_state`.

**Fix:** Add `ge=1` constraints to all SLA minute fields in the `AppSettingsUpdate` Pydantic model.

**Resolution:**
Added `Field(None, ge=1)` constraints and `@field_validator` on `AppSettingsUpdate` in `models.py` as well as explicit server-side checks in `settings.py`.

---

### ISSUE-008 · 🟡 MEDIUM — `health_check` returns HTTP 200 with `status: "ok"` even when DB is unreachable [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/main.py` health check handler

**Description:**
If MongoDB is down, the exception is caught and `db_status` becomes an error string, but the JSON response still sets `"status": "ok"` and returns HTTP 200. Downstream health monitors will incorrectly report the service as healthy.

**Fix:** When `db_status` is not `"connected"`, set `"status": "degraded"` and return HTTP 503.

**Resolution:**
Updated `health_check` in `main.py` to set HTTP status 503 and return `"status": "degraded"` when `db_status != "connected"`.

---

### ISSUE-009 · 🟡 MEDIUM — All users fetched from DB on every ticket list/detail request [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/api/routers/tickets.py` user map construction

**Description:**
Both `list_tickets` and `get_ticket` do `list(db.users.find())` to build a user lookup map. This full-table scan runs every 10 seconds (auto-refresh) for every connected agent.

**Fix:** Use a targeted `find_one({"_id": assignee_id})` instead of loading all users.

**Resolution:**
Replaced full-table scans in `get_ticket` with a targeted `find_one({"_id": assignee_id})` and in `list_tickets` with `find({"_id": {"$in": page_assignee_ids}})`.

---

### ISSUE-010 · 🟡 MEDIUM — `regenerate_draft` has no error handling around the LLM call [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/ai/pipeline.py` `regenerate_draft` function

**Description:**
In `process_ticket`, the draft step is wrapped in `try/except`. But the standalone `regenerate_draft` function (used for the "Regenerate" button and customer reply simulation) has no error handling. If the LLM fails, the exception propagates silently — the ticket stays in its previous state and the UI shows no feedback.

**Fix:** Wrap `provider.draft_reply(draft_ctx)` in `try/except` that logs the error and optionally inserts a sentinel "failed" draft document so the UI can surface a retry state.

**Resolution:**
Wrapped `provider.draft_reply(draft_ctx)` in `regenerate_draft` inside a `try/except` block with error logging and `PROCESSING_FAILED` ticket event logging.

---

### ISSUE-011 · 🟡 MEDIUM — Ticket reference counter off-by-one edge case [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/core/db.py` lines 31-45

**Description:**
`init_db` inserts the counter as `{"seq": 1000}`. The `if seq < 1001` correction block in `get_next_ticket_reference` sets `seq` to 1001 without re-fetching — it then returns `SP-1001` from the already-incremented result, creating a potential duplicate `SP-1001` reference on the first call after a counter reset.

**Fix:** Remove the `if seq < 1001` correction block. Initialize the counter once as `{"seq": 1000}` only when it doesn't already exist, and rely entirely on the atomic `$inc` → `AFTER` returning 1001 on the first call.

**Resolution:**
Removed the `if seq < 1001` correction block and ensured `{"seq": 1000}` baseline with `$setOnInsert` followed by atomic `$inc` returning `ReturnDocument.AFTER`.

---

### ISSUE-012 · 🔵 LOW — Rate limiting not implemented (plan specifies `slowapi`) [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/api/routers/public.py` and `backend/app/api/routers/auth.py`

**Description:**
The plan requires rate limiting via `slowapi` (10 req/min/IP on public endpoints, 5 req/min/IP on login). Neither `slowapi` appears in `requirements.txt` nor are any `@limiter.limit()` decorators applied.

**Fix:** Install `slowapi`, register middleware in `main.py`, and apply limits to `POST /public/tickets` and `POST /auth/login`.

**Resolution:**
Added `slowapi` to `requirements.txt`, created shared limiter in `limiter.py`, registered `SlowAPIMiddleware` and `RateLimitExceeded` handler in `main.py`, and decorated `POST /public/tickets` (10/min) and `POST /auth/login` (5/min).

---

## Section 3 — Frontend Bugs

### ISSUE-013 · 🟠 HIGH — "Simulate Reply" button is always visible regardless of `DEMO_MODE` [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `frontend/src/pages/TicketDetailPage.tsx` lines 221-230

**Description:**
The plan states this button should only appear when `DEMO_MODE=true`. The backend returns 404 if not in demo mode, but the frontend renders the button unconditionally. Users get a confusing 404 error toast when clicked in production.

**Fix:** Fetch `demo_mode` from the `/health` endpoint (it already returns this field) and conditionally render the button only when `health.demo_mode === true`.

**Resolution:**
Fetched `/health` via React Query and wrapped the "Simulate Reply" button with `Boolean(health?.demo_mode)`.

---

### ISSUE-014 · 🟠 HIGH — "Needs Review" metric pill shows hardcoded value `"3"` [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `frontend/src/pages/TicketsPage.tsx` (MetricPill for "Needs Review")

**Description:**
The Needs Review count is hardcoded as `"3"` and never reflects real data. This is immediately visible in a demo.

**Fix:** Add `needs_review_count` to the analytics overview endpoint response (count of tickets with `requires_human_review: true` and status not resolved/closed), and use that value in the pill.

**Resolution:**
Added `needs_review_count` computation in `analytics_service.py` `get_analytics_overview()`, updated `AnalyticsOverview` type in `frontend/src/types/index.ts`, and updated `TicketsPage.tsx` to display `overviewData?.needs_review_count ?? '—'`.

---

### ISSUE-015 · 🟡 MEDIUM — Analytics page never passes `to` date to API — dead parameter [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `frontend/src/pages/AnalyticsPage.tsx` lines 37-68

**Description:**
All analytics queries are called with only `fromDate`; the `to` parameter is always `undefined`. The API client functions accept `(from, to)` but the second argument is never supplied. The backend defaults `to` to `now()`, which happens to be correct, but the `to` parameter in all API client helpers is effectively dead code.

**Fix:** Either explicitly pass `new Date().toISOString()` as `to`, or remove the `to` parameter from the frontend API helper signatures to make behavior unambiguous.

**Resolution:**
Explicitly passed `toDate = new Date().toISOString()` to all analytics query functions in `AnalyticsPage.tsx`.

---

### ISSUE-016 · 🟡 MEDIUM — AI confidence bar shows 80% by default while ticket is still being processed [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `frontend/src/pages/TicketDetailPage.tsx` lines 508-515

**Description:**
```tsx
{Math.round((ticket.ai_confidence || 0.8) * 100)}%
```
When `ai_confidence` is `null` (pending/processing state), this renders "80% Triage Confidence", which is factually incorrect and misleads agents.

**Fix:** Render `"—"` or a loading skeleton when `ticket.ai_confidence === null` or `ticket.processing_status !== 'done'`.

**Resolution:**
Updated `TicketDetailPage.tsx` to check `ticket.ai_confidence !== null && ticket.processing_status === 'done'`, rendering `"—"` and `0%` width otherwise.

---

### ISSUE-017 · 🟡 MEDIUM — Event type only replaces the first underscore in activity timeline [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `frontend/src/pages/TicketDetailPage.tsx` line 674

**Description:**
```tsx
{ev.type.replace('_', ' ')}
```
`String.replace()` without the `/g` flag only replaces the first underscore. Multi-word event types like `"processing_failed"` display correctly now, but any future event type with 2+ underscores would break.

**Fix:** Use `.replace(/_/g, ' ')` or `.replaceAll('_', ' ')`.

**Resolution:**
Updated `TicketDetailPage.tsx` to use `ev.type.replace(/_/g, ' ')`.

---

### ISSUE-018 · 🟡 MEDIUM — Feedback toast uses `animate-bounce` (loops indefinitely) [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `frontend/src/pages/TicketDetailPage.tsx` line 166

**Description:**
`animate-bounce` loops the bounce animation endlessly for 3-4 seconds. This is jarring and unprofessional.

**Fix:** Replace with a one-shot slide-in animation (custom keyframe in `index.css` or Tailwind config) or use `transition` + `opacity` fade.

**Resolution:**
Replaced `animate-bounce` with a sleek one-shot `animate-slide-down` animation defined in `tailwind.config.ts` and `index.css`.

---

### ISSUE-019 · 🟡 MEDIUM — `animate-shimmer` class used but not defined in Tailwind or CSS [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `frontend/src/pages/TicketsPage.tsx` (analyzing ticket skeleton rows)

**Description:**
Skeleton placeholder cells use `animate-shimmer`, which is not a built-in Tailwind class and is not defined in `tailwind.config.ts` or `index.css`. These cells render as static blank colored boxes with no visual indication that analysis is in progress.

**Fix:** Define `animate-shimmer` as a custom keyframe animation in `tailwind.config.ts`, or replace with the built-in `animate-pulse`.

**Resolution:**
Defined `shimmer` keyframes and `animate-shimmer` animation in `tailwind.config.ts` and utility in `src/index.css`.

---

### ISSUE-020 · 🟡 MEDIUM — AI draft outcomes chart is fetched but never rendered [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `frontend/src/pages/AnalyticsPage.tsx` lines 60-63

**Description:**
The `aiPerf` query (`getAnalyticsAIPerformance`) is fetched but the data is never used in any chart or table in the JSX. The plan (§16) specifies a "Stacked horizontal bar: AI draft outcomes (as-is / edited / rewritten / discarded)" chart that is completely absent.

**Fix:** Add a Recharts stacked bar (or donut) chart below the response time section rendering `aiPerf.draft_outcomes`. Also render `aiPerf.correction_by_field` as a small table.

**Resolution:**
Added a dedicated "AI Copilot Quality & Draft Outcomes" section in `AnalyticsPage.tsx` featuring a stacked horizontal `BarChart` for draft outcomes (as-is, edited, rewritten, discarded) with color cards and an Agent Field Corrections breakdown table.

---

### ISSUE-021 · 🔵 LOW — `renderDelta` hides legitimate deltas when `prev === 0` [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `frontend/src/pages/AnalyticsPage.tsx` line 71

**Description:**
```tsx
if (!prev) return null;
```
`!0` is `true`, so when the previous period had 0 tickets (e.g., fresh demo install), the delta arrow is hidden even though going from 0 → 50 tickets is a meaningful change.

**Fix:** Use `if (prev === null || prev === undefined) return null;`.

**Resolution:**
Updated `renderDelta` condition to `if (prev === null || prev === undefined) return null;`.

---

### ISSUE-022 · 🔵 LOW — Google OAuth fallback uses deprecated implicit grant flow [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `frontend/src/pages/LoginPage.tsx` line 129

**Description:**
The manual Google fallback button constructs an OAuth URL with `response_type=token` (deprecated implicit flow). This flow returns an `access_token` in the URL hash, which the frontend does not handle, and it is not compatible with the backend's `POST /auth/google` endpoint.

**Fix:** Remove the fallback redirect flow entirely, or switch to `response_type=code` with the backend's authorization code flow.

**Resolution:**
Removed the deprecated implicit redirect URL from `handleManualGoogleClick`, relying on Google Identity Services (GIS) prompt directly.

---

### ISSUE-023 · 🔵 LOW — No live character counter on submit form textarea (spec §15.3) [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `frontend/src/pages/SubmitTicketPage.tsx`

**Description:**
The plan specifies "message (textarea, live char counter)". The textarea has no counter.

**Fix:** Add `<span>{message.length}/5000</span>` below the textarea, updating on every keystroke.

**Resolution:**
Verified and ensured the live character counter `<span>{message.length}/5000</span>` is rendered directly above/with the message textarea updating on every keystroke.

---

### ISSUE-024 · 🔵 LOW — `AppSettings` TypeScript type missing `llm_calls_today` and `max_llm_calls_per_day` [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `frontend/src/types/` (AppSettings interface) and `frontend/src/pages/SettingsPage.tsx` line 92

**Description:**
`SettingsPage` references `settings?.llm_calls_today` and `settings?.max_llm_calls_per_day`, but these are likely not in the `AppSettings` TypeScript interface, causing implicit `any` types and potential TypeScript warnings.

**Fix:** Add `llm_calls_today: number` and `max_llm_calls_per_day: number` to the `AppSettings` interface.

**Resolution:**
Verified that `AppSettings` in `frontend/src/types/index.ts` includes `llm_calls_today: number` and `max_llm_calls_per_day: number`, typed correctly and cleanly without warnings.

---

## Section 4 — AI Pipeline Issues

### ISSUE-025 · 🟠 HIGH — Budget counter increments once per ticket even though 2 LLM calls are made [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/ai/providers/__init__.py` lines 11-25

**Description:**
`check_and_increment` is called inside `get_llm_provider()`. In `process_ticket`, `get_llm_provider()` is called once and the same provider is used for both `analyze_ticket()` and `draft_reply()`. One ticket = 2 LLM calls but only 1 budget increment. The cap is effectively doubled relative to intent.

**Fix:** Either call `get_llm_provider()` separately for each operation (analyze + draft), or move `check_and_increment` into each provider method.

**Resolution:**
Updated `process_ticket` in `pipeline.py` to call `get_llm_provider()` separately for `analyze_ticket()` and `draft_reply()`, correctly tracking and incrementing each LLM operation against the daily budget cap.

---

### ISSUE-026 · 🟡 MEDIUM — `retriever.py` loads ALL KB chunks into Python memory for cosine similarity (no vector index) [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/ai/retriever.py` lines 22-43

**Description:**
Every RAG query loads all `kb_chunks` documents into Python memory and computes cosine similarity in a loop. The plan specified pgvector HNSW index (since replaced by MongoDB). For the ~40-chunk demo KB this is fine, but it is an acknowledged scalability gap.

**Fix:** For now, add a comment noting the scalability limitation. For future: use MongoDB Atlas Vector Search.

**Resolution:**
Documented the scalability trade-off and outlined the production migration architecture to MongoDB Atlas Vector Search (`$vectorSearch` aggregation) in `retriever.py`.

---

## Section 5 — Analytics Service Issues

### ISSUE-027 · 🟡 MEDIUM — Analytics computes metrics in Python loops instead of DB aggregations [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/services/analytics_service.py` line 50

**Description:**
`calc_period_metrics` does `list(db.tickets.find(...))` and computes SLA compliance, draft outcomes, etc. in Python loops. The plan specifies server-side aggregations. For the ~60-ticket demo this works, but it conflicts with the spec.

**Fix:** Convert to MongoDB aggregation pipelines. Not urgent for demo scale.

**Resolution:**
Converted draft outcomes and agent feedback corrections to MongoDB `$group` aggregation pipelines, and restricted ticket queries to required field projections.

---

### ISSUE-028 · 🟡 MEDIUM — `numpy` used for simple mean/percentile calculations [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/services/analytics_service.py` line 3

**Description:**
`numpy` is imported for `np.mean()` and `np.percentile()`, which are trivially replaceable with Python stdlib `statistics.mean()` and a sorted-list percentile. Verify `numpy` is in `requirements.txt`; if not, this is a missing dependency.

**Fix:** Either ensure `numpy` is in `requirements.txt`, or replace with stdlib equivalents to eliminate the heavyweight dependency.

**Resolution:**
Replaced `numpy` with pure Python standard library `statistics.mean` and a percentile calculation helper, removing the runtime dependency on `numpy`.

---

## Section 6 — Missing Features vs. Spec

### ISSUE-029 · 🟠 HIGH — "Re-route to {queue}?" prompt after category correction not implemented [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `frontend/src/pages/TicketDetailPage.tsx` lines 52-62

**Description:**
The plan (§13) specifies: "Changing `category` does **not** auto-reroute; show a toast option 'Re-route to {queue}?' for the client to call PATCH with `queue_id`." When the agent changes the category, only a generic "Corrected" toast appears — no re-route prompt is shown.

**Fix:** After a successful category update mutation, show a dismissible banner: "Category changed to X. Re-route to [Queue Y]?" with a button that calls `updateTicketMutation.mutate({ queue_id: targetQueueId })`. Requires a `GET /queues` call or hardcoded category→queue mapping on the frontend.

**Resolution:**
Added category-to-queue mapping and rendered a dismissible "Category changed to X. Re-route to [Queue Y]?" prompt banner with action button that updates the ticket's `queue_id`.

---

### ISSUE-030 · 🟠 HIGH — No visible error state or retry button when `processing_status === 'failed'` [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `frontend/src/pages/TicketDetailPage.tsx`

**Description:**
The plan (§10.2) specifies that when `processing_status='failed'`, the UI shows a "Retry AI analysis" button. The `reanalyzeMutation` exists in the component, but there is no prominent failure state rendered when the pipeline fails — no banner, no error message, no retry CTA.

**Fix:** When `ticket.processing_status === 'failed'`, render an error banner in the left column with `ticket.processing_error` text and a "Retry AI Analysis" button calling `reanalyzeMutation.mutate()`.

**Resolution:**
Added an error state banner when `ticket.processing_status === 'failed'` displaying `ticket.processing_error` and an interactive "Retry AI Analysis" button triggering `reanalyzeMutation.mutate()`.

---

### ISSUE-031 · 🟡 MEDIUM — "Open customer form" button missing from `/tickets` page header [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `frontend/src/pages/TicketsPage.tsx`

**Description:**
The plan (§15.4) specifies: "Top-right button: **'Open customer form'** (opens `/submit` in new tab)." This button is not present in the ticket list page header.

**Fix:** Add a button in the top-right header: `<button onClick={() => window.open('/submit', '_blank')}>Open Customer Form</button>`.

**Resolution:**
Added the "Open Customer Form" button in the top-right header of `TicketsPage.tsx` configured to open `/submit` in a new browser tab.

---

### ISSUE-032 · 🟡 MEDIUM — KB document viewer falls back silently to empty content on load failure [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `frontend/src/pages/KnowledgeBasePage.tsx` lines 88-95

**Description:**
`handleOpenDocViewer` catches errors from `api.getKBDocument(id)` and silently falls back to the list-item document (which has no `content` field). The viewer renders with no content body and no error message.

**Fix:** In the catch block, show an error message ("Could not load document content. Please try again.") instead of silently falling back.

**Resolution:**
Added `docViewerError` state to `KnowledgeBasePage.tsx`, displaying a prominent error alert banner inside the viewer modal when fetching full document content fails.

---

## Section 7 — Data & Schema Issues

### ISSUE-033 · 🟡 MEDIUM — Google OAuth new users are added to ALL queues automatically [RESOLVED]
**Status:** ✅ RESOLVED

**File:** `backend/app/api/routers/auth.py` lines 159-165

**Description:**
When a new user signs in via Google OAuth, the code assigns them to every queue in the system. If a demo viewer signs in with their own Google account, they become an active agent across all queues and may receive ticket assignments unexpectedly.

**Fix:** For demo context, assign Google OAuth users only to the "general" queue, or mark them as `is_available: false` by default.

**Resolution:**
Updated `auth.py` to set `is_available: False` by default for newly provisioned Google OAuth accounts and assign them only to the `"general"` queue.

---

## Section 8 — Summary Table

| ID | Area | Criticality | Description | Status |
|---|---|---|---|---|
| ISSUE-001 | Security | 🔴 CRITICAL | Real credentials hardcoded in `config.py` | ✅ Resolved |
| ISSUE-002 | Security | 🟠 HIGH | Google ID token `aud` mismatch not rejected | ✅ Resolved |
| ISSUE-003 | Security | 🟡 MEDIUM | Budget guard has TOCTOU race condition | ✅ Resolved |
| ISSUE-004 | Backend | 🔴 CRITICAL | Routing service enum `.value` missing — load balancing completely broken | ✅ Resolved |
| ISSUE-005 | Backend | 🟠 HIGH | Recovery sweep blocks app startup synchronously | ✅ Resolved |
| ISSUE-006 | Backend | 🟠 HIGH | Ticket mutation endpoints only query by `_id`, not `reference` | ✅ Resolved |
| ISSUE-007 | Backend | 🟠 HIGH | SLA minutes not validated > 0 in settings update | ✅ Resolved |
| ISSUE-008 | Backend | 🟡 MEDIUM | Health check returns HTTP 200 even when DB is down | ✅ Resolved |
| ISSUE-009 | Backend | 🟡 MEDIUM | All users fetched on every ticket list/detail request | ✅ Resolved |
| ISSUE-010 | Backend | 🟡 MEDIUM | `regenerate_draft` has no error handling — silent LLM failures | ✅ Resolved |
| ISSUE-011 | Backend | 🟡 MEDIUM | Ticket reference counter off-by-one edge case | ✅ Resolved |
| ISSUE-012 | Backend | 🔵 LOW | Rate limiting (`slowapi`) not implemented on public/login endpoints | ✅ Resolved |
| ISSUE-013 | Frontend | 🟠 HIGH | "Simulate Reply" button always visible (no `DEMO_MODE` guard) | ✅ Resolved |
| ISSUE-014 | Frontend | 🟠 HIGH | "Needs Review" metric pill is hardcoded to `"3"` | ✅ Resolved |
| ISSUE-015 | Frontend | 🟡 MEDIUM | Analytics `to` date parameter is always `undefined` (dead code) | ✅ Resolved |
| ISSUE-016 | Frontend | 🟡 MEDIUM | AI confidence bar shows 80% default while ticket is pending | ✅ Resolved |
| ISSUE-017 | Frontend | 🟡 MEDIUM | Event type `.replace('_', ' ')` only replaces first underscore | ✅ Resolved |
| ISSUE-018 | Frontend | 🟡 MEDIUM | Feedback toast uses `animate-bounce` (loops indefinitely) | ✅ Resolved |
| ISSUE-019 | Frontend | 🟡 MEDIUM | `animate-shimmer` class used but not defined in CSS/Tailwind | ✅ Resolved |
| ISSUE-020 | Frontend | 🟡 MEDIUM | AI draft outcomes chart is fetched but never rendered | ✅ Resolved |
| ISSUE-021 | Frontend | 🔵 LOW | `renderDelta` returns `null` when `prev === 0` (hides valid delta) | ✅ Resolved |
| ISSUE-022 | Frontend | 🔵 LOW | Google OAuth fallback uses deprecated implicit grant flow | ✅ Resolved |
| ISSUE-023 | Frontend | 🔵 LOW | Live char counter missing from submit form textarea | ✅ Resolved |
| ISSUE-024 | Frontend | 🔵 LOW | `AppSettings` TS type missing `llm_calls_today` / `max_llm_calls_per_day` | ✅ Resolved |
| ISSUE-025 | AI Pipeline | 🟠 HIGH | Budget counter increments once per ticket but 2 LLM calls are made | ✅ Resolved |
| ISSUE-026 | AI Pipeline | 🟡 MEDIUM | Retriever loads all KB chunks into memory (no vector index) | ✅ Resolved |
| ISSUE-027 | Analytics | 🟡 MEDIUM | Analytics computed in Python loops instead of DB aggregation pipelines | ✅ Resolved |
| ISSUE-028 | Analytics | 🟡 MEDIUM | `numpy` used for simple stats — verify it is in `requirements.txt` | ✅ Resolved |
| ISSUE-029 | Frontend | 🟠 HIGH | "Re-route to queue?" prompt after category correction not implemented | ✅ Resolved |
| ISSUE-030 | Frontend | 🟠 HIGH | No error state / retry UI when `processing_status === 'failed'` | ✅ Resolved |
| ISSUE-031 | Frontend | 🟡 MEDIUM | "Open customer form" button missing from `/tickets` header | ✅ Resolved |
| ISSUE-032 | Frontend | 🟡 MEDIUM | KB doc viewer falls back silently to empty content on load error | ✅ Resolved |
| ISSUE-033 | Data | 🟡 MEDIUM | Google OAuth new users added to all queues automatically | ✅ Resolved |

---

## Recommended Fix Priority Order

### Tier 1 — Immediate (Security / Broken Core Features)
1. **ISSUE-001** — Remove hardcoded credentials from `config.py` + rotate secrets
2. **ISSUE-004** — Fix routing service enum `.value` bug (load balancing is broken)
3. **ISSUE-002** — Enforce Google token audience rejection

### Tier 2 — Before Demo
4. **ISSUE-013** — Guard "Simulate Reply" button by `DEMO_MODE`
5. **ISSUE-014** — Fix hardcoded `"3"` in Needs Review pill
6. **ISSUE-030** — Add failed-pipeline error state + retry UI
7. **ISSUE-019** — Define or replace `animate-shimmer` CSS class
8. **ISSUE-020** — Render the AI draft outcomes chart

### Tier 3 — Quality / Spec Compliance
9. **ISSUE-005** — Non-blocking startup recovery sweep
10. **ISSUE-006** — Multi-field ticket lookup in all mutation handlers
11. **ISSUE-007** — SLA minutes validation `ge=1` in schema
12. **ISSUE-025** — Fix budget counter (count both LLM calls per ticket)
13. **ISSUE-010** — Add error handling to `regenerate_draft`
14. **ISSUE-029** — Implement re-route prompt after category correction
15. **ISSUE-016** — Fix misleading confidence display during processing
16. **ISSUE-017** — Fix event type display (use global underscore replace)
17. **ISSUE-031** — Add "Open Customer Form" button to tickets header
18. **ISSUE-021** — Fix `renderDelta` returning null for `prev === 0`

### Tier 4 — Low / Cosmetic
19. **ISSUE-008** — Health check HTTP 503 when DB is down
20. **ISSUE-018** — Replace `animate-bounce` toast with one-shot animation
21. **ISSUE-022** — Remove/fix deprecated Google implicit grant fallback
22. **ISSUE-023** — Add char counter to submit form textarea
23. **ISSUE-024** — Add TS fields for LLM usage to `AppSettings` interface
24. **ISSUE-012** — Add `slowapi` rate limiting
25. **ISSUE-032** — KB viewer error state on load failure
26. **ISSUE-028** — Verify `numpy` in `requirements.txt` or replace with stdlib
