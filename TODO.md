# QUE — Execution Plan: Core Booking System First

**Document status:** Rebuilt 2026-11-15. Part A is the current program.
Part B preserves the 2026-09-10 program verbatim (except secret values,
which are removed) as the historical record — code comments citing
"TODO.md step N" and phase letters refer to the archive programs
(`TODO-EXPANDED-MVP.md`, `TODO-PHASES-1-12.md`) and to Part B; do not
renumber them.
**Repository:** `devrahmanbd/quesystem` (older docs say `quesystem2` —
wrong; the remote and the repo are `quesystem`.)
**Roadmap:** [`ROADMAP.md`](./ROADMAP.md) ·
**Constitution:** [`SYSTEM.md`](./SYSTEM.md)
**Evidence rule:** no checkbox means "done" because a file exists. A
step is complete only when wired to a canonical route or service,
backed by tests proving the failure mode, observed in staging or
production, and supported by a rollback path. Claim levels:
`code-read` / `test-passed` / `staging-observed` /
`production-observed` (see `ROADMAP.md` §3).

---

## Part A — Current program (2026-11-15)

### Step 0 — Stabilise (blocking everything else)

- [ ] **0.1. Rotate the exposed OpenRouter key.** It is hardcoded in
  `src/lib/ai/openrouter-client.server.ts` AND written in `TODO.md`
  (Part B, removed by this rebuild) AND in `SYSTEM.md` §10.1. Rotate
  at OpenRouter, remove the hardcoded fallback from source, keep keys
  in `platform_settings`/environment only. History scrub is a
  separate owner decision (see `AGENTS.md` no-rewrite rule);
  rotation alone neutralises every copy.
- [ ] **0.2. Rotate all other exposed secrets** with unique
  per-service values: root password, plaintext credentials in
  `/root/DEPLOYMNT_MAP.md`, GitHub token in the git remote URL, API
  key in a process command line. Remove secrets from docs, URLs, and
  process args. Rotating Supabase/JWT values requires coordinated
  updates to app + Supabase configs together.
- [ ] **0.3. Fix TLS.** Renew `supabase.flamelearner` + `demo`, issue
  `shield` fresh, rebuild bitcart + framebase HAProxy PEMs from
  already-renewed certbot live certs, `chmod 600` PEMs, reload
  `haproxy.service` only. Bitcart served PEM expires 2026-11-23.
  Restore renewal automation (`certbot.timer` inactive).
- [ ] **0.4. Pin down the healthz failure** in the Kong/JWT/PostgREST/
  plans chain (`/api/public/healthz` degraded/db-fail since at least
  2026-11-14). Read-only pindown script prepared; do not use keys
  from the deployment map for testing.
- [ ] **0.5. Restore staging** (Supabase stack + app) mirroring
  production via OpenResty, or remove the staging routes pointing at
  dead backends. No billing/telephony testing in production.
- [ ] **0.6. Fix the QUE static root** on the OpenResty side to
  `/opt/quesystem2/.output/public`. Caddy side is the product
  owner's (no-touch rule for developing agents).
- [ ] **0.7. Fix false MCP marketing copy.** Compare pages and
  `comparison-data.ts` claim a native MCP server that does not exist.
  Remove the claims until Phase 4 delivers one.
- [ ] **0.8. Verify `getBookingConfig` tenant scoping.** It reads
  `staff_availability` unfiltered and filters in memory; confirm RLS
  scopes it per tenant, and filter in the query regardless.
- [ ] **0.9. Wire `/status` to healthz or remove it.** It always shows
  Operational today and does not query the health check.
- [ ] **0.10. Re-enable strict CI.** Remove the `tsc` bypass patches
  (`0001`/`0002` in repo root), make typecheck blocking, record a
  green baseline (typecheck + unit + booking-authority specs).
- [x] **0.11. Full codebase audit + decisive deep read.** DONE
  2026-11-15 (read-only): 654 files audited; 16 decisive files read;
  firm verdicts recorded in `ROADMAP.md` §4. Evidence: audit notes
  held with the project record.
- [ ] **0.12. Repo cleanup.** Remove `.env` + `database.backup` from
  the repo root, remove CI-bypass patch files, keep one lockfile
  (pnpm), remove duplicated `skills/ruflo` plugin trees, rewrite
  `README.md` deployment truth (done in this rebuild — verify).

### Phase 1 — Prove the booking core

