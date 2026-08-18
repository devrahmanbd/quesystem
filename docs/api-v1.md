# QUE Public API v1

> **Version:** 1.0  
> **Base URL:** `https://que.qubickle.com/api/v1`  
> **Authentication:** Bearer token (scoped API key)

---

## Overview

The QUE Public API v1 provides programmatic access to your booking platform. Every endpoint enforces tenant isolation — a key can only access data belonging to the company it was created under.

### Key Concepts

| Concept | Description |
|---------|-------------|
| **API Key** | A scoped token prefixed with `que_live_` or `que_test_`. Created once, returned once, never shown again. |
| **Scopes** | Fine-grained permissions (`bookings:read`, `bookings:write`, etc.). A key must hold ALL required scopes for an endpoint. |
| **Tenant Isolation** | Every request is bound to the key's company. Cross-tenant access is impossible by design. |
| **Rate Limits** | 1,000 requests per minute per key (configurable). Fail-closed on infra failure. |
| **Idempotency** | POST endpoints return `409 Conflict` on duplicate creation (unique constraints). |

---

## Authentication

Include your API key in the `Authorization` header:

```http
Authorization: Bearer que_live_XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
```

### Response Codes

| Status | Meaning |
|--------|---------|
| `200` | Success (GET, PATCH) |
| `201` | Created (POST) |
| `400` | Bad request (invalid input, missing params) |
| `401` | Missing or invalid API key |
| `403` | Key lacks required scope(s) |
| `404` | Resource not found |
| `409` | Conflict (duplicate resource) |
| `429` | Rate limit exceeded |
| `500` | Internal server error |

### Error Format

```json
{
  "error": {
    "code": "AUTH_FAILED",
    "message": "Invalid API key"
  }
}
```

---

## Scope Matrix

| Scope | Endpoints |
|-------|-----------|
| `bookings:read` | `GET /bookings`, `GET /bookings/:id` |
| `bookings:write` | `POST /bookings`, `PATCH /bookings/:id` |
| `event_types:read` | `GET /event-types` |
| `event_types:write` | `POST /event-types` |
| `availability:read` | `GET /availability` |
| `customers:read` | `GET /customers` |
| `customers:write` | `POST /customers` |
| `webhooks:manage` | `GET /webhooks`, `POST /webhooks` |
| `schedules:read` | `GET /schedules` |
| `schedules:write` | `POST /schedules` |

---

## Endpoints

### Bookings

#### List Bookings

```http
GET /api/v1/bookings?status=confirmed&from=2026-01-01&to=2026-12-31&page=1&limit=50
```

**Scopes:** `bookings:read`

**Query Parameters:**

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `status` | string | No | Filter by status (`confirmed`, `cancelled`, `pending`) |
| `from` | ISO date | No | Start date filter |
| `to` | ISO date | No | End date filter |
| `page` | int | No | Page number (default: 1) |
| `limit` | int | No | Items per page (default: 50, max: 100) |

**Response:**

```json
{
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "service_id": "...",
      "staff_id": "...",
      "start_time": "2026-08-18T14:00:00Z",
      "duration_min": 30,
      "status": "confirmed",
      "customer_name": "John Doe",
      "customer_email": "john@example.com",
      "notes": null
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 50,
    "total": 142,
    "totalPages": 3
  }
}
```

#### Get Booking

```http
GET /api/v1/bookings/:id
```

**Scopes:** `bookings:read`

#### Create Booking

```http
POST /api/v1/bookings
```

**Scopes:** `bookings:write`

**Body:**

```json
{
  "service_id": "550e8400-e29b-41d4-a716-446655440000",
  "staff_id": "optional-staff-uuid",
  "start_time": "2026-08-18T14:00:00Z",
  "duration_min": 30,
  "customer_name": "John Doe",
  "customer_email": "john@example.com",
  "customer_phone": "+1234567890",
  "notes": "First appointment"
}
```

**Response:** `201 Created` with the created booking object.

#### Update Booking (Cancel / Reschedule / Confirm)

```http
PATCH /api/v1/bookings/:id
```

**Scopes:** `bookings:write`

**Body:**

```json
{
  "status": "cancelled",
  "new_start_time": "2026-08-19T15:00:00Z"
}
```

Setting `new_start_time` automatically sets status to `rescheduled`.

---

### Event Types (Services)

#### List Event Types

```http
GET /api/v1/event-types
```

**Scopes:** `event_types:read`

**Response:**

```json
{
  "data": [
    {
      "id": "...",
      "name": "30-Min Consultation",
      "slug": "30-min-consultation",
      "duration_min": 30,
      "description": "Initial consultation call",
      "is_active": true
    }
  ]
}
```

#### Create Event Type

```http
POST /api/v1/event-types
```

**Scopes:** `event_types:write`

**Body:**

```json
{
  "name": "30-Min Consultation",
  "slug": "30-min-consultation",
  "duration_min": 30,
  "description": "Initial consultation call",
  "booking_window_days": 90,
  "buffer_before_min": 0,
  "buffer_after_min": 15
}
```

---

### Availability

#### Get Available Slots

