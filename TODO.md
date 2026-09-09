# QUE — System Reconciliation & Remediation Program (REPORT.md Implementation)

**Document Status:** Rebuilt 2026-09-10. This file replaces the archived 200-step Expanded MVP program, now permanently archived at [`TODO-EXPANDED-MVP.md`](./TODO-EXPANDED-MVP.md).  
**Owner:** QUE Product, Engineering, Security & Systems Architecture  
**Repository:** `devrahmanbd/quesystem2`  
**Source Audit:** [`REPORT.md`](./REPORT.md) (Markdown Plans vs. Code Reality Audit)  
**Historical Archives:**
- [`TODO-EXPANDED-MVP.md`](./TODO-EXPANDED-MVP.md) — 200 delivered steps (Phases A–L) of the WordPress-class content platform & Elementor-class page builder.
- [`TODO-PHASES-1-12.md`](./TODO-PHASES-1-12.md) — Archived legacy 12-phase booking core program.

---

## Program Thesis & Non-Negotiable Standards

Every gap identified in [`REPORT.md`](./REPORT.md) must be systematically resolved with truthful, testable, and deployment-verified implementations.

> **Execution Invariant (from AGENTS.md):** No checkbox means "done" because a file, registry, route, or mock exists. A deliverable is complete only when it is wired to a canonical route or service, backed by tests that prove failure modes are handled, observed at required viewports, and supported by a rollback path.

---

## Phase 1 — Test Harness Hardening & Offline Suite Resilience