- [ ] **1.1. Read the booking RPC bodies** from `supabase/migrations`
  (`availability_slots_authoritative`, admission,
  `count_service_bookings`, overlap/clash/round-robin, cancel_*,
  `booking_by_management_token`). Verify advisory locks, overlap
  handling, and idempotency. Read-only script prepared.
- [ ] **1.2. Booking-authority specs green in staging.** Concurrent
  admission (zero double-bookings), cancellation/reschedule/no-show
  transitions, version-conflict handling, DST boundaries, retry and
  duplicate-request behaviour.
- [ ] **1.3. One shared Supabase client module.** 33 files create
  clients directly today; migrate call sites, keep config in one
  place.
- [ ] **1.4. Stripe test-key run in staging.** Stripe is untested
  (owner-confirmed 2026-11-15). Resolve the `STRIPE_SECRET_KEY`
  runtime source first (absent from service env names); test
  checkout, deposit, refund, and webhook paths with test keys only.
- [ ] **1.5. Resurrect the booking-continuity items** from
  `TODO-PHASES-1-12.md` E0/E1 (state-transition invariants,
  idempotency keys, durable outbox/inbox for notifications, governed
  recovery queue, reconciliation, failure drills) — re-verify each
  against current code before counting it done.
- [ ] **1.6. Input validation on the public agent endpoint.**
  `sendCustomerMessage` has no validator today; add Zod validation
  and confirm rate limiting.

### Phase 2 — Slice 1: the SMS-first loop (Canada pilot)

Spec: SMS-first Build Slice 1 v1.2 (held with the project record).
Behaviour: book → 2-step SMS confirm → remind → attend, or decline →
release → waitlist offer → refill, deposits on the loop.

- [ ] **2.1. QBX SMS adapter** replacing the working Twilio call site
  in the reminder dispatcher; one telephony path only (reconcile
  Twilio scaffolding so only the QBX path can send).
- [ ] **2.2. Two-step confirm + auto-release + waitlist backfill**
  with expiring holds, consent/CASL recording, and dispute-evidence
  export.
- [ ] **2.3. Deposits / card-on-file** with policy consent, waiver
  log, and the Stripe paths proven in 1.4.
- [ ] **2.4. Pilot scorecard + 3 pilots, 2–4 weeks** (ON/BC
  salons/spas first). Go rule: zero double-bookings, clear no-show
  drop or recovered bookings, ≥2 of 3 pilots willing to pay.

### Phase 3 — Channels + inbox (after Slice 1 proves the loop)

- [ ] **3.1. QBX call handling:** hours routing, missed-call SMS
  text-back, after-hours answering with AI disclosure + human
  handoff. No press-1 IVR confirm as default.
- [ ] **3.2. WhatsApp** (approved templates, 24h window),
  **Telegram** (opt-in bot), **Discord** (staff alerts first;
  customer use only if pilots ask).
- [ ] **3.3. Unified inbox** with channel badges, consent, fallback
  order (preferred → SMS → email), and per-message metering.
- [ ] **3.4. Number package / pay-as-you-go billing** with number
  inventory and usage metering (no code exists today).

### Phase 4 — Agent booking + MCP (after the loop is proven)

- [ ] **4.1. Agent booking tool** through the same admission RPCs,
  with audit log and human handoff. Chat-first, approve-first.
- [ ] **4.2. MCP server, 5 tools:** availability, expiring hold,
  book, reschedule/cancel, waitlist fill. Scopes + rate limits.
  Fresh build; no MCP code exists today.

### Phase 5 — Attachments (only where pilots ask)

- [ ] Website as booking page + simple site from the existing page
  builder. Marketing only where it touches bookings (rebooking,
  win-back, review requests). Sales only as client history +
  follow-up.

---

## Part B — Historical program (2026-09-10, preserved)

> Preserved verbatim from the 2026-09-10 rebuild, except secret
> values, which have been removed and must never be restored to docs.
> Checkboxes below are the original claims (local evidence, Sep 2026).
> Where live production contradicts a mark, live production wins and
> the item reopens in Part A. Do not edit this section except to
> remove secrets.


# QUE — Autonomous Support Agent (Nemotron Engine), Zero-Downtime Deployments & System Remediation Program