```http
GET /api/v1/availability?service_id=...&staff_id=...&date=2026-08-18
```

**Scopes:** `availability:read`

**Query Parameters:**

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `date` | string | Yes | Target date (YYYY-MM-DD) |
| `service_id` | UUID | No | Filter by service |
| `staff_id` | UUID | No | Filter by staff member |

**Response:**

```json
{
  "date": "2026-08-18",
  "service_id": "...",
  "staff_id": null,
  "duration_min": 30,
  "available_slots": [
    "2026-08-18T09:00:00.000Z",
    "2026-08-18T09:30:00.000Z",
    "2026-08-18T10:00:00.000Z"
  ],
  "busy_periods": [
    {
      "start": "2026-08-18T11:00:00.000Z",
      "end": "2026-08-18T11:30:00.000Z"
    }
  ]
}
```

---

### Customers

#### List Customers

```http
GET /api/v1/customers?search=...&page=1&limit=50
```

**Scopes:** `customers:read`

#### Create Customer

```http
POST /api/v1/customers
```

**Scopes:** `customers:write`

**Body:**

```json
{
  "name": "Jane Smith",
  "email": "jane@example.com",
  "phone": "+1234567890",
  "notes": "VIP client"
}
```

---

### Webhooks

#### List Webhooks

```http
GET /api/v1/webhooks
```

**Scopes:** `webhooks:manage`

#### Create Webhook Subscription

```http
POST /api/v1/webhooks
```

**Scopes:** `webhooks:manage`

**Body:**

```json
{
  "url": "https://your-server.com/webhook",
  "secret": "your-signing-secret-min-16-chars",
  "kind": "generic",
  "events": ["booking.created", "booking.cancelled"]
}
```

**Supported Kinds:** `generic`, `zapier`, `make`, `n8n`, `hubspot`, `salesforce`, `slack`

**Supported Events:** `booking.created`, `booking.confirmed`, `booking.cancelled`, `booking.rescheduled`, `booking.completed`, `booking.no_show`, `payment.received`, `payment.refunded`, `payment.disputed`, `customer.created`, `customer.updated`

**Response:**

```json
{
  "id": "...",
  "url": "https://your-server.com/webhook",
  "secret": "your-signing-secret-min-16-chars",
  "kind": "generic",
  "events": ["booking.created", "booking.cancelled"],
  "enabled": true
}
```

---

## Webhook Delivery & Signing

Outbound webhooks are signed with the `t=,v1=` scheme:

```
x-que-signature: t=1724000000,v1=abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890
```

The signature is HMAC-SHA256 over `timestamp.body` using your webhook secret. Timestamp tolerance is 5 minutes.

### Retry Policy

- Failed deliveries are retried with exponential backoff: 5min → 10min → 20min → 40min → 80min → 160min → 320min → 640min
- After 8 failed attempts, the delivery is **dead-lettered** and visible in the admin dashboard
- Manual re-trigger is available from the admin panel

### Verification Example (Node.js)

```typescript
import crypto from "node:crypto";

function verifyWebhook(
  secret: string,
  signature: string,
  body: string,
  toleranceSec = 300,
): boolean {
  const parsed = /^t=(\d+),v1=([a-f0-9]{64})$/.exec(signature);
  if (!parsed) return false;

  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(parsed[1]));
  if (age > toleranceSec) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${parsed[1]}.${body}`)
    .digest("hex");

  return crypto.timingSafeEqual(
    Buffer.from(expected),
    Buffer.from(parsed[2]),
  );
}
```

---

## Rate Limits

| Tier | Limit | Window |
|------|-------|--------|
| API (default) | 1,000 requests | 1 minute per key |

Rate limit headers are included in responses:

```
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 987
X-RateLimit-Reset: 1724000060
```

---

## Security

### Tenant Isolation

Every API key is bound to exactly one company. The key's digest is matched against the database, and all queries are scoped to that company. Cross-tenant access is architecturally impossible.

### Key Storage

- Only the SHA-256 digest of the key is stored in the database
- The raw key is returned exactly once at creation
- Lookup uses constant-time hashing + `timingSafeEqual` comparison

### Revocation

Revoked keys are immediately rejected. There is no TTL or grace period — revocation is instant.

### SSRF Protection

Webhook URLs are validated to prevent:
- Loopback addresses (`127.0.0.1`, `localhost`)
- Private network ranges (`10.x.x.x`, `172.16-31.x.x`, `192.168.x.x`)
- Non-HTTPS URLs

---

## Migration Guide

If you're migrating from cal.com's API:

| cal.com | QUE |
|---------|-----|
| `GET /v2/bookings` | `GET /api/v1/bookings` |
| `POST /v2/bookings` | `POST /api/v1/bookings` |
| `GET /v2/event-types` | `GET /api/v1/event-types` |
| `GET /v2/schedules/{id}/availability` | `GET /api/v1/availability` |
| `POST /v2/webhooks` | `POST /api/v1/webhooks` |

Key differences:
- QUE uses `service_id` instead of `eventTypeId`
- QUE uses flat pagination (`page`, `limit`) instead of cursor-based
- QUE webhook signatures use `t=,v1=` (same as cal.com)
