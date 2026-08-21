# QUE Docker Deployment Reproduction and Repair

**Recorded:** 2026-08-21T20:24:00+06:00 (Asia/Dhaka)  
**Same instant, host context:** 2026-08-21T16:24:00+02:00 (Europe/Berlin)  
**Repository commit:** `0474d2c` — `fix(deploy): reproduce and prevent Docker artifact failure`

## Outcome

The previously unresolved QUE container deployment failure was reproduced with an actual local Docker engine, not inferred from a source-only build. The cache-free image build failed before producing an image because production code imported a test-only artifact that Docker correctly excluded from the build context. The repair was implemented, rebuilt from scratch, started successfully as a non-root process, and passed the complete Playwright browser release gate.

| Area | Result | Evidence |
|---|---|---|
| Exact old image build | Failed as reproduced | Rolldown emitted `UNRESOLVED_IMPORT` for `../../tests/.artifacts/evidence-manifest.json`. |
| Root cause | Confirmed | `.dockerignore` excludes `tests/`, while `src/lib/evidence-badge.helpers.ts` imported `tests/.artifacts/evidence-manifest.json`. |
| New cache-free Docker image | Passed | `que-saas:repro-guarded` built through `pnpm install --frozen-lockfile`, Vite/Nitro build, SSR verification, and runtime image export. |
| SSR verification | Passed | `[verify-nitro-ssr] verified 3 SSR chunks and /app/.output/server/index.mjs`. |
| Container execution | Passed | Image served `/`, `/pricing`, `/why-que`, `/resources`, and `/blog` with HTTP 200 and substantial SSR response bodies; process ran as user `app`. |
| Browser release gate | Passed | `9 passed (3.4m)` against the built Docker candidate: 21 public routes across five viewports plus four navigation/auth interactions. |
| Evidence manifest contract | Passed | `33 passed` in `tests/unit/evidence-manifest.test.ts`, including source-bundle synchronization. |
| Compose parsing | Passed | `docker compose config --quiet` accepted a complete deployment-equivalent variable set without warnings. |

## Reproduced Failure

The exact pre-repair cache-free image build stopped inside the Vite/Rolldown production build with the following import failure:

```text
[UNRESOLVED_IMPORT] Could not resolve '../../tests/.artifacts/evidence-manifest.json'
in src/lib/evidence-badge.helpers.ts
```

The import worked from a developer checkout because the generated audit artifact existed under `tests/.artifacts`. It could not work in a production image because the Docker build context intentionally excludes `tests/`. This was a genuine container-only discrepancy and explains why the local Node build had previously succeeded while deployment still failed.

## Implemented Repair

The deployment-safe source bundle is now `src/lib/evidence-manifest.bundle.json`. It is tracked, redacted, and consumed by `src/lib/evidence-badge.helpers.ts`, so runtime client code never depends on an excluded test directory.

The evidence-capture workflow writes both the operational artifact and the source bundle. The evidence-manifest unit suite contains an explicit synchronization assertion, preventing the two representations from drifting.

The deployment path also now prevents a second configuration class of browser failure. `scripts/verify-production-build-env.mjs` fails `build:production` before output generation when any build-time public variable is absent:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
VITE_SUPABASE_PROJECT_ID
```

Those values are embedded by Vite during the image build. Runtime-only variables cannot repair a browser bundle built without them. `docker-compose.yml` now uses required-variable expressions for those build arguments and for server-side Supabase configuration plus `PUBLIC_SITE_URL`.

## Validation Detail

The release candidate was deliberately built with non-secret placeholder configuration and then run with matching placeholder server configuration. This validates image construction, SSR route execution, browser JavaScript wiring, responsive rendering, and user-facing navigation without accessing real customer data or making privileged account changes.

The dependency health endpoint remained degraded under deliberately invalid placeholder database credentials. That is expected behavior: health returns `503` with `db: fail` when Supabase is unreachable or rejects configuration. It is distinct from the former image-build failure. A Germany-host deployment with the real self-hosted Supabase environment must return `200` and `status: ok` before operational closure.

## Germany Host Validation

From the QUE repository root on the Germany host, ensure the real deployment environment provides all required variables, then run:

```bash
git pull --ff-only origin main
docker compose config --quiet
docker compose build --no-cache
docker compose up -d --force-recreate
docker compose ps
docker compose logs --tail=150 web
curl --fail --silent --show-error http://127.0.0.1:3000/api/public/healthz
```

The deployment environment must provide the following names without committing their values to Git:

| Build time | Runtime |
|---|---|
| `VITE_SUPABASE_URL` | `SUPABASE_URL` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `SUPABASE_PUBLISHABLE_KEY` |
| `VITE_SUPABASE_PROJECT_ID` | `SUPABASE_SERVICE_ROLE_KEY` |
|  | `SUPABASE_PROJECT_ID` |
|  | `PUBLIC_SITE_URL` |

## Remaining Limitation

The live domain returned **502 Bad Gateway** during this investigation. The local image itself now builds and passes browser-led validation, but the agent does not have SSH access to the Germany host or the production environment values required to perform the final configured database health request. The host command sequence above is the remaining operational confirmation, not an unresolved container-build defect.
