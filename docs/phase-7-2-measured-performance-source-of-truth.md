# Phase 7.2 — Measured Performance Gates Source of Truth

**Contract:** `MEASURED_PERFORMANCE_CONTRACT_VERSION 7.2.0`  
**Scope:** TODO.md §7.2, “Measured performance gates”  
**Status:** Release evidence for production output under throttled mobile conditions

## Purpose

Phase 7.2 makes performance an observable product property rather than a claim. The gates measure clean production output under a pinned Moto G4 / Slow 4G profile, keep route budgets closed and auditable, require hydration to remain error-free, and ensure that failures are both reported and usable. The measured path is intentionally separate from the default unit audit: static contract checks run by default, while Playwright measurement is opt-in and serves the Cloudflare production output from `.output/public`.

> A fast interface that silently loses errors is not fast in practice. QUE measures the production artifact, reports what failed without leaking credentials, and gives the user a recoverable state instead of an endless skeleton.

## Contract map

| Rule | Closed guarantee | Proof surface |
|---|---|---|
| Route budgets | Exactly seven budget dimensions are allowed: first-screen JS, fonts, images, LCP, CLS, interaction, and hydration errors. The five pinned routes are `/`, `/auth`, `/dashboard`, `/dashboard/bookings`, and `/dashboard/inbox`; every route has a positive budget except `hydrationErrorsMax`, which must be exactly zero. | `src/lib/measured-performance.ts`, `tests/unit/measured-performance.test.ts` |
| Production artifact | Measurements target the clean Cloudflare output in `.output/public`, not a development server. The static server is zero-dependency and serves the built assets directly. | `tests/perf/measured-gates.spec.ts`, `npm run build` |
| Throttled profile | The measured browser profile uses Moto G4 emulation and Slow 4G conditions. Interaction and loading gates are evaluated per pinned route, not against an invented route set. | `tests/perf/measured-gates.spec.ts`, `THROTTLED_TEST_ROUTES` |
| Asset budgets | The pinned headroom budgets are 640KB first-screen JS, 1024KB fonts, and 128KB images. The acceptance evidence records the measured Cloudflare output within those limits. | `src/lib/measured-performance.ts`, `tests/perf/measured-gates.spec.ts` |
| Error reporting | The client reporter is `captureClientError`; it observes `window:error` and `unhandledrejection`; every event carries `project`, `release`, and `environment`; credential material such as tokens, passwords, secrets, API keys, and Supabase keys is forbidden. | `src/lib/measured-performance.ts`, `src/lib/sentry-init.ts`, `tests/unit/measured-performance.test.ts` |
| Failure UI | `WorkspaceErrorState` must expose a retry affordance, a `role="alert"` panel, and a `role="status"` state. HTTP 429 maps to the closed `quota` class. Safe client messages and redacted structured server logs are required through `messageForClient` and `logWorkspaceFailure`. | `src/components/workspace-error-state.tsx`, `src/lib/workspace-error.server.ts`, `src/lib/rate-limit.server.ts` |
| Inbox mutation | The non-idempotent inbox change reports failures with redacted context and is not silently retried. | `src/routes/_authenticated/dashboard.inbox.tsx`, `tests/unit/measured-performance.test.ts` |
| SSR limitation | The Node SSR preview defect caused by the upstream Vite `jsxDEV` transform is recorded explicitly. It does not invalidate client-side Cloudflare asset measurements, and the gate must not pretend the Node preview is healthy. | `src/lib/measured-performance.ts`, `tests/perf/measured-gates.spec.ts` |

## Operational and failure guarantees

The static contract rejects invented dimensions, missing route rows, non-zero hydration budgets, unknown error-reporting keys, and incomplete recovery tokens. The rate-limit path fails closed with HTTP 429 so the client classification pipeline reaches the visible quota recovery state. Server logging remains structured and redacted; raw credential material, database details, and stack traces do not become user-facing payloads.

The measured gate is intentionally opt-in because it starts a production static server and applies browser emulation. The default unit suite still audits the contract and source wiring on every release. This split keeps ordinary feedback fast while preserving a repeatable real-output performance check for release candidates.

## Release acceptance

Phase 7.2 is accepted only when:

1. `MEASURED_PERFORMANCE_CONTRACT_VERSION` remains `7.2.0` and TODO.md carries the R7.2 attribution above R7.1.
2. The seven budget dimensions and five throttled routes remain closed, complete, and valid.
3. The clean Cloudflare production output remains within the pinned JS, font, image, LCP, CLS, interaction, and zero-hydration-error budgets.
4. Error reporting observes both required browser failure events, includes only the required safe tags, and excludes every forbidden credential key.
5. Workspace failure UI retains retry, alert, status, quota classification, safe messaging, and structured redacted logging.
6. The measured Playwright gate remains opt-in as `npx playwright test tests/perf/measured-gates.spec.ts`.
7. The default unit suite, strict TypeScript compilation, production build, and whitespace validation pass.

## Evidence ownership

The authoritative contract is `src/lib/measured-performance.ts`. The default build-failing audit is `tests/unit/measured-performance.test.ts`. The production-output measurement is `tests/perf/measured-gates.spec.ts`. This document records the release guarantees and cannot authorize exceptions; any budget or telemetry change must update the typed contract, proof test, measured evidence, and TODO attribution together.
