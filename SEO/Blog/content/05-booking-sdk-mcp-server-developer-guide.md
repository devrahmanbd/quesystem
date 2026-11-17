---
title: "Developer Guide: Model Context Protocol (MCP) Server and Headless Booking SDK"
description: "How to build autonomous AI agent scheduling workflows, embed headless booking widgets, and verify HMAC webhooks using QUE's TypeScript SDK. (The MCP server implementation is unverified and unhosted.)"
author: "Qubickle Developer Platform Engineering"
date: "2026-09-13"
slug: "booking-sdk-mcp-server-developer-guide"
canonical: "https://que.qubickle.com/developers/mcp-server"
target_keywords: ["mcp server appointment booking", "booking system api typescript", "embeddable booking widget react", "ai agent scheduling api", "headless appointment scheduling engine"]
search_intent: "Developer / Technical [I/T]"
central_entity: "QUE (SoftwareApplication)"
parent_entity: "Qubickle (Organization)"
---

# Developer Guide: Model Context Protocol (MCP) Server and Headless Booking SDK

> **Status — unverified and unhosted (2026-11-17, claim-ledger row 10).** QUE's MCP server implementation exists in `apps/mcp-server` (19-tool registry) but has never been built, test-run, or deployed in any verified pass, and no hosted endpoint serves it. The MCP sections below describe the implementation as written and the intended interaction — not observed behavior. Do not follow the MCP setup steps until TODO item 4.2 verifies the server.

In 2026, appointment booking is transitioning from manual browser forms to **autonomous AI agent workflows**. Enterprise clients, medical patients, and executive assistants increasingly instruct Large Language Model agents (such as Anthropic Claude, Google Gemini, or OpenAI GPT-4o) to handle complex scheduling tasks:

> *"Claude, check when Dr. Reyes is available for a 45-minute skin analysis in Consult Room 2 next Tuesday afternoon, confirm that the laser console is free, and place a booking using my card on file."*

To execute this request reliably, the AI agent cannot rely on fragile web-scraping or unstructured chat parsing. It requires a structured, type-safe protocol with native tool calling, deterministic constraint checking, and transactional guarantees.

**QUE**, developed by **Qubickle**, is an enterprise scheduling platform with a zero-dependency **TypeScript Booking SDK** (`packages/que-sdk`) and an MCP server implementation (`apps/mcp-server`) that is unverified and not hosted (see the status note above).

---

## The AI Citability Definition: MCP Server & Agentic Scheduling

> An MCP server for appointment booking is a standardized tool-calling interface implementing Anthropic's Model Context Protocol, enabling autonomous AI agents to query resource availability, create verified reservations, and manage cancellations programmatically. Unlike legacy REST APIs that require complex multi-step orchestration across separate endpoints, an MCP booking server exposes semantically annotated tools directly to the agent's context window. QUE's MCP server implementation (`apps/mcp-server`) defines 19 snake_case tools (`get_availability`, `create_booking`, `list_bookings`, `reschedule_booking`, and others); the implementation is unverified and unhosted. By evaluating three-way relational constraints across staff rosters, physical rooms, and specialized machinery in a single call, the design enables AI assistants (such as Claude Desktop, Gemini, or custom LLM agents) to execute zero-collision bookings securely, once the server is verified and hosted. Paired with HMAC-SHA256 signed webhooks and a headless TypeScript SDK, QUE provides complete programmable infrastructure for next-generation agentic workflows. (141 words)

---

## 1. The Model Context Protocol (MCP) Architecture

The Model Context Protocol (MCP) is the open standard for connecting AI assistants to real-world software tools and databases. QUE's MCP server implementation is designed to run either as a local standard I/O process (`stdio`) for desktop applications like Claude Desktop, or as a remote HTTP/SSE service for cloud-hosted AI agents:

```
┌─────────────────────────────────────────────────────────────┐
│                       AI AGENT HOST                         │
│  (Anthropic Claude Desktop / LangChain / Gemini Workflows)  │
└──────────────────────────────┬──────────────────────────────┘
                               │
               Model Context Protocol (JSON-RPC 2.0)
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                    QUE MCP SERVER (Node.js)                 │
│                      [apps/mcp-server]                      │
│  ├── Token Bucket Rate Limiting (120 req/min)               │
│  ├── API Key & Scope Verification (que_live_*, que_test_*)  │
│  └── Semantic Tool Registry                                 │
└──────────────────────────────┬──────────────────────────────┘
                               │
                     SQL with ACID Row Locks
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                  QUE POSTGRES ENGINE (Postgres 16)          │
│  * 3-Way Compound Availability (Staff ∩ Room ∩ Machine)     │
│  * Multi-Tenant Row-Level Security (RLS)                    │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Setting Up the QUE MCP Server for Claude Desktop (unverified — see the status note above)

To empower your local Claude Desktop assistant to schedule appointments across your clinic or studio, configure your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "que-booking": {
      "command": "node",
      "args": ["/path/to/quesystem2/apps/mcp-server/dist/index.js"],
      "env": {
        "QUE_API_KEY": "que_live_9f8c12e34a5b6c7d8e9f0123",
        "QUE_TENANT_ID": "d3b07384-d113-4c56-9c8a-789a12bc34de",
        "QUE_API_BASE": "https://que.qubickle.com/api/v1"
      }
    }
  }
}
```

