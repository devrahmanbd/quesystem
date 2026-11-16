# QUE — Execution Plan: Core Booking System First

**Document status:** Rebuilt 2026-11-15; checkbox states re-judged
against the codebase 2026-11-16 (see the Part B note and
[`TODO-REMAINING.md`](./TODO-REMAINING.md)). Part A is the current
program. Part B lists only the remaining items of the 2026-09-10
program: the 34 items the code backs as done (33 in Part B, plus
0.11 in Part A) were removed 2026-11-16 — the full record is in git
history (commit cccac13d) and `TODO-REMAINING.md` §6. Item text is
otherwise preserved (except secret values, which are removed) —
code comments citing "TODO.md step N" and phase letters refer to
the archive programs (`TODO-EXPANDED-MVP.md`, `TODO-PHASES-1-12.md`)
and to Part B; do not renumber them.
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

> Item text preserved from the 2026-09-10 rebuild, except secret
> values, which were removed and must never be restored to docs.
> The 33 items the code backs as done were removed 2026-11-16
> (three read-only verification runs; full evidence in
> TODO-REMAINING.md §6; the full pre-removal file is in git
> history, commit cccac13d). What remains below is unfinished
> work: every item carries its code-check verdict (partial,
> false, unverified, or superseded). A phase heading with no
> items under it is fully done. The original Sep-10 marks are
> preserved in git history (commit 3446270c). Where live
> production contradicts a verdict, live production wins and
> the item reopens in Part A. Do not renumber items: code
> comments cite these step numbers.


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

### Phase 2 — TanStack Router Compilation Cleanup
- [ ] **2.3.** Address identifier parameter warnings in dynamic feed/sitemap routes (`$slug[.]xml.ts`, `$slug[.]txt.ts`, `$slug[.]svg.ts`).
  - *Code check 2026-11-16: PARTIAL — sitemap/robots route files exist; zero-warning proof needs a successful build; the .svg variant was not found (TODO-REMAINING.md §2).*
- [ ] **2.4.** Verify `./node_modules/.bin/vite build` compiles with zero route-scanner warnings.
  - *Code check 2026-11-16: UNVERIFIED — build attempt blocked on stale node_modules (framer-motion unresolvable); a fresh-install build is still needed (TODO-REMAINING.md §2).*

