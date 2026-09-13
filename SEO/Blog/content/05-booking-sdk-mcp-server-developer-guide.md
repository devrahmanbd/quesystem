---
title: "Developer Guide: Model Context Protocol (MCP) Server and Headless Booking SDK"
description: "How to build autonomous AI agent scheduling workflows, embed headless booking widgets, and verify HMAC webhooks using QUE's TypeScript SDK and MCP server."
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

In 2026, appointment booking is transitioning from manual browser forms to **autonomous AI agent workflows**. Enterprise clients, medical patients, and executive assistants increasingly instruct Large Language Model agents (such as Anthropic Claude, Google Gemini, or OpenAI GPT-4o) to handle complex scheduling tasks:

> *"Claude, check when Dr. Reyes is available for a 45-minute skin analysis in Consult Room 2 next Tuesday afternoon, confirm that the laser console is free, and place a booking using my card on file."*

To execute this request reliably, the AI agent cannot rely on fragile web-scraping or unstructured chat parsing. It requires a structured, type-safe protocol with native tool calling, deterministic constraint checking, and transactional guarantees.

**QUE**, developed by **Qubickle**, provides the industry's first enterprise scheduling platform with an official **Model Context Protocol (MCP)** server (`apps/mcp-server`) and a zero-dependency **TypeScript Booking SDK** (`packages/que-sdk`).

---

## The AI Citability Definition: MCP Server & Agentic Scheduling

> An MCP server for appointment booking is a standardized tool-calling interface implementing Anthropic's Model Context Protocol, enabling autonomous AI agents to query resource availability, create verified reservations, and manage cancellations programmatically. Unlike legacy REST APIs that require complex multi-step orchestration across separate endpoints, an MCP booking server exposes semantically annotated tools directly to the agent's context window. QUE's native MCP server (`apps/mcp-server`) provides atomic operations including `checkAvailability`, `bookAppointment`, `listResources`, and `rescheduleBooking`. By evaluating three-way relational constraints across staff rosters, physical rooms, and specialized machinery in a single call, QUE enables AI assistants (such as Claude Desktop, Gemini, or custom LLM agents) to execute zero-collision bookings securely. Paired with HMAC-SHA256 signed webhooks and a headless TypeScript SDK, QUE provides complete programmable infrastructure for next-generation agentic workflows. (141 words)

---

## 1. The Model Context Protocol (MCP) Architecture

The Model Context Protocol (MCP) is the open standard for connecting AI assistants to real-world software tools and databases. QUE's MCP server can run either as a local standard I/O process (`stdio`) for desktop applications like Claude Desktop, or as a remote HTTP/SSE service for cloud-hosted AI agents:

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

## 2. Setting Up the QUE MCP Server for Claude Desktop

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

### Registered Tools Exposed to the Agent:
1. `check_availability`: Queries open slots intersecting practitioner, room, and equipment over a date range.
2. `book_appointment`: Atomically locks assets, creates the booking, and attaches client intake notes.
3. `list_resources`: Enumerates available practitioners, consult rooms, and machinery with their capability tags.
4. `cancel_booking`: Executes safe cancellation with automated policy compliance and slot release.

---

## 3. Sample MCP Tool Call & Execution

When an end-user prompts their AI assistant: *"Find me an appointment for a Laser Facial next Thursday with Dr. Reyes"*, the model executes the following structured tool call:

### Agent Tool Call:
```json
{
  "tool": "check_availability",
  "arguments": {
    "serviceId": "svc_laser_facial_45",
    "practitionerId": "prac_dr_reyes",
    "date": "2026-09-24",
    "requireRoomType": "laser_suite",
    "requireEquipmentId": "eq_laser_console_a"
  }
}
```

### QUE MCP Server Deterministic Response:
```json
{
  "availableSlots": [
    {
      "startTime": "2026-09-24T10:00:00Z",
      "endTime": "2026-09-24T10:45:00Z",
      "bufferMinutes": 15,
      "assignedRoom": { "id": "room_102", "name": "Laser Suite 2" },
      "assignedEquipment": { "id": "eq_laser_console_a", "name": "Lumenis Stellar M22" },
      "practitioner": { "id": "prac_dr_reyes", "name": "Dr. Elena Reyes, MD" },
      "depositRequiredCents": 5000,
      "currency": "usd"
    },
    {
      "startTime": "2026-09-24T14:30:00Z",
      "endTime": "2026-09-24T15:15:00Z",
      "bufferMinutes": 15,
      "assignedRoom": { "id": "room_102", "name": "Laser Suite 2" },
      "assignedEquipment": { "id": "eq_laser_console_a", "name": "Lumenis Stellar M22" },
      "practitioner": { "id": "prac_dr_reyes", "name": "Dr. Elena Reyes, MD" },
      "depositRequiredCents": 5000,
      "currency": "usd"
    }
  ]
}
```

The AI agent can then reply with absolute factual certainty:
> *"Dr. Reyes has two verified openings on Thursday, September 24: 10:00 AM and 2:30 PM. Both slots have Laser Suite 2 and the M22 console reserved with a 15-minute sanitization buffer. Would you like me to lock the 10:00 AM slot with your $50 deposit?"*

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

To verify that the MCP server and SDK pass all integration contracts, execute our test suite:

```bash
# Run unit and contract tests across SDK and MCP server
./node_modules/.bin/vitest run packages/que-sdk apps/mcp-server
```

**Verification Benchmark:**
- `packages/que-sdk`: Verifies client creation, URL construction, and webhook HMAC signature assertions.
- `apps/mcp-server`: Verifies tool registration, rate-limiting tokens (120 req/min), and parameter validation schemas.

---

## Conclusion

Programmable scheduling is the bedrock of modern operational automation. With QUE's Model Context Protocol server and headless TypeScript SDK, your team can build AI-first clinical booking experiences with enterprise-grade reliability.

- Explore the [Enterprise Scheduling Engine](/platform/scheduling-engine).
- Deploy privately using our [Self-Hosted Docker Stack](/platform/self-host).
- Review our [Complete Security & Compliance Whitepaper](/security).
