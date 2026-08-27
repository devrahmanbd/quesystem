# Phase 6 DevOps Handoff — Governed Booking-Embed Publication

**Audience:** Authorized DevOps and database operators.
**Scope:** Controlled rehearsal and deployment of the governed booking-embed publication authority slice.
**Prohibited target:** Do not run this handoff’s migration, fixture, or browser checks against `que.qubickle.com`, its production database, or production-derived credentials from this repository task. The implementation team did not access any of those targets.

> **Safety boundary.** A build, a local fixture, or a copied snippet does not prove an embed is authorized. The database public resolver plus the browser-enforced `Content-Security-Policy: frame-ancestors` header are the relevant runtime authority. Treat this as a coordinated database-and-application change.

## 1. Change inventory

| Item | Path or name | Operational significance |
| --- | --- | --- |
| Migration | `supabase/migrations/20260827130000_governed_booking_embed_publications.sql` | Creates governed publication/origin/event records, `embeds.manage` grant, atomic lifecycle RPCs, strict public frame-policy resolver, RLS, privileges, and legacy allowlist/analytics revocations. |
| Authority fixture | `tests/security/governed-booking-embed-authority.local.sql` | Seeds disposable identities/tenants and asserts authority inside `BEGIN`/`ROLLBACK`; it must leave no test records. |
| Guarded runner | `scripts/run-p6-governed-booking-embed-authority-local.sh` | Requires `SECURITY_TEST_TARGET=p6-local-disposable`, `P6_LOCAL_DATABASE_URL`, loopback-only host, a temporary database name, readiness checks, and the local test marker. |
| Registered command | `pnpm run test:security:governed-booking-embed-local` | Runs the guarded authority fixture. A refusal for a missing or invalid target is expected and safe. |
| Application boundaries | `src/lib/governed-booking-embeds.functions.ts`, `/dashboard/embed`, `/embed/que-embed/v2`, and `/u/:slug/book` | Must be deployed only with the matching migration; the application calls new RPCs and relies on the resolver-generated header. |
| Retired paths | legacy v1 loader, legacy `/api/public/embed/*` loader/preflight/analytics, and legacy admin allowlist surface | Remain no-store, fail-closed retirement paths. Do not restore them for compatibility. |

## 2. Pre-flight and stop conditions

Before changing an environment, DevOps must designate a non-production disposable or sanitized restored database, confirm the full ordered repository migration history through Phase 5, take the environment’s approved backup/snapshot, identify the rollback and incident owner, and coordinate the compatible application revision with the migration window. The target must not contain live customer data or production network access.

| Check | Required state |
| --- | --- |
| Target network | An approved disposable/restored target. The local authority runner permits only `127.0.0.1` or `localhost`. |
| Database name | Temporary and visibly non-production; the runner rejects production-like names. |
| Migration baseline | Repository migrations through `20260827120000_governed_page_publishing.sql` are present in repository order before Phase 6. |
| Migration review | Review `20260827130000_governed_booking_embed_publications.sql` against locally customized Postgres roles, function ownership, and grants before execution. |
| Runner inputs | Provide `SECURITY_TEST_TARGET=p6-local-disposable` and `P6_LOCAL_DATABASE_URL` through approved operator tooling only. Do not commit, paste, or retain a connection string in a task artifact. |
| Stop condition | Stop if a target is not disposable, is not loopback for the local fixture, is production-like, lacks migration readiness, or the application revision does not include the matching routes/RPC client contract. |

## 3. Disposable rehearsal procedure

Apply the repository migrations in order to the approved target using the organization’s migration operator. After the Phase 6 migration is present, execute the guarded fixture with a redacted, operator-supplied loopback URL:

```bash
SECURITY_TEST_TARGET=p6-local-disposable \
P6_LOCAL_DATABASE_URL='postgresql://…@127.0.0.1:5432/temporary_approved_copy' \
pnpm run test:security:governed-booking-embed-local
```

