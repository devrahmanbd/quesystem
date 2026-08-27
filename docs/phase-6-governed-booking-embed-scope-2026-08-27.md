# Phase 6 — Governed Booking Embed Publication: First Vertical Slice

**Status:** Source increment prepared; database authority rehearsal and controlled deployment proof remain required.
**Repository:** `devrahmanbd/quesystem2`
**Authority boundary:** Authenticated super administrator, direct company owner, or a company member with the named, tenant-scoped `embeds.manage` capability.
**Out of scope:** Custom-form embeds, DNS/custom-domain changes, newsletter/form delivery, analytics collection, external providers, webhooks, queues, SDK/MCP, QBX, and autonomous work.

> **Scope decision.** This increment formalizes one safe booking-embed publication lifecycle. It replaces the legacy wildcard/default-allow client preflight with a database-authoritative publication, explicit HTTPS origin policy, browser-enforced frame-ancestor response policy, rotation and revocation. It does not turn every legacy `/u/:slug/book?embed=1` link or a dashboard snippet into an authorized integration.

## 1. Inventory and correction

The existing `embed_allowlist` accepts `*`, uses `NULL` as a legacy allow-any value, defaults to allow on an empty list, and is mutated through member-only server functions. The public preflight accepts a caller-supplied origin, treats `null` as permitted, and fails open on infrastructure errors. The legacy SDK posts cross-window messages with `"*"`. Those controls are presentation or advisory paths, not an enforceable embed authority boundary.

| Existing behavior | Security issue | Phase 6 decision |
| --- | --- | --- |
| `embed_allowlist` default allow with `NULL` / `*` | Unconfigured tenants can be framed by any origin. | New publications start inaccessible until an explicit origin is registered; legacy allow semantics are retired. |
| Client-reported `/check-origin` result | Caller can claim an origin and an error returns allowed. | It becomes fail-closed/deprecated and is not used to decide rendering. |
| `/u/:slug/book?embed=1` | The query flag itself grants an embedded presentation state. | Embedded rendering requires an active opaque publication identifier and a resolved policy. |
| Wildcard `postMessage` | Cross-window messages can reach an unintended recipient or be accepted from an unintended sender. | The embedded booker derives and validates an allowed parent origin, and the SDK checks QUE origin plus iframe source. |
| Public analytics RPC / anon insert | Unbounded event writes permit spam and create an operational-data claim without retention/abuse controls. | New publications emit no embed analytics. Legacy public event execution and anonymous write paths are disabled. |

## 2. Publication and authority model

The migration introduces `booking_embed_publications`, `booking_embed_publication_origins`, and immutable `booking_embed_lifecycle_events`. A publication references one tenant and booking slug, owns a random opaque publication UUID, has a monotonically increasing operation version, and may be `active` or `revoked`. A tenant can maintain multiple active publications for a booking surface only when their opaque identifiers and origin lists remain distinct.

| Actor | `embeds.manage` | Permitted action |
| --- | ---: | --- |
| Super admin | Yes | Administrative lifecycle commands through the authenticated RPC only. |
| Company owner | Yes | Create a publication, register/rotate an origin, revoke a publication, and inspect its bounded state. |
| Explicit custom embed manager | Yes | Same company-scoped actions when the custom role is granted `embeds.manage`. |
| Built-in staff / ordinary member | No | No publication mutation and no raw origin/private lifecycle read. |
| Anonymous visitor | No | May load an active embed only if the browser’s frame-ancestor policy matches a registered origin. |

The client permission result is route discovery only. The RPC validates the authenticated company, named capability, resource ownership, expected operation version, operation UUID replay invariants, and an advisory transaction lock. It appends one immutable lifecycle event per successful command and fails closed when a replay event or origin record is inconsistent.

## 3. Origin and frame policy

An origin must be a normalized `https://host` web origin. The first production increment rejects wildcards, paths, query strings, fragments, credentials, `http:`, opaque/null origins, local/private hosts, and ports unless a separately documented test-only policy applies. Origins are exact-match only; registering `https://example.com` does not authorize a subdomain.

The booker receives a publication UUID only in a new governed embed snippet. For `?embed=1`, the public booking route obtains an active publication for the route slug and sends a `Content-Security-Policy: frame-ancestors …` response generated from the publication’s registered origins. If no active publication, no registered origin, invalid UUID, tenant/slug mismatch, or policy-resolution error exists, the response is `frame-ancestors 'none'` and the embedded view renders an accessible unavailable fallback. Non-embedded public booking links also receive `frame-ancestors 'none'`; direct top-level booking remains available.

The managed JS loader (version 2) is an optional convenience wrapper, not a security decision-maker. It uses the publication’s opaque frame URL, verifies QUE’s expected message origin and the specific iframe source, and never uses `"*"` as a target origin. If a parent referrer cannot be established safely, the embed stays usable for keyboard booking but suppresses optional dynamic-height messages; it does not broaden the target origin.

## 4. Lifecycle, idempotency, and recovery

| Command | Required capability | Expected version | Result |
| --- | --- | ---: | --- |
| Create publication | `embeds.manage` | None | Creates active publication with one validated origin and immutable `created` event. |
| Add/rotate origin | `embeds.manage` | Current version | Validates a new exact origin, increments version, and records the origin event. Existing origin remains active unless explicitly retired. |
| Revoke publication | `embeds.manage` | Current version | Marks the publication revoked, increments version, records a reason, and prevents new frame policy resolution immediately after deployment. |
| Retry same command | Same actor, publication, command, and payload | Same operation UUID | Returns the immutable prior result without a duplicate mutation/event. |

Stale versions return a bounded conflict. A reused operation UUID with a different command, publication, actor, or payload is rejected. Revocation is a safety control, not a deletion path; a public frame shows an accessible fallback rather than a blank or redirected document. The initial implementation deliberately has no origin health probe, DNS validation, analytics, retry worker, cache invalidation guarantee, or external delivery.

## 5. UX, accessibility, and public claims

The canonical `/dashboard/embed` route becomes a capability-aware publication console. It presents a compact publication list, exact-origin registration guidance, copyable opaque iframe snippet, version/revocation status, clear recovery for a stale update, denied state, empty state, loading/error state, keyboard-safe confirmation for revocation, and a local-only non-mutating fixture. It must not call a user’s web site, probe their domain, emit analytics, or claim that an embed is live merely because a snippet was copied.

The embedded booking fallback tells a visitor that the host has not authorized this booking frame and supplies an accessible top-level booking link. It does not expose private tenant configuration, origin lists, lifecycle reasons, or opaque publication identifiers beyond the current frame URL.

## 6. Evidence and operational boundary

The source increment requires domain/server/UI contracts, a rollback-only disposable-target fixture, static and browser evidence, a build/full/release test gate, and a verification/DevOps handoff. The database fixture must prove owner/custom-role approval, built-in-staff denial, unlinked and cross-tenant denial, exact origin validation, tenant/slug mismatch, stale version, idempotent replay, divergent operation collision, direct-write rejection, read isolation, revocation, and legacy anonymous event-write disabling.

Operational completion additionally requires a controlled browser header proof from an approved non-production environment for authorized and unauthorized parent origins, plus an accessible fallback check. DNS/domain ownership, custom-form embedding, public abuse/load testing, quotas, third-party CSP compatibility, CDN/cache purge behavior, and a custom-domain rollback require separate approved scopes and evidence.
