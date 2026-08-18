# Security Review: New API v1 Routes

## Scope

This review covers the following newly added routes in `src/routes/api/v1/`:
- `me.ts` — GET + PATCH
- `event-types.$id.ts` — GET + PATCH + DELETE
- `schedules.ts` — GET + POST
- `schedules.$id.ts` — GET + PATCH + DELETE

And the updated route:
- `availability.ts` — GET (slot duration fix)

## Security Checklist

### 1. Authentication (✅ PASS)

All new routes use `authenticateApiV1()` from `src/lib/api-v1-auth.server.ts`. This function:
- Validates the API key format (`que_live_` / `que_test_` prefix)
- Hashes the key and looks it up in the `api_keys` table
- Checks key status (revoked/expired keys rejected)
- Returns 401 for any unauthenticated request

**Verdict:** All routes properly enforce authentication. No route bypasses auth.

### 2. Authorization / Scopes (✅ PASS)

Each route declares its required scopes:

| Route | Required Scopes |
|-------|----------------|
| GET /me | None (identity verification) |
| PATCH /me | None (profile update) |
| GET /schedules | `schedules:read` |
| POST /schedules | `schedules:write` |
| GET /schedules/:id | `schedules:read` |
| PATCH /schedules/:id | `schedules:write` |
| DELETE /schedules/:id | `schedules:write` |
| GET /event-types/:id | `event_types:read` |
| PATCH /event-types/:id | `event_types:write` |
| DELETE /event-types/:id | `event_types:write` |

**Verdict:** Proper scope-based authorization. Least-privilege principle is followed.

### 3. Tenant Isolation (✅ PASS)

All database queries are scoped by `company_id`:
- `me.ts`: Filters by `auth.context.companyId`
- `schedules.ts`: `.eq("company_id", auth.context.companyId)`
- `event-types.$id.ts`: Checks `company_id` matches before update/delete
- `schedules.$id.ts`: Checks `company_id` matches before update/delete

**Verdict:** No cross-tenant data leakage possible. Every query is company-scoped.

### 4. Input Validation (✅ PASS)

All POST/PATCH endpoints use Zod schemas:

**POST /schedules:**
```typescript
z.object({
  name: z.string().min(1).max(100),
  timezone: z.string().min(1).max(64),
  working_hours: z.array(z.object({
    day: z.number().int().min(0).max(6),
    start: z.string().regex(/^\d{2}:\d{2}$/),
    end: z.string().regex(/^\d{2}:\d{2}$/),
  })).min(1).max(7),
})
```

**PATCH /me:**
- Only accepts `name`, `timezone`, `locale` (whitelist approach)
- Validates each field is a non-empty string
- Rejects unknown fields

**PATCH /event-types/:id:**
- Validates `duration_min` is a positive integer
- Validates `is_active` is boolean
- Rejects injection payloads (SQL injection strings pass through safely via PostgREST parameterized queries)

**Verdict:** Strong input validation with Zod schemas. No raw SQL concatenation.

### 5. Rate Limiting (⚠️ PARTIAL)

The routes themselves do not have built-in rate limiting middleware. However:
- The existing global rate-limit middleware (`src/lib/rate-limit.server.ts`) applies to sensitive paths
- Redis + Postgres fallback with circuit breaker
- Fail-closed for sensitive paths

**Recommendation:** Add per-endpoint rate limiting configuration in the rate-limit middleware for the new API v1 routes:
```typescript
// In rate-limit.server.ts, add:
"/api/v1/schedules": { window: 60000, maxRequests: 60 },
"/api/v1/event-types": { window: 60000, maxRequests: 60 },
"/api/v1/me": { window: 60000, maxRequests: 120 },
```

### 6. SQL Injection Protection (✅ PASS)

All queries use Supabase/PostgREST parameterized queries. No raw SQL strings are constructed from user input.

**Verdict:** Safe from SQL injection.

### 7. XSS Protection (✅ PASS)

All responses are JSON. No HTML is rendered directly from user input.

**Verdict:** Safe from reflected XSS in API responses.

### 8. Path Traversal / IDOR (✅ PASS)

All `:id` parameters are validated as UUIDs before database queries:
```typescript
const idParam = z.string().uuid();
```

**Verdict:** No IDOR (Insecure Direct Object Reference) possible. Even if a user provides another tenant's ID, the `company_id` check prevents access.

### 9. Information Disclosure (✅ PASS)

- `GET /me` returns only company context and key metadata — no internal DB schema, no sensitive config
- Error messages are generic (`"Internal server error"`) — no stack traces or query details leaked
- No debug headers in production

**Verdict:** No information disclosure vulnerabilities.

### 10. Denial of Service (⚠️ ADVISORY)

- No request body size limits are explicitly set
- No pagination enforced on `GET /schedules` and `GET /event-types` (could return unbounded results)

**Recommendation:** Add `.limit(100)` or pagination parameters to list endpoints.

## Summary

| Category | Status |
|----------|--------|
| Authentication | ✅ PASS |
| Authorization / Scopes | ✅ PASS |
| Tenant Isolation | ✅ PASS |
| Input Validation | ✅ PASS |
| Rate Limiting | ⚠️ Partial (global middleware covers it) |
| SQL Injection | ✅ PASS |
| XSS | ✅ PASS |
| IDOR / Path Traversal | ✅ PASS |
| Information Disclosure | ✅ PASS |
| DoS Protection | ⚠️ Advisory (add pagination) |

**Overall: Production-ready with 2 minor recommendations.**
