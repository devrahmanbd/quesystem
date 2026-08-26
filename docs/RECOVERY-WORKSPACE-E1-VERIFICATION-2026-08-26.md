# E1 Recovery Workspace Verification — 2026-08-26

**Scope.** This artifact records the first Recovery workspace increment. It is a tenant-scoped, owner-authorized **read-only** view of active `followup_tasks`; it is not a recovery automation, communications, rescheduling, replay, or disaster-recovery completion claim.

| Evidence area | Verified result | Boundary retained |
| --- | --- | --- |
| Route and navigation | `/dashboard/recovery` renders as **Recovery** in the existing Work navigation group. | The route's client permission map is `bookings.view`; navigation also retains the existing `ownerOnly` shell gate. |
| Server authority | `getRecoveryQueue` requires authenticated context, resolves the company only through `resolveBookingOperationsCompanyId`, and returns `403` when no owner authority exists. | Generic company membership and client-side navigation never authorize data access. |
| Tenant and data scope | The reader filters `followup_tasks` by resolved `company_id`, only admits `open` or `in_progress` status, orders by priority/due time, and caps output at 50 records. | It does not query customer contact targets, booking details, provider credentials, reminders, or cross-tenant records. |
| Failure handling | The reader is rate limited (`workspace.recovery`, eight requests per minute) and uses bounded resilient reads. The UI states that it cannot confirm the queue rather than showing an unverified empty state. | A temporary failure is not represented as operational health or zero work. |
| Rendered proof | Dedicated Playwright fixture passed at **1280 × 900** and **375 × 812** using the DEV-only populated fixture. The desktop capture confirms the owner badge, three task records, urgency metrics, visible boundary copy, and the Recovery nav destination. | Fixture activation remains guarded by `import.meta.env.DEV` plus `?queVisualFixture=populated`; no production route or authority is granted by fixture data. |
| Build and focused contract | `pnpm run build` completed. `tests/unit/recovery-workspace-contract.test.ts` passed five focused assertions. `tests/e2e/recovery-workspace-fixture.spec.ts` passed two browser tests. | Existing repository warnings and the independent `phase-12-release-gate` content-policy blocker remain visible and unresolved by this increment. |

> **Deliberate non-capabilities.** No customer message, phone call, booking reschedule, task closure, task mutation, queue replay, delivery dispatch, provider retry, backup operation, restore, or incident action is available from this workspace. Those side effects remain gated pending durable outbox/lease/audit/rehearsal evidence.

## Re-run commands

```bash
pnpm exec vitest run tests/unit/recovery-workspace-contract.test.ts
pnpm run build
PORT=<local-dev-port> PLAYWRIGHT_ARTIFACTS_DIR=/tmp/quesystem2-recovery-artifacts \
  pnpm exec playwright test tests/e2e/recovery-workspace-fixture.spec.ts --project=chromium
```

The browser proof was generated against an isolated heap-capped Vite development server so that the DEV-only fixture could be exercised. It is local candidate evidence only; the user must deploy the resulting GitHub commit and conduct production-side authorization verification under their own control.
