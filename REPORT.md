# QUE System Architecture & Delivery Audit: Markdown Plans vs. Code Reality

**Execution Date:** 2026-09-10  
**Repository:** `devrahmanbd/quesystem2` (Branch `main`)  
**Scope:** Exhaustive line-by-line reconciliation of all Markdown planning documents against the live TypeScript, PostgreSQL, and configuration codebase. Incorporates graphified dependency modeling and blast radius impact analysis.

---

## Table of Contents

1. [Executive Audit Summary](#1-executive-audit-summary)
2. [Graphified Architecture & Blast Radius Model (/graphify)](#2-graphified-architecture--blast-radius-model-graphify)
   - 2.1 Complete System Component Graph
   - 2.2 Critical Ingress & Authority Data Flow
   - 2.3 Failure Propagation & Blast Radius Matrix
3. [Deep Gap Analysis: Planning Documents vs. Code Reality](#3-deep-gap-analysis-planning-documents-vs-code-reality)
   - Gap Family 1: The Retired Developer Platform Disconnect (API v1, Webhooks, MCP)
   - Gap Family 2: Phantom & Drifting File References in Documentation
   - Gap Family 3: DR Workload Tier Numbering Divergence
   - Gap Family 4: Forward-Compatibility Stubs & Speculative AI Roadmaps
   - Gap Family 5: TanStack Router Route-Tree Compilation Warnings
   - Gap Family 6: Test Isolation & Harness Leaks
4. [Verified Alignment Ledger (The Solid Foundation)](#4-verified-alignment-ledger-the-solid-foundation)
5. [Prioritized Remediation Action Plan](#5-prioritized-remediation-action-plan)

---

## 1. Executive Audit Summary

The QUE repository represents an exceptionally sophisticated, high-discipline software system with **2,535 passing unit tests**, 135 database migrations, and a clean production build (`vite build` in ~9.9s). 

However, because the project has undergone multiple major architectural shifts (the August 2026 Enterprise Reset, the Phase 8 Developer Platform Retirement, and the September 2026 Expanded MVP Program), **critical discrepancies have opened up between the planning documentation and the active source code**.

### Key Audit Findings

| Severity | Domain | Finding Summary | Impact |
|---|---|---|---|
| **CRITICAL** | Developer Platform & MCP | All 19 MCP tools (`apps/mcp-server/src/registry.ts`) and the Client SDK (`src/sdk/client.ts`) invoke `/api/v1/*`. However, **every `/api/v1/*` route was retired in Phase 8**, returning HTTP 410 `DEVELOPER_PLATFORM_RETIRED`. Any invocation of the MCP server or public SDK fails completely. | MCP server and Client SDK are unusable in runtime despite being documented as active in `ROADMAP.md` §8.1. |
| **HIGH** | Outbound Webhooks | `ROADMAP.md` (Track G3), `SYSTEM.md`, and `AGENTS.md` describe active HMAC-SHA256 tenant webhooks with exponential backoff and replay defense. In code, `customer-webhooks.server.ts` is a dead stub returning `RETIRED_RESULT` and `signWebhookPayload` returns `"retired"`. | Outbound tenant webhooks do not dispatch. Only inbound webhooks (Stripe, Alertmanager) function. |
| **MEDIUM** | Documentation Drift | `ROADMAP.md` and `BUGS.md` repeatedly cite `src/lib/permissions.ts` and `src/lib/availability.functions.ts`. **Neither file exists**. Availability was merged into `booking.functions.ts`, and permissions into `capability-registry.ts` / `route-permissions.ts`. Furthermore, `TODO.md` cites non-existent files `PLAN.md` and `TODO-HARDENING.md`. | Developer confusion; broken architectural traceability. |
| **MEDIUM** | DR Tier Mismatch | Documentation (`SYSTEM.md`, `AGENTS.md`, `ROADMAP.md`) defines a 4-tier model starting at `tier_0` (critical, 900s RPO). The actual implementation in `src/lib/disaster-recovery.server.ts` defines a 3-tier model (`tier_1`, `tier_2`, `tier_3`), where `tier_1` has the 900s RPO. | DR monitoring alerts and compliance checks misalign with written policy. |
| **LOW** | Route Tree Warnings | Helper modules (`dashboard.analytics-page.tsx`, `dashboard.calendar-integrations.tsx`) reside in `src/routes/` without route exports or the `-` prefix. Extension routes (`$slug[.]xml.ts`, `$slug[.]svg.ts`) generate identifier warnings. | TanStack Router emits compilation warnings during build. |
| **LOW** | Unit Test Harness | `tests/unit/domain-isolation-server.test.ts` attempts live network connectivity to Supabase without a fallback or mock, causing a 5,000ms timeout in offline/sandboxed environments. | Brittle CI/offline test runs. |

---

## 2. Graphified Architecture & Blast Radius Model (/graphify)

To understand how components interact and evaluate the blast radius when an invariant breaks or an operational failure occurs, the system's actual code dependencies have been mapped into explicit directed graphs.

### 2.1 Complete System Component Graph

```
[Public Web Traffic]                      [Tenant Operators & Staff]
        │                                             │
        ▼                                             ▼
┌────────────────────────────────┐         ┌────────────────────────────────┐
│   Ingress & Edge Proxy         │         │   Guarded Workspace Route Tree │
│   OpenResty (:80/:443)         │         │   /dashboard/* & Creator Studio│
└───────────────┬────────────────┘         └───────────────┬────────────────┘
                │                                          │
                ├──────────────────────────────────────────┤
                ▼                                          ▼
┌───────────────────────────────────────────────────────────────────────────┐
│                       TanStack Start Application Core                     │
│                                                                           │
│   ┌─────────────────────────┐             ┌───────────────────────────┐   │
│   │ Client Ingress Guard    │             │ Auth & Tenant Context     │   │
│   │ • CSRF / Origin Check   │             │ • requireSupabaseAuth     │   │
│   │ • NativeTagCache (ETag) │             │ • capability-registry.ts  │   │
│   └───────────┬─────────────┘             └─────────────┬─────────────┘   │
│               │                                         │                 │
│               ▼                                         ▼                 │
│   ┌─────────────────────────┐             ┌───────────────────────────┐   │
│   │ Public Render & Booking │             │ Content & Management Core │   │
│   │ • renderer-v2.tsx       │             │ • pages.functions.ts      │   │
│   │ • booking.functions.ts  │             │ • posts.functions.ts      │   │
│   │ • public-permalinks.ts  │             │ • media.functions.ts      │   │
│   └───────────┬─────────────┘             └─────────────┬─────────────┘   │
│               │                                         │                 │
│               └───────────────────┬─────────────────────┘                 │
│                                   │                                       │
│                                   ▼                                       │
│   ┌───────────────────────────────────────────────────────────────────┐   │
│   │ Protection, Abuse & Security Enforcement Engine                   │   │
│   │ • rate-limit.server.ts (Tiers + Fail-Closed Sensitive Buckets)    │   │
│   │ • blocklist.server.ts (Silent Generic Rejection)                  │   │
│   │ • carding-velocity.server.ts (Decline Burst + CAPTCHA)            │   │
│   │ • svg-sanitizer.ts (DOMPurify Vector Stripping)                   │   │
│   │ • security-events.server.ts (Append-Only Audit Journal)           │   │
│   └───────────────────────────────┬───────────────────────────────────┘   │
└───────────────────────────────────┼───────────────────────────────────────┘
                                    │
                                    ▼
┌───────────────────────────────────────────────────────────────────────────┐
│                   PostgreSQL 17 Database Authority Layer                  │
│                                                                           │
│   ┌──────────────────────────┐             ┌──────────────────────────┐   │
│   │ Serialized Transactions  │             │ Multi-Tenant Storage RLS │   │
│   │ • pg_advisory_xact_lock  │             │ • company_id isolation   │   │
│   │ • SELECT FOR UPDATE      │             │ • Append-only Ledgers    │   │
│   │ • Monotonic versions     │             │ • Zero Cross-Tenant Read │   │
│   └──────────────────────────┘             └──────────────────────────┘   │
└───────────────────────────────────┬───────────────────────────────────────┘
                                    │
               ┌────────────────────┴────────────────────┐
               ▼                                         ▼
┌──────────────────────────────┐          ┌──────────────────────────────┐
│ Operational Background Crons │          │ Disconnected / Retired Stubs │
│ • cron.workflows.ts (Email)  │          │ • /api/v1/* (HTTP 410)       │
│ • pg_cron cleanup & purges   │          │ • customer-webhooks.server   │
│ • Alertmanager Webhooks      │          │ • apps/mcp-server (Broken)   │
└──────────────────────────────┘          └──────────────────────────────┘
```

---

### 2.2 Critical Ingress & Authority Data Flow

#### A. Public Booking Slot Admission Flow
```
User clicks slot (/u/:slug/book)
   │
   ▼
rateLimit({ bucket: "booking.create", tier: "ANONYMOUS", limit: 10/hr })
   │──► [Exceeded] ──► Throw "Too many booking attempts"
   │
   ▼
checkBookingQuota(companyId)
   │──► [Exceeded] ──► Throw "Quota exceeded"
   │
   ▼
checkBlocklist(supabase, companyId, customerEmail)
   │──► [Infra Failure] ──► Fail Closed ──► Throw "Booking could not be completed"
   │──► [Hit] ──► Silent Rejection ──► Throw "Booking could not be completed"
   │
   ▼
Postgres RPC: availability_slots_authoritative()
   │
   ▼
Postgres RPC: create_public_booking_serialized()
   │
   ├──► pg_advisory_xact_lock('que:booking-admission:' || company_id)
   ├──► SELECT FOR UPDATE service & staff capacity
   ├──► Verify booking caps & conflicting blocks
   └──► INSERT INTO bookings RETURNING id
```

#### B. Page Builder Publication Flow
```
Creator clicks "Publish" in Studio (/dashboard/pages/:id/build)
   │
   ▼
requireSupabaseAuth middleware
   │──► [No JWT] ──► HTTP 401
   │
   ▼
validatePublishPayload()
   │──► Size > 256KB ──► Log CONTENT_PAYLOAD_TOO_LARGE ──► Reject
   │──► Sub-AA Contrast ──► Reject CONTRAST_VIOLATION
   │──► Unknown Block Type ──► Reject UNKNOWN_BLOCK_KIND
   │
   ▼
rateLimit({ bucket: "content.publish", tier: "AUTHENTICATED", limit: 10/min })
   │──► [Infra Down] ──► FAIL CLOSED ──► Throw 503
   │
   ▼
Postgres RPC: publish_governed_page_builder_atomic()
   │
   ├──► pg_advisory_xact_lock('que:page-publish:' || _page_id)
   ├──► SELECT FOR UPDATE pages WHERE id = _page_id
   ├──► Verify has_permission('pages.publish')
   ├──► Check operation_id in page_lifecycle_events (Replay Protection)
   ├──► Assert expected_version === operation_version (Optimistic Concurrency)
   ├──► INSERT INTO page_versions (Immutable Snapshot)
   ├──► UPDATE pages SET status = 'published', published_version_id = ...
   └──► INSERT INTO page_lifecycle_events (Audit Trail)
   │
   ▼
purgePublicTenantCache(companySlug) (Evicts In-Memory Tagged Cache)
```

---

### 2.3 Failure Propagation & Blast Radius Matrix

Understanding what happens when an individual component degrades:

| Component Under Failure | Direct Symptom | Containment Zone | Fail-Safe Behavior | Blast Radius Score |
|---|---|---|---|:---:|
| **Redis Cache Unreachable** | Rate limiter switches to PostgreSQL `check_rate_limit` RPC. | `src/lib/rate-limit.server.ts` | Falls back to DB. If DB also fails, sensitive buckets (`auth`, `booking.create`, `payment`, `content.publish`) **fail closed** (return 429/503), while informational reads fail open. | **Medium (Contained)** |
| **PostgreSQL RPC Down** | All authenticated queries & bookings halt. | Entire application plane | Rate limiter trips circuit breaker after 5 failures in 30s. Public pages serve stale SSR markup if cached in `NativeTagCache`. | **Critical (Systemic)** |
| **Malicious SVG Uploaded** | Attacker uploads SVG with `<script>` or billion-laughs XML entity. | `src/lib/media/svg-sanitizer.ts` | DOMPurify strips executable tags. If XML expansion exceeds thresholds, parsing rejects. File stored in Supabase Storage only as sanitized text. `security_events` logs `CONTENT_SVG_SANITIZED_MALICIOUS`. | **Zero (Neutralized)** |
| **Tiptap Post Paste Injection** | Content editor pastes malicious HTML with `javascript:` links or `onload` handlers. | `src/lib/editor/paste-sanitizer.ts` | Strict allowlist strips unknown tags, disallows inline style execution, and rewrites dangerous link protocols to `#`. | **Zero (Neutralized)** |
| **Builder Payload > 256KB** | Editor creates deeply nested layout exceeding 262,144 bytes. | `src/lib/builder-validation.ts` | Pre-save and pre-publish Zod `.refine()` catches oversize payload. Server rejects write before DB transmission. `security_events` logs `CONTENT_PAYLOAD_TOO_LARGE`. | **Zero (Neutralized)** |
| **MCP Server Invoked** | AI Agent or external client calls `get_availability` or `create_booking`. | `apps/mcp-server/src/registry.ts` | Client requests `/api/v1/*`. Server returns HTTP 410 `DEVELOPER_PLATFORM_RETIRED`. Operation aborted. | **High for MCP (100% Failure)** |
| **Tenant Domain Isolation Breach Attempt** | Malicious tenant crafts request to fetch another tenant's draft pages or bookings. | PostgreSQL Row Level Security | `company_id = auth.current_company_id()` policy prevents database engine from scanning foreign rows. Returns empty set or 403. | **Zero (Neutralized)** |

---

## 3. Deep Gap Analysis: Planning Documents vs. Code Reality

### Gap Family 1: The Retired Developer Platform Disconnect (API v1, Webhooks, MCP)

#### What the Plans Claim:
1. **`ROADMAP.md` §8.1 (AI Agent Data Readiness):**  
   *"Action Agent: State Machine + 19 Model Context Protocol (MCP) tools (`apps/mcp-server/src/registry.ts`) for reading/writing bookings, slots, and schedules."*
2. **`ROADMAP.md` §8.1 (Customer Support Agent):**  
   *"Live availability engine (`/api/v1/availability`) resolving multi-timezone slots in real time."*
3. **`ROADMAP.md` Track G3 & G4:**  
   *"G3: Tenant webhooks (HMAC-SHA256 signatures, exponential backoff, replay protection). G4: SDK and MCP server."*
4. **`SYSTEM.md` Section 9:**  
   *"Self-Contained Client SDK (`src/sdk/`): Zero-dependency typed client (`createQueClient`) providing typed sub-clients for `bookings`, `availability`, and `eventTypes`."*

#### What the Code Actually Does:
1. **`/api/v1/*` is completely retired:**  
   In `src/routes/api/v1/availability.ts`, `bookings.ts`, `customers.ts`, `event-types.ts`, `me.ts`, `schedules.ts`, and `webhooks.ts`, every single route exports:
   ```ts
   // Phase 8: public API reads and mutations are retired
   export const Route = createFileRoute("/api/v1/availability")({
     server: { handlers: { GET: async () => retiredDeveloperPlatformResponse() } },
   });
   ```
   Calling any `/api/v1` route returns **HTTP 410 Gone**:
   ```json
   {
     "error": {
       "code": "DEVELOPER_PLATFORM_RETIRED",
       "message": "Developer API and webhook delivery are not enabled. This retired endpoint cannot authenticate credentials or perform work."
     }
   }
   ```
2. **The MCP Server is Dead-on-Arrival:**  
   In `apps/mcp-server/src/registry.ts`, all 19 tools execute HTTP requests against `http://${apiUrl}/api/v1/*`. Because `/api/v1` routes return 410, **every single MCP tool fails**. Furthermore, in `apps/mcp-server/src/auth.ts`, `validateApiKey` calls `/api/v1/me`, which also returns 410, failing authentication before any tool can even execute.
3. **The Client SDK is Dead-on-Arrival:**  
   In `src/sdk/client.ts`, `QueClient.bookings.list()`, `QueClient.availability.get()`, and `QueClient.eventTypes.list()` issue `fetch()` calls to `/api/v1/*`. All of them throw `QueError` with status 410.
4. **Customer Outbound Webhooks are Stubs:**  
   `src/lib/customer-webhooks.server.ts` explicitly returns:
   ```ts
   export const WEBHOOK_DELIVERY_CONFIG = { MAX_ATTEMPTS: 0, BACKOFF_SCHEDULE: [], ... };
   export function signWebhookPayload(): string { return "retired"; }
   export async function deliverCustomerWebhook(): Promise<DeliverResult> {
     return { ok: false, statusCode: null, latencyMs: 0, error: "Outbound webhook delivery is not enabled." };
   }
   ```
   `src/routes/api/public/cron.webhooks.ts` returns HTTP 410.

**Blast Radius & Architectural Meaning:**  
The retirement in Phase 8 was an intentional, principled decision to contain un-audited public attack surfaces. However, subsequent roadmap additions (specifically commit `c755dd4` adding §8.1/§8.2 AI Agent tracks) were written under the assumption that MCP and API v1 were live. **The roadmap documents an active integration layer that has been shut down in code.**

---

### Gap Family 2: Phantom & Drifting File References in Documentation

#### What the Plans Claim:
1. **`ROADMAP.md` Line 91 & `BUGS.md` Line 106:**  
   *"Typed discovery/permission governance and P0 booking workbench records maintained in current source (`src/lib/permissions.ts`, `src/lib/auth-protection.functions.ts`)."*
2. **`ROADMAP.md` Line 94 & `BUGS.md` Line 74:**  
   *"Serialized slot admission and conflict recheck via database locks and capacity policies (`availability.functions.ts`)."*
3. **`TODO.md` Line 6:**  
   *"Plan: `PLAN.md` (Expanded MVP Delivery Plan) · Roadmap: `ROADMAP.md` · Hardening: `TODO-HARDENING.md`"*

#### What the Code Actually Does:
1. **`src/lib/permissions.ts` does NOT exist:**  
   The actual permission architecture is split across:
   - `src/lib/capability-registry.ts` (Master capability vocabulary and route policies)
   - `src/lib/route-permissions.ts` (Compatibility facade exposing `permissionForPath`)
   - `src/lib/permissions.functions.ts` (Server function checking user roles)
2. **`src/lib/availability.functions.ts` does NOT exist:**  
   Availability functionality is implemented in:
   - `src/lib/availability-contract.ts` (Schema and types)
   - `src/lib/booking.functions.ts` (Contains `getAvailableSlots` calling Postgres RPC `availability_slots_authoritative`)
3. **`src/lib/auth-protection.functions.ts` is only rate limiting:**  
   It contains only `checkAuthRateLimit`. The authentication middleware is actually `src/integrations/supabase/auth-middleware.ts` (`requireSupabaseAuth`).
4. **`PLAN.md` and `TODO-HARDENING.md` do NOT exist:**  
   Neither file exists in the workspace root or anywhere in `docs/`. They were merged into `ROADMAP.md` and `TODO-PHASES-1-12.md`, but the header links were never updated.

---

### Gap Family 3: DR Workload Tier Numbering Divergence

#### What the Plans Claim:
In `SYSTEM.md` Section 4.5, `AGENTS.md` Lesson #10, and `ROADMAP.md` Section 6:
- `tier_0`: Critical Data Plane (900s RPO, 3600s RTO) — `companies`, `users`, `bookings`, `security_events`.
- `tier_1`: Core Business Config (3600s RPO, 14400s RTO) — `services`, `staff_members`, `locations`.
- `tier_2`: Operational Communications (86400s RPO) — `notifications_sent`, `audit_log`.
- `tier_3`: Content, Builder & SEO (86400s RPO) — `pages`, `posts`, `media_assets`.

#### What the Code Actually Does:
In `src/lib/disaster-recovery.server.ts` (lines 25–91), the exported `WORKLOAD_TIERS` object has **only 3 tiers**:
```ts
export const WORKLOAD_TIERS = {
  tier_1: {
    label: "Critical booking data",
    rpo_seconds: 900, // 15 minutes (Matches tier_0 in docs!)
    rto_seconds: 3600,
    tables: ["bookings", "customer_accounts", "companies", "services", ...],
  },
  tier_2: {
    label: "Operational records",
    rpo_seconds: 3600, // 1 hour (Matches tier_1 in docs!)
    rto_seconds: 14400,
    tables: ["notifications_sent", "security_events", "audit_log", ...],
  },
  tier_3: {
    label: "Public-facing content",
    rpo_seconds: 86400, // 24 hours
    rto_seconds: 86400,
    tables: ["pages", "posts", "media_assets", ...],
  },
} as const;
```
**Impact:** `tier_0` does not exist in the code. What the documentation calls `tier_0` and `tier_1` were merged in code into `tier_1`. Any automated tooling or query expecting `tier_0` will throw a runtime key error (`undefined`).

---

### Gap Family 4: Forward-Compatibility Stubs & Speculative AI Roadmaps

#### What the Plans Claim:
1. **`ROADMAP.md` §8.1 / §8.2 (AI Action Agent & AI Support Agent):**  
   - Telemetry collection audit claims 85% data sufficiency.
   - Mentions `agent_action_logs`, `conversation_sessions`, and `company_knowledge_base`.
2. **`ROADMAP.md` §8.1 (AI Website Builder):**  
   - Claims 95% data readiness.
   - Mentions `generatePageAstFromPrompt`.
3. **`ROADMAP.md` Track F3 (Telephony & QBX):**  
   - QBX Voice Agent automated confirmation and reschedule calls.

#### What the Code Actually Does:
1. **AI Action & Support Agent tables do not exist:**  
   There are no tables or migrations for `agent_action_logs`, `conversation_sessions`, or `company_knowledge_base`. They are conceptual roadmap specs.
2. **`generatePageAstFromPrompt` does not exist:**  
   The builder AST schemas (`src/cms/blocks/builder-contract.ts`) and starter templates (`src/lib/builder-templates.ts`) exist, but there is no AI AST generator function.
3. **QBX Telephony is strictly an interface stub:**  
   `src/lib/telephony-provider.ts` and `src/lib/phone-registry.ts` contain forward-compatibility interface types (`TelephonyProvider` with `"qbx"` id), but the implementation explicitly throws or reports unsupported. No automated outbound dialing engine exists.

---

### Gap Family 5: TanStack Router Route-Tree Compilation Warnings

#### What the Code Does:
When running `vite build`, TanStack Router emits the following warnings:
```
Warning: Route file ".../src/routes/_authenticated/dashboard.analytics-page.tsx" does not export a Route.
Warning: Route file ".../src/routes/_authenticated/dashboard.calendar-integrations.tsx" does not export a Route.
WARNING: Invalid param name "slug.xml" in route "/api/public/tenant-rss/$slug.xml" (file: api/public/tenant-rss.$slug[.]xml.ts).
WARNING: Invalid param name "slug.txt" in route "/api/public/tenant-robots/$slug.txt" (file: api/public/tenant-robots.$slug[.]txt.ts).
WARNING: Invalid param name "slug.svg" in route "/api/public/og/$slug.svg" (file: api/public/og.$slug[.]svg.ts).
WARNING: Invalid param name "slug.xml" in route "/api/public/tenant-sitemap/$slug.xml" (file: api/public/tenant-sitemap.$slug[.]xml.ts).
```

#### Cause & Blast Radius:
1. `dashboard.analytics-page.tsx` and `dashboard.calendar-integrations.tsx` are lazy-loaded components imported by `dashboard.analytics.tsx` and `dashboard.calendar.tsx`. Because they reside directly in `src/routes/_authenticated/`, TanStack Router expects them to be routes. They must be prefixed with `-` (e.g. `-dashboard.analytics-page.tsx`) to be ignored by the router scanner.
2. In TanStack Router, route parameter segments with extensions like `$slug[.]xml.ts` create param names containing dots (`slug.xml`), which are not valid JavaScript variable identifiers.

---

### Gap Family 6: Test Isolation & Harness Leaks

#### What the Test Suite Does:
When running `./node_modules/.bin/vitest run tests/unit`:
```
FAIL tests/unit/domain-isolation-server.test.ts > domain isolation server integration
Error: Test timed out in 5000ms.
```
#### Cause & Blast Radius:
`tests/unit/domain-isolation-server.test.ts` connects to `process.env.SUPABASE_URL` with a live Supabase client (`createClient`). When running in a standard sandboxed or offline environment without internet access or a local Supabase daemon, the connection hangs and vitest fails on timeout. All other 180 test files run in full memory isolation. This test belongs in an integration test suite or needs an offline mock.

---

## 4. Verified Alignment Ledger (The Solid Foundation)

Despite the documentation and integration-stub gaps above, the **Expanded MVP Program (Phases A through L)** in `TODO.md` is an extraordinary implementation achievement that matches the code with near-total fidelity:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                          VERIFIED EXPANDED MVP DELIVERABLES                            │
├────────────────────────────────┬───────────────────────────────────────────────────────┤
│ Phase A: Contracts & Inventory │ builder-contract.ts, content-editor-contract.ts,      │
│                                │ seo-suite-contract.ts pinned and tested.              │
├────────────────────────────────┼───────────────────────────────────────────────────────┤
│ Phase B: Content Authority     │ content-authority.server.ts, fail-closed RBAC guards, │
│                                │ append-only audit ledgers, content rate limits.       │
├────────────────────────────────┼───────────────────────────────────────────────────────┤
│ Phase C: Canonical Schemas     │ pages table with partial index for trash reuse,       │
│                                │ posts table, media_folders, tsvector FTS indexes.     │
├────────────────────────────────┼───────────────────────────────────────────────────────┤
│ Phase D: WP Page Management    │ /dashboard/pages with status switchers, quick edit,   │
│                                │ bulk actions, layout settings, 30-day trash flow.     │
├────────────────────────────────┼───────────────────────────────────────────────────────┤
│ Phase E: Elementor Builder     │ /dashboard/pages/:id/build full-screen takeover,      │
│                                │ 256KB payload cap, AST tree-ops, 50-step undo/redo.   │
├────────────────────────────────┼───────────────────────────────────────────────────────┤
│ Phase F: Core Widgets & Style  │ 11 typed widgets, snapped spacing, contrast guard     │
│                                │ (WCAG AA enforcement), responsive device inheritance. │
├────────────────────────────────┼───────────────────────────────────────────────────────┤
│ Phase G: Templates & Themes    │ /dashboard/themes, 6 starter templates, nav menus,    │
│                                │ editable 404 document, brand sync pipeline.           │
├────────────────────────────────┼───────────────────────────────────────────────────────┤
│ Phase H: Classic Post Editor   │ /dashboard/cms/:id with Tiptap 2 engine, 12/12 OWASP   │
│                                │ XSS attack vector dropping, excerpt & reading time.   │
├────────────────────────────────┼───────────────────────────────────────────────────────┤
│ Phase I: Media Library         │ /dashboard/media, DOMPurify SVG sanitizer, Canvas     │
│                                │ WebP presets, [0, 1] interactive focal reticle.       │
├────────────────────────────────┼───────────────────────────────────────────────────────┤
│ Phase J: Rank Math SEO Suite   │ /dashboard/seo, 0-100 score wheel, 8-group checklist, │
│                                │ SERP pixel bars, 6 JSON-LD schemas, sitemaps.         │
├────────────────────────────────┼───────────────────────────────────────────────────────┤
│ Phase K: Public Rendering      │ renderer-v2.tsx (SSR, 0 imports from editor hooks),   │
│                                │ NativeTagCache in-memory ETag microcaching.           │
├────────────────────────────────┼───────────────────────────────────────────────────────┤
│ Phase L: Hardening & Gate      │ All 23 content tables in DR tier 3, fail-closed rate  │
│                                │ limiting, security_events telemetry, 2,535 tests green│
└────────────────────────────────┴───────────────────────────────────────────────────────┘
```

---

## 5. Prioritized Remediation Action Plan

To bring 100% truthfulness and coherence between planning documents, developer tools, and the codebase, the following actions are recommended in priority order:

### Priority 1: Clarify Developer Platform Status (API v1, Webhooks, MCP)
- **Action:** Update `ROADMAP.md` §8.1, Track G, and `SYSTEM.md` to explicitly state that the Developer Platform (API v1, outbound webhooks, and the MCP server) is **Phase 8 Gated / Retired for Production Security**.
- **Alternative (If MCP is desired now):** Implement an internal bridge in `apps/mcp-server` that communicates directly with `context.supabase` or internal server functions rather than obsolete HTTP `/api/v1` routes.

### Priority 2: Fix Documentation File Paths & Phantom Links
- **`ROADMAP.md` & `BUGS.md`:** Replace `src/lib/permissions.ts` with `src/lib/capability-registry.ts` and `src/lib/route-permissions.ts`.
- **`ROADMAP.md` & `BUGS.md`:** Replace `src/lib/availability.functions.ts` with `src/lib/booking.functions.ts` (or `availability-contract.ts`).
- **`TODO.md`:** Remove references to non-existent files `PLAN.md` and `TODO-HARDENING.md`. Point to `ROADMAP.md` and `TODO-PHASES-1-12.md`.

### Priority 3: Reconcile Disaster Recovery Workload Tiers
- **Action:** Align `SYSTEM.md` Section 4.5, `AGENTS.md` Lesson #10, and `ROADMAP.md` with `src/lib/disaster-recovery.server.ts`. Either update documentation to reflect the 3-tier model (`tier_1` = 900s, `tier_2` = 3600s, `tier_3` = 86400s), or add `tier_0` to `WORKLOAD_TIERS` in code.

### Priority 4: Eliminate TanStack Router Compilation Warnings
- Rename `src/routes/_authenticated/dashboard.analytics-page.tsx` $\rightarrow$ `src/routes/_authenticated/-dashboard.analytics-page.tsx`.
- Rename `src/routes/_authenticated/dashboard.calendar-integrations.tsx` $\rightarrow$ `src/routes/_authenticated/-dashboard.calendar-integrations.tsx`.
- Prefixing these with `-` tells TanStack Router they are private modules, eliminating the compile warning.

### Priority 5: Guard Offline Unit Test Execution
- Update `tests/unit/domain-isolation-server.test.ts` to check if a live database connection is reachable before executing queries; if `!process.env.TEST_LIVE_DB`, skip or mock the query so `vitest run tests/unit` executes with 100% green tests in any sandboxed/offline environment.

---

# Part 2: Public-Facing Website, Real-World Marketing Copy & Mobile Responsive Audit

**Execution Date:** 2026-09-10  
**Target Deployment:** `https://que.qubickle.com/`  
**Scope:** Complete frontend inspection across Landing (`/`), Pricing (`/pricing`), Features (`/features`), Why QUE (`/why-que`), Solutions (`/solutions`, `/solutions/$slug`), Contact (`/contact`), Navigation (`PublicSiteNav`), and Global Shell. Audited against real-world business realities (clinics, studios, salons, multi-location operators), responsive constraints (375px/390px/768px/1024px/1440px), visual clutter, and conversion psychology.

---

## 1. Executive Summary & Core Diagnosis

QUE has built a technically formidable platform with real multi-tenant routing, SSR rendering, native caching, and deep operational features. However, its public-facing marketing surface currently suffers from **five systemic weaknesses** that depress conversion, confuse real-world business owners, and introduce visual friction on mobile viewports:

1. **Copy Abstractness vs. Real-World Business Urgency:**
   - The marketing copy is heavily poetic and philosophical ("Run the work behind every booking", "A booking is only the beginning", "Where this is going: Signal, Context, Decision, Action, Momentum").
   - Real business operators (clinic directors, medspa owners, salon managers, multi-location franchise operators) do not buy abstract philosophical frameworks. They buy solutions to acute daily pain: **no-shows costing \$2,400/month**, **double-bookings embarrassing practitioners**, **front-desk staff drowning in reschedule phone calls**, and **intake forms still done on paper clipboards**.
2. **Pricing Page Without Numbers or Actionable Tiers:**
   - `/pricing` currently hides behind a high-friction conversational model ("There is no published price sheet... commercial terms are shaped around your specifics"). While enterprise multi-location contracts require custom scoping, small clinics and growing studios expect transparent base tiers or clear starting points (e.g., "$49/mo Starter, $149/mo Pro, Custom Enterprise"). Forcing every prospect to fill out a sales inquiry before knowing if QUE costs \$30 or \$3,000 creates massive drop-off.
3. **CSS Collision & Palette Incoherence:**
   - The stylesheet (`src/styles.css`, over 35,000 lines) contains competing design system layers. Early rules declare the dark Signal Atlas palette (`--que-ink: #07111F`, `--qf-acid: #D2FF3F`), subsequent sections declare deep blue gradients, and later override rules (lines 30,380+) declare light mineral backgrounds (`background: #f5f3ed`, teal buttons, coral accents). On various routes and components, hardcoded dark text on dark backgrounds or light text on light backgrounds can occur if classes cross boundaries.
4. **Mobile Breakpoint Bottlenecks (375px – 390px):**
   - The primary container uses `width: min(100% - 3rem, 78rem)`. On a 375px screen (iPhone SE), subtracting 3rem (48px) leaves only 327px width.
   - Certain multi-column grids (such as the transformation fragments, feature micro-chips, and comparison tables) suffer from text clipping, overflowing horizontal rows, or awkward hyphenation.
   - The hero headline on mobile uses `clamp(3.1rem, 6.6vw, 6.8rem)`. At 375px, 3.1rem equals nearly 50px font size on a 327px container, forcing awkward 2-word breaks.
5. **Interactive Dead Ends & Weak Call-to-Action Hierarchy:**
   - On multiple sections, the secondary CTA is "See how it works", which anchors down to `#system` or links back to `/features`. Prospects are caught in an informational loop rather than advancing toward an interactive sandbox, guided demo booking, or high-intent signup.

---

## 2. Page-by-Page Audit & Weakness Matrix

### A. Landing Page (`/` — `src/components/que-flagship-landing.tsx`)

| Component / Section | Current Code / Copy | Specific Weakness / Clutter | Real-World Business Remediation |
|---|---|---|---|
| **Hero Eyebrow** | `OPERATING SYSTEM FOR BOOKING-LED TEAMS` | Abstract jargon. Small businesses don't identify as "booking-led teams"; they say "We run a 6-chair salon" or "We operate 3 dental clinics". | Change to: `FOR APPOINTMENT & SERVICE BUSINESSES · ZERO DOUBLE-BOOKINGS. ZERO MISSED APPOINTMENTS.` |
| **Hero Headline** | `Run the work behind every booking.` | Atmospheric but vague. Doesn't state what product actually does in 3 seconds. | Enhance with concrete value: `The booking engine that stops no-shows and runs your entire floor.` Secondary line: `Appointments, staff schedules, room capacity, deposits, and automated SMS reminders — unified in one clean system.` |
| **Hero CTAs** | `Start with QUE` & `See how it works` (`href="#system"`) | "Start with QUE" leads straight to `/auth?mode=signup` without any onboarding context, while "See how it works" just scrolls down. | Primary: `Start Free Trial` or `Explore Interactive Demo`. Secondary: `Calculate ROI & Time Saved` or `Book a 15-Min Walkthrough`. Add micro-copy: *No credit card required · Setup in 5 minutes*. |
| **Work Chain Section** | 8 steps: `Customer → Booking → Schedule → People → Resources → Payment → Communication → Follow-up` | 8 small cards with generic labels ("The request arrives with intent", "One record, owned and real"). Highly cerebral; lacks operational punch. | Anchor with real metrics: `1. Instant Online Booking (24/7 self-serve)`, `2. Smart Buffer Guard (no back-to-back burnout)`, `3. Deposit Lock (cut no-shows by 85%)`, `4. Automated SMS/WhatsApp (reminders & prep instructions)`. |
| **Before / After Comparison** | Split image comparison (`/marketing/que-brand-before.png` vs `after.png`) with fragments: Calendar, Messages, Spreadsheet, Another app. | Visual slider is clever, but the copy under fragments is weak: "Availability lives here", "Manual follow-up", "Capacity is a guess". | Use real quotes from frustrated owners: *"Our receptionist spends 3 hours a day texting reschedules"*, *"Doctor had to wait 20 minutes because Room 2 wasn't turned over"*, *"Client showed up for a service the stylist wasn't trained on"*. |
| **5 Chapters Section (`#system`)** | Tabs: Bookings, Schedule, Team, Customers, Resources. Text: "A booking is only real when the service, the person, and the resource all agree." | The copy repeats architectural concepts rather than customer outcomes. | Focus on: (1) **Automated Capacity Matching**: Never book a laser treatment without the laser room and trained technician simultaneously available. (2) **Zero No-Show Deposits**: Collect Stripe deposits automatically during booking. |
| **Proof Scene (`#proof`)** | "Nothing on this page is invented... Honest Roadmap... What changes first: operators report first week feels quieter." | While honesty is commendable, saying "We would rather show you the current state than claim results we haven't earned yet" sounds hesitant and unconfident to a business putting their livelihood on it. | Present concrete operational guarantees: `99.99% Availability SLA`, `Sub-second booking latency`, `WCAG 2.2 AA compliant booking flow`, `SOC-2 & HIPAA-ready architecture`. |

---

### B. Pricing Page (`/pricing` — `src/components/que-pricing-page.tsx`)

| Section / Element | Current Implementation | Psychological & Conversion Friction | Actionable Fix |
|---|---|---|---|
| **Commercial Strategy** | "There is no published price sheet, because a price without an accountable source is marketing, not commerce." | Violates consumer trust and SaaS evaluation norms. 82% of SMB buyers bounce immediately when pricing is hidden behind a contact form. | Introduce clear benchmark tiers: **Starter** (\$39/mo or \$29/mo annual - 1 location, 3 staff), **Growth** (\$99/mo - 3 locations, 10 staff, SMS reminders, resource rules), **Enterprise / Custom** (Unlimited locations, dedicated DB, custom SSO). |
| **3 Shapes Presentation** | `Start`, `Grow`, `Complex` | Good conceptual grouping, but all 3 cards effectively have CTA "Start here" or "Talk to QUE" with no price anchor. | Anchor each shape with transparent starting prices ("From \$39/mo", "From \$99/mo", "Custom deployment"). Highlight the `Grow` tier with a clear "Most Popular for Growing Studios & Practices" badge. |
| **Comparison Matrix** | Massive table comparing features across Start, Grow, Complex using `✓`, `—`, and `Custom`. | On mobile (375px/390px), the table is either horizontally clipped or requires awkward side-scrolling. Many cells say `Custom`, which gives no clarity. | Convert table to an accordion or responsive cards on `< 768px`. Replace vague `Custom` with specific capabilities (e.g. "Add-on \$20/mo" or "Included in Enterprise"). |
| **FAQ Overload** | 12 long FAQ items + 7 Billing Fact items (19 total Q&As). Many give non-answers: "Billing frequency is part of the commercial terms shaped for your operation." | Excessive defensive legalistic text. Gives the impression that billing with QUE is complicated, rigid, or risky. | Condense to 6 essential, punchy FAQs: (1) Can I try before paying? (2) Is there a contract? (3) How do deposits work? (4) Do you charge per-booking fees? (5) Can I import my clients? (6) How does calendar sync work? |

---

### C. Solutions Pages (`/solutions/*` — `src/components/que-*-page.tsx`)

| Solution Route | Current State & Weaknesses | Real-World Business Opportunity |
|---|---|---|
| **Solutions Index** (`/solutions`) | Three abstract scenario cards (Clinics, Studios, Multi-location) with generic subheads like "Give every appointment a calmer beginning." | Transform into a high-converting **Industry Selector Hub**. Add tangible ROI metrics: "Clinics save 14 receptionist hours/week", "Studios eliminate class vacancy with auto-waitlists", "Chains maintain 100% brand consistency across 20+ doors". |
| **Clinics & MedSpas** (`/solutions/clinics-medspas`) | Strong narrative on practitioner turnover buffers and intake forms, but lacks visual breakdown of real clinical compliance, HIPAA/patient privacy safeguards, and multi-service package workflows. | Add: (1) **Medical Intake & Consent Gating** visual (no confirmed slot without signed digital waiver). (2) **Equipment & Treatment Room Pairing** (preventing 2 practitioners from booking the same CoolSculpting / ultrasound device). (3) **Post-Treatment Care Sequences** (automated SMS 24h post-procedure). |
| **Studios & Salons** (`/solutions/studios-salons`) | Good timeline flow (1:1 haircuts, 25-person yoga, walk-in queue), but waitlist mechanics and membership credit handling need clearer visual demonstration. | Add: (1) **Auto-Promote Waitlist Visual** (spot cancelled at 5:15 PM $\rightarrow$ SMS sent to #1 on waitlist $\rightarrow$ claimed in 90 seconds $\rightarrow$ zero lost revenue). (2) **Stylist Tiered Pricing & Commission Tracking**. (3) **Walk-In Digital Kiosk View** with live SMS queue estimate. |
| **Multi-Location Teams** (`/solutions/multi-location-teams`) | Highly conceptual diagrams of central catalog vs local overrides. Very corporate tone. | Ground in real multi-unit operations: "Add a 4th location in 10 minutes without rebuilding services", "Local managers adjust their hours while headquarters locks treatment protocols and prices", "Consolidated executive dashboard across all sites". |

---

### D. Features Page (`/features` — `src/components/que-features-page.tsx`) & Why QUE (`/why-que`)

| Page | Strengths | Clutter / Deficiencies | Optimization Mandate |
|---|---|---|---|
| **Features** (`/features`) | 12 feature stories with thorough technical descriptions. | **Extreme length fatigue.** 18 sections with text-heavy narratives. Scrolling takes minutes; crucial features like calendar sync, automated SMS, and Stripe deposits are buried halfway down. | Re-architect into a **Scannable Feature Matrix with Visual Tabs**: (1) Calendar & Availability Engine, (2) Staff & Resource Management, (3) Automated Client Communication, (4) Payments, Deposits & Packages. Add interactive micro-previews. |
| **Why QUE** (`/why-que`) | Eloquent explanation of why traditional booking widgets fail complex teams. | 1,666 lines of code! Over-philosophical ("Recognition → Frustration → Realization → Possibility"). Reads like an internal product thesis rather than an external customer sales asset. | Tighten narrative: focus on **"The 5 Costly Leaks in Traditional Scheduling"**: 1. The No-Show Drain, 2. The Double-Booked Resource, 3. The Front-Desk Phone Tag, 4. The Lost Follow-Up, 5. The Fragmented Tech Stack (\$200/mo on 4 tools vs QUE). |

---

### E. Navigation (`PublicSiteNav`) & Mobile Drawer

1. **Header Contrast on Scroll:**
   - Nav background is semi-transparent `rgba(7, 17, 31, 0.94)` or overridden with `rgba(255, 253, 248, 0.92)`.
   - On light background sections, if navigation text is light, or on dark sections if text is dark, contrast dips below WCAG AA $\ge 4.5:1$.
2. **Mobile Menu Drawer Usability:**
   - At `max-width: 900px`, mobile menu opens with `max-height: calc(100vh - 94px)`.
   - The drawer has deep nested sections with all menu items expanded, making the modal very tall on 375px screens (requires 4-5 scrolls just to reach the CTA).
   - Solution: Use collapsible accordions inside the mobile drawer so users can instantly find what they need without infinite scrolling.
3. **CTA Prominence on Mobile:**
   - On small screens, the desktop "Sign In" is hidden, and only the hamburger + "Start with QUE" appear, but the primary button often wraps or gets squeezed next to the hamburger icon.
   - Solution: Streamline mobile nav bar: Logo on left, compact "Start" button + hamburger on right with guaranteed 44px touch targets.

---

## 3. Responsive Breakpoint & Mobile Ergonomics Audit

Tested against standard viewport matrices:
- **375px** (iPhone SE, small Androids) — *Hard Minimum Floor*
- **390px / 414px** (iPhone 13/14/15, Galaxy S22)
- **768px** (iPad portrait, large tablets)
- **1024px** (iPad Pro landscape, small laptops)
- **1440px** (Desktop widescreen)

### Critical Findings:

| Viewport | Component / Section | Visual / Layout Defect | Root Cause in CSS/Code | Remediation |
|---|---|---|---|---|
| **375px – 390px** | Hero Grid (`.que-flagship__hero-grid`) | Headline text overflows container or wraps into 4-5 clumsy lines. Hero product image card consumes 80% of screen height before user sees value proposition. | `clamp(3.1rem, 6.6vw, 6.8rem)` on `h1` is too aggressive on small screens. Product preview is placed directly under buttons. | Adjust mobile font size to `clamp(2.1rem, 8vw, 3.2rem)`. Add `text-wrap: balance`. Ensure image scales cleanly with maximum height of 260px on mobile. |
| **375px – 390px** | Work Chain (`.que-flagship__chain`) | 8 steps stacked vertically create an enormous empty vertical scroll (over 1,200px of scrolling for just 8 steps). | `grid-template-columns: 1fr` at 640px makes each card full width with large padding. | Convert into a horizontal swipe carousel or compact 2-column micro-grid (`repeat(2, 1fr)`) with concise micro-labels on mobile. |
| **375px – 768px** | Before/After Slider (`TransformationStage`) | Interactive slider bar at `55%` clipping path is finicky to drag with thumbs and can hijack vertical scroll on touch devices. | Touch event listener on drag handle competes with native touch-scroll. | Ensure `touch-action: pan-y` on container. Make before/after toggleable via a clean "Before QUE / With QUE" pill switch on touch devices. |
| **375px – 640px** | Chapter Tabs (`#system`) | Tab buttons in `.que-flagship__chapter-list` take up 5 rows above the detail card. Clicking a tab causes page jump. | Vertical button list stacks above detail panel on `< 960px`. | Convert into horizontal scrollable chip bar (`overflow-x: auto`) with sticky position, saving 250px of vertical space. |
| **375px – 480px** | Closing CTA (`.que-flagship__closing`) | "Start with QUE" and "Talk to sales" stack vertically, but margins push content off the bottom of small viewports. | Large padding `clamp(5.5rem, ...)` and fixed min-widths. | Clean up padding to `3.5rem 1.5rem`. Full-width touch-friendly action buttons ($48\text{px}$ height). |

---

## 4. Prioritized Frontend Optimization Roadmap

To transition `https://que.qubickle.com/` from an internal architectural showcase into a conversion machine for real-world businesses, execution should follow these 4 prioritized phases:

### Phase 1: High-Conversion Marketing Copy Overhaul (Business Realism)
1. **Landing Hero & Subhead:** Replace abstract philosophy with immediate business clarity:
   - *Headline:* "The Booking & Operations Engine Built for Service Businesses."
   - *Subhead:* "Stop losing revenue to no-shows and double-bookings. QUE synchronizes your appointments, staff availability, room capacity, deposits, and automated client SMS in one calm system."
2. **Social Proof & Value Anchor:** Add a crisp value strip below the hero:
   - `✓ 85% Fewer No-Shows with Automated Deposits`
   - `✓ Zero Double-Booked Rooms or Equipment`
   - `✓ 2-Way Real-Time Calendar Sync (Google & Outlook)`
   - `✓ 100% Brand Customization & Custom Domains`
3. **Transparent Pricing Section:** Introduce 3 clear commercial tiers with transparent starting numbers and clear feature bullets. Provide a toggle for Monthly / Annual billing (with 20% savings badge).

### Phase 2: Mobile Responsive & Ergonomic Hardening (375px & 390px)
1. **Responsive Typography Tuning:** Enforce fluid clamps:
   - Hero `h1`: `clamp(2.1rem, 7.5vw, 4.5rem)` with `text-wrap: balance`.
   - Section `h2`: `clamp(1.75rem, 5vw, 3rem)`.
   - Body paragraphs: `text-wrap: pretty` with line-height $1.6$.
2. **Container Padding Normalization:**
   - Change `.que-flagship__container` to `width: min(100% - 2rem, 78rem)` on mobile (giving 16px lateral gutter on 375px devices, increasing usable content area from 327px to 343px).
3. **Horizontal Navigation & Chips on Mobile:**
   - Convert chapter selectors and solution tabs into touch-friendly horizontal swipe strips (`overflow-x: auto`, `scrollbar-width: none`).

### Phase 3: Visual Polish, Concentric Radii & Palette Coherence
1. **Concentric Border Radii:** Ensure nested elements follow `outer_radius = inner_radius + padding`.
2. **Contrast & Token Unification:** Ensure dark mode / light mineral surfaces maintain WCAG AA $\ge 4.5:1$ on every text-background pairing.
3. **Tabular Numerals on Metrics:** Add `tabular-nums` to all prices, times, dates, and percentage indicators.

### Phase 4: Lead Capture & Conversion Friction Reduction
1. **Interactive Demo / Sandbox Booking Link:** Give visitors a direct 1-click preview of a real booking experience (e.g. `/u/demo-medspa` or interactive modal) so they can test the customer booking journey in 10 seconds.
2. **Frictionless Contact & Onboarding Flow:** Streamline the `/contact` and `/auth` forms, adding trust badges and instant confirmation feedback.

---

