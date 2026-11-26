# QUE Integration Platform

Internal documentation for the QUE integration platform — registry, secrets management, health monitoring, and circuit breakers.

---

## Overview

The integration platform provides a durable, secure foundation for connecting QUE to third-party services (calendars, payments, telephony, CRM). It ensures:

- **Encryption at rest** for all third-party secrets
- **Secret redaction** in logs and API responses
- **Health monitoring** with degradation classification
- **Circuit breakers** per upstream to prevent cascade failures
- **Registry** of documented, versioned connectors with capability matrices

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     QUE Application                          │
│                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────┐  │
│  │  Registry     │  │  Health      │  │  Secret           │  │
│  │  (versioned)  │  │  Monitor     │  │  Encryption       │  │
│  │              │  │              │  │  (AES-256-GCM)    │  │
│  └──────────────┘  └──────────────┘  └───────────────────┘  │
│         │                  │                    │            │
│         ▼                  ▼                    ▼            │
│  ┌────────────────────────────────────────────────────────┐ │
│  │              Circuit Breaker (per upstream)             │ │
│  │         closed → open → half_open → closed              │ │
│  └────────────────────────────────────────────────────────┘ │
│         │                                                    │
│         ▼                                                    │
│  ┌────────────────────────────────────────────────────────┐ │
│  │              Upstream Providers                         │ │
│  │  Google Calendar │ Microsoft │ Stripe │ Twilio │ ...    │ │
│  └────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

---

## 1. Secret Encryption

All third-party secrets (OAuth tokens, API keys, webhook secrets) are encrypted at rest using **AES-256-GCM** with:
- Random 12-byte IV per encryption
- 16-byte authentication tag
- Key derived via scrypt from `INTEGRATION_SECRET_KEY` env var
- Fallback: deterministic derivation from `SUPABASE_PROJECT_ID` + `SECRET_SALT`

### Key Rotation

Change the `INTEGRATION_SECRET_KEY` environment variable and restart. New writes use the new key. Old encrypted values will fail to decrypt (return `null`) until re-saved.

### Redaction

All secret values are redacted in API responses and logs:
- Input: `sk-stripe-live-abc123def456`
- Output: `••••f456`

---

## 2. Health Monitoring

Per-integration health status is tracked in the `integration_health_status` table:

| Status | Meaning | User Action |
|--------|---------|-------------|
| `healthy` | All checks pass | None |
| `auth_expired` | 401/403 from upstream | Re-authorize |
| `rate_limited` | 429 from upstream | Wait for reset |
| `upstream_outage` | 5xx from upstream | Automatic retry |
| `connectivity_error` | Network/DNS/TLS failure | Check provider |
| `unknown` | Unrecognized error | Review logs |

### Polling Schedule

- Production integrations: every 5 minutes
- Beta integrations: every 15 minutes
- Future integrations: not polled

---

## 3. Circuit Breakers

Each upstream provider has an independent circuit breaker with three states:

| State | Behavior |
|-------|----------|
| **closed** | Normal operation, requests pass through |
| **open** | Fail-fast after N consecutive failures (trip threshold: 5) |
| **half_open** | Probe after cooldown (30s), single request allowed |

### Configuration

```typescript
DEFAULT_CIRCUIT_CONFIG = {
  tripThreshold: 5,      // consecutive failures to trip
  cooldownMs: 30_000,    // wait before half-open probe
  resetThreshold: 3,     // successes in half-open to close
}
```

### Per-Integration Rate Limits

| Integration | Rate Limit |
|-------------|-----------|
| Google Calendar | 60 req/min |
| Microsoft Outlook | 60 req/min |
| CalDAV | 30 req/min |
| Stripe | 100 req/min |
| Twilio | 30 req/min |
| UltraMsg | 20 req/min |
| Resend | 60 req/min |

---

## 4. Integration Registry

*Statuses below state the verified state as of 2026-11-26 (configured credentials, live verification, owner decisions), which in several rows corrects the older labels still carried by the code registry in `src/lib/integration-registry.server.ts`.*

### Calendar