- [ ] **1.1.** Fix [`tests/unit/domain-isolation-server.test.ts`](file:///Users/rahman/Documents/quesystem2/tests/unit/domain-isolation-server.test.ts) to check if a live database connection is reachable or mock the Supabase client when run offline, preventing the 5,000ms timeout.
- [ ] **1.2.** Verify that the complete unit test suite (`./node_modules/.bin/vitest run tests/unit`) runs with **181/181 passing test files** and **zero failures** in offline/sandboxed environments.

---

## Phase 2 — TanStack Router Route-Tree Cleanup

- [ ] **2.1.** Rename [`src/routes/_authenticated/dashboard.analytics-page.tsx`](file:///Users/rahman/Documents/quesystem2/src/routes/_authenticated/dashboard.analytics-page.tsx) to `src/routes/_authenticated/-dashboard.analytics-page.tsx` so TanStack Router ignores it as a non-route helper module.
- [ ] **2.2.** Rename [`src/routes/_authenticated/dashboard.calendar-integrations.tsx`](file:///Users/rahman/Documents/quesystem2/src/routes/_authenticated/dashboard.calendar-integrations.tsx) to `src/routes/_authenticated/-dashboard.calendar-integrations.tsx` to eliminate the missing-route warning.
- [ ] **2.3.** Review dynamic feed and metadata routes ([`tenant-rss.$slug[.]xml.ts`](file:///Users/rahman/Documents/quesystem2/src/routes/api/public/tenant-rss.$slug[.]xml.ts), [`tenant-robots.$slug[.]txt.ts`](file:///Users/rahman/Documents/quesystem2/src/routes/api/public/tenant-robots.$slug[.]txt.ts), [`og.$slug[.]svg.ts`](file:///Users/rahman/Documents/quesystem2/src/routes/api/public/og.$slug[.]svg.ts), [`tenant-sitemap.$slug[.]xml.ts`](file:///Users/rahman/Documents/quesystem2/src/routes/api/public/tenant-sitemap.$slug[.]xml.ts)) to address invalid identifier parameter warnings during route tree generation.
- [ ] **2.4.** Verify `./node_modules/.bin/vite build` executes cleanly with zero route-scanner warnings.

---

## Phase 3 — Documentation Reconciliation & Phantom Link Remediation

- [ ] **3.1.** Reconcile [`ROADMAP.md`](file:///Users/rahman/Documents/quesystem2/ROADMAP.md) file references: replace all references to `src/lib/permissions.ts` with [`src/lib/capability-registry.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/capability-registry.ts) and [`src/lib/route-permissions.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/route-permissions.ts).
- [ ] **3.2.** Reconcile [`ROADMAP.md`](file:///Users/rahman/Documents/quesystem2/ROADMAP.md) and [`BUGS.md`](file:///Users/rahman/Documents/quesystem2/BUGS.md) availability references: replace `src/lib/availability.functions.ts` with [`src/lib/booking.functions.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/booking.functions.ts) (which houses `getAvailableSlots` and `createPublicBooking`).
- [ ] **3.3.** Remove phantom file links (`PLAN.md` and `TODO-HARDENING.md`) from all active markdown headers and documentation tables.
- [ ] **3.4.** Update [`SYSTEM.md`](file:///Users/rahman/Documents/quesystem2/SYSTEM.md) to accurately link `checkAuthRateLimit` in [`src/lib/auth-protection.functions.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/auth-protection.functions.ts) and `requireSupabaseAuth` in [`src/integrations/supabase/auth-middleware.ts`](file:///Users/rahman/Documents/quesystem2/src/integrations/supabase/auth-middleware.ts).

---

## Phase 4 — Disaster Recovery Workload Tier Standardization

- [ ] **4.1.** Reconcile the discrepancy between documentation (`tier_0` to `tier_3`) and source code ([`src/lib/disaster-recovery.server.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/disaster-recovery.server.ts)).
- [ ] **4.2.** Standardize on the canonical tier model:
  - If maintaining 4 tiers: introduce `tier_0` (critical data plane, 900s RPO / 3600s RTO) in `WORKLOAD_TIERS` and adjust `tier_1` to core config (3600s RPO / 14400s RTO).
  - If maintaining 3 tiers: update [`SYSTEM.md`](file:///Users/rahman/Documents/quesystem2/SYSTEM.md), [`AGENTS.md`](file:///Users/rahman/Documents/quesystem2/AGENTS.md), and [`ROADMAP.md`](file:///Users/rahman/Documents/quesystem2/ROADMAP.md) to reflect the active 3-tier definition.
- [ ] **4.3.** Run DR contracts suite ([`tests/unit/disaster-recovery.test.ts`](file:///Users/rahman/Documents/quesystem2/tests/unit/disaster-recovery.test.ts)) and ensure full compliance.

---

## Phase 5 — Developer Platform, Public API v1 & MCP Integration Alignment

- [ ] **5.1.** Architectural Decision: Align the Developer Platform ([`src/routes/api/v1/`](file:///Users/rahman/Documents/quesystem2/src/routes/api/v1)) with the MCP Server ([`apps/mcp-server/`](file:///Users/rahman/Documents/quesystem2/apps/mcp-server)) and Client SDK ([`src/sdk/`](file:///Users/rahman/Documents/quesystem2/src/sdk)).
  - **Path A (Restore API v1 with Key Authority):** Un-retire `/api/v1/me`, `/api/v1/availability`, and `/api/v1/bookings` by connecting them to `governed-developer-keys` authentication and tenant-scoped RPCs so MCP tools function.
  - **Path B (Gating & Formal Sunsetting):** Update [`ROADMAP.md`](file:///Users/rahman/Documents/quesystem2/ROADMAP.md) §8.1 and [`SYSTEM.md`](file:///Users/rahman/Documents/quesystem2/SYSTEM.md) to state explicitly that Developer API v1, MCP tools, and customer outbound webhooks are currently gated under Phase 8 retirement.
- [ ] **5.2.** If Path A is selected: wire `/api/v1/me` and `/api/v1/availability` to valid tenant token resolvers, add rate limits, and test MCP tools end-to-end.
- [ ] **5.3.** If Path B is selected: document the Phase 8 retirement in `apps/mcp-server/README.md` and remove claims of "19 active MCP tools" from `ROADMAP.md` §8.1.
- [ ] **5.4.** Clarify the status of outbound customer webhooks ([`src/lib/customer-webhooks.server.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/customer-webhooks.server.ts)) in `ROADMAP.md` Track G3 and `SYSTEM.md`.

---

## Phase 6 — AI Agent Tracks & Roadmap Forward-Compatibility Precision

- [ ] **6.1.** In [`ROADMAP.md`](file:///Users/rahman/Documents/quesystem2/ROADMAP.md) §8.1 and §8.2, clearly demarcate the AI Action Agent, Customer Support Agent, and AI Website Builder tracks as **Target Architectural Horizons (Phases 33–35)** with pending schema migrations (`agent_action_logs`, `conversation_sessions`, `company_knowledge_base`).
- [ ] **6.2.** Document that [`src/lib/noshow-risk.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/noshow-risk.ts) is the active operational risk foundation ready for integration.
- [ ] **6.3.** Verify that QBX voice telephony is accurately labeled as an interface seat in [`src/lib/telephony-provider.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/telephony-provider.ts), with autonomous calling deferred.

---

## Phase 7 — Verification, Build Certification & Handoff

- [ ] **7.1.** Run unit test suite: `./node_modules/.bin/vitest run tests/unit` (assert 100% green across all test files).
- [ ] **7.2.** Run release contracts: `pnpm run test:release:contracts`.
- [ ] **7.3.** Run production build: `./node_modules/.bin/vite build` (verify zero errors and zero warnings).
- [ ] **7.4.** Update [`BUGS.md`](file:///Users/rahman/Documents/quesystem2/BUGS.md) and [`ROADMAP.md`](file:///Users/rahman/Documents/quesystem2/ROADMAP.md) delivery ledgers.
- [ ] **7.5.** Push clean commit to GitHub `main` and report completion.
