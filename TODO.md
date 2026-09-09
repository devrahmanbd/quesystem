# QUE — Autonomous Support Agent (Nemotron Engine) & System Remediation Program

**Document Status:** Rebuilt 2026-09-10. Master execution plan combining the **Autonomous Support Agent & Action Engine (Nemotron Stack)** and the **System Remediation Program ([`REPORT.md`](./REPORT.md))**.  
**Owner:** QUE Product, Engineering, Security & Systems Architecture  
**Repository:** `devrahmanbd/quesystem2`  
**Constitution:** [`SYSTEM.md`](./SYSTEM.md) Section 10 (`AI_AGENT_CONTRACT_VERSION 1.0.0`)  
**Audit Source:** [`REPORT.md`](./REPORT.md)  
**Historical Archives:**
- [`TODO-EXPANDED-MVP.md`](./TODO-EXPANDED-MVP.md) — 200 delivered steps (Phases A–L) of the WordPress-class content platform & Elementor-class page builder.
- [`TODO-PHASES-1-12.md`](./TODO-PHASES-1-12.md) — Archived legacy 12-phase booking core program.

---

## AI Agent Stack Specification (Source of Truth)

- **Provider:** OpenRouter (`https://openrouter.ai`)
- **Chat & Action Inference Model:** `nvidia/nemotron-3-ultra-550b-a55b:free`
- **Retrieval & Embedding Model:** `nvidia/llama-nemotron-embed-vl-1b-v2:free`
- **Platform Credential:** Managed at `/root` Super-Admin console (`platform_settings` key `OPENROUTER_API_KEY`), with runtime fallback to environment variable `OPENROUTER_API_KEY`.
  - **Active Key:** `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`
- **Architectural Pillars:**
  1. **Reinforcement Learning (RL):** Turn-level reward feedback (thumbs up/down, 1–5 rating, resolution tracking) and RLHF/DPO JSONL training dataset export.
  2. **Atropos Safety Harness:** Price and availability hard-grounding, tenant isolation invariant, prompt injection defense, and sentiment crisis escalation.
  3. **Harnessing & RAG Context:** Embedding ingestion and cosine similarity vector search over services, policies, and FAQs.
  4. **ReAct Looping:** Multi-step autonomous Thought $\rightarrow$ Action $\rightarrow$ Observation $\rightarrow$ Reflection loop capped at 5 iterations.
  5. **Action Agent Powers:** Support ticket creation, customer callback request scheduling, live slot checking, and proactive product discovery questioning.
  6. **Telemetry & Persona Harvesting:** Deep capture of client IP, CF IP, geo, User-Agent, browser, viewport, UTM tags, and session navigation journey.

---

## Track 1: System Alignment & Health Remediation (REPORT.md Fixes)