| Integration | Auth | Capabilities | Status |
|-------------|------|-------------|--------|
| Google Calendar | OAuth2 | sync, push, pull, two_way | Beta (busy-block import only; no scheduled sync exists) |
| Microsoft Outlook | OAuth2 | sync, push, pull, two_way | Beta (busy-block import only; no scheduled sync exists) |
| CalDAV (Apple, Fastmail) | API Key | sync, pull, push | Beta |

### Payments

| Integration | Auth | Capabilities | Status |
|-------------|------|-------------|--------|
| Stripe | API Key | push, webhooks | Future (parked; deferred in the initial Core release) |

### Telephony

| Integration | Auth | Capabilities | Status |
|-------------|------|-------------|--------|
| Twilio (SMS) | API Key | push | Unverified (adapter code exists; live SMS delivery has never been verified) |
| UltraMsg (WhatsApp) | API Key | push | Rejected (owner decision 2026-11-20: WhatsApp is the Meta Cloud API directly, not UltraMsg) |
| QBX Voice (AI Calling) | API Key | push, real_time | Future |

### CRM

| Integration | Auth | Capabilities | Status |
|-------------|------|-------------|--------|
| HubSpot CRM | OAuth2 | push, sync | Future |
| Zoho CRM | OAuth2 | push | Future |

### Notifications

| Integration | Auth | Capabilities | Status |
|-------------|------|-------------|--------|
| Resend (Email) | API Key | push | Not configured (no API key configured; email delivery unverified) |

---

## 5. Admin Dashboard

Navigate to **Admin → Integrations** (`/admin/integrations`) to:
- View all registered integrations with capability badges
- See real-time health status per integration
- View circuit breaker states (open circuits highlighted in coral)
- Browse capability matrix (sync/push/pull/webhooks/two-way)
- Health summary with counts per status

---

## 6. Database Schema

### `integration_health_status`

| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid | Primary key |
| `company_id` | uuid | Tenant isolation |
| `integration_id` | text | Registry ID (e.g., "google-calendar") |
| `provider` | text | Provider name |
| `status` | text | Degradation class |
| `last_check_at` | timestamptz | Last health check |
| `last_success_at` | timestamptz | Last successful check |
| `last_failure_at` | timestamptz | Last failed check |
| `consecutive_failures` | integer | Failure streak |
| `consecutive_successes` | integer | Success streak |
| `circuit_state` | text | closed / open / half_open |
| `circuit_opened_at` | timestamptz | When circuit tripped |
| `degradation_message` | text | User-facing message |
| `recommended_action` | text | Guided reconnection step |

### `company_secrets` (encrypted columns)

| Column | Encrypted In |
|--------|-------------|
| `encrypted_resend_api_key` | `resend_api_key` (plaintext deprecated) |
| `encrypted_twilio_auth_token` | `twilio_auth_token` |
| `encrypted_ultramsg_token` | `ultramsg_token` |
| `encrypted_stripe_secret_key` | `stripe_secret_key` |
| `encrypted_stripe_webhook_secret` | `stripe_webhook_secret` |

---

## 7. Security Events

| Event | Severity | Trigger |
|-------|----------|---------|
| `INTEGRATION_SECRET_STORED` | INFO | Secret encrypted and stored |
| `INTEGRATION_SECRET_ACCESS_DENIED` | WARNING | Non-admin attempted secret access |
| `INTEGRATION_HEALTH_DEGRADED` | WARNING | Integration health check failed |
| `INTEGRATION_HEALTH_RECOVERED` | INFO | Integration recovered |
| `INTEGRATION_CIRCUIT_OPEN` | HIGH | Circuit breaker tripped |
| `INTEGRATION_CIRCUIT_HALF_OPEN` | INFO | Probe request allowed |
| `INTEGRATION_CIRCUIT_CLOSED` | INFO | Circuit recovered |
| `INTEGRATION_WEBHOOK_REPLAY_REJECTED` | HIGH | Duplicate webhook signature detected |

---

## 8. Testing

Run the Phase 25 test suite:

```bash
npx vitest run tests/unit/integration-hardening.test.ts
```

Expected: 20+ tests covering encryption round-trip, circuit breaker state machine, degradation classification, and registry validation.
