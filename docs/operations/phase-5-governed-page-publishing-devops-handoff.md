# Phase 5 DevOps Handoff — Governed Page Publishing

**Audience:** Authorized DevOps and database operators.
**Scope:** Controlled rehearsal and deployment of the governed page-review/publication database and application slice.
**Prohibited target:** Do not run any command in this handoff against `que.qubickle.com`, its production database, or production-derived credentials from this repository task. The implementation team has not accessed either.

> **Safety boundary.** This phase introduces a database authority boundary. Treat migration and fixture execution as a controlled change. A successful application build or inert fixture does not validate Supabase/Postgres policy behavior.

## 1. Change inventory

| Item | Path or name | Operational significance |
| --- | --- | --- |
| Migration | `supabase/migrations/20260827120000_governed_page_publishing.sql` | Alters page authority, lifecycle metadata, RLS, grants, public reader projection, and page RPCs. |
| Local authority fixture | `tests/security/governed-page-publishing-authority.local.sql` | Runs seeded assertions inside `BEGIN`/`ROLLBACK`; it must only reach an approved disposable/restored loopback database. |
| Guarded runner | `scripts/run-p5-governed-page-publishing-authority-local.sh` | Requires `SECURITY_TEST_TARGET=p5-local-disposable`, an explicit `P5_LOCAL_DATABASE_URL`, `127.0.0.1` or `localhost`, and a temporary database name. |
| Registered command | `pnpm run test:security:governed-page-publishing-local` | Executes the guarded runner. A refusal due to a missing/invalid target is expected and safe. |
| Application authority | `src/lib/governed-page-publishing.functions.ts` | Application deployment must include this boundary with the database migration; do not deploy a UI that points to RPCs absent from the target schema. |

## 2. Pre-flight checklist

Before any migration, DevOps must obtain a designated non-production database or a sanitized restored copy, confirm the full ordered migration history is present, take the environment’s approved backup/snapshot, and establish a maintenance/rollback owner. Verify that the target does not contain live customer data or production network access.

| Check | Required state |
| --- | --- |
| Target origin | Explicitly approved disposable/restored copy; loopback only for the local fixture. |
| Database name | Temporary and distinguishable from production. |
| Schema baseline | All repository migrations through Phase 4 applied in repository order. |
| Runner environment | `SECURITY_TEST_TARGET=p5-local-disposable`; `P5_LOCAL_DATABASE_URL` is supplied only through approved operator tooling and is not committed or logged. |
| Migration review | Review `20260827120000_governed_page_publishing.sql` for locally customized roles/policies before execution. |
| Release coordination | App and database change windows are coordinated so there is no deployed route calling missing governed RPCs. |

## 3. Disposable rehearsal procedure

Apply the repository migration sequence to the approved target using the organization’s established migration operator. Do not use an ad-hoc direct connection to production. After the Phase 5 migration is present, run:

```bash
SECURITY_TEST_TARGET=p5-local-disposable \
P5_LOCAL_DATABASE_URL='postgresql://…@127.0.0.1:5432/temporary_approved_copy' \
pnpm run test:security:governed-page-publishing-local
```

The runner must reject non-loopback hosts, production-like URLs, non-temporary names, missing environment values, absent migration/RPC readiness, and a non-local test marker. The fixture must complete with no persistent test records because it ends in `ROLLBACK`.

Record the command’s redacted output, database migration state, test timestamp/time zone, code SHA, operator identity, and result. A fixture failure is a release blocker; do not weaken RLS, restore browser mutation grants, or bypass expected-version checks merely to pass it.

## 4. Controlled application deployment proof

Deploy the compatible application only after the database rehearsal has passed and the schema is present in the controlled target. An authorized operator should then test distinct accounts/roles against non-production data:

| Scenario | Expected result |
| --- | --- |
| Owner / page editor | Can create/save typed draft content and submit a draft for review; cannot submit an unsupported form or shortcode block. |
| Publisher without editor capability | Can return or publish an in-review page but cannot alter page-version content. |
| Built-in staff / ordinary member | Cannot write, submit, return, publish, or directly mutate page tables. |
| Cross-tenant caller | Cannot read review/draft content or operate on another company’s page. |
| Public visitor | Sees only the last current published version, including while later private review occurs. |
| Stale client and duplicate request | Receives the bounded conflict/replay result; no double event/version advancement occurs. |

Verify that browser route discovery does not substitute for RPC denial, and confirm no mail, subscriber write, webhook, calendar, provider, queue, SDK/MCP, or QBX action is emitted. Record browser console errors, server logs, policy/RPC result identifiers, role exercised, page ID, and UTC timestamps without copying personal content into the release record.

## 5. Failure response and rollback boundary

If migration, authority evidence, or controlled browser proof fails, stop the deployment. Preserve redacted diagnostics and use the approved database recovery procedure for the environment. The safe application response is a compatible maintenance/hotfix path that stops calls to the governed command or disables the page route while investigating.

Do **not** roll back by re-granting `authenticated` direct writes to `pages`/`page_versions`, reinstating membership-only page mutations, exposing draft/review records publicly, or falling back to an unchecked publishing function. A schema rollback requires an operator-reviewed, data-preserving migration plan because page lifecycle/version/event records may already exist.

## 6. Explicitly deferred operations

This handoff does not authorize newsletter sending, subscriber acquisition, public forms, standalone embeds, redirects, cache/search automation, external providers, webhooks, queues, SDK/MCP, QBX, AI calls, or autonomous jobs. Each requires its own consent, authorization, abuse prevention, rate limiting, operational controls, provider-result truth, audit, retry/compensation, kill switch, and independent verification before exposure.
