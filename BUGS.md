# Deployment Remediation Record — 2026-08-21T20:24:00+06:00

> **Same instant on the Germany host:** `2026-08-21T16:24:00+02:00` (`Europe/Berlin`).
> **UTC:** `2026-08-21T14:24:00Z`.

This record is based on a cache-free Docker reproduction performed locally against the same commit that previously failed to deploy. It replaces inference with a captured build failure, a targeted code fix, and a successful rebuilt production image.

| ID | Reproduced failure | Root cause | Resolution status |
|---|---|---|---|
| DPL-001 | Nitro/Rolldown SSR chunks could form a circular import on some generated outputs. | Generated chunk ordering could evaluate a consumer before its provider initialized. | **Guarded:** the existing repair is conditional and the SSR verifier passed in the reproduced Docker image. |
| DPL-002 | Bun 1.1 could not reliably install or build this pnpm/Node application. | The old image used an unsupported toolchain for the lockfile and Node API surface. | **Closed in source:** Docker uses pinned Node 22.16.0 and pnpm 9.15.5. |
| DPL-003 | `docker build --no-cache` stopped at Rolldown `UNRESOLVED_IMPORT` before an image existed. | Browser code imported `tests/.artifacts/evidence-manifest.json`, while `.dockerignore` correctly excluded `tests/` from the image context. | **Fixed and reproduced:** the helper now imports a tracked source bundle synchronized by the capture pipeline; a fresh Docker image completed successfully. |
| DPL-004 | A build with omitted `VITE_*` inputs can start but emits browser assets that report missing Supabase configuration. | Vite embeds public environment variables at build time; runtime container variables cannot repair compiled browser code. | **Prevented:** Compose and the production build now refuse missing build-time or required runtime configuration. |

## DPL-003 — Docker-excluded evidence manifest

### Captured failure

The exact cache-free image build failed during `pnpm run build:production` with:

```text
[UNRESOLVED_IMPORT] Could not resolve '../../tests/.artifacts/evidence-manifest.json'
in src/lib/evidence-badge.helpers.ts
```

The import came from a client-reachable helper. The source artifact existed on the developer workspace, which made ordinary local builds appear healthy, but Docker did not receive it because `.dockerignore` excludes the complete `tests/` tree. This was the concrete reason the container deployment continued to fail.

### Implemented remediation

The marketing evidence helper now imports `src/lib/evidence-manifest.bundle.json`, a tracked and redacted deployment-safe bundle. `tests/scripts/capture-evidence.ts` writes both its operational audit artifact and this source bundle in the same operation. The unit suite now rejects a release if those two manifests drift apart.

### Verification evidence

The repaired command completed from a cache-free Docker build:

```text
[verify-nitro-ssr] verified 3 SSR chunks and /app/.output/server/index.mjs
... naming to docker.io/library/que-saas:repro-fixed
... DONE
```

The rebuilt image started successfully as the non-root `app` user and served the SSR root route with a configuration-complete local candidate. Health remains correctly **degraded** when supplied placeholder database credentials; that validates the dependency check without making a claim about production database connectivity.

## DPL-004 — Build-time browser configuration

Vite public variables must be present while the image is built. Supplying only `SUPABASE_*` at `docker run` time cannot change an already compiled browser bundle. The release gate correctly exposed this as client-side missing-configuration console errors when the test image was deliberately built without `VITE_*` values.

`scripts/verify-production-build-env.mjs` now rejects `build:production` if any of these are missing: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, or `VITE_SUPABASE_PROJECT_ID`. Compose has matching required-variable guards for build arguments and the server-side configuration: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_PROJECT_ID`, and `PUBLIC_SITE_URL`.

## Required Germany-host deployment validation

On the Germany host, place the actual self-hosted Supabase values in the application's deployment environment file before building. Do not place secrets in a committed file. Then run the following from the repository root:

```bash
git pull --ff-only origin main
docker compose config --quiet
docker compose build --no-cache
docker compose up -d --force-recreate
docker compose ps
docker compose logs --tail=150 web
curl --fail --silent --show-error http://127.0.0.1:3000/api/public/healthz
```

The expected configured health response is HTTP `200` with `"status":"ok"`. A `503` with `"db":"fail"` is an intentional dependency-health signal when Supabase variables are absent, invalid, unreachable, or rejected; it is not the former Docker build failure.

## Timezone operating convention

Keep the host in `Europe/Berlin`. Use `Asia/Dhaka` for Bangladesh operator review and release communication. Record deployment and incident events with ISO 8601 numeric offsets or UTC, never ambiguous local-only timestamps.
