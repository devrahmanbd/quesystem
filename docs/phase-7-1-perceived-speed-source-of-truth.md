# Phase 7.1 — Perceived Speed Source of Truth

**Contract:** `PERCEIVED_SPEED_CONTRACT_VERSION 7.1.0`  
**Scope:** Maintained source contract; current certification is governed by TODO.md RG-5 and the PLAN execution ledger.
**Status:** Engineering evidence only; this document is not production deployment evidence.

## Purpose

Perceived speed in QUE is governed as an honesty contract rather than a synthetic benchmark. The shell and page structure must arrive before optional work, the first task must not wait on fonts or icons, heavy surfaces must be split behind the route shell, prefetching must follow user intent, queries must settle without churn, and the layout must remain stable while data and modules resolve.

> The first useful action is the performance boundary: QUE does not conceal optional work behind a skeleton, imply completion before the server settles, or spend mobile bandwidth on routes the user did not signal intent to visit.

## Contract map

| Rule | Closed guarantee | Proof surface |
|---|---|---|
| First-paint ordering | The phase order is `shell` → `structure` → `noncritical`. Route heads reject the noncritical token set: analytics scripts, decorative workspace classes, pulse-strip references, and `backdrop-blur`. Public analytics remains explicitly environment-gated rather than unconditional. | `src/lib/perceived-speed.ts`, `src/routes/__root.tsx`, authenticated route heads, `tests/unit/perceived-speed.test.ts` |
| Early type and logo | The first screen uses only self-hosted `Sora`, `Manrope`, and `JetBrains Mono`, with `font-display: swap`. The sanctioned first-viewport preload set contains exactly four governed font files. The QUE mark is inline SVG and is deliberately not preloaded, avoiding an unused-resource warning. | `src/lib/perceived-speed.ts`, `src/lib/public-seo.ts`, `src/styles.css` |
| Code splitting | Analytics, calendar integrations, and the admin observability/backups panels load through `lazyRouteComponent`; route shells keep head, loader, search, error, and not-found boundaries inline. The HugeIcons map is dynamically imported so the first screen does not pay for every glyph. | `src/routes/_authenticated/dashboard.analytics.tsx`, `src/routes/_authenticated/dashboard.calendar.tsx`, `src/routes/_authenticated/root.tsx`, `src/components/icon.tsx` |
| Intent prefetching | Router preloading is `intent`-based. The seven-route allowlist covers likely workspace/account destinations only; admin, analytics, and integration deep views are closed out of prefetch hints. `IntentPrefetcher` renders the governed allowlist as an accessible hidden navigation surface. | `src/router.tsx`, `src/components/intent-prefetcher.tsx`, `src/lib/perceived-speed.ts` |
| Churn guards | Workspace stale time has a 30-second floor, refresh intervals remain in the 30–90-second band, refresh intervals cannot precede stale time, and the non-idempotent inbox change mutation has no automatic retry. Search filtering uses `useDeferredValue`. | `src/lib/perceived-speed.ts`, `src/routes/_authenticated/dashboard.inbox.tsx`, Phase 5.1/5.2 refresh validators |
| Layout stability | Workspace skeletons use the reserved `SKELETON_CLASS_FAMILY`; authenticated-route images are lazy; workspace content stays sharp. Blur is closed to the sanctioned public/marketing/aurora selector set and cannot spread into operational content surfaces. | `src/lib/perceived-speed.ts`, `src/styles.css`, authenticated route components |

## Operational and failure guarantees

This contract is static and build-failing. It does not make network calls and does not replace runtime authorization or data contracts. The audit reads the actual source files and validates both positive and negative probes so a future route cannot silently relax the performance boundary.

The contract also preserves user-visible truth. A code-split surface may defer its heavy body, but its route shell retains the metadata, loader, error, and not-found boundaries needed to explain the current state. A stale query may refresh within the governed band, but it cannot churn below the floor. The inbox change mutation is intentionally not retried because duplicate persistence would be worse than an explicit recoverable failure.

## Certification posture

This contract describes a maintained source boundary. It does not claim historic Phase 7.1 delivery, production deployment, or full release acceptance. Current candidate certification remains **NO-GO** until TODO.md RG-5 and the release evidence requirements in `docs/PLAN-RECONCILIATION-AND-EXECUTION-LEDGER-2026-08-26.md` are satisfied.

1. `PERCEIVED_SPEED_CONTRACT_VERSION` remains `7.1.0`, and the current RG-5 static-contract reconciliation item remains explicit.
2. All ten noncritical head tokens are represented by the closed contract and absent from workspace route head fragments.
3. The three self-hosted font families and four sanctioned font preload entries remain exact; the inline QUE mark stays out of preloads.
4. All three heavy split surfaces remain lazy, and their route shells remain structurally small.
5. The intent prefetch allowlist remains closed to seven routes and never includes admin, analytics, or integrations paths.
6. Refresh and stale-time validators reject sub-floor, over-ceiling, and inverted configurations; the inbox mutation remains no-retry.
7. Skeletons, lazy images, and blur selectors remain within their reserved families.
8. The focused audit, complete unit suite, strict TypeScript compilation, production build, and whitespace validation pass.

## Evidence ownership

The authoritative implementation is `src/lib/perceived-speed.ts`. The build-failing audit is `tests/unit/perceived-speed.test.ts`. This document records a source contract but does not authorize exceptions or deployment. Any future exception must be represented as a typed contract change, a proof artifact, and a current release-ledger decision before it can ship.