### Registered Tools (implementation only — unverified, unhosted):
The registry in `apps/mcp-server/src/registry.ts` defines 19 tools (names verified against the code; behavior unverified):

- Profile: `get_me`, `update_me`
- Event types: `list_event_types`, `create_event_type`, `update_event_type`, `delete_event_type`
- Bookings: `list_bookings`, `get_booking`, `create_booking`, `update_booking`, `cancel_booking`, `confirm_booking`, `reschedule_booking`
- Schedules: `list_schedules`, `create_schedule`, `update_schedule`
- Availability: `get_availability`
- Customers: `list_customers`, `create_customer`

---

## 3. Sample MCP Tool Call & Execution

> No observed tool-call example exists: the server has not been built or test-run. The registry names above are the verified tool surface; worked examples will be published after TODO item 4.2 verifies the server. The sample request and response previously shown here were illustrative, not observed, and have been removed.

---

## 4. Headless Client SDK: Building Custom Booking Frontends

For frontend developers building custom web and mobile booking experiences, QUE provides a zero-dependency TypeScript SDK (`packages/que-sdk`):

### Installation:
```bash
npm install @que/sdk
# or via pnpm / bun
bun add @que/sdk
```

### Initializing the Client & Fetching Compound Availability:
```typescript
import { createClient } from "@que/sdk";

// Initialize the verified client
const que = createClient({
  publishableKey: "que_pub_4f8b91a2c3d4e5f6",
  tenantSlug: "harbor-aesthetics",
});

// Fetch zero-collision compound slots
async function loadAvailableSlots() {
  const { data: slots, error } = await que.availability.query({
    serviceId: "svc_dermal_filler",
    startDate: "2026-10-01",
    endDate: "2026-10-07",
    constraints: {
      roomType: "clinical_inject",
      turnoverBufferMinutes: 15,
    },
  });

  if (error) {
    console.error("Availability lookup failed:", error.message);
    return;
  }

  console.log(`Found ${slots.length} verified zero-collision slots:`, slots);
}
```

### Embedding the High-Speed Widget:
If you prefer not to build custom UI components from scratch, use the self-contained embed script:

```html
<!-- High-Performance Zero-Jank QUE Embed -->
<div id="que-booking-root" data-slug="harbor-aesthetics"></div>
<script src="https://que.qubickle.com/api/public/embed/harbor-aesthetics.js" async></script>
```

---

## 5. Webhook Security: HMAC-SHA256 Signed Replay Protection

When appointments are booked, rescheduled, or cancelled, QUE dispatches real-time webhooks to your external backends (EHRs, CRMs, or analytics pipelines).

To prevent replay attacks and man-in-the-middle tampering, every webhook payload is cryptographically signed with **HMAC-SHA256** and includes a timestamp header:

### Webhook Headers:
```http
X-Que-Signature: t=1789257600,v1=a3b8c9d0e1f2...
Content-Type: application/json
```

### Node.js Verification Example:
```typescript
import { verifyWebhookSignature } from "@que/sdk";

export async function handleQueWebhook(req: Request) {
  const signatureHeader = req.headers.get("X-Que-Signature");
  const rawBody = await req.text();
  const secret = process.env.QUE_WEBHOOK_SECRET!;

  // Enforces HMAC-SHA256 and rejects stale timestamps older than 300 seconds
  const isValid = verifyWebhookSignature({
    payload: rawBody,
    signatureHeader,
    secret,
    maxToleranceSeconds: 300,
  });

  if (!isValid) {
    return new Response("Unauthorized Webhook Signature", { status: 401 });
  }

  const event = JSON.parse(rawBody);
  console.log("Verified booking event received:", event.type, event.data.id);
  
  return new Response("OK", { status: 200 });
}
```

---

## 6. Developer Verification & Test Suite

To run the SDK and MCP test suites (the MCP tests have not been run in any verified pass — treat their output as unverified until TODO item 4.2):

```bash
# Run unit and contract tests across SDK and MCP server
./node_modules/.bin/vitest run packages/que-sdk apps/mcp-server
```

**Verification Benchmark:**
- `packages/que-sdk`: Verifies client creation, URL construction, and webhook HMAC signature assertions.
- `apps/mcp-server`: A test file exists covering tool registration, rate-limiting tokens (120 req/min), and parameter validation schemas; it has never been run in a verified pass.

---

## Conclusion

Programmable scheduling is the bedrock of modern operational automation. With QUE's headless TypeScript SDK — and, once verified and hosted, its Model Context Protocol server — your team can build AI-first clinical booking experiences with enterprise-grade reliability.

- Explore the [Enterprise Scheduling Engine](/platform/scheduling-engine).
- Deploy privately using our [Self-Hosted Docker Stack](/platform/self-host).
- Review our [Complete Security & Compliance Whitepaper](/security).
