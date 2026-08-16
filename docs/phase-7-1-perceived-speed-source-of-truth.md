# Phase 7.1 — Perceived Speed Source of Truth

**Contract:** `PERCEIVED_SPEED_CONTRACT_VERSION 7.1.0`  
**Scope:** TODO.md §7.1, “Perceived speed”  
**Status:** Release evidence for the QUE Prism Control workspace

## Purpose

Perceived speed in QUE is governed as an honesty contract rather than a synthetic benchmark. The shell and page structure must arrive before optional work, the first task must not wait on fonts or icons, heavy surfaces must be split behind the route shell, prefetching must follow user intent, queries must settle without churn, and the layout must remain stable while data and modules resolve.

> The first useful action is the performance boundary: QUE does not conceal optional work behind a skeleton, imply completion before the server settles, or spend mobile bandwidth on routes the user did not signal intent to visit.

## Contract map

| Rule | Closed guarantee | Proof surface |
|---|---|---|
| First-paint ordering | The phase order is `shell` → `structure` → `noncritical`. Route heads reject the noncritical token set: analytics scripts, decorative workspace classes, pulse-strip references, and `backdrop-blur`. Public analytics remains explicitly environment-gated rather than unconditional. | `src/lib/perceived-speed.ts`, `src/routes/__root.tsx`, authenticated route heads, `tests/unit/perceived-speed.test.ts` |
| Early type and logo | The first screen uses only self-hosted `Sora`, `Manrope`, and `JetBrains Mono`, with `font-display: swap`. The sanctioned first-viewport preload set contains exactly the QUE logo and the four governed font files, with a maximum of five entries. | `src/lib/perceived-speed.ts`, `src/lib/public-seo.ts`, `src/styles.css`, `public/que-logo.svg` |
| Code splitting | Analytics, calendar integrations, and the admin observability/backups panels load through `lazyRouteComponent`; route shells keep head, loader, search, error, and not-found boundaries inline. The HugeIcons map is dynamically imported so the first screen does not pay for every glyph. | `src/routes/_authenticated/dashboard.analytics.tsx`, `src/routes/_authenticated/dashboard.calendar.tsx`, `src/routes/_authenticated/root.tsx`, `src/components/icon.tsx` |
| Intent prefetching | Router preloading is `intent`-based. The seven-route allowlist covers likely workspace/account destinations only; admin, analytics, and integration deep views are closed out of prefetch hints. `IntentPrefetcher` renders the governed allowlist as an accessible hidden navigation surface. | `src/router.tsx`, `src/components/intent-prefetcher.tsx`, `src/lib/perceived-speed.ts` |
| Churn guards | Workspace stale time has a 30-second floor, refresh intervals remain in the 30–90-second band, refresh intervals cannot precede stale time, and the non-idempotent inbox change mutation has no automatic retry. Search filtering uses `useDeferredValue`. | `src/lib/perceived-speed.ts`, `src/routes/_authenticated/dashboard.inbox.tsx`, Phase 5.1/5.2 refresh validators |
| Layout stability | Workspace skeletons use the reserved `SKELETON_CLASS_FAMILY`; authenticated-route images are lazy; workspace content stays sharp. Blur is closed to the sanctioned public/marketing/aurora selector set and cannot spread into operational content surfaces. | `src/lib/perceived-speed.ts`, `src/styles.css`, authenticated route components |

## Operational and failure guarantees

This contract is static and build-failing. It does not make network calls and does not replace runtime authorization or data contracts. The audit reads the actual source files and validates both positive and negative probes so a future route cannot silently relax the performance boundary.

The contract also preserves user-visible truth. A code-split surface may defer its heavy body, but its route shell retains the metadata, loader, error, and not-found boundaries needed to explain the current state. A stale query may refresh within the governed band, but it cannot churn below the floor. The inbox change mutation is intentionally not retried because duplicate persistence would be worse than an explicit recoverable failure.

## Release acceptance

Phase 7.1 is accepted only when the following remain true:

1. `PERCEIVED_SPEED_CONTRACT_VERSION` remains `7.1.0`, and TODO.md carries the R7.1 attribution.
2. All ten noncritical head tokens are represented by the closed contract and absent from workspace route head fragments.
3. The three self-hosted font families and five sanctioned preload entries remain exact.
4. All three heavy split surfaces remain lazy, and their route shells remain structurally small.
5. The intent prefetch allowlist remains closed to seven routes and never includes admin, analytics, or integrations paths.
6. Refresh and stale-time validators reject sub-floor, over-ceiling, and inverted configurations; the inbox mutation remains no-retry.
7. Skeletons, lazy images, and blur selectors remain within their reserved families.
8. The focused audit, complete unit suite, strict TypeScript compilation, production build, and whitespace validation pass.

## Evidence ownership

The authoritative implementation is `src/lib/perceived-speed.ts`. The build-failing audit is `tests/unit/perceived-speed.test.ts`. This document records the release contract but does not authorize exceptions. Any future exception must be represented as a typed contract change, a proof artifact, and a corresponding TODO attribution before it can ship.
