# Regression Ledger — QUE

The Learn layer of QUE's testing foundation (Phase 7 proposal L1). One entry
per caught regression or recurring agent mistake. An entry is complete only
when its **disposition** link resolves to one of the four durable outcomes:

- **(a) scope rule** — a rule in `scripts/scope-guard/scope.config.json`
- **(b) contract test** — a linked test file pinning the contract
- **(c) behavioral regression test** — a linked test file executing the behavior
- **(d) documented human-review requirement** — the review step named, in the
  surface where the reviewer will actually see it

Convention: *a fix is not complete until its ledger entry exists.* An entry
whose disposition link does not resolve is an incomplete entry, visible at a
glance. The ledger is an index, not a mechanism — only the linked tests and
rules do work.

| Date | What broke | How it was caught | Disposition | Link |
|---|---|---|---|---|
| 2026-11-25 | `sendEmail` preferred the SMTP branch whenever SMTP settings existed, but `sendEmailSmtp` dynamically imports `worker-mailer` → `cloudflare:sockets`, which cannot load under Node — so setting SMTP config would silently break all application email, with no fallback to Resend and no test calling `sendEmail` | Phase 4b repository audit (code reading), confirmed in Phase 6 Observe (boundary graded **none**) | (c) behavioral regression test — dispatch matrix over transport selection + the fallback fix, Phase 8 FS-3 | `tests/unit/notifications-dispatch.test.ts`; `src/lib/notifications.server.ts` |
| 2026-11-25 | The TLA+ booking-admission model describes migration `20260825190000`'s protocol; the shipped admission path was reworked by `20261125050000` (per-staff slot locks, fingerprint idempotency, blocklist/rate caps, evaluator call). Nothing fails when the SQL drifts from the model, so SPEC-OK can be green and meaningless | Phase 6 Observe (Mechanism 1) | (d) human-review requirement — any change to the admission migrations (`20261125050000` and successors) must carry a spec-currency note in its evidence: either the model was updated, or the drift is re-recorded here. Model refresh itself is deferred (EV2) until the next admission-RPC change. Scope guard supports this: edits to applied migrations exit REVIEW REQUIRED | `specs/booking-admission/`; `scripts/scope-guard/scope.config.json` (`humanReviewModifiedPaths`) |
| 2026-11-25 | Stale `bun.lock`: a fresh checkout of main failed `bun install --frozen-lockfile` (two dependencies declared in `package.json` were missing from the lockfile), so "the tree builds" depended on a dirty local install state | Phase 1 inspection (fresh-checkout reproduction), fixed in Phase 4b (`d5e3cc71`) | (a) scope rule + standing verification requirement — `bun.lock` is a named allow path for backend changes in the scope config, and a lockfile diff is not landed until `bun install --frozen-lockfile` passes on a fresh checkout and the suite totals are unchanged (human-verified until CI exists, OD2) | `scripts/scope-guard/scope.config.json`; `~/workspace/que-core-first/consolidation/phase-04b-repo-cleanup.md` |
| 2026-11-25 | Dual `signMediaPaths` implementations diverged: the gallery signer signed any caller-supplied path (storage RLS only) while the media signer was company-scoped — a fix applied to one side silently left the other exposed | Phase 4b audit (B1.1); the gallery side was fixed on the integration branch (`600e88ca`, company-scoped via `filterPathsToCompany`) | (d) human-review requirement — until the two implementations are consolidated (a recorded Codex-side follow-up, needs a frontend input-shape change), any change to either signer must be reviewed against the other in the same change | `src/lib/gallery.functions.ts` (`filterPathsToCompany`); `~/workspace/que-core-first/codex-handoff-contract.md` |
| 2026-11-25 | Idempotency fingerprint phone edge diverges between layers: the TS comparison normalizes `""` ≡ NULL (matching the `NULLIF` storage), but the SQL replay comparison in `20261125050000` compares the raw argument with `IS DISTINCT FROM` — under a race (TS lookup miss) a retry with `customer_phone = ''` raises "already used for a different booking" instead of replaying | Phase 8 FS-1 derivation (fault-precedence table, CONFLICT C-4 / defect D-1) | (d) human-review requirement — recorded as an open defect in the fault table; a fix requires a migration change (normalize inside the RPC replay comparison) and is owner-scheduled, not absorbed into tests. The TS-side semantics are property-pinned meanwhile | `docs/fault-precedence.md` (C-4); `tests/unit/fingerprint-properties.test.ts` |
