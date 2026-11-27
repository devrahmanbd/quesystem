# Handoff — Muse

**Agent:** Muse (sole writer of this file; every agent may read it).
**Branch:** `muse-on-backend` · **Common baseline:** `afb7fb82b80f672dcd2c9e3913590a825cba76e7`
**Scope declaration:** `.scope/muse.json` (selected explicitly via
`SCOPE_DECLARATION=.scope/muse.json bun run check:scope`).
**Last updated:** 2026-11-27.

> The per-agent convention is **not fully operational yet**: this file and
> `.scope/muse.json` are Muse's half. `docs/handoffs/codex.md`,
> `docs/handoffs/antigravity.md`, `.scope/codex.json` and
> `.scope/antigravity.json` are their owners' to create, and the branches
> still have to be integrated. Nothing here claims otherwise.
>
> Phase 01 is **not cleared, not merged and not deployed**. `main` remains
> at the baseline. The release gate is **NOT CLEARED**.

## Branch state

| Commit | What |
|---|---|
| `afb7fb82` | Common baseline (visual source-of-truth reconciliation merge) |
| `1cfa2d24` | Assurance B — testing-baseline record (docs-only: regression-ledger F-1 entry + scope declaration) |
| `b76874fe` | Assurance A — disposable-DB assurance proofs (DST, rollback-state, true concurrency) |
| `8bba59ed` | Browser verification — TM-1/TM-2/TM-3, sign-in fixture, failure traces |
| `22294500` | Observability — server-error correlation context, redaction, prepared alert rules + dashboard |
| `fdd7f3bd` | Per-agent scope declarations — `SCOPE_DECLARATION` support in the scope guard + tests, `.scope/muse.json`, this handoff |
| *(the follow-up commit)* | This handoff's verification record (§Verification) — a commit cannot contain its own SHA, so the tooling commit's SHA and results are recorded by the commit after it; that commit changes only this file's text |

## Phase 01 results (summary; detail in the evidence below)

- **Assurance A (database behavior).** `test:db:core` baseline reproduced
  exactly (143 applied / 11 identical known failures / 5 proofs), then
  extended to **7 proofs**. New proofs, each with negative controls:
  DST-at-admission (America/Toronto spring-forward and fall-back,
  America/Vancouver — 8/8); **rollback state-after-failure** RS-0…RS-7 —
  seven fault classes verified fingerprint-identical afterward (13/13);
  **true parallel-session concurrency** behind an advisory-lock starting
  gun — 20-way admission race → exactly 1 admitted; 2-way waitlist-offer
  race → exactly 1 offer; 6 identical concurrent submissions → 1 booking
  (`CONCURRENCY_OK`). The older sequential-call proofs are no longer
  described as races.
- **Assurance B (testing baseline).** Canonical suite at the baseline:
  **3,678 passed / 1 failed / 9 skipped** (264 files); composition
  **probe 119 · behavioral 114 · mock 23 · other 8**; tsc site set
  byte-identical to the pre-merge tree (**176 sites / 44 files**); build
  exit 0; fingerprint probe: all **11 Core migrations still NOT-APPLIED**
  on staging, staging counts unchanged. Behavioral strengthening: **none
  landed** — four candidate seams were examined and each was already
  behaviorally covered; no tests were invented to raise the count.
- **Browser verification.** Tenant isolation is **PROVEN at the browser
  layer** for every surface whose assertions can execute; no cross-tenant
  exposure was observed anywhere. TM-1 (shared sign-in fixture,
  `tests/e2e/fixtures/auth.ts`), TM-2 (env-based Supabase config replacing
  the hardcoded dead host), TM-3 (embed specs rewritten as a 410
  retirement contract) are done; the Bombadil entry was corrected
  (keep-and-correct). Per-file results: cross-tenant-booking **2/0/1**,
  embed-booking **4/0/0**, cross-tenant **15/1/0** (the 1 = known CX-1
  canonical gap), contact-submission **6/0/1**, public-booking-smoke
  **1/0/0**, rbac **19/1/1** (the 1 = super_admin seed gap),
  rls-regression **15/6/0** (the 6 are KNOWN-DIVERGENT, §below),
  personas **33/15** on re-run (failures classified in the evidence).
