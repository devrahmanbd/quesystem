# QUE Public API v1 — RETIRED

> **Status: retired.** API v1 is not a live product. The auth layer returns HTTP 410 (`src/lib/api-v1-auth.server.ts`) and no `src/routes/api/v1/` routes exist. Do not follow the reference below; do not issue or use `que_live_` / `que_test_` keys against `/api/v1`.

The full v1 reference that previously filled this file is retained in this file's git history. It described scoped API keys (`bookings:read`, `bookings:write`, …), tenant isolation per key, and endpoints for availability, bookings, customers, event types, schedules, and webhooks — none of which is served.

A future public API needs a new versioned contract and scoped-key design, decided as a product decision (see [PRODUCT-PHASES.md](../PRODUCT-PHASES.md) — API work is Expansion, not Core). The MCP server implementation in `apps/mcp-server` exists in-repo, unverified and unhosted; see [docs/mcp.md](mcp.md).