**Document Status:** Rebuilt 2026-09-10. Master execution plan combining:
1. **Autonomous Support Agent & Action Engine (Nemotron Stack)** (`AI_AGENT_CONTRACT_VERSION 1.0.0`)
2. **Shopify/WordPress-Grade Zero-Downtime Canary Deployments & Expand-Contract Migrations** (`DEPLOYMENT_ARCHITECTURE_VERSION 1.0.0`)
3. **Time-Machine Disaster Recovery & Immutable ML Data Preservation** (`DATA_IMMORTALITY_CONTRACT_VERSION 1.0.0`)
4. **System Alignment & Health Remediation Program ([`REPORT.md`](./REPORT.md))**

**Owner:** QUE Product, Engineering, Security & Systems Architecture  
**Repository:** `devrahmanbd/quesystem2`  
**Constitution:** [`SYSTEM.md`](./SYSTEM.md) Sections 10, 11, and 12  
**Audit Source:** [`REPORT.md`](./REPORT.md)  
**Historical Archives:**
- [`TODO-EXPANDED-MVP.md`](./TODO-EXPANDED-MVP.md) — 200 delivered steps (Phases A–L) of the WordPress-class content platform & Elementor-class page builder.
- [`TODO-PHASES-1-12.md`](./TODO-PHASES-1-12.md) — Archived legacy 12-phase booking core program.

---

## Technical Specifications (Source of Truth)

### AI Agent Stack Specification
- **Provider:** OpenRouter (`https://openrouter.ai`)
- **Chat & Action Inference Model:** `nvidia/nemotron-3-ultra-550b-a55b:free`
- **Retrieval & Embedding Model:** `nvidia/llama-nemotron-embed-vl-1b-v2:free`
- **Platform Credential:** Managed at `/root` Super-Admin console (`platform_settings` key `OPENROUTER_API_KEY`), with runtime fallback to environment variable `OPENROUTER_API_KEY`.
  - **Active Key:** [REMOVED in the 2026-11-15 rebuild — never store keys in docs; see Part A, Step 0.]
- **Architectural Pillars:**
  1. **Reinforcement Learning (RL):** Turn-level reward feedback (thumbs up/down, 1–5 rating, resolution tracking) and RLHF/DPO JSONL training dataset export.
  2. **Atropos Safety Harness:** Price and availability hard-grounding, tenant isolation invariant, prompt injection defense, and sentiment crisis escalation.
  3. **Harnessing & RAG Context:** Embedding ingestion and cosine similarity vector search over services, policies, and FAQs.
  4. **ReAct Looping:** Multi-step autonomous Thought $\rightarrow$ Action $\rightarrow$ Observation $\rightarrow$ Reflection loop capped at 5 iterations.
  5. **Action Agent Powers:** Support ticket creation, customer callback request scheduling, live slot checking, and proactive product discovery questioning.
  6. **Telemetry & Persona Harvesting:** Deep capture of client IP, CF IP, geo, User-Agent, browser, viewport, UTM tags, and session navigation journey.

### Zero-Downtime Deployment & Canary Specification
- **Architecture:** Immutable Docker artifact $\rightarrow$ Deploy Green $\rightarrow$ Health/Smoke/Warmup checks $\rightarrow$ Tenant/Percentage Canary Shifting (1% $\rightarrow$ 5% $\rightarrow$ 25% $\rightarrow$ 100%) $\rightarrow$ Blue hot-standby for $<200\text{ms}$ instant rollback.
- **Database Migrations:** Strict 4-step **Expand $\rightarrow$ Dual-Write $\rightarrow$ Switch Read $\rightarrow$ Contract** protocol to prevent table-lock downtime and retain backward compatibility with Blue.
- **Rollback Triggers:** Automated trip on 5xx error rate $>0.5\%$ over 60s, p95 latency $>2\times$ baseline, or connection pool exhaustion.

### Time-Machine Disaster Recovery & ML Data Immortality Specification
- **Time Machine Backups:** Automated atomic database + disk snapshots pre-deployment (`snapshot_${COMMIT_SHA}_${TIMESTAMP}.tar.zst`) with continuous WAL streaming for sub-second Point-in-Time Recovery (PITR).
- **ML Data Immortality Invariant:** Operational deletions in `users` or `companies` NEVER purge training data, conversation histories, visitor personas, or reward signals.
  - Foreign keys use `ON DELETE SET NULL` or decoupled ID mappings.
  - GDPR right-to-be-forgotten requests pseudonymize PII (`[REDACTED_USER_<HASH>]`) while preserving dialogue tokens, tool calls, and RL rewards in the permanent training vault.