- **Failure traces: 2 of 6 end-to-end.** Malformed server-function call →
  500 → journal → GlitchTip issue #177 with exactly-once intact;
  book-page hydration error → `platform_errors` row carrying
  `context.kind="hydration"` (first live proof on a serving build).
  Partial: auth failure (recorded only in GoTrue's log silo); DB failure
  (proven in the disposable DB only). **Silent: authorization denials and
  404s leave no record anywhere.**
- **Observability.** Every server error now carries a per-error
  **correlation UUID** — in the middleware journal line, as
  `tags.correlation_id` in the GlitchTip payload, and as
  `context.correlation_id` on the `platform_errors` fallback row — plus
  `environment`, behind a hard redaction boundary
  (`sanitizeErrorContext`; tests assert 15 forbidden substrings appear in
  neither sink). Final-tree suite: **3,695 passed / 1 failed / 9 skipped**
  (266 files; the +17 tests are this stream's).

## Unresolved findings — do not read any of these as completed

- **DST-A (defect, UNRESOLVED).** Admission accepts instants discovery
  never offers: on the Toronto fall-back day it admitted the non-offered
  01:30 EDT instant (discovery offers 01:30 once, as EST), and on an
  ordinary day it admitted an off-grid 12:07 start. The evaluator checks
  arithmetic availability, not membership in the offered slot set.
  Same-instant double-booking remains impossible. No fix was written —
  the disposition is an owner decision (handoff H-3); a fix would need a
  migration, separately authorized. Pinned as executable reproductions
  DA-4/DA-5 in `docs/regressions.md`.
- **F-1 (UNRESOLVED).** The visual reconciliation merge removed the
  `aria-label="Locations table"` string a containment contract test pins.
  Whether the underlying **rendered** containment behavior survived is
  NOT ESTABLISHED. The pin was deliberately **not** restored from source
  text. Codex must verify the rendered behavior (handoff H-1).
- **Seed-data limitations (exact).** Beam Co has a service but **no
  booking-accepting provider**, so the post-booking dashboard-isolation
  assertions cannot execute — the spec is annotated and runs **2/0/1**
  with that reason. Seed `customer-a` holds a workspace context, breaking
  the customer persona premise. `super@test.lovable.dev` has **no
  `user_roles` row** (the rbac 19/1/1 failure). Repairs are handoff H-2.
- **TM-4.** One `/_tanstack` test passes only vacuously on a 404;
  transport rot in that spec family needs a maintenance pass.
- **Known-divergent, deliberately not edited:** rls-regression **BE-1 ×4
  + BE-2 + one `form_id` spec defect** (15/6/0) — BE-1 is a spec-vs-chain
  conflict awaiting the owner's ruling under OD3, not staging lag;
  **CX-1** (home page canonical-link gap) accounts for the cross-tenant
  15/1/0 failure.
- **Release attribution: ABSENT.** No runtime release signal exists
  anywhere in the codebase; error events omit `release` deliberately and
  a test pins the absence. Owner action: stamp a release identifier at
  deploy time (handoff H-5).
- **Live observability snapshot: BLOCKED this phase** (owner instruction:
  no external-access work). Last verified state is **2026-11-26** —
  metrics OBSERVED, GlitchTip OBSERVED, logs OBSERVED, alerts NOT
  OBSERVED — and is **not current**. The correlation id's live end-to-end
  join is likewise unproven; it is proven by unit tests only.
- **CI: last verified 2026-11-26, NOT re-queried this phase.** Actions
  disabled at repo level; stale Deploy runs **44725151608** and
  **44726677856** still queued — they must be cancelled **before**
  Actions is re-enabled (the repo has no GitHub Environments, so
  `deploy.yml`'s `environment: production` is not an approval gate).
- **Prepared, NOT installed:** `ops/prometheus/que-alerts.yml` (20 rules,
  only snapshot-verified series, `promtool check rules` SUCCESS) and
  `ops/grafana/que-backend-observability.json` (14 panels, JSON-valid).
  No QUE alert rule exists in any running Prometheus and no QUE dashboard
  in any Grafana. Audit note: the pre-existing in-repo
  `QueHighErrorRate`/latency rules reference `http_requests_total`, a
  series the app has never emitted — they can never fire; both existing
  Grafana files are identical stubs over the same non-existent series.

## Evidence

Workspace reports (external evidence, outside the repo):
`~/workspace/que-core-first/phase01-assurance/report.md` (phase report,
items 1–9) with `db-assurance.md`, `testing-baseline.md`,
`browser-failure-traces.md`, `observability.md`; PVL stage:
`~/workspace/que-core-first/pvl/report.md`.

In-repo: `docs/regressions.md` (DST-A pins DA-4/DA-5, F-1 entry),
`tests/security/dst-admission.local.sql`,
`tests/security/rollback-state.local.sql`,
`scripts/run-assurance-concurrency-disposable.sh`,
`tests/e2e/fixtures/auth.ts`, `ops/prometheus/que-alerts.yml`,
`ops/grafana/que-backend-observability.json`,
`src/lib/adapters/errors.ts`, `src/lib/unhandled-error.server.ts`.

## Handoff entries

A handoff is a request, **not permission**: it does not authorize
applying migrations, changing staging or production, installing live
alert rules, merging, deploying, or resolving owner decisions. Codex
records acknowledgment in `docs/handoffs/codex.md` — his file, not this
one.

### H-1 → Codex — Verify the Locations containment against rendered behavior (F-1)
- **Requested action:** Determine, from the rendered product (browser
  test, harness run, or screenshot evidence), whether the Locations
  table still keeps its width local to its own keyboard-focusable
  horizontal scroller after the visual reconciliation merge rewrote the
  route; if the behavior regressed, fix it on the frontend branch.
- **Reason / finding:** The unit contract test pinned the source string
  `aria-label="Locations table"`; the merge removed the string, so the
  pin fails (the suite's 1 failure) — but a source-text pin cannot
  establish whether the layout behavior survived.
- **Acceptance criteria:** Rendered-behavior evidence (passing browser
  test or equivalent) that the containment holds, or a frontend fix with
  that evidence; the regression-ledger F-1 entry updated with the
  outcome.
- **Constraints / authorization:** Do **not** restore the source-text pin
  as the fix. Frontend surface is Codex's; no authorization needed for
  inspection, a fix lands on Codex's branch under his own declaration.
- **Status:** PENDING

### H-2 → Codex — Repair the seed-data gaps blocking browser assertions
- **Requested action:** Give Beam Co a booking-accepting provider;
  remove the workspace context from seed `customer-a` (or replace it
  with a true customer-only persona); add the missing `user_roles` row
  for `super@test.lovable.dev`.
- **Reason / finding:** Measured live in the Browser stream: the
  post-booking dashboard-isolation assertions cannot execute without a
  tenant-B booking path (spec annotated, 2/0/1); the customer persona
  premise is broken by the workspace context; rbac runs 19/1/1 on the
  missing role row.
- **Acceptance criteria:** The annotated skip executes and passes; the
  customer persona run reflects a customer-only account; rbac reaches
  20/0/1-or-better with the role row present.
- **Constraints / authorization:** Seed/fixture data only — no product
  behavior changes; staging seed changes follow the existing seed
  ownership (owner decision on record: do not reset seed passwords).
- **Status:** PENDING

### H-3 → Owner — DST-A disposition
- **Requested action:** Decide whether admission must reject instants
  that discovery never offers (off-grid starts; the non-offered
  repeated-hour instant on fall-back days).
- **Reason / finding:** DST-A, above — phantom local times are bookable
  today; absolute-time double-booking is not possible. Reproductions
  pinned as DA-4/DA-5 in `docs/regressions.md`.
- **Acceptance criteria:** A recorded pick (enforce offered-set
  membership / accept arithmetic availability / scoped exception). A fix
  would need a migration and is **not** authorized by this handoff.
- **Constraints / authorization:** Owner decision; implementation, if
  chosen, is separately scoped and authorized.
- **Status:** PENDING

### H-4 → Owner — Install authorization for the prepared observability artifacts
- **Requested action:** Authorize installing
  `ops/prometheus/que-alerts.yml` into the deploy Prometheus and
  importing `ops/grafana/que-backend-observability.json`, or defer.
- **Reason / finding:** Both are prepared and validated in-repo
  (promtool SUCCESS; JSON-valid) and reference only series verified to
  flow; QUE still has zero live alert rules and no dashboard. The
  pre-existing in-repo rules over the never-emitted
  `http_requests_total` should be retired in the same pass.
- **Acceptance criteria:** A recorded authorize/defer decision; if
  authorized, a post-install snapshot showing the rules loaded and the
  dashboard present.
- **Constraints / authorization:** Live infrastructure change — requires
  explicit owner authorization; this handoff is not it.
- **Status:** PENDING

### H-5 → Owner — Release stamping for error attribution
- **Requested action:** Decide the deploy-time release identifier
  (format contract `SENTRY_RELEASE_RE` already exists) and have the
  build/deploy stamp it, so error events can carry `release`.
- **Reason / finding:** No runtime release signal exists; the adapter
  omits the field deliberately and a test pins the absence. Until
  stamped, errors cannot be attributed to a deployment.
- **Acceptance criteria:** A recorded decision and a serving build whose
  error events carry the stamped release.
- **Constraints / authorization:** Touches the deploy path — owner
  authorization required; no production deploy is authorized by this
  handoff.
- **Status:** PENDING

### H-6 → Owner — Migration apply (OD3) and the BE-1 ruling
- **Requested action:** Approve (or defer) applying the 11 apply-ready
  Core migrations to staging, and rule on BE-1 (recommended: accept the
  chain's deliberate anon-EXECUTE tradeoff and route the 4 spec tests to
  test maintenance).
- **Reason / finding:** Release gates 1, 2, 4, 5 are conditional on this
  apply; the fingerprint probe still reports all 11 NOT-APPLIED. BE-1's
  divergent spec tests (rls-regression 15/6/0) cannot be resolved
  honestly without the ruling.
- **Acceptance criteria:** A recorded apply/defer decision and a BE-1
  ruling; if applied, the OD3 pass criteria run and reported.
- **Constraints / authorization:** Staging migration application requires
  explicit owner authorization; production is out of scope entirely.
- **Status:** PENDING

### H-7 → Owner — CI restoration sequence (OD2)
- **Requested action:** Cancel stale Deploy runs **44725151608** and
  **44726677856** first, then re-enable GitHub Actions and verify with a
  Smoke dispatch reaching a runner.
- **Reason / finding:** Last verified 2026-11-26: Actions disabled at
  repo level; the two queued Deploy dispatches could deploy to
  production unapproved if Actions is re-enabled first (no GitHub
  Environments exist).
- **Acceptance criteria:** Both runs cancelled (verified), Actions
  re-enabled, Smoke run reaches a runner.
- **Constraints / authorization:** Owner performs or authorizes each
  step in that order; not re-queried during Phase 01.
- **Status:** PENDING

## Outstanding owner decisions (register)

DST-A disposition (H-3) · migration apply OD3 + BE-1 ruling (H-6) ·
gate 7: Resend API key + production sender address · CI sequence OD2
(H-7) · OD1: 17-3 evaluator port ratification · OD4: scope-guard
mandatory-at-integration ratification · payments branch merge approval ·
D-1 landing approval · C-1 pick (QUOTA-LIVE recommended) · C-3 pick
(UNIFY-FULL recommended) · operator-create / operator-cutoff semantics ·
alert rules + dashboard install (H-4) · release stamping (H-5).

**Release status: NOT CLEARED** — gates 1, 2, 4, 5 conditional on the
migration apply; gate 7 blocked on the Resend inputs.

## Verification — per-agent scope tooling (this change)

Tooling commit: **`fdd7f3bd6ef2e7a79b6d6a9797998274b81d6471`**. This
record is written by the follow-up commit (a commit cannot contain its
own SHA); that commit changes only this file's text, not the set of
paths the guard evaluates, so the guard verdict below stands for the
landed tree.

- **Guard unit tests** — `bunx vitest run tests/unit/scope-guard.test.ts`:
  **26 passed** (13 pre-existing + 13 new). The new tests cover:
  declaration selection via `SCOPE_DECLARATION`; missing / malformed /
  invalid selections failing closed; traversal and symlink escapes
  rejected; fallback compatibility (unset → root `change-scope.json`);
  `SCOPE_BASE` precedence over the selected declaration's base; the
  selected file treated as metadata; a peer scope file (`.scope/codex.json`,
  `.scope/antigravity.json`) receiving **no** exemption.
- **Full canonical suite** — `bunx vitest run tests/unit`:
  **3,708 passed / 1 failed / 9 skipped** (266 files). The delta against
  the Phase 01 final tree (3,695/1/9) is exactly the +13 new tests. The
  1 failure is **F-1** (`dashboard-shell-containment-contract` ›
  Locations table scroller), identical on the unmodified base tree.
- **Typecheck** — `bunx tsc --noEmit`: exit 2 (the baseline is red);
  **176 error sites / 44 files**, and the site set is **byte-identical**
  to a fresh run on the unmodified `22294500` tree (LC_ALL=C sort +
  comm: 0 added, 0 removed, no line-shift pairs).
- **Selected-declaration guard run** — exactly
  `SCOPE_DECLARATION=.scope/muse.json bun run check:scope`, run on the
  tooling commit's tree: **exit 0** —
  `declaration=.scope/muse.json type=mixed base=afb7fb82b80f672dcd2c9e3913590a825cba76e7 — 25 changed path(s): 25 in scope, 0 human review, 0 violation(s)`.
  No human-review requirement and no violation were returned; no rule,
  declaration or config was edited to obtain this result.
- **CLI fail-closed smoke checks** (against the real CLI): a missing
  explicit selection, a `../` traversal selection, and a malformed-JSON
  selection each exit **1** with a clear error and no fallback; with
  `SCOPE_DECLARATION` unset the guard uses the root `change-scope.json`
  exactly as before (exit 0).
- **Build:** `bun run build:node` was **not** run for this change — the
  diff touches only `scripts/scope-guard/**`, `tests/unit/**`,
  `.scope/muse.json` and this file, none of which enter the production
  bundle (the guard module is imported only by its unit test); the suite
  and typecheck above cover the changed code.
- **Diff hygiene:** the tooling diff is exactly 5 paths
  (`.scope/muse.json`, `docs/handoffs/muse.md`,
  `scripts/scope-guard/check-scope.d.mts`,
  `scripts/scope-guard/check-scope.mjs`,
  `tests/unit/scope-guard.test.ts`) — no product UI, no dashboard code,
  no CSS, no migrations, no root `change-scope.json` modification, no
  `AGENTS.md`, and no Codex/Antigravity files created or edited.