### Phase 1 — Test Suite Hardening & Offline Resilience
- [ ] **1.1.** Fix [`tests/unit/domain-isolation-server.test.ts`](file:///Users/rahman/Documents/quesystem2/tests/unit/domain-isolation-server.test.ts) to detect offline/sandboxed environments or mock Supabase responses, eliminating the 5,000ms vitest network timeout.
- [ ] **1.2.** Verify `./node_modules/.bin/vitest run tests/unit` achieves **181/181 passing test files** with zero failures in offline mode.

### Phase 2 — TanStack Router Compilation Cleanup
- [ ] **2.1.** Rename [`src/routes/_authenticated/dashboard.analytics-page.tsx`](file:///Users/rahman/Documents/quesystem2/src/routes/_authenticated/dashboard.analytics-page.tsx) to `src/routes/_authenticated/-dashboard.analytics-page.tsx` to eliminate missing-route warnings.
- [ ] **2.2.** Rename [`src/routes/_authenticated/dashboard.calendar-integrations.tsx`](file:///Users/rahman/Documents/quesystem2/src/routes/_authenticated/dashboard.calendar-integrations.tsx) to `src/routes/_authenticated/-dashboard.calendar-integrations.tsx` to eliminate missing-route warnings.
- [ ] **2.3.** Address identifier parameter warnings in dynamic feed/sitemap routes (`$slug[.]xml.ts`, `$slug[.]txt.ts`, `$slug[.]svg.ts`).
- [ ] **2.4.** Verify `./node_modules/.bin/vite build` compiles with zero route-scanner warnings.

### Phase 3 — Documentation Reconciliation & Drift Elimination
- [ ] **3.1.** Update [`ROADMAP.md`](file:///Users/rahman/Documents/quesystem2/ROADMAP.md) and [`BUGS.md`](file:///Users/rahman/Documents/quesystem2/BUGS.md) to replace `src/lib/permissions.ts` with [`src/lib/capability-registry.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/capability-registry.ts) and [`src/lib/route-permissions.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/route-permissions.ts).
- [ ] **3.2.** Update [`ROADMAP.md`](file:///Users/rahman/Documents/quesystem2/ROADMAP.md) and [`BUGS.md`](file:///Users/rahman/Documents/quesystem2/BUGS.md) to replace `src/lib/availability.functions.ts` with [`src/lib/booking.functions.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/booking.functions.ts).
- [ ] **3.3.** Remove phantom file references (`PLAN.md` and `TODO-HARDENING.md`) across all documentation.
- [ ] **3.4.** Reconcile Disaster Recovery workload tier numbering between documentation and code: add `tier_0` to [`src/lib/disaster-recovery.server.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/disaster-recovery.server.ts) (900s RPO / 3600s RTO) or align docs with the 3-tier model.

---

## Track 2: Autonomous Support Agent & Action Engine (Nemotron Stack)

### Phase 4 — OpenRouter Client & /root Platform Owner Console
- [ ] **4.1.** Create OpenRouter API Client (`src/lib/ai/openrouter-client.server.ts`):
  - Support chat completion with `nvidia/nemotron-3-ultra-550b-a55b:free` (streaming and non-streaming, temperature, system prompt framing, tool call parsing).
  - Support embedding generation with `nvidia/llama-nemotron-embed-vl-1b-v2:free` (vector normalization, batching).
  - Handle rate limits (HTTP 429), exponential backoff, and provider timeouts.
- [ ] **4.2.** Add AI Provider Management to the `/root` Super-Admin Console ([`src/routes/_authenticated/root.tsx`](file:///Users/rahman/Documents/quesystem2/src/routes/_authenticated/root.tsx)):
  - Read/write `OPENROUTER_API_KEY` in `platform_settings` table.
  - Pre-configure and verify active key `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`.
  - Add "Test OpenRouter Connection" probe verifying both model inference and embedding generation.
- [ ] **4.3.** Register `OPENROUTER_API_KEY` in [`src/lib/platform-settings.server.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/platform-settings.server.ts) with cache invalidation on update.

### Phase 5 — Database Schema & Data Models
- [ ] **5.1.** Create migration `20260910000000_ai_support_agent_tables.sql`:
  - `visitor_personas`: `id`, `company_id`, `fingerprint_hash`, `ip_address`, `cf_connecting_ip`, `country`, `city`, `user_agent`, `browser`, `os`, `device_class`, `screen_res`, `language`, `referrer`, `utm_source`, `utm_medium`, `utm_campaign`, `journey_pages` (text[]), `lead_score`, `created_at`, `updated_at`.
  - `conversation_sessions`: `id`, `company_id`, `visitor_persona_id`, `customer_id`, `channel` (`web_chat`, `sms`, `whatsapp`), `status` (`active`, `resolved`, `escalated`, `abandoned`), `turn_count`, `sentiment_score`, `satisfaction_rating`, `resolution_outcome`, `created_at`, `updated_at`.
  - `conversation_messages`: `id`, `session_id`, `company_id`, `role` (`user`, `assistant`, `system`, `tool`), `content`, `tool_name`, `tool_call_id`, `tool_args` (jsonb), `tool_result` (jsonb), `tokens_used`, `latency_ms`, `reward_score` (numeric), `created_at`.
  - `support_tickets`: `id`, `company_id`, `session_id`, `ticket_number`, `customer_name`, `customer_email`, `customer_phone`, `subject`, `description`, `priority` (`low`, `medium`, `high`, `urgent`), `status` (`open`, `in_progress`, `closed`), `assigned_staff_id`, `created_at`, `updated_at`.
  - `callback_requests`: `id`, `company_id`, `session_id`, `customer_name`, `phone_e164`, `preferred_window`, `reason`, `status` (`pending`, `completed`, `cancelled`), `created_at`.
  - `company_knowledge_base`: `id`, `company_id`, `title`, `content`, `category`, `embedding` (vector/jsonb), `is_published`, `created_at`, `updated_at`.
- [ ] **5.2.** Apply strict Multi-Tenant Row Level Security (RLS) to all 6 new tables (`company_id = auth.current_company_id()`).
- [ ] **5.3.** Enroll all 6 new tables in `WORKLOAD_TIERS.tier_2` in [`src/lib/disaster-recovery.server.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/disaster-recovery.server.ts).
- [ ] **5.4.** Regenerate Supabase TypeScript types (`scripts/gen-db-types.mjs`).

### Phase 6 — Atropos Safety Harness & Policy Boundary
- [ ] **6.1.** Implement Atropos Harness (`src/lib/ai/atropos-harness.server.ts`):
  - `enforceGrounding`: Validates that any price, duration, or service quoted by the model exactly matches the tenant's `services` rows.
  - `detectPromptInjection`: Scans incoming user messages for jailbreak patterns, system prompt overrides, or instructions to ignore previous constraints.
  - `detectSentimentDistress`: Evaluates user message sentiment and escalates to human staff when distress, legal threat, or severe frustration is detected.
  - `sanitizeOutput`: Removes any raw markdown script injection, unexpected tokens, or accidental internal identifier leaks before sending to the client.
- [ ] **6.2.** Write unit test suite [`tests/unit/ai-atropos-harness.test.ts`](file:///Users/rahman/Documents/quesystem2/tests/unit/ai-atropos-harness.test.ts) asserting 100% boundary enforcement.

### Phase 7 — RAG Knowledge Engine & Vector Embeddings
- [ ] **7.1.** Implement Knowledge Base Indexer (`src/lib/ai/knowledge-indexer.server.ts`):
  - Automatically indexes published services, staff profiles, and company FAQ policies into `company_knowledge_base`.
  - Computes dense vector representations via OpenRouter's `nvidia/llama-nemotron-embed-vl-1b-v2:free`.
- [ ] **7.2.** Implement Semantic Vector Matcher (`src/lib/ai/semantic-search.server.ts`):
  - Performs cosine similarity query against tenant knowledge items.
  - Returns top-k relevant snippets with source attribution.
- [ ] **7.3.** Product Discovery Question Engine:
  - Formulates contextual, creative questions probing customer needs (e.g. skin type for medspas, group size for studios, urgency for consultations).

### Phase 8 — Action Agent Tools & ReAct Execution Loop
- [ ] **8.1.** Implement Action Agent Tool Registry (`src/lib/ai/action-tools.server.ts`):
  - `create_support_ticket`: Validates input, inserts into `support_tickets`, emits notification to staff.
  - `submit_callback_request`: Validates E.164 phone format, inserts into `callback_requests`.
  - `ask_discovery_question`: Generates qualification questions based on active services.
  - `check_availability_slots`: Queries `availability_slots_authoritative` via `booking.functions.ts`.
  - `search_knowledge_base`: Queries `company_knowledge_base` vectors.
- [ ] **8.2.** Implement ReAct Execution Loop (`src/lib/ai/agent-loop.server.ts`):
  - Coordinates multi-turn ReAct reasoning loop using `nvidia/nemotron-3-ultra-550b-a55b:free`.
  - Enforces hard ceiling of 5 iterations per turn to prevent infinite loops.
  - Integrates Atropos pre-execution and post-execution guardrails.

### Phase 9 — Telemetry Harvesting & Reinforcement Learning Pipeline
- [ ] **9.1.** Client-Side Visitor Telemetry Collector (`src/lib/ai/visitor-telemetry.ts`):
  - Captures IP, CF Connecting IP, User-Agent, platform, screen dimensions, viewport, language, dark/light theme, referrer, UTM params, and session page journey.
  - Hashes client fingerprint for privacy-compliant persistent persona linking across visits.
- [ ] **9.2.** Server-Side Conversation & Feedback Engine (`src/lib/ai/conversation.functions.ts`):
  - Logs turn-by-turn messages with token usage, latency, and tool invocations.
  - Server function `submitMessageFeedback`: records user thumbs up/down, 1–5 star rating, and resolution status to compute turn-level reward signals.
- [ ] **9.3.** Training Dataset Exporter (`src/lib/ai/dataset-exporter.server.ts`):
  - Server function `exportRlhfDataset`: queries high-satisfaction and corrected conversations.
  - Generates standard JSONL dataset format (`{ prompt, chosen, rejected, reward }`) for DPO/RLHF fine-tuning of local Nemotron models.

### Phase 10 — UI Surfaces & Client Experience
- [ ] **10.1.** Public Tenant Support Chat Widget (`src/components/ai/support-chat-widget.tsx`):
  - Floating Signal Atlas button and expandable responsive chat window on `/u/$slug` and `/u/$slug/book`.
  - Renders markdown formatting, interactive action buttons (e.g., "Schedule Callback", "Book Slot", "Create Ticket"), and thumbs up/down feedback controls.
  - Displays typing indicators, latency feedback, and honest offline degradation when OpenRouter is unreachable.
- [ ] **10.2.** Merchant Dashboard Support Queue (`/dashboard/support`):
  - View incoming support tickets, callback requests, and live customer conversation transcripts.
  - Filter by status, priority, and sentiment score.
- [ ] **10.3.** Super-Admin `/root` AI Telemetry & Dataset Download Panel:
  - Token consumption gauges, average response latency, satisfaction rate.
  - One-click "Download RLHF Training Dataset (.jsonl)" button.

### Phase 11 — Verification, Security Fuzzing & Production Certification
- [ ] **11.1.** Write AI Security Fuzzing Test Suite (`tests/unit/ai-security-fuzz.test.ts`):
  - Test 30+ prompt injection payloads, system prompt extraction attacks, and cross-tenant data probing.
- [ ] **11.2.** Write Agent Loop Contract Tests (`tests/unit/ai-agent-loop.test.ts`):
  - Verify ReAct loop execution, tool invocation, iteration cap, and fallback error handling.
- [ ] **11.3.** Run full test suite: `./node_modules/.bin/vitest run tests/unit` (100% passing).
- [ ] **11.4.** Run production build: `./node_modules/.bin/vite build` (0 warnings, 0 errors).
- [ ] **11.5.** Update `ROADMAP.md` Section 8 to reflect the delivered AI Support Agent & Action Engine.
