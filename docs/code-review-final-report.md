# QUE — Final Comprehensive Code Review

**Review scope:** TODO.md-driven recovery work through Phases 1–10, including the Prism Control contracts, execution routes, state integrity, perceived and measured performance, accessibility and trust gates, visual QA, release sequencing, and launch readiness.

**Review posture:** This review evaluates implementation quality and release truthfulness rather than treating passing unit tests as proof of production readiness. The repository is materially stronger than a thin prototype: it has typed contracts, failure semantics, privacy boundaries, evidence generation, and a fail-closed launch constitution. The review also identifies the remaining conditions that prevent a responsible production launch.

## Executive decision

> **Decision: NOT READY TO LAUNCH.** The implementation is **release-candidate quality for controlled staging**, but the release constitution correctly reports `partial` rather than `sealed`. Four of six launch doors remain closed because required seeded visual, verification, and release-sequence evidence is absent. This is an operational readiness blocker, not a cosmetic documentation issue.

The most important positive conclusion is that the system does not currently fake readiness. `tests/.artifacts/release-readiness.json` reports `verdict: partial`, `closedDoors: 4`, and `sealedAt: null`. That behavior matches the Phase 10 constitution: a release may be sealed only when every door is open, while missing live evidence must remain explicitly closed. This is the correct safety posture for a booking product where incorrect release evidence could create customer-facing scheduling and trust failures.

| Area | Assessment | Release implication |
|---|---|---|
| Architecture and authority boundaries | Strong | `/root`, `/dashboard`, and `/account` separation is explicit and contract-tested. Continue staging validation. |
| Security and privacy | Strong with operational caveats | Authenticated metrics and PII-redacted evidence are positive. Complete live rotation, restore, and alert-path proofs before production. |
| Reliability and failure handling | Strong contract design; incomplete live proof | Typed failure states, rate-limit semantics, and redacted logs are present. Durable instrumentation remains incomplete. |
| Performance | Passing current declared budgets, but too close to the ceiling | The 579.9 KB index bundle is under the 640 KB budget but leaves little mobile headroom. Treat as a prioritized optimization, not a launch waiver. |
| Documentation alignment | Mostly honest; one measurable drift found | TODO and source-of-truth contracts are coherent, but the R7.2 artifact claims 568 KB while the current output is 579,895 bytes. Re-measure and update the artifact. |
| Launch readiness | Partial | Do not promote until all six doors are open and the release sequence produces a sealed record. |

## Findings by priority

### P0 — Production launch is blocked by incomplete release evidence

**Evidence.** The generated readiness record reports four closed doors. The Phase 10 source-of-truth says the missing classes include seeded visual evidence, the verification register, and the release-sequence record. The operational guide also retains unchecked procedures for manual backup upload and SHA-256 verification, Prometheus scrape validation, Sentry test-event delivery, Grafana verification, tagged rollout/dry-run/backup/deploy, and a full staging restore.

**Why it matters.** A booking SaaS cannot responsibly claim launch readiness from static contract tests alone. The contracts prove that the release process can reject bad evidence; they do not prove that the self-hosted observability stack, restore path, dashboards, or production-like visual states work together in a live environment.

**Required action.** Generate the non-production seeded evidence using the documented reset-and-reseed flow. Capture the redacted visual matrix, create the verification register, execute the eleven-stage release sequence, validate the Alertmanager sink against the live mock payload, verify the authenticated metrics path, and perform a full restore into staging. Rerun the launch assembler and require a `sealed` verdict before promotion.

**Owner and exit criterion:** Release engineering; `tests/.artifacts/release-readiness.json` has `verdict: sealed`, `closedDoors: 0`, non-null `sealedAt`, and a deterministic `que-seal-xxxxxxxx` value.

### P1 — Observability exposes sanctioned zero-value stubs instead of live counters

**Evidence.** `src/routes/api/public/metrics.ts` emits `que_rate_limit_hits_total`, `que_cache_operations_total`, `que_supabase_rpc_duration_seconds`, and Alertmanager webhook counters as zero-valued series. The source comments explicitly state that rate-limit middleware, Redis cache operations, database-call timing, and durable webhook counters are not yet wired to the metrics endpoint.

**Why it matters.** The metric names look operationally complete while the values cannot describe actual traffic. A dashboard built on these series could show zero rate-limit hits, zero cache activity, zero RPC latency, and zero webhook activity during an incident. That is worse than a missing metric if operators interpret the series as authoritative.

**Required action.** Either wire each metric to the actual producer or rename the exposed series to make their synthetic status impossible to mistake for production telemetry. Prefer a small shared metrics registry with monotonic counters and bounded labels. Persist or export webhook acceptance/rejection counters in the same observability path used by the scrape endpoint. Add an integration test that sends one accepted and one rejected webhook, triggers one rate-limit response, performs one cache hit/miss, and executes a representative Supabase call; assert non-zero, label-safe values.

