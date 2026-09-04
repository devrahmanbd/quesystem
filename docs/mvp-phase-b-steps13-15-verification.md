# Phase B Steps 13–15 — Verification Record and Grade

**Date:** 2026-09-04 · **Deliverables:** content role schema + membership lifecycle (step 13), capability matrix implementation (step 14), `requireCapability` guard wired into live server functions (step 15).

## Step 13 — Role schema + membership lifecycle (EXECUTED, not just prepared)

- **Migrations:** `20260904090000_phase_b_content_roles.sql` (adds `workspace_admin`, `content_editor`, `marketing_manager` to `app_role`; append-only `company_member_role_history` with granted/changed/revoked recording via trigger, storage-layer immutability triggers, RLS) and `20260904090001_phase_b_content_role_permissions.sql` (16 permission keys + the role grant matrix; staff explicitly kept read-only; publish/delete defensively stripped from non-owner roles). Two files because Postgres forbids using an enum value in the transaction that adds it.
- **Grant matrix:** owner=all 18 content keys; workspace_admin=14 (no publish/delete); content_editor=9 draft-vocabulary keys; marketing_manager=6 growth keys; staff=∅; super_admin short-circuits in `has_permission` (matches the governed pattern).
- **Executed verification:** booted a disposable PostgreSQL 18 locally (homebrew; mock `auth` schema: `auth.users`, `auth.uid()`, `auth.jwt()`), applied the real dependency chain (base → permissions reconciliation → both Phase B migrations) with `ON_ERROR_STOP`, then ran the new `tests/security/phase-b-content-roles.local.sql` — **all 10 authority assertions passed** (owner full authority; editor drafts-yes/publish-no; marketing_manager growth-yes/pages-no; workspace_admin operational-yes/publish-no; staff nothing; super_admin short-circuit; history grant/change/revocation rows; append-only rejection). The suite + `scripts/run-p10-content-roles-local.sh` follow the P1–P9 disposable-container contract for CI reuse.
- The rehearsal also surfaced real tooling facts: custom GUCs require a dotted name (`p10.target_marker`), and the suite initially shipped two malformed fixture UUIDs that the database itself caught on first run.

## Step 14 — Capability matrix implementation

- `src/lib/content-authority.server.ts`: `CONTENT_PERMISSION_KEYS` (18), `CONTENT_ROLE_PERMISSION_GRANTS` (non-owner matrix), and `resolveContentAuthority()` — resolves owner (companies.owner_id), super_admin (user_roles), and membership roles; **fail-closed** (any query error → authority that grants nothing and reports `unavailable`).
- Semantics decision (tested): grants mirror the DB `has_permission` role resolution (member ∪ global roles) **plus** a company-presence requirement the DB lacks — the resolver is strictly stricter than the authoritative RPC layer, never looser.
- **Parity test** reads the migration source and asserts the TS matrix mirrors the SQL grants key-for-key (owner excluded — it short-circuits via `owner_id`); 13/13 assertions.

## Step 15 — requireCapability guard

- `src/lib/require-capability.server.ts`: `CapabilityDeniedError` (403, generic message — capability names never reach the client, matching the governed publishing error policy) and `AuthorityUnavailableError` (503, fail-closed). `requireCapability({supabase, userId, companyId, capability, mode})` composes with `requireSupabaseAuth` (middleware owns authentication; guard owns authorization) and never replaces RLS/RPC authority — it denies earlier.
- **Wired into 8 live tenant-scoped server functions:** `listGovernedPages` (pages.read), `getGovernedPage` (pages.read), `createGovernedPageDraft` (pages.create), `saveGovernedPageDraft` (pages.edit — now resolves the page's company before the RPC), `transitionGovernedPage` (pages.publish — same), `listMedia` (media.read), `registerMediaAsset` (media.upload), `deleteMediaAsset` (media.delete). Denials map onto the existing typed "forbidden" errors so UI behavior is unchanged for authorized roles.
- **Deliberately not yet wired (recorded):** `cms.functions` (platform-level content; the posts.* family requires the `cms_posts` tenancy migration, Phase C step 32 — `can_edit_cms` still guards it), `builder.functions` (owner-scoped legacy system, retires at §U4 parity), `seo.functions` redirects (unwired surface, Phase J). Wiring these without their data-layer scoping first would be enforcement theater.

## Test evidence

| Check | Result |
|---|---|
| Full unit suite | **1,816 passed / 7 failed — failure set byte-identical to the `c2881e1` baseline** |
| New suites this batch | `content-authority.test.ts` 13 (parity + resolver + guard, incl. fail-closed and generic-denial-message pins) |
| SQL authority suite (local PG18 rehearsal) | 10/10 assertions |
| Lint (new/modified files) | clean |

## Grades

| Criterion | Grade | Note |
|---|---|---|
| Migration quality | A | Idempotent, additive, enum-transaction split done right, append-only enforced at two layers |
| Verification depth | A | Executed on real PostgreSQL with the actual dependency chain — the sandbox limitation that bit Phase P3 (ROADMAP ledger) was engineered around |
| Authority semantics | A− | DB-consistent + presence requirement is right, but the member∪global nuance took two test iterations to pin correctly — the parity test now guards it permanently |
| Guard wiring honesty | A− | 8 of ~20 content server fns wired; the unwired ones are named with their prerequisite data-layer steps rather than claimed |
| Regression safety | A | Baseline identical |
