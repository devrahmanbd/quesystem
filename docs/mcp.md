# QUE MCP Server

> **Status — unverified and unhosted (2026-11-17, claim-ledger row 10).** An MCP server implementation exists in `apps/mcp-server` (19-tool registry, stdio + Streamable HTTP transports). It has never been built, test-run, or deployed in any verified pass, and no hosted endpoint serves it. This document describes the implementation as written, not a shipped service. Do not follow the setup steps below until TODO item 4.2 verifies the server (build, tests, handler review, deployment). Public copy must not claim a native or hosted MCP server until the ledger graduates this row.

AI agent integration via the [Model Context Protocol (MCP)](https://modelcontextprotocol.io). This document describes connecting Claude, Cursor, VS Code, or any MCP-compatible client to QUE for booking management, event type operations, availability queries, and customer management.

---

## Overview

The QUE MCP server implementation is designed to expose the full QUE API v1 surface as MCP tools. It supports two transport modes:

| Mode | Use Case | Auth |
|------|----------|------|
| **stdio** | Local self-hosted (Claude Desktop, Cursor, VS Code) | `QUE_API_KEY` env var |
| **Streamable HTTP** | Planned hosted deployment (no live endpoint) | Bearer token in Authorization header |

Both modes share the same tool registry, scope enforcement, and rate limiting inherited from your API key's tier.

---

## Quick Start (unverified — see the status note above)

### 1. Generate an API Key

Go to **Settings → Developers** in your QUE dashboard and create a key with the scopes you need:

- `bookings:read` / `bookings:write`
- `customers:read` / `customers:write`
- `event_types:read` / `event_types:write`
- `schedules:read` / `schedules:write`
- `availability:read`
- `webhooks:manage`

### 2. Build the MCP Server

```bash
cd apps/mcp-server
pnpm install
pnpm build
```

### 3. Configure Your Client

Choose your transport below.

---

## Stdio Transport (Local / Self-Hosted)

Best for Claude Desktop, Cursor, and VS Code running on your machine.

### Claude Desktop

Add to `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%/Claude/claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "que": {
      "command": "node",
      "args": [
        "/path/to/quesystem2/apps/mcp-server/dist/index.js",
        "--mode", "stdio",
        "--api-url", "https://que.qubickle.com"
      ],
      "env": {
        "QUE_API_KEY": "que_live_YOUR_KEY_HERE"
      }
    }
  }
}
```

### Cursor

Add to `.cursor/mcp.json` in your project root:

```json
{
  "mcpServers": {
    "que": {
      "command": "node",
      "args": [
        "${workspaceFolder}/apps/mcp-server/dist/index.js",
        "--mode", "stdio",
        "--api-url", "https://que.qubickle.com"
      ],
      "env": {
        "QUE_API_KEY": "que_live_YOUR_KEY_HERE"
      }
    }
  }
}
```

### VS Code

Add to `.vscode/mcp.json` in your workspace:

```json
{
  "version": "1.0.0",
  "servers": {
    "que": {
      "type": "stdio",
      "command": "node",
      "args": [
        "${workspaceFolder}/apps/mcp-server/dist/index.js",
        "--mode", "stdio",
        "--api-url", "https://que.qubickle.com"
      ],
      "env": {
        "QUE_API_KEY": "que_live_YOUR_KEY_HERE"
      }
    }
  }
}
```

---

## Streamable HTTP Transport (planned hosted deployment — no live endpoint)

For a future remote deployment (no live endpoint serves QUE MCP traffic today).

### Start the Server

```bash
node apps/mcp-server/dist/index.js \
  --mode http \
  --port 4322 \
  --api-url "https://que.qubickle.com" \
  --api-key "que_live_YOUR_KEY_HERE"
```

### Claude Desktop (Remote)

```json
{
  "mcpServers": {
    "que": {
      "url": "https://mcp.que.qubickle.com/mcp",
      "headers": {
        "Authorization": "Bearer que_live_YOUR_KEY_HERE"
      }
    }
  }
}
```

### Programmatic Usage

```bash
curl -X POST https://mcp.que.qubickle.com/mcp \
  -H "Authorization: Bearer que_live_YOUR_KEY_HERE" \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "initialize",
    "params": { "protocolVersion": "2025-03-26" }
  }'
```

---

## Available Tools

### Profile

| Tool | Description | Scopes |
|------|-------------|--------|
| `get_me` | Get authenticated user profile and company context | any |
| `update_me` | Update profile (name, timezone, locale) | any |

### Event Types

| Tool | Description | Scopes |
|------|-------------|--------|
| `list_event_types` | List all event types with filters | `event_types:read` |
| `create_event_type` | Create a new event type | `event_types:write` |
| `update_event_type` | Update an event type | `event_types:write` |
| `delete_event_type` | Deactivate an event type | `event_types:write` |

### Bookings

| Tool | Description | Scopes |
|------|-------------|--------|
| `list_bookings` | List bookings with status/date/pagination filters | `bookings:read` |
| `get_booking` | Get a single booking by ID | `bookings:read` |
| `create_booking` | Create a new booking | `bookings:write` |
| `update_booking` | Update booking status or details | `bookings:write` |
| `cancel_booking` | Cancel a booking | `bookings:write` |
| `confirm_booking` | Confirm a pending booking | `bookings:write` |
| `reschedule_booking` | Reschedule to a new time | `bookings:write` |

### Schedules

| Tool | Description | Scopes |
|------|-------------|--------|
| `list_schedules` | List all schedules | `schedules:read` |
| `create_schedule` | Create a new schedule with working hours | `schedules:write` |
| `update_schedule` | Update a schedule | `schedules:write` |

### Availability

| Tool | Description | Scopes |
|------|-------------|--------|
| `get_availability` | Get available time slots for a date | `availability:read` |

### Customers

| Tool | Description | Scopes |
|------|-------------|--------|
| `list_customers` | List customers with search | `customers:read` |
| `create_customer` | Create a new customer | `customers:write` |

---

## Tool Call Example

### Request

```json
{
  "jsonrpc": "2.0",
  "id": 42,
  "method": "tools/call",
  "params": {
    "name": "list_bookings",
    "arguments": {
      "status": "confirmed",
      "from": "2026-08-18T00:00:00Z",
      "limit": 10
    }
  }
}
```

### Response

```json
{
  "jsonrpc": "2.0",
  "id": 42,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{ \"data\": [...], \"meta\": { \"total\": 15, \"page\": 1 } }"
      }
    ],
    "rateLimit": {
      "limit": 60,
      "remaining": 59,
      "resetAt": 1787076000000
    }
  }
}
```

---

## Security

### Scope Enforcement

Each tool checks that your API key holds the required scopes. A read-only key attempting a write operation receives a `-32603` (scope denied) error:

```json
{
  "jsonrpc": "2.0",
  "id": 42,
  "error": {
    "code": -32603,
    "message": "Scope denied: key lacks bookings:write (has: bookings:read)",
    "data": { "tool": "create_booking", "required": ["bookings:write"], "held": ["bookings:read"] }
  }
}
```

### Rate Limiting

Each tool has a per-key, per-minute rate limit based on its tier:

| Tier | Limit/minute | Tools |
|------|-------------|-------|
| `burst` | 120 | get_me, list_* |
| `standard` | 60 | update_me |
| `heavy` | 20 | create_*, update_* (write tools), cancel_*, confirm_*, reschedule_* |

### Audit Logging

Every tool invocation is logged to the security events table with:
- Tool name
- Company (tenant)
- Masked API key
- Timestamp
- Result status

### Tenant Isolation

The MCP server is bound to a single API key → company. Cross-tenant access is impossible by design — the key can only access its own company's data.

---

## Protocol Details

The QUE MCP server implements the MCP 2025-03-26 specification:

1. **initialize** — Client sends protocol version, server responds with capabilities
2. **initialized** — Client acknowledges (notification, no response)
3. **tools/list** — Client requests available tools
4. **tools/call** — Client invokes a tool with arguments

Transport formats:
- **stdio**: Newline-delimited JSON (NDJSON) on stdin/stdout
- **HTTP**: POST to `/mcp` with JSON-RPC body, JSON response

---

## Troubleshooting

### "Invalid API key"

Ensure the key starts with `que_live_` or `que_test_` and is at least 40 characters.

### "Scope denied"

Your key doesn't have the required scope. Create a new key with the appropriate scopes.

### "Rate limited"

Wait for the `retryAfter` seconds shown in the error, then retry.

### Stdio server exits immediately

Ensure `QUE_API_KEY` is set as an environment variable or passed via `--api-key`.

---

## Architecture

```
┌─────────────┐     ┌──────────────┐     ┌────────────┐     ┌──────────┐
│  AI Client   │────▶│  MCP Server   │────▶│  API v1     │────▶│  QUE     │
│  (Claude,    │     │  (stdio/HTTP) │     │  /api/v1    │     │  Backend │
│   Cursor)    │     │              │     │            │     │          │
└─────────────┘     └──────────────┘     └────────────┘     └──────────┘
```

The MCP server is a thin, stateless proxy over API v1. It adds:
- JSON-RPC 2.0 framing
- Tool discovery (tools/list)
- Per-tool rate limiting (in-memory sliding window)
- Scope validation (defense in depth)
- Audit logging (every invocation)
