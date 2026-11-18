# 17.3 §4 — Gate dispositions

Evidence-led dispositions for all 32 non-passing gates (13 blocked +
18 skipped + 1 failed), established 2026-11-18 from source reads,
describe-block inspection, and git history. Disposition codes per the
brief: A = implement + execute real verification; B = genuinely
optional / not applicable with documented owner-approved reasoning
(none proposed without owner approval); C = keep required + blocked
with the blocker named.

Status before §4 (gate run at cefc7f06): 5 passed, 1 failed
(smoke-test), 18 skipped, 13 blocked, 0 integrity errors.

## Passing gates (no action)

mcp-server, hardening-gate-suite, disaster-recovery,
failure-matrices, formal-spec.

## Blocked gates (13) — the §3 discovery

The mapped files were verified by reading their describe blocks, not
by name matching. A mapping is recorded only where the file's tests
genuinely assert the gate's concern. Where the mapping is partial,
the gap is named.

| Gate | Disp. | Evidence / implementation |
|---|---|---|
| tenant-isolation | A — map | `custom-domains-isolation` (domain isolation resolver) + `domain-isolation-server` (server integration). Gap named: RLS data isolation is verified by the §7 PG probes, not a unit file. |
| authorization-gates | C — keep blocked | No RBAC/permission suite exists (zero describe matches for rbac/authorization/permission). Composed Gate 5 covers invite-ATO hygiene only. Blocker: an authorization suite must be written. |
| security-headers | A — implement | No response-header assertion suite exists. Write a Playwright request spec asserting CSP/HSTS/XFO on flagship routes vs BASE_URL, and map the gate to it. |
| auth-security | C — keep blocked | `auth-depth` covers TOTP only. No suite covers sessions, reset, or lockout (the gate's stated concerns). Blocker: a session/reset/lockout suite must be written. |
| api-protection | A — map | `csrf.server.test.ts` (CSRF) + `api-v1.test.ts` (API-key retirement/masking). Rate-limit half is covered by composed Gate 2 (recorded, not double-counted). |
| secrets-hygiene | A — implement | No unit coverage; the gate's concern ("no hard-coded keys") IS the secret scan. Execute gitleaks (same scanner as the secret-scan gate, independent run per gate). Blocked with install instructions when the binary is absent. |
| compliance-legal | C — keep blocked | No compliance/legal-surface suite; no legal/privacy/terms test files exist. Composed Gate 14 covers erasure + the compliance registry only. |
| reliability-resilience | A — map | `integration-hardening.test.ts` (circuit breaker, degradation classification, upstream calls with breaker). |
| observability-tracing | A — map | `observability-stack.test.ts` (registry + metric + alert contracts). |
| performance | A — map | `measured-performance.test.ts` (route budgets) + `builder-performance-budget.test.ts`. |
| accessibility | A — map | `accessibility-trust.test.ts` (keyboard/focus/motion) + `builder-keyboard-accessibility.test.ts`. |
| content-quality | A — map | `frozen-content-claims` (scans rendered surfaces for undelivered-capability claims) + `mvp-content-contracts` + `phase-10-content-contract`. Weakest-defined gate; the three contract suites are the repo's content-quality enforcement. |
| security-operations | A — map | `security-ops.test.ts` (chain, fingerprints, retention, alert rules) + `security-events.test.ts`. |

## Skipped gates (18)

| Gate | Disp. | Evidence / implementation |
|---|---|---|
| typescript-clean | A — implement | Execute `scripts/check-tsc-baseline.sh` (§2): exit 0 = pass, 1 = fail with added sites listed, 2 = blocked ("cannot verify"). |
| no-secret-scan-findings (optional) | A — implement | Execute gitleaks. Expect FAIL on first execution: git history contains the removed hardcoded key (history rewrite forbidden) and the tracked `.env`/`database.backup` may trip rules. The gate must NOT be weakened with allowlists to force green. Blocked when the binary is absent. |
| compliance-evidence-pack | A — implement validation; blocked until §8 | Implement structure validation against the §8 pack contents (repo/branch, commit, UTC times, runtime versions, install/unit/TS/lint/build/formal/PBT/DB/browser results, gate result, staging results, limitations, artifact locations). Blocked ("pack not generated — §8 deliverable") until the pack exists. |
| security-page-claims | A — implement via audit checklist | Manual audit of `docs/marketing-content/security.md` (217 lines, rendered at `/security`, headed "pending legal and security approval") found CONTRADICTED claims — see below. The gate reads `docs/evidence/security-claims-audit.md` (one verdict per claim) and fails on any CONTRADICTED/UNVERIFIED verdict; blocked if the file is absent/malformed. The checklist follows the claim-ledger pattern (human-verified, evidence-linked). The gate FAILS today, honestly. |
| erasure-tier1-pii | A — map | `compliance-erasure.test.ts` (TIER_1/TIER_2 tables, retention config, maskPii) — executed verification of the tier-1 erasure engine. The missing evidence doc is a §8 item. |
| observability-baseline | A — implement | Execute `tests/scripts/validate-observability-stack.ts` (static registry check + `scripts/ops/validate-observability-infra.py` auditor + Sentry envelope probe; writes the sealed artifact). The old presence path (`scripts/observability/docker-compose.yml`) does not exist. |
| e2e-public-pages | A — implement | Execute `release-smoke.spec.ts` vs BASE_URL. The spec declares its test password + the staging seed personas (super/owner/staff/customer @test.lovable.dev) and tenants (acme-studio, beam-co). Auth success is OBSERVED on execution, never assumed. |
| e2e-dashboard-personas | A — implement | Execute `personas.spec.ts` vs BASE_URL (same auth observation rule). |
| e2e-cross-tenant | A — implement | Execute `cross-tenant.spec.ts` vs BASE_URL. Public parts need no auth; authed parts observe. TENANTS include glow-studio, which soft-skips when the fixture is missing. |
| e2e-webhook-ssrf | C — keep blocked | Spec file does not exist AND the behavior does not exist: `validateOutboundUrl` is called only by caldav/ical-parser (calendar); no webhook delivery file calls it, and the delivery functions are contract stubs (`fanoutBookingEvent` returns zeros, `verifyWebhookSignature` returns false). Blocker: webhook URL validation must be implemented before a spec can exercise it. Code gap, recorded. |
| visual-390/430/768/1024/1440 | A — implement | `production-launch-qa.spec.ts` HAS all five viewports + overflow assertions, but all widths share one test title, so per-width `--grep` cannot address them. Edit: prefix each test title with the breakpoint name (title-only change, no behavior change), then run per width vs BASE_URL. |
| dr-drill-30d | A — implement | Validate the newest drill evidence via `DR_EVIDENCE_DIR` (default `docs/evidence/dr-rehearsals`): schema-valid + status SUCCESS + timestamp within 30 days. Blocked when the directory/evidence is absent. The §5 parser rules apply (complete schema, SUCCESS/FAILURE vocabulary). |
| dr-rpo | A — implement | Validate that the newest drill evidence names its restore point (snapshot commit_sha + timestamp) with measured restore values. The gate does NOT claim a numeric RPO target is met — no honest target exists without WAL archiving. Blocked when evidence is absent. |
| dr-wal-gap | A — implement validation; blocked until §9 | Validate `DR_WAL_STATE_FILE` (default `docs/evidence/wal-state.json`): schema-valid record of `archive_mode`/`archive_command` from the live DB. Present + archiving OFF = FAILED with the explicit WAL-absence reason (never a pass, never PITR/RPO claims). Absent = blocked ("WAL state is a live-DB property; §9 must record it from staging"). |

## Failed gate (1)

| Gate | Disp. | Evidence / implementation |
|---|---|---|
| smoke-test | A — rewrite | FINDING: the check is broken by design. The runner counts `^OK` lines from `scripts/ops/smoke.sh`, but the script never emits lines starting with OK (it prints `[smoke] ...` lines and runs the full Playwright suite). The gate can never pass as implemented. Rewrite: probe flagship routes directly against `SMOKE_BASE_URL` (default `http://localhost:8080`); blocked when nothing responds ("no app listening; start one or set SMOKE_BASE_URL"); passed/failed by the existing 20-route threshold when an app responds. |

## security.md contradictions (audit basis)

Claims in the rendered `/security` page contradicted by current
evidence (all verified 2026-11-18):

1. "Cross-tenant leak tests are run as part of the release gate...
   the build does not release if any of those attempts succeed." —
   FALSE: the e2e-cross-tenant gate has never executed (skipped).
2. "Authorization tests on every data boundary" / "role and
   permission suites verify that each identity sees only the
   projection its role is allowed" — FALSE: no authorization/RBAC
   suite exists.
3. "Incremental and full backups are scheduled with documented
   retention windows." — FALSE: no backup cron exists (17.2
   discovery); restore verification exists for staging only.
4. "Secrets are... never committed to source" — FALSE: `.env` +
   `database.backup` are git-tracked; the hardcoded key remains in
   git history; DEPLOYMNT_MAP.md holds plaintext secrets. (Rotation
   deferred to production by owner decision; the claim is still
   false today.)
5. "The erasure pipeline is documented in the compliance evidence
   pack" / dispute config "documented in the compliance evidence
   pack" — FALSE: no compliance evidence pack exists (§8).
6. UNVERIFIED: "booking records older than 365 days are pruned by
   the retention job" (no retention job observed in pg_cron);
   "the contact page's security route is... answered by a person
   within one business day" (operational, unverifiable from code).

The page's "pending legal and security approval" header mitigates
but does not erase these: the page is live and rendered.

## Implementation order

1. Runner remaps (9 mapped gates) + typescript + erasure +
   observability + DR gates + smoke rewrite + secret-scan wiring.
2. New specs: header-assertion spec, QA title edit.
3. Gitleaks install (server `/usr/local/bin`, recorded) + execution.
4. E2E/visual execution vs staging (BASE_URL); observe auth.
5. Gate re-run + commit(s). No required→optional reclassification
   is proposed; none may happen without owner approval.
