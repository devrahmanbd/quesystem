# QUE Partner Program — Onboarding Guide

**Version:** 1.0.0 | **Last updated:** August 2026 | **Maintained by:** QUE Platform Team

The QUE Partner Program enables external developers and companies to build integrations, apps, and workflows on top of the QUE booking platform. This guide covers the complete onboarding flow from registration to production deployment.

---

## Overview

Partners gain access to the QUE API v1 surface through OAuth 2.0 client credentials. Each partner app receives scoped API keys, webhook subscriptions, and a daily request quota based on their tier.

```
Partner Registration → App Creation → OAuth Credentials → Webhook Setup → Production
```

---

## Step 1: Register as a Partner

Submit a partner registration request with your company details:

```json
POST /api/v1/partners
{
  "name": "Acme Integrations",
  "description": "We build scheduling integrations for healthcare providers",
  "website": "https://acme-integrations.com",
  "contact_email": "dev@acme-integrations.com",
  "tier": "standard"
}
```

**Available tiers:**

| Tier | Daily Quota | Rate Limit (RPM) | Features |
|------|-------------|------------------|----------|
| `standard` | 10,000 requests | 100 RPM | Core API, webhooks |
| `premium` | 100,000 requests | 500 RPM | Core API, webhooks, embed, custom domains |
| `enterprise` | 1,000,000 requests | 2,000 RPM | Full platform access, priority support |

Your partner account starts in `pending` status. The QUE team reviews and activates it within 1–2 business days.

---

## Step 2: Create an App

Once your partner account is active, create an OAuth app:

```json
POST /api/v1/partners/{partnerId}/apps
{
  "name": "Acme Scheduler Pro",
  "scopes": ["bookings:read", "bookings:write", "customers:read", "event_types:read"],
  "redirect_uris": ["https://app.acme-integrations.com/callback"],
  "webhook_url": "https://api.acme-integrations.com/webhooks/que"
}
```

**Available scopes:**

| Scope | Description |
|-------|-------------|
| `bookings:read` | Read booking data |
| `bookings:write` | Create/modify/cancel bookings |
| `customers:read` | Read customer profiles |
| `customers:write` | Create/update customer records |
| `event_types:read` | Read event type definitions |
| `event_types:write` | Create/modify event types |
| `schedules:read` | Read schedule/availability |
| `schedules:write` | Modify schedules |
| `availability:read` | Read available time slots |
| `webhooks:manage` | Manage webhook subscriptions |
| `embed:read` | Read embed configuration |
| `embed:write` | Configure embed settings |
| `domains:read` | Read custom domain status |
| `domains:write` | Manage custom domains |
| `integrations:read` | Read integration status |
| `integrations:write` | Manage integrations |
| `webhook_catalog:read` | Access webhook event catalog |

**Response:**

```json
{
  "app_id": "app_xxx",
  "client_id": "que_partner_xxxxx",
  "client_secret": "que_secret_xxxxx",
  "status": "draft"
}
```

> ⚠️ **Important:** The `client_secret` is only returned once. Store it securely. If lost, you must regenerate it (which invalidates existing tokens).

---

## Step 3: Obtain Access Tokens

Use the Client Credentials grant to obtain an access token:

```bash
POST /oauth/token
Content-Type: application/x-www-form-urlencoded

grant_type=client_credentials
&client_id=que_partner_xxxxx
&client_secret=que_secret_xxxxx
```

**Response:**

```json
{
  "access_token": "que_at_xxxxx",
  "token_type": "Bearer",
  "expires_in": 3600,
  "scope": "bookings:read bookings:write customers:read event_types:read"
}
```

Tokens expire after 1 hour. Refresh tokens are available for longer-lived sessions.

---

## Step 4: Configure Webhooks

Your app's `webhook_url` receives POST requests for subscribed events. Configure your endpoint to:

1. **Verify signatures** — Check the `X-QUE-Signature` header
2. **Check timestamps** — Reject requests older than 5 minutes (replay protection)
3. **Return 200** — Acknowledge receipt within 30 seconds
4. **Process asynchronously** — Don't block on heavy processing

See the [Webhook Event Catalog](./webhook-event-catalog.md) for the full list of available events.

---

## Step 5: Activate Your App

Once testing is complete, request activation:

```json
PATCH /api/v1/partners/{partnerId}/apps/{appId}
{
  "status": "active"
}
```

The QUE team reviews your app configuration and activates it. Once active, your app can make API requests and receive webhooks.

---

## Quota Management

Each partner app has a daily request quota. When the quota is exhausted:

- API requests return `429 Too Many Requests`
- A `webhook.delivery_failed` event is emitted
- The quota resets at midnight UTC

**Monitoring your quota:**

```bash
GET /api/v1/partners/{partnerId}/apps/{appId}/quota
Authorization: Bearer {access_token}

{
  "daily_quota": 10000,
  "daily_used": 3847,
  "remaining": 6153,
  "reset_at": "2026-08-20T00:00:00Z"
}
```

---

## Abuse Prevention

QUE monitors all partner activity for anomalies:

| Detection | Threshold | Action |
|-----------|-----------|--------|
| Rate anomaly | > 500 RPM | Warning, then throttle |
| Error anomaly | > 50% error rate | Alert partner, investigate |
| Spike anomaly | > 80% quota in 1 hour | Alert partner, review |
| Geo diversity | > 90% unique IPs | Flag for review |

Repeated violations may result in temporary suspension or permanent revocation.

---

## Security Requirements

All partner apps must:

1. **Use HTTPS** — All endpoints must use TLS 1.2+
2. **Verify signatures** — Never process unsigned webhook payloads
3. **Store secrets securely** — Use environment variables or secret managers
4. **Implement rate limiting** — Respect QUE's rate limits; don't hammer the API
5. **Handle errors gracefully** — Implement exponential backoff for retries

---

## Support and Resources

| Resource | URL |
|----------|-----|
| API Reference | `/docs/api-v1` |
| Webhook Catalog | `/docs/webhook-event-catalog` |
| MCP Server Docs | `/docs/mcp` |
| SDK Documentation | `@que/sdk` npm package |
| Partner Support | partners@qubickle.com |

---

## Changelog

| Date | Version | Changes |
|------|---------|---------|
| 2026-08-19 | 1.0.0 | Initial partner program launch |