**Owner and exit criterion:** Platform/observability; no sanctioned production metric remains a hard-coded zero except a documented empty-state metric whose producer is demonstrably inactive.

### P1 — The production client bundle is large and the measured artifact has drifted

**Evidence.** The current production output contains `index-MO86CBsE.js` at 579,895 bytes, `styles-C3aHAu5f.css` at 271,394 bytes, `markdown-tjKOEBfc.js` at 229,100 bytes, and `client-BfeB8UQU.js` at 208,438 bytes. The measured-performance contract permits a 640 KB first-screen JS budget, so the current index bundle passes but leaves approximately 60 KB of headroom. The R7.2 TODO/source-of-truth text records an earlier 568 KB measurement.

**Why it matters.** Passing a generous ceiling is not the same as demonstrating the stated speed advantage over open-source alternatives. Under Moto G4/Slow-4G conditions, a large common chunk delays the first useful interaction and makes every route pay for code that may not be needed. The 11,000-byte drift from the documented measurement also weakens evidence reproducibility.

**Required action.** Re-run the measured gate from a clean production build and update the R7.2 evidence with the exact artifact hash and byte counts. Then produce a bundle graph and split the common client by route responsibility. Prioritize markdown/editor tooling and analytics code that is not required for the first paint. Set a warning threshold below the hard gate, for example 512 KB, so growth is detected before the 640 KB ceiling. The final optimization should be verified against interaction and hydration gates, not only file size.

**Owner and exit criterion:** Frontend performance; common index chunk is below the warning threshold, the measured artifact and documentation agree, and the throttled interaction gate remains green.

### P2 — Analytics dynamic import/code-splitting warning is not yet resolved

**Evidence.** The production build reports an `inlineDynamicImports`/code-splitting warning. The generated server router contains a dynamic import for the analytics module, while `src/lib/analytics.ts` is a browser-side module with module-scope consent initialization, local-storage access, event buffering, and beacon/fetch delivery. The warning indicates that at least one build target cannot preserve the intended split, so the import boundary is not a reliable performance guarantee.

**Why it matters.** Analytics must not become a critical-path dependency for booking or workspace interaction. An ineffective dynamic import can either keep analytics in the common bundle or create a confusing server/client boundary that is difficult to reason about during SSR and hydration.

**Required action.** Make the boundary explicit: keep browser analytics in a client-only module, load it from the post-hydration instrumentation path, and ensure the route/server function layer does not import that module transitively. If page-view tracking is required globally, use a small synchronous queue adapter and dynamically import the transport implementation after the first interactive frame. Add a build assertion that the analytics transport is absent from the common index chunk and a browser test that consent-denied users never send events.

**Owner and exit criterion:** Frontend/platform; the build is warning-free for this boundary, analytics is absent from the initial common chunk, SSR does not evaluate browser storage code, and consent behavior remains covered.

### P2 — Build warning debt should be removed before the next release train

**Evidence.** Production output repeatedly warns that `createServerFn().inputValidator()` is deprecated. The warning appears across multiple server-function modules, including builder, forms-builder, CMS, companies, domain, and related routes. Route generation also reports helper-file and dotted-parameter warnings. These warnings do not currently fail the build.

**Why it matters.** This is centralized framework migration debt, not harmless noise. A future TanStack/Vite upgrade can turn the warnings into compile failures or alter validation behavior. Route-generation warnings also make it harder to distinguish intentional route behavior from files that are accidentally being considered route modules.

**Required action.** Introduce the supported validator API behind a small typed migration pattern, migrate modules in batches, and remove the deprecated calls. Add a CI warning budget that fails on new framework deprecations. Rename or relocate route helpers so route generation has an unambiguous input set, and document any intentional dotted route parameters in the route contract.

**Owner and exit criterion:** Application platform; production build emits no deprecation or route-generation warnings, or each remaining warning is explicitly allowlisted with an owner and removal issue.

### P2 — Measured performance and release sequence are opt-in rather than default CI gates

**Evidence.** The repository’s normal scripts run the unit/type/build checks, while `tests/perf/measured-gates.spec.ts` is invoked separately with Playwright. The Phase 7.2 contract intentionally documents this as opt-in because it starts servers and uses throttled browser emulation.

**Why it matters.** The opt-in design is reasonable for local iteration, but it creates a process risk: a merge can be green while the production-output budget, hydration behavior, and throttled interaction gates were not run. This is especially important after bundle changes.

**Required action.** Keep the fast default suite, but add a required CI release job that runs the measured gate on every release candidate and on changes touching routes, shared UI, styling, analytics, build configuration, or dependencies. Persist the output artifact, build hash, browser profile, and exact asset sizes. The launch assembler should refuse a release-sequence record whose measured-performance evidence is older than the candidate commit.

**Owner and exit criterion:** CI/release engineering; every release candidate has a candidate-matched measured gate artifact and a release sequence that consumes it.

### P3 — Known Node SSR preview defect remains an operational limitation