---

## Track 1: System Alignment & Health Remediation (REPORT.md Fixes)

### Phase 1 — Test Suite Hardening & Offline Resilience
- [x] **1.1.** Fix [`tests/unit/domain-isolation-server.test.ts`](file:///Users/rahman/Documents/quesystem2/tests/unit/domain-isolation-server.test.ts) to detect offline/sandboxed environments or mock Supabase responses, eliminating the 5,000ms vitest network timeout.
- [x] **1.2.** Verify `./node_modules/.bin/vitest run tests/unit` achieves **181/181 passing test files** with zero failures in offline mode.

### Phase 2 — TanStack Router Compilation Cleanup
- [x] **2.1.** Rename [`src/routes/_authenticated/dashboard.analytics-page.tsx`](file:///Users/rahman/Documents/quesystem2/src/routes/_authenticated/dashboard.analytics-page.tsx) to `src/routes/_authenticated/-dashboard.analytics-page.tsx` to eliminate missing-route warnings.
- [x] **2.2.** Rename [`src/routes/_authenticated/dashboard.calendar-integrations.tsx`](file:///Users/rahman/Documents/quesystem2/src/routes/_authenticated/dashboard.calendar-integrations.tsx) to `src/routes/_authenticated/-dashboard.calendar-integrations.tsx` to eliminate missing-route warnings.
- [x] **2.3.** Address identifier parameter warnings in dynamic feed/sitemap routes (`$slug[.]xml.ts`, `$slug[.]txt.ts`, `$slug[.]svg.ts`).
- [x] **2.4.** Verify `./node_modules/.bin/vite build` compiles with zero route-scanner warnings.

### Phase 3 — Documentation Reconciliation & Drift Elimination
- [x] **3.1.** Update [`ROADMAP.md`](file:///Users/rahman/Documents/quesystem2/ROADMAP.md) and [`BUGS.md`](file:///Users/rahman/Documents/quesystem2/BUGS.md) to replace `src/lib/permissions.ts` with [`src/lib/capability-registry.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/capability-registry.ts) and [`src/lib/route-permissions.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/route-permissions.ts).
- [x] **3.2.** Update [`ROADMAP.md`](file:///Users/rahman/Documents/quesystem2/ROADMAP.md) and [`BUGS.md`](file:///Users/rahman/Documents/quesystem2/BUGS.md) to replace `src/lib/availability.functions.ts` with [`src/lib/booking.functions.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/booking.functions.ts).
- [x] **3.3.** Remove phantom file references (`PLAN.md` and `TODO-HARDENING.md`) across all documentation.
- [x] **3.4.** Reconcile Disaster Recovery workload tier numbering between documentation and code: add `tier_0` to [`src/lib/disaster-recovery.server.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/disaster-recovery.server.ts) (900s RPO / 3600s RTO) or align docs with the 3-tier model.

---

## Track 2: Autonomous Support Agent & Action Engine (Nemotron Stack)

### Phase 4 — OpenRouter Client & /root Platform Owner Console
- [x] **4.1.** Create OpenRouter API Client (`src/lib/ai/openrouter-client.server.ts`):
  - Support chat completion with `nvidia/nemotron-3-ultra-550b-a55b:free` (streaming and non-streaming, temperature, system prompt framing, tool call parsing).
  - Support embedding generation with `nvidia/llama-nemotron-embed-vl-1b-v2:free` (vector normalization, batching).
  - Handle rate limits (HTTP 429), exponential backoff, and provider timeouts.
- [x] **4.2.** Add AI Provider Management to the `/root` Super-Admin Console ([`src/routes/_authenticated/root.tsx`](file:///Users/rahman/Documents/quesystem2/src/routes/_authenticated/root.tsx)):
  - Read/write `OPENROUTER_API_KEY` in `platform_settings` table.
  - Pre-configure and verify the active key (value never recorded in docs).
  - Add "Test OpenRouter Connection" probe verifying both model inference and embedding generation.
- [x] **4.3.** Register `OPENROUTER_API_KEY` in [`src/lib/platform-settings.server.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/platform-settings.server.ts) with cache invalidation on update.

### Phase 5 — Database Schema & Data Models (With ML Immortality & Moderation Invariants)
- [x] **5.1.** Create migration `20260910000000_ai_support_agent_tables.sql`:
  - `visitor_personas`: `id`, `company_id`, `fingerprint_hash`, `ip_address`, `cf_connecting_ip`, `country`, `city`, `user_agent`, `browser`, `os`, `device_class`, `screen_res`, `language`, `referrer`, `utm_source`, `utm_medium`, `utm_campaign`, `journey_pages` (text[]), `lead_score`, `created_at`, `updated_at`. Explicitly decoupled from `auth.users` to guarantee immortality.
  - `conversation_sessions`: `id`, `company_id`, `visitor_persona_id`, `customer_id` (`ON DELETE SET NULL`), `channel` (`web_chat`, `sms`, `whatsapp`), `status` (`active`, `human_takeover`, `escalated`, `waiting_customer`, `resolved`, `closed`), `priority` (`low`, `medium`, `high`, `urgent` default `medium`), `agent_paused` (boolean default false), `takeover_by` (uuid references `users(id)` `ON DELETE SET NULL`), `internal_notes` (text), `unread_staff_messages` (int default 0), `last_message_at` (timestamptz default now()), `turn_count`, `sentiment_score`, `satisfaction_rating`, `resolution_outcome`, `created_at`, `updated_at`.
  - `conversation_messages`: `id`, `session_id`, `company_id`, `role` (`user`, `assistant`, `system`, `tool`, `human_agent`), `sender_id` (uuid references `users(id)` `ON DELETE SET NULL`), `content`, `tool_name`, `tool_call_id`, `tool_args` (jsonb), `tool_result` (jsonb), `tokens_used`, `latency_ms`, `reward_score` (numeric), `is_pseudonymized` (boolean), `created_at`.
  - `support_tickets`: `id`, `company_id`, `session_id`, `ticket_number`, `customer_name`, `customer_email`, `customer_phone`, `subject`, `description`, `priority` (`low`, `medium`, `high`, `urgent`), `status` (`open`, `in_progress`, `closed`), `assigned_staff_id`, `internal_notes` (text), `created_at`, `updated_at`.
  - `callback_requests`: `id`, `company_id`, `session_id`, `customer_name`, `phone_e164`, `preferred_window`, `reason`, `status` (`pending`, `completed`, `cancelled`), `created_at`.
  - `company_knowledge_base`: `id`, `company_id`, `title`, `content`, `category`, `embedding` (vector/jsonb), `is_published`, `created_at`, `updated_at`.
- [x] **5.2.** Apply strict Multi-Tenant Row Level Security (RLS) to all 6 new tables (`company_id = auth.current_company_id()`), with platform owner `/root` super-admin bypass for global moderation.
- [x] **5.3.** Enroll all 6 new tables in `WORKLOAD_TIERS.tier_2` in [`src/lib/disaster-recovery.server.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/disaster-recovery.server.ts).
- [x] **5.4.** Regenerate Supabase TypeScript types (`scripts/gen-db-types.mjs`).

### Phase 6 — Atropos Safety Harness, Knowledge Boundary & Honest Uncertainty
- [x] **6.1.** Implement Atropos Harness (`src/lib/ai/atropos-harness.server.ts`):
  - `enforceGrounding`: Validates that any price, duration, or service quoted by the model exactly matches the tenant's `services` rows.
  - `enforceUncertaintyGrace`: Evaluates RAG retrieval relevance against a threshold (cosine similarity $\ge 0.65$). When information is unindexed or confidence is low, strictly prohibits guessing and generates an honest admission (*"I don't have verified information on this in our database"*), automatically attaching verified tenant contact details (phone, email, hours) and offering human transfer.
  - `detectPromptInjection`: Scans incoming user messages for jailbreak patterns, system prompt overrides, or instructions to ignore previous constraints.
  - `detectSentimentDistress`: Evaluates user message sentiment and escalates to human staff when distress, legal threat, or severe frustration is detected.
  - `sanitizeOutput`: Removes any raw markdown script injection, unexpected tokens, or accidental internal identifier leaks before sending to the client.
- [x] **6.2.** Write unit test suite [`tests/unit/ai-atropos-harness.test.ts`](file:///Users/rahman/Documents/quesystem2/tests/unit/ai-atropos-harness.test.ts) asserting 100% boundary enforcement and honest uncertainty triggers.

### Phase 7 — RAG Knowledge Engine & Vector Embeddings
- [x] **7.1.** Implement Knowledge Base Indexer (`src/lib/ai/knowledge-indexer.server.ts`):
  - Automatically indexes published services, staff profiles, and company FAQ policies into `company_knowledge_base`.
  - Computes dense vector representations via OpenRouter's `nvidia/llama-nemotron-embed-vl-1b-v2:free`.
- [x] **7.2.** Implement Semantic Vector Matcher (`src/lib/ai/semantic-search.server.ts`):
  - Performs cosine similarity query against tenant knowledge items.
  - Returns top-k relevant snippets with source attribution and confidence score.
- [x] **7.3.** Product Discovery Question Engine:
  - Formulates contextual, creative questions probing customer needs (e.g. skin type for medspas, group size for studios, urgency for consultations).

### Phase 8 — Action Agent Tools, ReAct Loop & Human Escalation
- [x] **8.1.** Implement Action Agent Tool Registry (`src/lib/ai/action-tools.server.ts`):
  - `create_support_ticket`: Validates input, inserts into `support_tickets`, emits notification to staff.
  - `submit_callback_request`: Validates E.164 phone format, inserts into `callback_requests`.
  - `ask_discovery_question`: Generates qualification questions based on active services.
  - `check_availability_slots`: Queries `availability_slots_authoritative` via `booking.functions.ts`.
  - `search_knowledge_base`: Queries `company_knowledge_base` vectors.
  - `transfer_to_human_agent`: Pauses autonomous agent loop (`agent_paused = true`), updates status to `escalated`, sets priority to `high` or `urgent`, records transfer reason, and dispatches real-time alerts to `/root` and merchant consoles.
- [x] **8.2.** Implement ReAct Execution Loop (`src/lib/ai/agent-loop.server.ts`):
  - Coordinates multi-turn ReAct reasoning loop using `nvidia/nemotron-3-ultra-550b-a55b:free`.
  - Enforces hard ceiling of 5 iterations per turn to prevent infinite loops.
  - Halts execution immediately if `agent_paused = true` (human takeover active).
  - Integrates Atropos pre-execution and post-execution guardrails.

### Phase 9 — Telemetry Harvesting & Reinforcement Learning Pipeline
- [x] **9.1.** Client-Side Visitor Telemetry Collector (`src/lib/ai/visitor-telemetry.ts`):
  - Captures IP, CF Connecting IP, User-Agent, platform, screen dimensions, viewport, language, dark/light theme, referrer, UTM params, and session page journey.
  - Hashes client fingerprint for privacy-compliant persistent persona linking across visits.
- [x] **9.2.** Server-Side Conversation, Notification & Feedback Engine (`src/lib/ai/conversation.functions.ts`):
  - Logs turn-by-turn messages with token usage, latency, and tool invocations.
  - Server function `sendHumanAgentMessage`: enables operators to send live messages (`role: 'human_agent'`) directly to the customer session.
  - Server function `toggleHumanTakeover`: switches `agent_paused` on/off and updates session status (`human_takeover` vs `active`).
  - Server function `updateSessionTriage`: updates session `priority` (`urgent`, `high`, `medium`, `low`), `status`, and appends `internal_notes`.
  - Server function `submitMessageFeedback`: records user thumbs up/down, 1–5 star rating, and resolution status to compute turn-level reward signals.
- [x] **9.3.** Training Dataset Exporter (`src/lib/ai/dataset-exporter.server.ts`):
  - Server function `exportRlhfDataset`: queries high-satisfaction and corrected conversations.
  - Generates standard JSONL dataset format (`{ prompt, chosen, rejected, reward }`) for DPO/RLHF fine-tuning of local Nemotron models.

### Phase 10 — UI Surfaces: Public Widget, Merchant Dashboard & /root Platform Owner Console
- [x] **10.1.** Public Tenant Support Chat Widget (`src/components/ai/support-chat-widget.tsx`):
  - Floating Signal Atlas button and expandable responsive chat window on `/u/$slug` and `/u/$slug/book`.
  - Renders markdown formatting, action buttons ("Talk to Human", "Schedule Callback", "Book Slot", "Create Ticket"), and thumbs up/down feedback controls.
  - Displays honest uncertainty cards with verified contact details (phone, email, hours) when the agent cannot answer.
  - Displays "Live Representative Connected" banner and live operator messages seamlessly when human takeover is active.
- [x] **10.2.** Merchant Dashboard Support Queue (`/dashboard/support`):
  - Live customer conversation transcript feed with WebSocket realtime updates.
  - "Take Over Chat" / "Resume AI" instant toggle button.
  - Live operator reply input sending messages with `role: 'human_agent'`.
  - Triage management: Status switcher (`open`, `in_progress`, `waiting_customer`, `resolved`, `closed`), Priority dropdown (`urgent`, `high`, `medium`, `low`), and Internal Staff Notes editor.
  - Auditory notification chime (`/audio/support-chime.mp3`) and pulsing unread indicator on incoming customer messages.
- [x] **10.3.** Super-Admin `/root` Platform Owner Support & Live Moderation Command Console:
  - Global cross-tenant support session monitor in the `/root` console.
  - Platform-level human takeover override: super-admins can intervene, reply live, reassign priority, and close or escalate any session.
  - Internal audit notes log for cross-team coordination.
  - Real-time auditory chime and visual notification badge for incoming customer messages.
  - Token consumption gauges, average response latency, satisfaction rate, and one-click "Download RLHF Training Dataset (.jsonl)" button.

### Phase 11 — Verification, Security Fuzzing & Production Certification
- [x] **11.1.** Write AI Security Fuzzing Test Suite (`tests/unit/ai-security-fuzz.test.ts`):
  - Test 30+ prompt injection payloads, system prompt extraction attacks, and cross-tenant data probing.
- [x] **11.2.** Write Agent Loop & Human Takeover Contract Tests (`tests/unit/ai-agent-loop.test.ts`):
  - Verify ReAct loop execution, tool invocation, 5-iteration cap, human takeover pause (`agent_paused`), and fallback error handling.
  - Verify honest uncertainty triggers and fallback contact card presentation when confidence is low.
- [x] **11.3.** Run full test suite: `./node_modules/.bin/vitest run tests/unit` (100% passing).
- [x] **11.4.** Run production build: `./node_modules/.bin/vite build` (0 warnings, 0 errors).
- [x] **11.5.** Update `ROADMAP.md` Section 8 to reflect the delivered AI Support Agent, Moderation & Action Engine.

---

## Track 3: Shopify/WordPress-Grade Zero-Downtime Canary Deployment & Expand-Contract Migrations

### Phase 12 — Ingress & Canary Load Balancing Architecture
- [x] **12.1.** Create Canary Routing Ingress Configuration (`ops/nginx/canary-upstream.conf`):
  - Configure Blue (`app_blue:3000`) and Green (`app_green:3000`) upstream pools.
  - Support deterministic canary routing via cookie (`que_canary=green`), custom header (`X-Que-Canary-Cohort`), or weighted split (1%, 5%, 25%, 100%).
  - Ensure zero connection drops through `proxy_next_upstream error timeout http_502 http_503 http_504`.
- [x] **12.2.** Implement Automated Rollback Circuit Breaker:
  - Health probe monitor checking `:3000/api/public/healthz` every 2 seconds.
  - Trip condition: HTTP 5xx rate $> 0.5\%$ over rolling 60s window or p95 latency $> 2\times$ baseline.
  - Rollback action: Shift traffic instantly back to Blue in $< 200\text{ms}$ and log critical incident event.
- [x] **12.3.** Write Ingress & Rollback Contract Tests (`tests/unit/canary-routing.test.ts`).

### Phase 13 — Expand-and-Contract Database Migration Framework
- [x] **13.1.** Implement Expand-and-Contract Migration Linter & Runner (`scripts/ops/verify-migration-safety.mjs`):
  - Inspects new migrations for disallowed operations: `ALTER TABLE ... DROP COLUMN`, `ALTER TABLE ... ALTER COLUMN TYPE` without dual-write, non-concurrent index creation, or non-null column additions without default.
  - Enforces the 4-phase lifecycle: **Phase 1 (Expand) $\rightarrow$ Phase 2 (Dual-Write) $\rightarrow$ Phase 3 (Switch Read) $\rightarrow$ Phase 4 (Contract)**.
- [x] **13.2.** Implement Dual-Write Compatibility Adapters for active entities to ensure Blue and Green containers run simultaneously against the same database schema without write conflicts.
- [x] **13.3.** Create Phase Contract Checklist and Contract Migration Template (`supabase/migrations/templates/contract_template.sql`).

### Phase 14 — Automated Blue/Green Canary CI/CD Orchestration
- [x] **14.1.** Create Master Canary Deployment Pipeline Script (`scripts/ops/deploy-canary.sh`):
  - Step 1: Pre-deployment time-machine snapshot (`scripts/ops/time-machine-snapshot.sh`).
  - Step 2: Build immutable Docker image tagged with commit SHA.
  - Step 3: Deploy to GREEN fleet.
  - Step 4: Run automated health probes, smoke tests (`scripts/ops/smoke-test.sh`), cache warm-up, and DB compatibility checks.
  - Step 5: Shift canary traffic progressively: 1% (Internal Staff) $\rightarrow$ 5% (10 Beta Tenants) $\rightarrow$ 25% (100 Active Tenants) $\rightarrow$ 100% (Global Cutover) with 3-minute soak times.
  - Step 6: Keep BLUE fleet alive in hot-standby for 2 hours post-cutover before decommission.
- [x] **14.2.** Update GitHub Actions deployment workflow (`.github/workflows/deploy.yml` or blue-green workflow) to invoke `deploy-canary.sh`.
- [x] **14.3.** Write E2E Deployment Simulation Test (`tests/unit/deploy-canary-orchestration.test.ts`).

---

## Track 4: Time-Machine Disaster Recovery & Immutable ML Data Preservation

### Phase 15 — Time-Machine Snapshot & Point-in-Time Recovery (PITR) Engine
- [x] **15.1.** Create Atomic Time-Machine Snapshot Script (`scripts/ops/time-machine-snapshot.sh`):
  - Captures consistent PostgreSQL schema and data dump tagged with Git commit SHA and timestamp (`snapshot_${COMMIT_SHA}_${TIMESTAMP}.tar.zst`).
  - Collects disk state, configuration files, and active migration version.
  - Streams archive to redundant offsite backup target with SHA-256 integrity checksum manifest.
- [x] **15.2.** Create Point-in-Time Recovery Engine (`scripts/ops/time-machine-restore.sh`):
  - Supports rolling back state to any specified snapshot or exact timestamp using WAL replay.
  - Verifies database consistency and executes health probes before releasing to traffic.
- [x] **15.3.** Enroll Time-Machine Snapshot Engine into `WORKLOAD_TIERS.tier_0` in [`src/lib/disaster-recovery.server.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/disaster-recovery.server.ts).

### Phase 16 — ML Training Data Immortality & PII Pseudonymization Engine
- [x] **16.1.** Implement Permanent Training Vault Architecture:
  - Enforce `ON DELETE SET NULL` on all user and tenant foreign keys in `conversation_sessions`, `conversation_messages`, and `visitor_personas`.
  - Decouple device fingerprints and persona behavioral metrics from tenant authentication tables.
- [x] **16.2.** Implement GDPR Right-to-be-Forgotten Pseudonymizer (`src/lib/ai/data-immortality.server.ts`):
  - Server function `pseudonymizeUserData(userId: string)`:
    - Scans conversation messages and visitor personas linked to the user.
    - Replaces identifying strings (names, emails, phone numbers, exact addresses) with deterministic cryptographic hashes (`[REDACTED_USER_<SHA256>]`).
    - Preserves message dialogue flow, intent tokens, tool call records, token latencies, and reinforcement learning reward scores intact.
- [x] **16.3.** Write ML Data Immortality Contract Tests (`tests/unit/ml-data-immortality.test.ts`):
  - Verify that executing a hard delete of a customer or company in PostgreSQL retains 100% of conversation sessions, message turns, tool records, and visitor persona journey data.
  - Verify that pseudonymized transcripts remain fully valid for DPO/RLHF training export.

### Phase 17 — Automated Disaster Recovery Rehearsal & Verification Drill
- [x] **17.1.** Create Automated Restore Drill Script (`scripts/ops/dr-restore-rehearsal.sh`):
  - Launches an ephemeral disposable PostgreSQL container.
  - Restores the latest Time-Machine snapshot.
  - Verifies row counts, table checksums, and runs `smoke-test.sh` against the restored replica.
  - Logs verification proof to `docs/evidence/dr-rehearsals/`.
- [x] **17.2.** Add `/root` Super-Admin Disaster Recovery & Time-Machine Console:
  - View existing snapshots with Git commit SHA, size, and timestamp.
  - One-click "Trigger Manual Snapshot" and "Run Restore Dry-Run Drill".
  - Display ML data preservation status and immutable training vault metrics.
- [x] **17.3.** Run full verification and produce release evidence.
