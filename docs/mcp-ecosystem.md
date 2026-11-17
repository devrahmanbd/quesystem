# QUE MCP Ecosystem

**Version:** 1.0.0 | **Last updated:** August 2026 | **Maintained by:** QUE Platform Team

> **Status — unverified and unhosted (2026-11-17, claim-ledger row 10).** An MCP server implementation exists in `apps/mcp-server` (19-tool registry, stdio + Streamable HTTP transports). It has never been built, test-run, or deployed in any verified pass, and no hosted endpoint serves it. This document describes the implementation as written, not a shipped service. Do not follow the setup steps below until TODO item 4.2 verifies the server (build, tests, handler review, deployment). Public copy must not claim a native or hosted MCP server until the ledger graduates this row.

The QUE MCP Ecosystem is designed to extend the booking platform into AI agent workflows. It describes connecting Claude, Cursor, VS Code, or any MCP-compatible client to QUE for booking management, event type operations, availability queries, customer management, and integration automation.

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    QUE Platform                          │
│                                                          │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌─────────┐ │
│  │ API v1   │  │ Webhooks │  │ Embed    │  │ Domains │ │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬────┘ │
│       │              │              │              │      │
│  ┌────┴──────────────┴──────────────┴──────────────┴────┐ │
│  │              MCP Tool Registry (19 tools)             │ │
│  └────────────────────────┬─────────────────────────────┘ │
│                           │                                 │
│  ┌────────────────────────┴─────────────────────────────┐ │
│  │           MCP Server (stdio + HTTP)                   │ │
│  └────────────────────────┬─────────────────────────────┘ │
│                           │                                 │
└───────────────────────────┼───────────────────────────────┘
                            │
              ┌─────────────┼─────────────┐
              │                           │
     ┌────────┴────────┐        ┌─────────┴────────┐
     │  Claude Desktop │        │  Cursor / VS Code │
     │  (stdio)        │        │  (stdio)          │
     └─────────────────┘        └───────────────────┘
              │
     ┌────────┴────────┐
     │  Hosted HTTP    │
     │  (mcp.que.*)    │
     └─────────────────┘
```

---

## Supported Transports

| Transport | Use Case | Auth |
|-----------|----------|------|
| **stdio** | Local self-hosted (Claude Desktop, Cursor, VS Code) | `QUE_API_KEY` env var |
| **Streamable HTTP** | Planned hosted deployment (no live endpoint) | Bearer token in Authorization header |

Both modes share the same tool registry, scope enforcement, and rate limiting inherited from your API key's tier.

---

## Available Tools (19)

### Booking Management (5 tools)

| Tool | Description | Required Scope |
|------|-------------|----------------|
| `que.bookings.list` | List bookings with filtering and pagination | `bookings:read` |
| `que.bookings.get` | Get a single booking by ID | `bookings:read` |
| `que.bookings.create` | Create a new booking | `bookings:write` |
| `que.bookings.update` | Update booking details (time, status) | `bookings:write` |
| `que.bookings.cancel` | Cancel a booking | `bookings:write` |

### Event Types (4 tools)

| Tool | Description | Required Scope |
|------|-------------|----------------|
| `que.event_types.list` | List event types | `event_types:read` |
| `que.event_types.get` | Get event type details | `event_types:read` |
| `que.event_types.create` | Create a new event type | `event_types:write` |
| `que.event_types.update` | Update event type settings | `event_types:write` |

### Availability (3 tools)

| Tool | Description | Required Scope |
|------|-------------|----------------|
| `que.availability.check` | Check available time slots | `availability:read` |
| `que.availability.slots` | Get available slots for a date range | `availability:read` |
| `que.availability.busy_times` | Get busy/unavailable times | `availability:read` |

### Customers (3 tools)

| Tool | Description | Required Scope |
|------|-------------|----------------|
| `que.customers.list` | List customers with search | `customers:read` |
| `que.customers.get` | Get customer profile | `customers:read` |
| `que.customers.create` | Create a customer record | `customers:write` |

### Schedules (2 tools)

| Tool | Description | Required Scope |
|------|-------------|----------------|
| `que.schedules.list` | List working schedules | `schedules:read` |
| `que.schedules.update` | Update schedule settings | `schedules:write` |

### Integrations (2 tools)

| Tool | Description | Required Scope |
|------|-------------|----------------|
| `que.integrations.list` | List connected integrations | `integrations:read` |
| `que.integrations.connect` | Connect a new integration | `integrations:write` |

---

## Quick Start (unverified — see the status note above)

### 1. Generate an API Key

Go to **Settings → Developers** in your QUE dashboard and create a key with the scopes you need.

### 2. Build the MCP Server

```bash
cd apps/mcp-server
pnpm install
pnpm build
```

### 3. Configure Your Client

**Claude Desktop** — Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "que": {
      "command": "node",
      "args": [
        "/path/to/quesystem2-full/apps/mcp-server/dist/index.js",
        "--mode", "stdio",
        "--api-key", "que_live_xxxxx"
      ]
    }
  }
}
```

**Cursor / VS Code** — Add to `.cursor/mcp.json` or VS Code settings:

```json
{
  "mcpServers": {
    "que": {
      "command": "node",
      "args": [
        "/path/to/quesystem2-full/apps/mcp-server/dist/index.js",
        "--mode", "stdio",
        "--api-key", "que_live_xxxxx"
      ]
    }
  }
}
```

**Planned hosted HTTP** — For future shared/team deployments (no live endpoint):

```bash
node dist/index.js --mode http --port 4322 --api-key que_live_xxxxx
```

Then configure your client to connect to `http://localhost:4322/mcp`.

---

## Rate Limiting

MCP tool calls are subject to the same rate limits as API v1:

| Tier | Requests/min | Requests/day |
|------|-------------|--------------|
| ANONYMOUS | 10 | 1,000 |
| AUTHENTICATED | 60 | 10,000 |
| API (free) | 100 | 10,000 |
| API (paid) | 500 | 100,000 |

Rate limit headers are returned on every response:

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 87
X-RateLimit-Reset: 1724025600
```

---

## Error Handling

MCP tools return structured errors:

```json
{
  "isError": true,
  "content": [
    {
      "type": "text",
      "text": "Error: Booking not found (404)"
    }
  ]
}
```

Common error codes:

| Code | Meaning |
|------|---------|
| 400 | Invalid input parameters |
| 401 | Invalid or missing API key |
| 403 | Insufficient scope for this operation |
| 404 | Resource not found |
| 409 | Conflict (duplicate booking, etc.) |
| 429 | Rate limit exceeded |

---

## Security

The MCP server enforces:

- **Scope validation** — Every tool call checks the API key's scopes
- **Rate limiting** — Per-key, per-minute, and per-day limits
- **Input validation** — All parameters validated against Zod schemas
- **Tenant isolation** — Data access bound to the key's tenant
- **Audit logging** — All tool calls logged to `security_events` with chain hash

---

## Support

For MCP integration issues, tool requests, or transport questions, contact the QUE Platform Team at partners@qubickle.com.