**Evidence.** The measured-performance contract records a pre-existing upstream Vite `jsxDEV` transform defect that prevents the Node SSR preview from starting, while the Cloudflare production output remains measurable.

**Why it matters.** The system can validate the Cloudflare/static output, but the alternate Node SSR preview is not an interchangeable local verification path. Operators may accidentally believe both runtimes have been exercised when only one has.

**Required action.** Keep the defect explicitly recorded, pin the affected toolchain behavior, and add a runtime matrix showing which checks are valid for Cloudflare output versus Node SSR. Revisit after the relevant Vite/TanStack upgrade. Do not silently remove the limitation from release evidence.

## Architecture and security assessment

The authority model is one of the strongest parts of the recovery work. The code and contracts separate root administration, authenticated workspace operations, and account-level behavior rather than relying on visual navigation alone. State-integrity and execution-route artifacts make the intended product advantage testable. HMAC-signed access codes, fail-closed rate limiting, server-side authorization boundaries, and explicit PII-redaction rules are appropriate foundations for a booking system.

The public metrics route is also correctly protected by a bearer token loaded from platform observability configuration. That is a positive finding, but it increases the importance of secret rotation and scrape-path evidence because the endpoint exposes tenant/platform operational aggregates. Keep the metrics token out of logs, redact authorization failures consistently, rate-limit scrape abuse, and validate the route through the self-hosted Prometheus configuration rather than only through unit tests.

The most important security limitation is not an obvious authorization bypass found in this pass; it is incomplete live proof around backup, restore, secret rotation, and telemetry. Those procedures must be executed in staging and recorded with redacted evidence before the product is called production-ready.

## Documentation alignment

The 23-contract Phase 10 registry and the source-of-truth documents are internally coherent. They explicitly describe fail-closed behavior, closed evidence doors, privacy rejection, deterministic sealing, TODO completeness, and the distinction between `partial` and `sealed`. The repository has documentation for the interaction contract, decision deck, staff flow view, state integrity, execution routes, perceived speed, measured performance, accessibility/trust, visual test environment, visual QA, release sequence, and launch readiness.

The material alignment defect is numerical rather than conceptual: the R7.2 evidence says the index bundle was 568 KB, while this review’s current production output is 579,895 bytes. The documentation should be regenerated from the exact candidate commit and should include an artifact hash, compression convention, and measurement command. The source-of-truth must describe the current release candidate, not a previous build.

## Recommended remediation sequence

| Order | Work | Reason |
|---:|---|---|
| 1 | Generate all missing non-production evidence and execute the release sequence | This is the direct P0 launch blocker. |
| 2 | Wire real observability counters and validate the live Alertmanager-to-metrics path | Prevents false operational confidence. |
| 3 | Re-measure and split the common client bundle; move analytics off the critical path | Protects mobile interaction and restores evidence accuracy. |
| 4 | Migrate deprecated server-function validators and clean route-generation warnings | Reduces upgrade and release noise risk. |
| 5 | Make measured gates required for release candidates and bind artifacts to the candidate commit | Prevents green-but-unmeasured releases. |
| 6 | Re-run the launch assembler and promote only on a sealed verdict | Converts the recovery work into an auditable release decision. |

## Final assessment

QUE has completed the difficult contract-building portion of the recovery plan. The implementation demonstrates mature instincts: it distinguishes evidence from assertion, models failure states, protects sensitive evidence, and refuses to seal a release when live proof is absent. That is a credible foundation for a serious startup product.

It is not yet ready to ship as a production release. The remaining work is concentrated and actionable: close the four operational evidence doors, replace zero-value observability placeholders with real producers, reduce and re-measure the common client bundle, resolve the analytics split warning, and remove build-warning debt. Once those conditions are satisfied and the release assembler reports `sealed`, the codebase will have a defensible launch posture rather than merely a large collection of completed contracts.

## References

[1]: `TODO.md` — master recovery plan and requirement source.
[2]: `src/lib/release-readiness.ts` — Phase 10 launch constitution and six-door seal logic.
[3]: `src/lib/release-sequence.ts` — eleven-stage release validation pipeline.
[4]: `tests/.artifacts/release-readiness.json` — current objective readiness result (`partial`, four closed doors).
[5]: `src/routes/api/public/metrics.ts` — authenticated metrics route and current instrumentation placeholders.
[6]: `src/lib/measured-performance.ts` — route performance budgets and validation contract.
[7]: `tests/perf/measured-gates.spec.ts` — production-output performance gate.
[8]: `src/lib/analytics.ts` — browser analytics, consent, buffering, and transport behavior.
[9]: `docs/phase-10-launch-readiness-source-of-truth.md` — launch constitution documentation.
[10]: `docs/phase-7-2-measured-performance-source-of-truth.md` — measured performance evidence and R7.2 claims.
[11]: `docs/phase-9-3-release-sequence-source-of-truth.md` — release sequence contract.
[12]: `docs/SUPER_ADMIN_GUIDE.md` — operational runbooks and pending manual verification steps.
