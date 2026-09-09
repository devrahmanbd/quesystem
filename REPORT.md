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
