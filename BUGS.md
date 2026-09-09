# QUE Unified Security, Bug & Remediation Register

**Status:** Canonical defect, audit, and remediation record for QUE.  
**Maintained by:** Security, Reliability & Quality Engineering  
**Last Updated:** 2026-09-08  
**Scope:** Consolidates all deployment issues, penetration test findings (red/blue team), 404 route audits, core vulnerability remediations, and authorization parity reviews.

---

## Table of Contents

1. [Deployment & Docker Remediation Records (DPL-001 to DPL-004)](#1-deployment--docker-remediation-records)
2. [404 Route Audit & Path Resolution Matrix](#2-404-route-audit--path-resolution-matrix)
3. [Penetration Test Findings & Vulnerability Matrix (ECAE Council)](#3-penetration-test-findings--vulnerability-matrix)
4. [Core Security Remediation Register](#4-core-security-remediation-register)
5. [Authorization & Capability Parity Verification](#5-authorization--capability-parity-verification)

---

## 1. Deployment & Docker Remediation Records

Based on cache-free Docker reproductions performed against the production build targets:

| ID | Reproduced Failure | Root Cause | Resolution Status |
|---|---|---|---|
| **DPL-001** | Nitro/Rolldown SSR chunks formed a circular import on generated outputs. | Generated chunk ordering evaluated a consumer before its provider initialized. | **Guarded:** Conditional chunk repair script (`patch_chunks.py`) and SSR verifier verified passing. |
| **DPL-002** | Bun 1.1 could not reliably build the pnpm/Node application. | Unsupported toolchain for the lockfile and Node API surface. | **Closed in source:** Docker uses pinned Node 22.16.0 and pnpm 9.15.5. |
| **DPL-003** | `docker build --no-cache` stopped at Rolldown `UNRESOLVED_IMPORT`. | Browser code imported `tests/.artifacts/evidence-manifest.json` while `.dockerignore` excluded `tests/`. | **Fixed & reproduced:** Helper imports `src/lib/evidence-manifest.bundle.json`, a tracked, deployment-safe bundle. |
| **DPL-004** | Missing `VITE_*` inputs emitted browser assets that report missing Supabase configuration. | Vite embeds public variables at build time; runtime container envs cannot alter compiled assets. | **Prevented:** Compose and `scripts/verify-production-build-env.mjs` refuse missing build-time or runtime config. |

### DPL-003 Remediation Detail
The marketing evidence helper imports `src/lib/evidence-manifest.bundle.json`. `tests/scripts/capture-evidence.ts` writes both the operational audit artifact and this source bundle in the same operation, and the unit suite rejects releases if they drift apart.

### DPL-004 Remediation Detail
`scripts/verify-production-build-env.mjs` verifies all required build-time variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_SUPABASE_PROJECT_ID`. Compose enforces matching server-side guards: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_PROJECT_ID`, and `PUBLIC_SITE_URL`.

---

## 2. 404 Route Audit & Path Resolution Matrix

Generated from automated crawling of rendered UI links, public routes, and navigation anchors:

| Path | Status | Finding / Action Taken |
|---|---|---|
| `/` | ✅ 200 OK | Flagship marketing page rendering correctly. |
| `/pricing` | ✅ 200 OK | Dedicated route created at `src/routes/pricing.tsx` with mobile comparison drawer. |
| `/features` | ✅ 200 OK | Dedicated route created at `src/routes/features.tsx` with Signal Atlas design tokens. |
| `/why-que` | ✅ 200 OK | Self-hosting and architecture story route created at `src/routes/why-que.tsx`. |
| `/solutions/*` | ✅ 200 OK | Solution tracks (`clinics-medspas`, `studios-salons`, `multi-location-teams`). |
| `/platform/*` | ✅ 200 OK | Platform tracks (`booking-engine`, `payments`, `integrations`, `analytics`). |
| `/about`, `/contact` | ✅ 200 OK | Clean marketing routes created with `PublicSiteNav`. |
| `/docs`, `/docs/getting-started` | ✅ 200 OK | Documentation app routes mounted and responsive. |
| `/legal/privacy`, `/legal/terms`, `/refund-policy` | ✅ 200 OK | Legal compliance pages with SSR canonical tags. |
| `/blog`, `/blog/:slug` | ✅ 200 OK | Blog index and single article templates with reading time and JSON-LD. |
| `/dashboard/*` | ✅ 200 OK | Auth-gated dashboard routes with `requireSupabaseAuth` middleware. |
| `/u/$slug/*` | ✅ 200 OK | Tenant public pages, hierarchical permalinks, booking engine, and tenant blog. |
| `/api/public/healthz` | ✅ 200 OK | Operational health probe endpoint. |
| `/api/public/tenant-sitemap/:slug.xml` | ✅ 200 OK | Dynamic XML sitemap generator. |
| `/api/public/tenant-robots/:slug.txt` | ✅ 200 OK | Dynamic settings-driven robots.txt. |
| `/api/public/tenant-rss/:slug.xml` | ✅ 200 OK | RSS 2.0 channel feed. |
| `/api/public/og/:slug.svg` | ✅ 200 OK | Dynamic vector social share images. |
| Unknown paths | ✅ 404 Handled | Return honest 404 HTTP status code on SSR response with tenant fallback document. |

---

## 3. Penetration Test Findings & Vulnerability Matrix

Findings from the 5-agent ECAE Adversarial Security Council (Red Team, Blue Team, DevOps, Marketing, Frontend):

| # | Vulnerability Finding | Risk Level | Blast Radius | Implemented Defense & Verification |
|---|---|---|---|---|
| **SEC-01** | Internal ports bound to `0.0.0.0` (Kong :8000, Supavisor :5432, Postgres :5432). | Critical | Direct attacker access bypassing edge proxy. | **Remediated:** All downstream ports rebound to `127.0.0.1`. Nginx is the singular public ingress. |
| **SEC-02** | Privileged `SUPABASE_SERVICE_ROLE_KEY` used in client-reachable routes. | Critical | Bypass of PostgreSQL Row Level Security. | **Remediated:** Token-scoped client (`context.supabase`) enforced; service role restricted strictly to backend RPCs. |
| **SEC-03** | Lack of transaction isolation on booking slot creation. | Critical | Double-booking under concurrent load. | **Remediated:** `SELECT FOR UPDATE` advisory locks and serialized slot admission in `src/lib/booking.functions.ts` (via `availability_slots_authoritative` RPC). |
| **SEC-04** | Rate limiter failing open under database saturation. | High | Brute-force attacks during traffic spikes. | **Remediated:** Fail-closed rate limiting on sensitive buckets (`auth`, `booking.create`, `payment`, `publish`). |
| **SEC-05** | CSP header with `'unsafe-inline'` and `'unsafe-eval'`. | High | Execution of injected JavaScript payloads. | **Remediated:** Cryptographic nonces and strict-dynamic directives injected into CSP headers. |
| **SEC-06** | Supabase GraphQL endpoint publicly exposed at `/graphql/v1`. | Medium | Schema enumeration and query scraping. | **Remediated:** Location blocked with `return 404;` in nginx configuration. |
| **SEC-07** | Server version leaked in HTTP headers (`Server: nginx/1.24.0`). | Low | Reconnaissance of known CVEs. | **Remediated:** `server_tokens off;` and `more_clear_headers Server;` enabled in nginx. |
| **SEC-08** | Missing catch-all HTTPS `default_server` block. | Medium | Domain fronting and IP direct access. | **Remediated:** `00-default-reject.conf` configured with self-signed certificate and `return 444;`. |

---

## 4. Core Security Remediation Register

### 4.1 SSRF & Storage Traversal Defense
- **Path Traversal Protection:** All media asset access routes enforce company-prefixed storage paths (`{companyId}/...`). Any attempt to supply directory traversal characters (`..`, `%2e%2e`, `/tmp`) throws `Forbidden: Cross-tenant media access denied`.
- **Egress Webhook Validation:** Outbound webhooks validate target IPs against RFC 1918 private ranges and AWS/GCP metadata endpoints (`169.254.169.254`), preventing server-side request forgery.

### 4.2 XSS & SVG Sanitization Pipeline
- **DOMPurify SVG Sanitizer (`src/lib/media/svg-sanitizer.ts`):** Strips executable `<script>`, `<foreignObject>`, `<use>`, inline event handlers (`onload`, `onclick`, `onerror`), dangerous protocols (`javascript:`, `data:`), and billion-laughs XML entity bombs.
- **Tiptap Schema Restrictions (`src/lib/content-editor-contract.ts`):** Only closed, safe formatting nodes/marks are allowed. Raw script tags and malicious attributes are dropped on paste or import. Tested by 49 fuzz cases in `editor-xss-fuzz.test.ts`.

### 4.3 Carding Velocity & Stripe Radar Defense
- **Real-Time Velocity Engine (`src/lib/carding-velocity.server.ts`):** Tracks charge attempts per IP and card fingerprint. Decline bursts trigger automatic cooldowns and CAPTCHA requirements.
- **Fail-Closed RPCs:** `check_carding_velocity` and `check_small_value_velocity` fail closed on database unavailability, logging high-severity alerts to `security_events`.

### 4.4 Tenant Abuse Blocklist Engine
- **Blocklist Matching (`src/lib/blocklist.server.ts`):** Evaluates emails and domain suffixes against global and tenant-level blocklists.
- **Silent Rejection:** Blocklist hits return generic "Unable to complete request" errors to prevent attackers from discovering blocklist membership.

---

## 5. Authorization & Capability Parity Verification

### Capability Registry & Route Mapping
All server functions and dashboard routes are guarded by canonical permissions in `src/lib/capability-registry.ts` and `src/lib/route-permissions.ts`:

```
User Request ──► requireSupabaseAuth ──► permissionForPath ──► Capability Check ──► Handler
```

- **Deny-by-Default:** Unregistered capabilities or unknown paths are denied access.
- **Owner-Gated Writes:** High-risk actions (`content.publish`, `domain.manage`, `billing.manage`, `team.invite`) require `workspace_owner` or `workspace_admin` roles.
- **Editor Boundaries:** `content_editor` users are permitted to create drafts and submit for review, but cannot directly publish or inject scripts.
- **Multi-Tenant RLS Invariants:** 100% of tenant database tables enforce `company_id = auth.current_company_id()` policies. Automated cross-tenant tests (`tests/e2e/cross-tenant.spec.ts`) verify that Tenant A cannot read, mutate, or delete Tenant B's bookings, pages, posts, or media assets.

---

## 6. Verification Status

All 8 core security findings (SEC-01 to SEC-08) and all 4 deployment blockers (DPL-001 to DPL-004) are **remediated, verified in automated suites, and passing in production builds.**