The runner must reject a missing URL, non-loopback host, production-like URL/database name, absent migration/RPC readiness, or missing local marker before `psql` is invoked. The SQL fixture must end in `ROLLBACK`. Record redacted command output, migration state, test timestamp and time zone, code SHA, operator identity, and result. A fixture failure blocks deployment; do not relax RLS, re-grant direct writes, or weaken origin validation to make it pass.

| Required rehearsal assertion | Expected outcome |
| --- | --- |
| Owner and delegated `embeds.manage` authority | Each may create only its tenant’s governed publication through the RPC. |
| Built-in staff, unlinked caller, and cross-tenant caller | Cannot mutate or read private tenant publication/origin/event records. |
| Origin controls | Reject `http`, wildcard, null/opaque, credential-bearing, path/query/fragment, local/private, and port-bearing origins; accept only normalized exact HTTPS hosts. |
| Public frame policy | Returns exact active origins only for the matching published, unsuspended tenant and active opaque publication; returns `frame-ancestors 'none'` otherwise. |
| Lifecycle consistency | Enforce expected version, idempotent same-operation replay, divergent operation collision denial, revocation, event integrity, and immutable lifecycle rows. |
| Direct writes and legacy paths | Reject direct publication/origin/event mutation and legacy anonymous analytics/allowlist execution. |

## 4. Controlled application and CSP proof

Only after the disposable rehearsal passes and the migration is present in a coordinated non-production deployment, use non-production test tenants and non-sensitive booking content to capture a header matrix. Header inspection is necessary but not sufficient; follow it with actual browser framing behavior.

| Request or browser scenario | Required observation |
| --- | --- |
| Direct booking `/u/<booking>/book` | `Content-Security-Policy` includes `frame-ancestors 'none'`; top-level booking remains usable. |
| Governed frame for active matching UUID and exact allowed host | The response includes only its registered exact `https://host` values. A page hosted at the allowed origin can frame the booking route. |
| Unrelated host, missing/invalid UUID, wrong booking slug, no active origin, revoked publication, unpublished/suspended tenant | Policy resolves to `frame-ancestors 'none'`; browser frame is blocked or the embedded document renders its accessible unavailable fallback as designed. |
| v2 loader message behavior | Parent accepts optional resize messages only from the expected QUE origin and the specific iframe source; no wildcard target origin is emitted. |
| Legacy loader/preflight/analytics endpoints | Return fail-closed/no-store retirement behavior and do not create any event, allowlist, or publication mutation. |

During controlled UI proof, test company owner, delegated embed manager, built-in staff, unlinked user, and cross-tenant user separately. Confirm that hiding a dashboard control is never accepted as proof of RPC or RLS denial. Retain only redacted identifiers, role, route, header values, response result, browser console diagnostics, timestamp, and deployed SHA in release evidence; do not copy customer content or credentials.

## 5. Failure response and safe rollback

If migration, fixture, header behavior, frame behavior, or role-isolation proof fails, stop rollout. Preserve redacted diagnostics and follow the environment’s approved recovery procedure. The safe application response is an application-compatible maintenance/hotfix path that disables governed publication mutation/loader exposure while investigation proceeds.

Do **not** roll back by restoring wildcard/default allowlist behavior, permitting `NULL` origins, accepting a caller-reported preflight origin, re-enabling anonymous analytics, re-granting direct writes to the governed tables, or reverting to member-only raw allowlist mutation. Do not drop governed publication/origin/event data or restore an older migration snapshot after production records exist without an operator-reviewed, data-preserving plan. Revocation must remain usable as the immediate containment control.

## 6. Explicitly deferred operations

This handoff does not authorize custom-form embedding, domain or DNS ownership changes, analytics collection, public load/abuse testing or quotas, CDN/cache manipulation, newsletter/form delivery, external providers, webhooks, queues, SDK/MCP, QBX, AI calls, or autonomous jobs. Each requires separate consent, authority, abuse protection, operational controls, provider-result truth, audit, recovery/compensation, kill-switch, and independent verification before exposure.
