# Authorization-Guard Adoption Review

This review supplements database row-level security with application-level checks for any handler that can act on a company selected by the caller. The repository uses three patterns: the centralized `requireCompanyAccess`/`resolveCallerCompanyId` helpers, owner-resolved company lookup, and public operations constrained through purpose-built RPCs and RLS.

| Classification | Files | Review conclusion |
|---|---:|---|
| Central guard present | 7 | The centralized access helper is already invoked. Maintain cross-tenant negative tests for each operation. |
| Owner-resolved / staff-support review | 19 | These functions generally resolve a company from the authenticated user rather than accepting a direct company identifier. They must be checked individually for staff support and for IDs passed through nested payloads. |
| Public RPC or RLS review | 5 | These must not be evaluated by a generic company-membership rule. Their public inputs require narrowly scoped RPC/RLS assertions instead. |
| Manual review required | 9 | These are the highest-priority audit population: `admin`, `builder-brand-sync`, `forms.public`, `pages`, `payments-accounts`, `registrar`, `seo`, `tenant-domains`, and `workflows` functions. |

## Enforced review rule

> Any server handler that accepts a client-controlled `companyId` must call `requireCompanyAccess`, derive the company from the authenticated caller with `resolveCallerCompanyId`, or document an explicitly narrower public/RPC authorization boundary.

Use `bash scripts/ops/audit-company-access.sh` during each authorization-sensitive review. The script is an inventory aid rather than a proof: it intentionally marks alternate authorization patterns for human verification rather than silently treating them as safe.

## Required negative-test matrix

| Scenario | Expected result |
|---|---|
| User A submits User B’s `companyId` to a guarded management function | `403`/forbidden and no mutation. |
| Staff account submits an owner-only mutation | Forbidden unless the explicitly assigned permission allows it. |
| Anonymous caller invokes a public booking or review RPC with another tenant’s identifiers | The RPC rejects mismatched tenant relations and no cross-tenant row is created. |
| Platform owner accesses a tenant-scoped function | Allowed only through its explicit super-admin rule; the audit log records the action. |

The existing `tests/e2e/cross-tenant.spec.ts` and `tests/e2e/rls-regression.spec.ts` remain the foundation for environment-backed execution. The remaining manual-review functions should each receive a focused negative case before this gate is considered fully complete.
