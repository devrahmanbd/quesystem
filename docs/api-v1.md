# QUE Public API v1 — RETIRED

> **Status: retired.** API v1 is not a live product. Correction (2026-12-16): **10 stub routes exist** under `src/routes/api/v1/` (availability, bookings, customers, event-types, me, schedules, webhooks, …) and every handler returns `retiredDeveloperPlatformResponse()` — HTTP 410, code `DEVELOPER_PLATFORM_RETIRED`, `x-que-capability-state: retired` (`src/lib/developer-platform-retirement.ts`). Do not build against v1; do not issue or use `que_live_` / `que_test_` keys against `/api/v1`.

The full v1 reference that previously filled this file is retained in this file's git history. It described scoped API keys (`bookings:read`, `bookings:write`, …), tenant isolation per key, and endpoints for availability, bookings, customers, event types, schedules, and webhooks — none of which is served.

A future public API needs a new versioned contract and scoped-key design, decided as a product decision (see [PRODUCT-PHASES.md](../PRODUCT-PHASES.md) — API work is Expansion, not Core). The MCP server implementation in `apps/mcp-server` (with `packages/que-sdk`) exists in-repo, unverified and unhosted; whether it becomes a supported surface is an open owner decision; see [docs/mcp.md](mcp.md).
