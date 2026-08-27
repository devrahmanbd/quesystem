# Phase 5 — Governed Page Publishing: First Vertical Slice

**Status:** Implementation scope for the first Phase 5 increment.
**Repository:** `devrahmanbd/quesystem2`
**Authority boundary:** Authenticated company membership plus named, tenant-scoped page capabilities.
**Out of scope:** Newsletter delivery, subscriber capture, standalone form embeds, booking embeds, redirects, domain configuration, external publishing providers, webhooks, queues, SDK/MCP, QBX, and automation.

> **Scope decision.** The first Phase 5 increment is an authoritative page-review and publication workflow, not a broad Growth navigation expansion. It replaces the existing member-only direct page mutation posture with a narrow, auditable, version-aware lifecycle before any content, form, subscriber, or newsletter surface is promoted as release-ready.

## 1. Source inventory and decision

The repository already contains `pages`, immutable `page_versions`, a published-page read policy, direct table grants, and server functions that only test company membership. The prior authoring functions allow any tenant member to create, save, publish, unpublish, schedule, or delete a page. They neither require page-specific capabilities nor retain a lifecycle event, expected revision, or idempotency record. This source is therefore **not** a Phase 5 authority basis.

| Existing surface | Current limitation | Decision in this increment |
| --- | --- | --- |
| `pages` and `page_versions` | Tenant-member direct writes; no review lifecycle. | Revoke browser-role mutation and move privileged transitions to atomic RPCs. |
| `src/lib/pages.functions.ts` | Membership-only checks and direct mutation. | Retire privileged mutation exports from canonical use; introduce bounded server wrappers over the new RPCs. |
| `/dashboard/pages` | Existing authoring presentation is not an authority boundary. | Make it a canonical, capability-aware review queue and controlled transition surface. |
| `/dashboard/cms`, forms, newsletter, subscribers | Separate legacy/source-only areas with distinct data and abuse requirements. | Remain gated and are not made discoverable or operational by this increment. |

## 2. Authority matrix

The persisted built-in role vocabulary remains `owner`, `staff`, and `super_admin`. This increment does **not** invent stored `content_editor` or `marketing_manager` roles. Instead, owners and super-admins have the authoritative page permissions; tenant owners may create company-scoped custom roles with explicit grants. Built-in staff receives none of the new page mutation permissions.

| Actor | `pages.edit` | `pages.publish` | Allowed result |
| --- | ---: | ---: | --- |
| Super admin | Yes | Yes | Cross-tenant administration only through authenticated, audited RPCs. |
| Company owner | Yes | Yes | Create/update a draft, submit it for review, return it to draft, or publish a reviewed version. |
| Custom content editor | Yes | No | Create/update a draft and submit it for review; cannot publish, unpublish, or change another company’s page. |
| Custom marketing manager | No | Yes | Publish or return an in-review page; cannot alter its version content. |
| Built-in staff / ordinary member | No | No | Read only where existing RLS permits; mutation is denied. |
| Anonymous visitor | No | No | Read only the presently published version through the established public policy. |

Client permissions may control discovery. The dashboard permission envelope includes built-in owner grants where `companies.owner_id` is not mirrored in `user_roles`; the RPC, RLS, ownership predicates, and immutable event record remain authoritative.

## 3. Lifecycle and persistence contract

The page lifecycle is limited to `draft`, `in_review`, and `published`. A published page retains its latest published version while a later draft is edited; this first slice does not schedule publishing or create redirects. Every successful command takes the current `operation_version` and a caller-supplied UUID operation identifier, creates one immutable lifecycle event, and replays only when the same actor, page, command, and payload fingerprint are supplied.

| Command | Required capability | From state | To state | Version effect |
| --- | --- | --- | --- | --- |
| Save draft version | `pages.edit` | Draft or published | Unchanged | Creates a new immutable page version and increments the page operation version. |
| Submit for review | `pages.edit` | Draft | In review | Increments the page operation version. |
| Return to draft | `pages.publish` | In review | Draft | Increments the page operation version and records the reason. |
| Publish reviewed version | `pages.publish` | In review | Published | Advances `published_version_id`, records `published_at`, and increments the page operation version. |

The database layer must reject stale expected versions with `40001`, illegal transitions with `22023`, unauthorized or tenant-mismatched access with insufficient privilege, and operation-key reuse with a divergent command/payload under a unique constraint. A missing or inconsistent event replay row is an unavailable failure, not a partial success.

## 4. Content safety and public separation

The server wrapper validates page title, slug, block schema, and metadata using the established typed block registry before calling a persistence RPC. Blocks remain JSON data; they are never treated as executable markup, script, style, or raw HTML. The public reader must continue to resolve only `pages.status = 'published'` and `published_version_id`; review and draft version data is tenant-private.

The first UI provides concise loading, empty, denied, conflict, success, retry, and desktop/mobile states. It provides no email, newsletter, subscriber import/export, public form, script snippet, provider, webhook, or queue control. A successful page publish is a database publication state only; it is not evidence of cache purge, email distribution, SEO indexing, or external delivery.

## 5. Required evidence and release boundary

The code increment requires domain and server contracts; a rollback-only, disposable-target database fixture; accessible browser evidence for the canonical page-review queue; a build and shared-test gate; and a verification/runbook pair. It must explicitly demonstrate content-editor, publisher, owner, built-in staff, unlinked user, cross-tenant, stale-version, replay, direct-write, public-separation, and typed-block rejection cases.

No Phase 5 operational completion claim is permitted until the authorized owners perform the documented disposable migration rehearsal and controlled post-deploy proof. A safe rollback consists of a compatible application maintenance/hotfix path; it must **not** restore authenticated direct page writes or re-enable membership-only publishing.
