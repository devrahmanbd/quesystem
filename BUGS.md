# Deployment Remediation Record — 2026-08-21T19:38:47+06:00

> **Same instant on the Germany host:** `2026-08-21T15:38:47+02:00` (`Europe/Berlin`).
> **UTC:** `2026-08-21T13:38:47Z`.

This record replaces the two open deployment blockers recorded at `2026-08-21 16:36 +06`. Both have been remediated in the repository and validated through a cache-free local Node build. The final Docker-engine execution must still be run on the Germany host because Docker is not available in this validation environment.

| ID | Prior blocker | Status | Verified repository remediation |
|---|---|---|---|
| DPL-001 | Rolldown/Nitro SSR circular chunk import caused fresh images to crash at module evaluation | **Remediated; Docker-host validation pending** | `patch_chunks.py` conditionally breaks the known generated-chunk cycle; `scripts/verify-nitro-ssr.mjs` inspects the generated output and fails the build if the cycle remains. |
| DPL-002 | Bun 1.1 could not consume the project lockfile or provide the required Node `util` APIs | **Remediated; Docker-host validation pending** | Docker and deployment helpers now use pinned Node 22 and pnpm 9 with `pnpm install --frozen-lockfile`; Bun is not in any supported production build path. |

## DPL-001 — Rolldown/Nitro SSR chunk cycle

### Root cause

Some Rolldown/Nitro outputs split server helpers into circular ESM chunks. Evaluating the consumer before the provider completed initialization could make `__exportAll` or `createMiddleware` undefined, causing the first SSR import to throw and returning HTTP 500 responses.

### Implemented remediation

The build now runs the following sequence through `pnpm run build:production`:

1. Build with the supported Node runtime using `NITRO_PRESET=node-server RUNTIME=node pnpm exec vite build`.
2. Run the content-aware `patch_chunks.py` repair only if the vulnerable chunk signature is present.
3. Run `scripts/verify-nitro-ssr.mjs`, which verifies generated SSR chunks and the Node server entrypoint before the build can succeed.

The patch script now exits successfully when a current build does not contain the vulnerable pattern. It reports that no patch is required and leaves the verifier to provide the conclusive decision; it no longer reports a misleading abort for safe output.

### Verification evidence

The cache-free Node build completed on `2026-08-21T19:38:47+06:00` and emitted:

```text
helper-providing chunk not found — no patch required; run verify-nitro-ssr
[verify-nitro-ssr] verified 3 SSR chunks and .../.output/server/index.mjs
```

## DPL-002 — Bun 1.1 build incompatibility

### Root cause

The old image relied on `oven/bun:1.1-alpine`. That runtime could neither read the repository’s dependency-lock format reliably nor supply the Node API behavior required by the build chain. The resulting image was not reproducible from a cache-free build.

### Implemented remediation

The production path is now deliberately single-toolchain:

| Stage | Supported toolchain | Deterministic control |
|---|---|---|
| Docker build | `node:22-alpine` | `corepack prepare pnpm@9.15.5 --activate` |
| Dependency install | pnpm 9.15.5 | `pnpm install --frozen-lockfile` |
| Application build | Node 22 | `pnpm run build:production` |
| Runtime | Node 22 | `node .output/server/index.mjs` |

The Dockerfile, Compose configuration, deployment helper, Ubuntu bootstrap, and atomic update script have been aligned with that path. No supported deployment file invokes Bun.

## Required host validation on the Germany server

Run these commands in the QUE application directory on the Germany host before replacing the running service:

```bash
git pull --ff-only origin main
docker compose build --no-cache
docker compose up -d --force-recreate
docker compose ps
docker compose logs --tail=150 que
curl --fail --silent --show-error http://127.0.0.1:4321/api/public/healthz
```

The container health endpoint needs the real self-hosted Supabase environment. A `503` with `"db":"fail"` when variables are deliberately absent is an expected configuration result, not evidence of an SSR-cycle regression. With production variables present, the expected response is an HTTP `200` status with `"status":"ok"`.

## Timezone operating convention

Keep the host in `Europe/Berlin`. Use `Asia/Dhaka` for Bangladesh operator review, release notes, and business coordination. Write all incident and deployment timestamps in ISO 8601 with a numeric offset or in UTC, rather than ambiguous local clock values.

## Resolution criteria

Mark **DPL-001** and **DPL-002** fully closed only after the Germany-host `docker compose build --no-cache` and first configured health check both complete successfully. Until then, they are remediated in source and pending host confirmation.
