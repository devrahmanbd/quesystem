# QUE Webhook Event Catalog

**Version:** 1.0.0 | **Last updated:** August 2026 | **Maintained by:** QUE Platform Team

This document is the authoritative catalog of all webhook events published by the QUE platform. Partners can subscribe to these events via their app's `webhook_url` to receive real-time notifications about activity on their connected accounts.

---

## How Webhooks Work

When an event occurs in QUE, the platform delivers a signed POST request to each subscribed app's `webhook_url`. Deliveries include:

- **Signature:** `X-QUE-Signature` header containing an HMAC-SHA256 signature of the payload
- **Timestamp:** `X-QUE-Timestamp` header (Unix epoch milliseconds)
- **Event ID:** Unique UUID for deduplication
- **Retry policy:** Failed deliveries are retried with exponential backoff (max 5 attempts over ~2 hours)

All events follow a consistent envelope:

```json
{
  "id": "evt_xxx",
  "event": "booking.created",
  "timestamp": "2026-08-19T00:00:00Z",
  "data": { ... }
}
```

---

## Event Categories

### Booking Events

| Event | Description | Trigger | Priority |
|-------|-------------|---------|----------|
| `booking.created` | New booking successfully created | Customer completes booking via any channel | High |
| `booking.updated` | Booking modified (time, details) | Reschedule or detail change | Standard |
| `booking.cancelled` | Booking cancelled | Customer or organizer cancels | Standard |
| `booking.completed` | Booking's scheduled time passed | After event concludes | Best-effort |

### Customer Events

| Event | Description | Trigger | Priority |
|-------|-------------|---------|----------|
| `customer.created` | New customer record created | First-time booker or account creation | Standard |
| `customer.updated` | Customer profile updated | Name, email, phone, or preference change | Standard |

### Event Type Events

| Event | Description | Trigger | Priority |
|-------|-------------|---------|----------|
| `event_type.created` | New event type created | Organizer creates meeting type | Standard |
| `event_type.updated` | Event type modified | Settings changed (duration, availability) | Standard |
| `event_type.deleted` | Event type deleted/deactivated | Organizer removes event type | Standard |

### Schedule & Availability Events

| Event | Description | Trigger | Priority |
|-------|-------------|---------|----------|
| `schedule.updated` | Schedule/availability modified | Working hours, exceptions, time-off changed | Standard |
| `availability.changed` | Available slots changed | Schedule update or new booking | Best-effort |

### Payment Events

| Event | Description | Trigger | Priority |
|-------|-------------|---------|----------|
| `payment.completed` | Payment successfully processed | Stripe or provider confirms payment | High |
| `payment.failed` | Payment attempt failed | Declined, card error, provider failure | High |

### Integration Events

| Event | Description | Trigger | Priority |
|-------|-------------|---------|----------|
| `integration.connected` | Calendar/video integration connected | Google Calendar, Outlook, Zoom, Teams | Standard |
| `integration.disconnected` | Integration disconnected | User revokes or token expires | Standard |

### Embed Events

| Event | Description | Trigger | Priority |
|-------|-------------|---------|----------|
| `embed.booking_created` | Booking via embedded widget | Customer books via QUE embed on partner site | Standard |

### Domain Events

| Event | Description | Trigger | Priority |
|-------|-------------|---------|----------|
| `domain.verified` | Custom domain verified and activated | DNS confirmed, SSL issued | Standard |
| `domain.revoked` | Custom domain revoked/removed | DNS record deleted or verification fails | Standard |

### Webhook Management Events

| Event | Description | Trigger | Priority |
|-------|-------------|---------|----------|
| `webhook.delivery_failed` | Webhook delivery failed after retries | Endpoint returns errors beyond threshold | Best-effort |

---

## Subscription Requirements

To receive an event, your partner app must have the corresponding scope:

| Scope | Events Available |
|-------|-----------------|
| `bookings:read` | booking.*, payment.* |
| `customers:read` | customer.* |
| `event_types:read` | event_type.* |
| `schedules:read` | schedule.* |
| `availability:read` | availability.* |
| `integrations:read` | integration.* |
| `embed:read` | embed.* |
| `domains:read` | domain.* |
| `webhooks:manage` | webhook.* |

---

## Rate Limits

Webhook delivery is subject to per-partner daily quotas (see partner tiers in the Partner Onboarding Guide). Events that exceed quota are dropped and a `webhook.delivery_failed` event is emitted to your management endpoint.

---

## Verifying Signatures

All webhook payloads are signed with HMAC-SHA256. Always verify the signature before processing:

```typescript
import { verifyWebhookSignature } from "@que/sdk";

const isValid = verifyWebhookSignature({
  payload: rawBody,
  signature: req.headers["x-que-signature"],
  timestamp: req.headers["x-que-timestamp"],
  secret: process.env.QUE_WEBHOOK_SECRET,
});

if (!isValid) {
  return res.status(401).send("Invalid signature");
}
```

---

## Support

For questions about webhook events, integration issues, or to request new event types, contact the QUE Platform Team at partners@qubickle.com.
