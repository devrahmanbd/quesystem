# Phase 5 Verification Record — Governed Page Publishing

**Record date:** 2026-08-27
**Repository:** `devrahmanbd/quesystem2`
**Candidate source commit:** `d46a199640286d0cf07d48edae78bbe52d1ef8b5` (`feat(pages): add governed review publication slice`).
**Published GitHub `main` verification:** `29545579ab472452ce01a09a5a36cc982c22f337`, verified against the GitHub commit API after a normal non-force push on 2026-08-27.
**Scope:** A tenant-authorized page review and publication lifecycle. This is not a release claim for CMS, newsletter, subscriber, form, embed, redirect, provider, webhook, queue, SDK/MCP, QBX, or automated content delivery.

> **Evidence status:** Source, bounded server/UI, static contracts, a production build, shared unit suite, release contracts, and an inert local browser fixture are complete. Database authority evidence and controlled deployment evidence are explicitly outstanding; neither a production database nor the Germany host was accessed.

## 1. Implemented boundary

| Surface | Implemented evidence | Boundary |
| --- | --- | --- |
| Scope decision | `docs/phase-5-governed-page-publishing-scope-2026-08-27.md` | Limits the first increment to page draft/review/publication authority. |
| Persistence | `supabase/migrations/20260827120000_governed_page_publishing.sql` | Adds page lifecycle state/version/event persistence, capability grants, atomic commands, idempotency records, immutable event integrity enforcement, private draft/review RLS, and narrow published-version reads. |
| RPCs | `create_governed_page_draft`, `save_governed_page_draft`, `submit_page_for_review`, `return_page_to_draft`, `publish_reviewed_page` | Each uses authenticated identity, company authority, expected version, operation UUID, an advisory transaction lock, immutable lifecycle event, and replay consistency. |
| Server boundary | `src/lib/governed-page-publishing.functions.ts` | Resolves the authenticated caller company before invoking RPCs; validates input and returns bounded failure classes. It does not call a provider or background worker. |
| Domain contract | `src/lib/governed-page-publishing.ts` | Limits authored blocks to safe typed content kinds and rejects deferred form/shortcode/raw-markup paths. |
| Route discovery | `src/lib/capability-registry.ts` and `src/lib/permissions.functions.ts` | `/dashboard/pages` discovers `pages.edit` or `pages.publish`; owner role grants are included even where ownership is not mirrored in `user_roles`. |
| Canonical UI | `/dashboard/pages` via `src/routes/_authenticated/dashboard.pages.tsx` | Uses permission discovery for presentation only and calls the governed server commands for mutation. It includes action states, capability-denied guidance, conflict/retry feedback, and a development-only inert review preview. |
| Public reader | `src/lib/pages.public.functions.ts` | Resolves public content through the narrow `published_page_versions` projection rather than raw page records. |

The database remains the authority. A client-side permission result may hide or disclose an action, but it cannot authorize any page mutation. Existing authenticated direct table writes are revoked. Raw page/version reads require explicit governed authority; public content is available only through the narrow `published_pages` view. A public reader cannot see a private draft/review row, its scheduled data, or unpublished version blocks.

## 2. Permission, lifecycle, and side-effect decision

| Action | Capability | Valid source state | Result |
| --- | --- | --- | --- |
| Create or save draft content | `pages.edit` | Draft or published | Writes an immutable page version; no external action. |
| Submit for review | `pages.edit` | Draft | Changes lifecycle state to `in_review` with an immutable event. |
| Return to draft | `pages.publish` | `in_review` | Returns the page to `draft` with a required reason event. |
| Publish reviewed version | `pages.publish` | `in_review` | Advances only the published-version pointer and publication time. |
| Read public content | None | Published pointer exists | Reads only the current published version projection. |

Built-in staff receives neither new mutation capability. Company owners and super administrators retain the explicit page capabilities; custom company roles can receive one capability without being granted the other. Replay accepts only the same actor, page, action, and payload fingerprint. A missing or inconsistent event during replay is reported as unavailable instead of returning incomplete state.

Publishing records a database state only. It does **not** guarantee cache invalidation, domain routing, search-engine discovery, communication delivery, notification, analytics, email, webhook, calendar action, queue activity, or provider completion.

## 3. Local validation completed

| Check | Command or fixture | Result |
| --- | --- | --- |
| Focused governed-page and registry contracts | `pnpm exec vitest run tests/unit/governed-page-publishing-contract.test.ts tests/unit/capability-registry.test.ts` | Passed: 14 tests. |
| Production build | `pnpm run build:production` | Passed: browser Supabase configuration and Nitro SSR verification completed. |
| Full unit suite | `pnpm test` | Passed: 98 files and 1,744 tests. |
| Shared release contracts | `pnpm run test:release:contracts` | Passed: 4 files and 57 tests. |
| Browser fixture | `PLAYWRIGHT_BASE_URL=http://127.0.0.1:8080 PLAYWRIGHT_ARTIFACTS_DIR=/tmp/quesystem2-playwright-phase5 pnpm exec playwright test tests/e2e/governed-page-publishing-fixture.spec.ts --reporter=line` | Passed: 2 tests at desktop and 375-pixel mobile viewport. |
| Database runner guard | `SECURITY_TEST_TARGET=p5-local-disposable pnpm run test:security:governed-page-publishing-local` | Refused before connection as designed because no `P5_LOCAL_DATABASE_URL` was supplied. |

The browser evidence used `?queVisualFixture=populated` against a local development server. The explicit development-only fixture bypasses presentation gating only, has no real identity, does not load customer data, and exposes disabled mutation controls. It is visual/accessibility evidence, not database or authorization proof. Final artifacts are outside the repository at `/tmp/quesystem2-playwright-phase5-final`.

Known existing build warnings remain visible: Vite’s future native-config warning, the `vite-tsconfig-paths` notice, two route-source files without `Route` exports, and bracketed SVG/XML route parameter names. They were not created or hidden by this increment.

## 4. Required proof before operational completion

| Outstanding proof | Owner | Required outcome |
| --- | --- | --- |
| Disposable migration rehearsal | DevOps / authorized database operator | Apply the ordered migration sequence to an approved loopback restored copy, then run the rollback-only Phase 5 authority fixture successfully. |
| Database authority evidence | DevOps / authorized database operator | Retain output proving editor/publisher separation, built-in-staff denial, unlinked and cross-tenant denial, replay/collision behavior, version conflict, direct-write rejection, audit immutability, and public-version continuity. |
| Controlled post-deploy proof | DevOps and authorized operator | Confirm migration status, route permission behavior, a successful governed command, public page continuity, and no unintended outbound side effect. |
| Rollback rehearsal | DevOps | Validate a compatible app maintenance path. Do not restore direct browser writes or membership-only publishing. |

## 5. Deferred work

Subscriber consent and suppression; newsletter composition, sending, provider results, unsubscribe processing, templates, recipient policy, rate limits, retries, compensation, kill switches, audit, and operational proof remain deferred. Public form capture requires separate origin policy, anti-automation controls, validation, abuse handling, and privacy/retention decisions. Standalone booking/form embeds, content redirects, canonical/SEO automation, provider integrations, queues, webhooks, SDK/MCP, and QBX work remain outside this slice.

## 6. Release conclusion

The source vertical slice is published on GitHub `main`. It is **not operationally release-ready**. The unexecuted database fixture and controlled deployment evidence above are release blockers, not optional follow-up work.