### Phase 3 — Documentation Reconciliation & Drift Elimination
- [ ] **3.1.** Update [`ROADMAP.md`](file:///Users/rahman/Documents/quesystem2/ROADMAP.md) and [`BUGS.md`](file:///Users/rahman/Documents/quesystem2/BUGS.md) to replace `src/lib/permissions.ts` with [`src/lib/capability-registry.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/capability-registry.ts) and [`src/lib/route-permissions.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/route-permissions.ts).
  - *Code check 2026-11-16: PARTIAL — BUGS.md carries the new refs (1 each, 0 stale); the ROADMAP.md half could not hold — the file was absent, and the current ROADMAP is the 2026-11-16 rewrite (TODO-REMAINING.md §2).*
- [ ] **3.2.** Update [`ROADMAP.md`](file:///Users/rahman/Documents/quesystem2/ROADMAP.md) and [`BUGS.md`](file:///Users/rahman/Documents/quesystem2/BUGS.md) to replace `src/lib/availability.functions.ts` with [`src/lib/booking.functions.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/booking.functions.ts).
  - *Code check 2026-11-16: PARTIAL — same as 3.1: BUGS.md done, ROADMAP.md half superseded by the rewrite (TODO-REMAINING.md §2).*
- [ ] **3.3.** Remove phantom file references (`PLAN.md` and `TODO-HARDENING.md`) across all documentation.
  - *Code check 2026-11-16: FALSE — phantom refs remain: PLAN.md cited in 11 files, TODO-HARDENING.md in 10 files (whole-tree count) (TODO-REMAINING.md §2).*

---

## Track 2: Autonomous Support Agent & Action Engine (Nemotron Stack)

### Phase 4 — OpenRouter Client & /root Platform Owner Console
- [ ] **4.2.** Add AI Provider Management to the `/root` Super-Admin Console ([`src/routes/_authenticated/root.tsx`](file:///Users/rahman/Documents/quesystem2/src/routes/_authenticated/root.tsx)):
  - *Code check 2026-11-16: PARTIAL — key handling + probe exist in lib code (OPENROUTER_API_KEY in 2 files, 4 probe refs); the /root console UI was not located in any route (TODO-REMAINING.md §2).*
  - Read/write `OPENROUTER_API_KEY` in `platform_settings` table.
  - Pre-configure and verify the active key (value never recorded in docs).
  - Add "Test OpenRouter Connection" probe verifying both model inference and embedding generation.
- [ ] **4.3.** Register `OPENROUTER_API_KEY` in [`src/lib/platform-settings.server.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/platform-settings.server.ts) with cache invalidation on update.
  - *Code check 2026-11-16: PARTIAL — registration + cache invalidation live in platform-settings.functions.ts, not the named .server.ts file (31 lines, 0 key refs) — citation wrong (TODO-REMAINING.md §2).*

### Phase 5 — Database Schema & Data Models (With ML Immortality & Moderation Invariants)
- [ ] **5.4.** Regenerate Supabase TypeScript types (`scripts/gen-db-types.mjs`).
  - *Code check 2026-11-16: FALSE — generated types (src/sdk/types.ts) contain 0 visitor_personas and 0 conversation_sessions — regeneration never landed (TODO-REMAINING.md §2).*

### Phase 6 — Atropos Safety Harness, Knowledge Boundary & Honest Uncertainty

### Phase 7 — RAG Knowledge Engine & Vector Embeddings
- [ ] **7.3.** Product Discovery Question Engine:
  - *Code check 2026-11-16: PARTIAL — ask_discovery_question tool exists (3 refs); question quality against the spec was never verified (TODO-REMAINING.md §2).*
  - Formulates contextual, creative questions probing customer needs (e.g. skin type for medspas, group size for studios, urgency for consultations).

### Phase 8 — Action Agent Tools, ReAct Loop & Human Escalation
- [ ] **8.1.** Implement Action Agent Tool Registry (`src/lib/ai/action-tools.server.ts`):
  - *Code check 2026-11-16: PARTIAL — all 6 tools exist and E.164 validation exists (10 refs), but check_availability_slots does NOT call availability_slots_authoritative (0 refs) (TODO-REMAINING.md §2).*
  - `create_support_ticket`: Validates input, inserts into `support_tickets`, emits notification to staff.
  - `submit_callback_request`: Validates E.164 phone format, inserts into `callback_requests`.
  - `ask_discovery_question`: Generates qualification questions based on active services.
  - `check_availability_slots`: Queries `availability_slots_authoritative` via `booking.functions.ts`.
  - `search_knowledge_base`: Queries `company_knowledge_base` vectors.
  - `transfer_to_human_agent`: Pauses autonomous agent loop (`agent_paused = true`), updates status to `escalated`, sets priority to `high` or `urgent`, records transfer reason, and dispatches real-time alerts to `/root` and merchant consoles.

### Phase 9 — Telemetry Harvesting & Reinforcement Learning Pipeline
- [ ] **9.2.** Server-Side Conversation, Notification & Feedback Engine (`src/lib/ai/conversation.functions.ts`):
  - *Code check 2026-11-16: PARTIAL — all 5 named functions exist, but the file has 0 try/catch and the public endpoint has no input validation (TODO-REMAINING.md §2).*
  - Logs turn-by-turn messages with token usage, latency, and tool invocations.
  - Server function `sendHumanAgentMessage`: enables operators to send live messages (`role: 'human_agent'`) directly to the customer session.
  - Server function `toggleHumanTakeover`: switches `agent_paused` on/off and updates session status (`human_takeover` vs `active`).
  - Server function `updateSessionTriage`: updates session `priority` (`urgent`, `high`, `medium`, `low`), `status`, and appends `internal_notes`.
  - Server function `submitMessageFeedback`: records user thumbs up/down, 1–5 star rating, and resolution status to compute turn-level reward signals.

### Phase 10 — UI Surfaces: Public Widget, Merchant Dashboard & /root Platform Owner Console
- [ ] **10.2.** Merchant Dashboard Support Queue (`/dashboard/support`):
  - *Code check 2026-11-16: PARTIAL — queue, takeover (15 refs), triage (14 refs), and realtime wiring exist; the chime file is absent everywhere and the live feed was never observed running (TODO-REMAINING.md §2).*
  - Live customer conversation transcript feed with WebSocket realtime updates.
  - "Take Over Chat" / "Resume AI" instant toggle button.
  - Live operator reply input sending messages with `role: 'human_agent'`.
  - Triage management: Status switcher (`open`, `in_progress`, `waiting_customer`, `resolved`, `closed`), Priority dropdown (`urgent`, `high`, `medium`, `low`), and Internal Staff Notes editor.
  - Auditory notification chime (`/audio/support-chime.mp3`) and pulsing unread indicator on incoming customer messages.
- [ ] **10.3.** Super-Admin `/root` Platform Owner Support & Live Moderation Command Console:
  - *Code check 2026-11-16: PARTIAL — takeover, moderation, gauges, and dataset download exist across dedicated files (not root.tsx); a single global console + chime behaviour is unproven (TODO-REMAINING.md §2).*
  - Global cross-tenant support session monitor in the `/root` console.
  - Platform-level human takeover override: super-admins can intervene, reply live, reassign priority, and close or escalate any session.
  - Internal audit notes log for cross-team coordination.
  - Real-time auditory chime and visual notification badge for incoming customer messages.
  - Token consumption gauges, average response latency, satisfaction rate, and one-click "Download RLHF Training Dataset (.jsonl)" button.

### Phase 11 — Verification, Security Fuzzing & Production Certification
- [ ] **11.1.** Write AI Security Fuzzing Test Suite (`tests/unit/ai-security-fuzz.test.ts`):
  - *Code check 2026-11-16: PARTIAL — 6 tests pass; the '30+ payloads' count was never directly counted and stays unproven (TODO-REMAINING.md §2).*
  - Test 30+ prompt injection payloads, system prompt extraction attacks, and cross-tenant data probing.
- [ ] **11.4.** Run production build: `./node_modules/.bin/vite build` (0 warnings, 0 errors).
  - *Code check 2026-11-16: UNVERIFIED — same blocked build as 2.4 — no warning/error count exists (TODO-REMAINING.md §2).*
- [ ] **11.5.** Update `ROADMAP.md` Section 8 to reflect the delivered AI Support Agent, Moderation & Action Engine.
  - *Code check 2026-11-16: SUPERSEDED — ROADMAP.md §8 as written was never updated; superseded by the 2026-11-16 ROADMAP rewrite + MVP.md §2 (TODO-REMAINING.md §2).*

---

## Track 3: Shopify/WordPress-Grade Zero-Downtime Canary Deployment & Expand-Contract Migrations

### Phase 12 — Ingress & Canary Load Balancing Architecture
- [ ] **12.2.** Implement Automated Rollback Circuit Breaker:
  - *Code check 2026-11-16: PARTIAL — rollback/breaker code exists (50 refs) but nothing is deployed: single que.service, 0 blue/green containers, 0 canary refs in HAProxy/OpenResty (TODO-REMAINING.md §2).*
  - Health probe monitor checking `:3000/api/public/healthz` every 2 seconds.
  - Trip condition: HTTP 5xx rate $> 0.5\%$ over rolling 60s window or p95 latency $> 2\times$ baseline.
  - Rollback action: Shift traffic instantly back to Blue in $< 200\text{ms}$ and log critical incident event.

### Phase 13 — Expand-and-Contract Database Migration Framework

### Phase 14 — Automated Blue/Green Canary CI/CD Orchestration
- [ ] **14.1.** Create Master Canary Deployment Pipeline Script (`scripts/ops/deploy-canary.sh`):
  - *Code check 2026-11-16: PARTIAL — pipeline script exists and its simulation test passes; it has never run against real infrastructure (TODO-REMAINING.md §2).*
  - Step 1: Pre-deployment time-machine snapshot (`scripts/ops/time-machine-snapshot.sh`).
  - Step 2: Build immutable Docker image tagged with commit SHA.
  - Step 3: Deploy to GREEN fleet.
  - Step 4: Run automated health probes, smoke tests (`scripts/ops/smoke-test.sh`), cache warm-up, and DB compatibility checks.
  - Step 5: Shift canary traffic progressively: 1% (Internal Staff) $\rightarrow$ 5% (10 Beta Tenants) $\rightarrow$ 25% (100 Active Tenants) $\rightarrow$ 100% (Global Cutover) with 3-minute soak times.
  - Step 6: Keep BLUE fleet alive in hot-standby for 2 hours post-cutover before decommission.

---

## Track 4: Time-Machine Disaster Recovery & Immutable ML Data Preservation

### Phase 15 — Time-Machine Snapshot & Point-in-Time Recovery (PITR) Engine

### Phase 16 — ML Training Data Immortality & PII Pseudonymization Engine

### Phase 17 — Automated Disaster Recovery Rehearsal & Verification Drill
- [ ] **17.2.** Add `/root` Super-Admin Disaster Recovery & Time-Machine Console:
  - *Code check 2026-11-16: PARTIAL — DR console exists as dedicated routes (dashboard.recovery.tsx 11 refs), not root.tsx; one-click snapshot/drill actions unverified (TODO-REMAINING.md §2).*
  - View existing snapshots with Git commit SHA, size, and timestamp.
  - One-click "Trigger Manual Snapshot" and "Run Restore Dry-Run Drill".
  - Display ML data preservation status and immutable training vault metrics.
- [ ] **17.3.** Run full verification and produce release evidence.
  - *Code check 2026-11-16: PARTIAL — 9 evidence files exist; contents unvetted and none covers the current HEAD (TODO-REMAINING.md §2).*
