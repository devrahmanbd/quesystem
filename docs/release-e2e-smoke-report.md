# QUE Release-Gate E2E Smoke Report

**Date:** 2026-08-17
**Application:** QUE booking SaaS
**Test suite:** `tests/e2e/release-smoke.spec.ts`
**Invocation:** `BASE_URL=http://127.0.0.1:8080 npm run test:e2e:release-smoke`
**Author:** Manus AI

## Executive decision

The release-gate smoke run is **failed**. QUE is not ready for production release from this evidence set. The suite completed with **2 passing tests and 8 failing tests**. The failures are broad rather than isolated: public, authenticated, role-boundary, and branded surfaces all exposed browser-runtime defects.

The strongest shared signal is a React hydration mismatch emitted during browser hydration. The mismatch includes head markup differences around the `/que-logo.svg` link and `<meta charset="utf-8">`. Because the smoke gate intentionally fails on uncaught page errors and console errors, these are release failures rather than cosmetic warnings. A second brand-surface failure reported a 404 resource while loading `/u/acme-studio`.

> **Release gate:** FAIL. Do not promote until the hydration mismatch and brand asset 404 are fixed, then rerun the entire matrix against a valid production-style server and seeded environment.

## Coverage executed

| Surface | Coverage | Result |
|---|---:|---:|
| Public sitemap | Every URL emitted by `/sitemap.xml`, with HTTP and title checks | Passed in the run |
| Public marketing and utility pages | 21 curated routes including home, pricing, features, docs, legal, platform, and solution pages | Failed on browser-runtime errors |
| Owner dashboard | 35 dashboard routes, including bookings, services, billing, branding, CMS, integrations, staff, support, and builder | Failed on `/dashboard` hydration error |
| Super-admin | 8 admin routes plus the 35 dashboard routes | Failed on admin/dashboard browser-runtime errors |
| Staff | `/staff` plus permitted workspace routes | Failed on `/staff` hydration error |
| Customer | `/account/bookings` and `/account/reviews` | Failed on account-surface browser-runtime errors |
| Authorization boundaries | Anonymous protected-route redirects and owner/staff/customer admin blocking | Failed because protected navigation surfaced page errors before the boundary assertion completed |
| Tenant brands | Two seeded tenants (`acme-studio`, `beam-co`) and five tenant child routes each, including brand shell and accent token assertions | Failed on a 404 resource for `/u/acme-studio` |
| Authenticated personas | Super-admin, owner, staff, and customer UI login plus persisted storage state | Passed; all four state files were generated |

The browser suite itself typechecked successfully with `npx tsc --noEmit --pretty false`, and `git diff --check` reported no whitespace errors.

## Failure analysis

### P0 — React hydration mismatch across multiple route families

The public marketing test failed first on `/help` with an uncaught React hydration error. The same error pattern appeared on authenticated routes such as `/dashboard`, `/staff`, and `/account/bookings`, which means the issue is not confined to one route component. The diagnostic points to differing server/client head output, including the injected logo link and charset metadata.

This is a release blocker because hydration failure forces client regeneration and can discard server-rendered state, create visible layout or content flashes, break event attachment, and mask route-specific defects. The smoke gate correctly treats the error as a hard failure instead of accepting a page that merely returns HTTP 200.

**Required remediation:** compare SSR and client head composition in `src/routes/__root.tsx` and the TanStack Start head/asset declarations. Ensure the same asset set and ordering are emitted on both sides; avoid browser-only branches, time-dependent values, and client-only head mutations during initial render. Add a focused regression test that loads representative public, dashboard, admin, staff, and account routes and fails on `pageerror` containing `Hydration failed`.

### P1 — Missing brand resource on tenant surfaces

The brand matrix failed on `/u/acme-studio` with `Failed to load resource: the server responded with a status of 404 ()`. The tenant page otherwise reached the brand assertion path, so this is likely a missing favicon, font, image, generated asset, or tenant-specific route resource rather than a complete page outage. The gate intentionally reports it because brand surfaces are part of the customer-facing product experience.

**Required remediation:** capture the failing request URL in the test’s `requestfailed`/response listener, identify the exact 404 asset, restore or remove the reference, and rerun both tenant brands across all child routes. Do not weaken the gate to ignore generic 404s.

### P1 — Production-style server is not a valid smoke target

The first attempt to start `npm run start:node` exited without listening. The built server response also previously exhibited the known Node SSR defect recorded in the repository’s release contract. The successful smoke run therefore used the Vite development server with a local environment mapping for the publishable Supabase key.

This is useful diagnostic evidence but is not equivalent to validating the production artifact. Before release, the same suite must run against the actual production-style server or the deployment image with the required self-hosted Supabase configuration. A release should not be considered validated solely because the dev server renders.

### P1 — Browser configuration was not portable

The existing Playwright configuration referenced `/chromium-1194/chrome-linux/chrome`, which did not exist in this sandbox. The gate could not launch until the configuration was updated to use the configured executable when supplied, otherwise `/usr/bin/chromium` when present, and the historical path as a final fallback. This is now handled in `playwright.config.ts`.

## Release-gate implementation changes

The following operational changes were made locally:

| File | Change |
|---|---|
| `tests/e2e/release-smoke.spec.ts` | Added a dedicated release matrix for public sitemap routes, curated public pages, 35 dashboard routes, 8 admin routes, four personas, anonymous redirects, role boundaries, and two branded tenants. The suite captures page errors and console errors. |
| `package.json` | Added `test:e2e:release-smoke` as the canonical invocation. |
| `playwright.config.ts` | Added portable local Chromium resolution while preserving CI-managed browser behavior. |
| `tests/scripts/run-release-sequence.ts` | Wired the smoke command into the governed visual-QA stage whenever `APP_URL` is available, after the capture matrix. |

The suite is deliberately non-fail-fast at the describe level so one broken surface does not suppress evidence from other user types. Authenticated routes still depend on the warm-up test generating the four storage states.

## Recommended release command

For a seeded non-production deployment, run the governed sequence with a production URL and sanitized environment:

```bash
APP_URL=https://<seeded-non-production-host> \
SUPABASE_URL=<redacted> \
SUPABASE_KEY=<redacted> \
npm run test:e2e:release-smoke
```

For local diagnosis, start the application with the correct SSR Supabase variable mapping and then run:

```bash
BASE_URL=http://127.0.0.1:8080 npm run test:e2e:release-smoke
```

The production gate must not use fake customer data, print secrets, or accept a missing seeded persona as a pass. If a required environment is unavailable, the release evidence should say `not_run` or `partial`, never `pass`.

## Exit criteria before promotion

1. The hydration mismatch is eliminated on representative public, dashboard, admin, staff, and customer routes.
2. The exact tenant-brand 404 request is fixed and the full two-tenant matrix passes.
3. The smoke suite passes against the production-style server, not only Vite development mode.
4. The governed release sequence records the smoke execution in its evidence artifact and produces a pass verdict.
5. The generated storage states and traces remain non-production artifacts and are excluded from commits unless the repository explicitly requires sanitized fixtures.

## Artifacts

The run generated Playwright screenshots, traces, and error contexts under `tests/.artifacts/results/`. The canonical test implementation is `tests/e2e/release-smoke.spec.ts`. These artifacts should be retained for triage but not committed indiscriminately because traces can contain environment-specific rendered content.
