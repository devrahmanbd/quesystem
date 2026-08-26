# Phase 1 Capability Registry Verification — 2026-08-27

**Repository:** `devrahmanbd/quesystem2`

**Working tree:** `/home/ubuntu/quesystem2-delivery`

**Release status:** **Foundation verified locally; not deployment evidence.**
**Candidate revision:** Recorded after the normal GitHub publication step.

## Scope delivered

This increment creates one typed, versioned source of truth for **authenticated route discovery**. It is deliberately narrower than a full RBAC rollout: it does not change the persisted role schema, database RLS, or each server mutation’s authorization implementation.

| Area | Implemented path | Delivered behavior | Authority boundary |
|---|---|---|---|
| Registry | `src/lib/capability-registry.ts` | Defines registry version, closed capability IDs, current persisted roles, target-only roles, route policies, lifecycle/discovery state, and pure evaluators. | Discovery policy only; it grants no data or mutation access. |
| Legacy adapter | `src/lib/route-permissions.ts` | Derives legacy route-permission consumers from the registry rather than maintaining a second map. | Compatibility facade; no independent policy. |
| Authenticated route guard | `src/routes/_authenticated/route.tsx` | Denies unknown `/dashboard`, `/admin`, `/root`, `/account`, and `/staff` namespace paths; preserves exact dashboard and onboarding entry routes; renders an explicit unreleased state for lifecycle-gated modules. | Client UX boundary only; server functions and RLS remain authoritative. |
| Permission envelope | `src/hooks/use-permissions.tsx` | Preserves `data?.isSuperAdmin ?? false` from `getMyPermissions`. | Uses server-derived data; does not infer an administrator from the client. |
| Workspace discovery | `src/components/team-shell.tsx` | Uses registry capability evaluation instead of `ownerOnly` presentation filtering. | A hidden link is not authorization; direct routes and mutations remain independently checked. |

> **Deliberate release decision:** CMS, page builder, pages, forms, newsletter, booking embed, and domains remain `source-visible-unreleased`, `gated`, and `blocked` in the registry. Even a super-admin discovery check cannot override those lifecycle gates. Their existing source routes are not represented as customer-ready products.

## Role and capability model

The registry names only the three role values the current workspace access layer recognizes: `super_admin`, `owner`, and `staff`. The proposed `workspace_admin`, `booking_manager`, `content_editor`, and `support_agent` values are represented as **target vocabulary only**. No migration writes them, and no client code converts an existing owner or staff session into one of them.

Capabilities map the current `permissions`-table key vocabulary to route requirements. Requirements support deliberate `any` and `all` semantics. `getMyPermissions` remains the server grant source; the registry does not duplicate role-permission grant data or invent a role-to-capability matrix.

## Authority and database posture

No migration, schema change, RLS change, provider credential change, outbound automation, or deployment occurred in this increment. Existing server-side tenant checks such as `requireCompanyAccess` and `resolveCallerCompanyId`, along with function-specific authorization and Postgres RLS, remain the required authority for data reads and mutations.

| Control area | Phase 1 result | Still required before release claims |
|---|---|---|
| Route discovery | Typed and deny-by-default for registered protected namespaces. | Browser evidence for owner, staff, custom role, stale grant, unlinked, and denied sessions. |
| Server mutations | Not retrofitted by this change. | Capability resolution in every sensitive server function, company scoping, audit events, idempotency where relevant, and explicit failure behavior. |
| Database/RLS | Unchanged. | Deployed-equivalent RLS proof across booking, CMS, page, form, newsletter, integration, file, webhook, and admin mutation surfaces. |
| Target roles | Vocabulary only. | Approved schema migration, backfill/rollback plan, RLS changes, role-management authority checks, and tenant-isolation test evidence. |
| Gated products | No discovery path to customer use. | Lifecycle, consent, abuse, delivery, observability, recovery, accessibility, and release-gate evidence per product family. |

## Local validation evidence

| Check | Result |
|---|---|
| Focused registry contract | `tests/unit/capability-registry.test.ts`: **6 passed** |
| Focused authority and shell contracts | `auth-depth`, `authenticated-ui-component-contract`, `company-access`, `dashboard-shell-containment-contract`, `workspace-access-contract`: **38 passed** |
| Full unit suite | **95 files, 1,720 tests passed** |
| Release contracts | **4 files, 57 tests passed** |
| Production build | `pnpm run build:production` passed, including configured production-client and Nitro SSR verification. |
| Formatting check | `git diff --check` passed before publication. |

Known tooling warnings were retained rather than hidden: Vite `__dirname`/native-resolver notices, two non-route source files in the route directory, and two bracketed XML/SVG route parameter warnings. None was changed or suppressed by this RBAC increment.

## Operational prerequisites and independent blockers

The repository candidate must still be committed, pushed, and deployed by the user’s Germany-host process before it can be called live evidence. This increment does **not** authorize a production migration or deployment. The blocking work remains persisted-role migration design, complete server-mutation enforcement, deployed-equivalent RLS proof, browser role-denial coverage, and the separate lifecycle gates for content, embeds, outbound communications, webhooks, API/SDK/MCP, and autonomous QBX actions.
