# AGENTS.md — QUE System

> History note: published git history was rewritten once (2026-12-06, owner-authorized) to remove exposed credentials; do not rewrite it again without explicit owner authorization. Lovable is no longer a contributor (reattributed via .mailmap, PR #40).

## Commands

| Task | Command |
|------|---------|
| Dev server | `bun run dev` (http://localhost:8080) |
| Lint | `bunx eslint .` |
| Typecheck | `bunx tsc --noEmit` (non-blocking in CI — `|| true`) |
| Unit tests | `bun run test` → `vitest run tests/unit` |
| Formal spec | `bun run test:spec` (TLC model check; skips cleanly without Java) |
| UI exploration | `bun run test:bombadil` (Bombadil vs staging, 2m, read-only) |
| Production build | `bun run build:production` (multi-step: scripts + patch + verify) |
| E2E smoke | `bash scripts/ops/smoke.sh` (builds if needed, starts server, runs Playwright) |
| E2E release | `bunx playwright test tests/e2e/release-smoke.spec.ts --project=chromium` |
| E2E security | `bunx playwright test tests/e2e/rls-regression.spec.ts tests/e2e/cross-tenant.spec.ts tests/e2e/rbac.spec.ts --project=chromium` |
| QA contrast | `bun run test:qa:contrast` |
| QA a11y | `bun run test:qa:public-a11y` |
| Release gate | `bun run test:release:gate` (contracts + build + git diff check; not the full launch gate) |
| Full launch evidence | `bun run tests/scripts/run-launch-gate.ts` (37 checks; required skips/failures must block) |

**Package manager:** `bun` for local dev. `pnpm@9.15.5` for Docker/CI production builds (`package.json` declares `packageManager: "pnpm@9.15.5"`). The Dockerfile uses `pnpm install --frozen-lockfile`. Do not mix.

**Node:** `>=22.0.0 <23`

## Testing mechanisms

Beyond example-based unit/E2E tests, QUE uses three more mechanisms.
Each covers a level the others cannot reach.

### TLA+ model checking (`specs/booking-admission/`)

PlusCal specs model concurrency protocols; TLC checks every interleaving.
The first spec models `create_public_booking_serialized`: fixed-order
advisory locks + re-check + insert, proving `NoDoubleBooking` and
deadlock freedom. A naive no-lock variant is the negative control — TLC
must find its violation, or the model has lost its teeth. Run with
`bun run test:spec` (exit 2 = toolchain absent, recorded as skipped by
the launch gate, never as a pass). Specs are committed with their
translation; checking never mutates the tree. Maintenance contract: if
the RPC's lock order or re-check changes, the spec changes with it. The
spec proves the protocol design; the SQL bodies (TODO 1.1) and live
probes (TODO 1.2) prove the deployed code.

### Property-based testing (`tests/unit/property-harness.ts`)

Seeded, deterministic, zero-dependency: `checkProperty` runs an invariant
over generated inputs and reports the seed + failing input on failure.
No shrinking — minimize counterexamples by hand. Current properties:
the RLHF reward function (bounds, precedence, monotonicity, clamping,
symmetry) and the RLHF pairing core (filtering, limit, pairing,
channel, determinism). Property tests live in `tests/unit` and run with
the suite. fast-check is the follow-up once the pnpm lockfile refresh
lands; do not grow the harness into a framework.

### Bombadil UI exploration (`bombadil/`)

Bombadil (MIT, Antithesis) autonomously explores the UI checking
properties: default HTTP/exception/console checks plus QUE properties
(page titles, `/status` checked-at timestamp). Read-only by
construction: the CLI `--allow-url` boundary keeps it on public
marketing pages, clicks inside `<form>` elements are filtered out, and
no input generator is exported. Runs against staging only, bounded
(2m default); longer runs belong in a scheduled job, not the suite or
the launch gate. The npm package is types-only; the binary bundles the
spec runtime, so no dependency was added. Reproduce a run from its
trace before fixing; never silence a property. Trial status 2026-11-18: BLOCKED — Bombadil 0.7.10 cannot drive QUE’s pages (see bombadil/README.md); retry on a newer release. Do not weaken the CSP to accommodate the tool.

### Lean: evaluated, not adopted

Lean proves properties of Lean code. QUE has no TypeScript↔Lean bridge,
so a Lean proof would verify a re-model, not the shipped code — strictly
less assurance per effort than TLA+ (protocol), property tests (code),
and Bombadil (UI). Revisit only if a verified bridge appears.

### RL + harness wiring

The RLHF pairing rule lives in the pure core `src/lib/ai/rlhf-pairing.ts`
(dependency-injected, property-tested); the exporter resolves prompts
and channels and delegates. The launch gate
(`tests/scripts/run-launch-gate.ts`) carries a required `formal-spec`
gate that runs `check.sh`. A missing Java/TLC toolchain is reported as
skipped in the artifact but is NOT release evidence: required skipped
gates block the overall verdict. A skipped check is never a pass.


## AI-assisted engineering (model- and vendor-neutral)

These instructions apply equally to human contributors and to every AI
coding agent, IDE assistant, model, CLI, or autonomous software agent.
QUE does not mandate Gemini, Codex, Muse, Claude, or any particular
provider, model family, editor, or agent runtime. Use whichever approved
tool is effective for the task; the engineering and evidence requirements
do not change with the tool.

- **Canonical instructions:** This file is the repository-wide source of
  engineering rules. An agent may also read tool-specific instruction
  files, but must not let them weaken or contradict this file. Keep any
  tool-specific adapter short and refer back to `AGENTS.md`; do not fork
  the engineering policy into vendor-specific copies.
- **Treat generated work as untrusted:** Model output, code, tests,
  migrations, shell commands, package changes, configuration, summaries,
  and claimed test results are proposals until independently inspected
  or executed. Fluency and confidence are not evidence.
- **Understand before editing:** Read this file and the relevant source,
  callers, migrations, policies, tests, TODO/roadmap entries, and
  operational documentation. Establish the requested behavior,
  invariants, affected boundaries, failure modes, and acceptance tests
  before changing code.
- **Plan proportionately:** For a small isolated change, state the
  intended change and test. For a cross-cutting or Class A change, write
  down the invariants, threat/failure scenarios, migration and rollback
  plan, and verification matrix before implementation.
- **Tests must be discriminating:** Add regression tests that fail on
  the defect being fixed. Prefer independent oracles and real boundaries
  where required. Do not test only that a mock returns what the test
  configured it to return. Do not weaken assertions, security controls,
  CSP, RLS, or release gates to obtain a green result.
- **Independent review:** For important changes, request an adversarial
  review that starts from the requirement and diff, not the implementer's
  explanation. A second model/provider can add diversity but is optional;
  different model names do not guarantee independent reasoning. Humans
  remain responsible for review and release authorization.
- **Respect tool and environment boundaries:** Use least privilege.
  Read-only inspection is the default. Do not access, expose, copy, or
  place secrets in prompts, source, fixtures, logs, or reports. Do not
  mutate production data, run destructive commands, change protected
  infrastructure, merge, or deploy without explicit authorization for
  that operation. Never assume a tool is available or that an action
  succeeded; verify its actual result.
- **Report execution honestly:** For every relevant check, report its
  exact command, target commit, environment, exit status, and artifact
  location. Distinguish passed, failed, skipped, flaky, blocked, and
  not-run. Do not infer execution from a file's existence or from a
  previous run. A skipped required check is not a pass.
- **No self-certification:** An agent may propose code and summarize
  evidence, but cannot approve its own work, waive required checks, or
  authorize a production release. Human owners retain those decisions.
- **Finish with a useful handoff:** Summarize changed files, behavioral
  impact, tests actually run, results, known limitations, unresolved
  risks, and commit/PR reference. Do not claim completion beyond the
  evidence collected.

The model or agent can change from task to task. These requirements,
security boundaries, and release standards cannot.

## Multi-agent coordination

Parallel agents coordinate through `docs/handoffs/` and `.scope/` (policy:
`docs/handoffs/README.md`). Each agent is the sole writer of its own
handoff (`docs/handoffs/<agent>.md`) and scope declaration
(`.scope/<agent>.json`); every agent may read all of them. A branch's
scope is declared in the agent's own declaration file and checked with
`SCOPE_DECLARATION=.scope/<agent>.json bun run check:scope` — the guard
never infers an agent from a branch name, and the root `change-scope.json`
is legacy, not a shared write target. A handoff records status, evidence,
and directed requests between agents and the owner; it is not
authorization to apply migrations, change live systems, merge, deploy, or
resolve an owner decision.

## Architecture

- **Framework:** TanStack Start (React 19, Vite 8, Nitro SSR)
- **Styling:** Tailwind v4 + `src/styles.css` (monolithic, 36K lines — avoid adding to it)
- **Backend:** Supabase (Postgres + Auth + Storage + Realtime)
- **Deploy:** systemd service on the production host, via the manual `deploy.yml` workflow (workflow_dispatch only); no auto-deploy on push to `main`

### Key files

| File | Purpose |
|------|---------|
| `src/start.ts` | Server entry — middleware, CSP nonces, security headers |
| `src/server.ts` | SSR error wrapper |
| `src/routes/__root.tsx` | Root shell — HTML, JSON-LD (SSR-only), GTM, skip link, auth listener |
| `src/routes/index.tsx` | Homepage — nav, hero, all marketing sections |
| `src/styles.css` | Monolithic CSS (must be decomposed into route modules) |
| `DESIGN.md` | Design tokens — colors, typography, spacing, components |
| `vite.config.ts` | Vite config via `@lovable.dev/vite-tanstack-config` |
| `playwright.config.ts` | E2E config — port 8080, Chromium only, artifacts in `tests/.artifacts` |

### Route structure

- **Public routes:** `src/routes/*.tsx` (about, pricing, features, blog, docs, etc.)
- **Authenticated routes:** `src/routes/_authenticated/` (admin, moderation, settings)
- **Tenant routes:** `src/routes/u.$slug.*` (multi-tenant booking pages)
- **Embed routes:** `src/routes/embed/` (sandboxed iframe widgets)
- **API routes:** `src/routes/api/`

## TanStack Start gotchas

1. **JSON-LD SSR-only:** Guard with `typeof window !== "undefined" ? [] : [...]`. Duplicate schemas appear during hydration if rendered on both server and client.

2. **Canonicals at route level only:** Root layout must NOT emit a bare canonical. Each route declares its own absolute canonical in its `head()`.

3. **No `server-only` import:** TanStack Start doesn't use Next.js `server-only`. Use `*.server.ts` suffix or `@tanstack/react-start/server-only`.

4. **Server function request headers:**
   ```ts
   import { getRequestHeader } from "@tanstack/react-start/server";
   const ip = getRequestHeader("cf-connecting-ip") ?? getRequestHeader("x-forwarded-for") ?? "unknown";
   ```
   Do NOT try to read `context.request` — middleware passes `{ supabase, userId, claims }`.

5. **Server function calling convention:** POST server functions with `inputValidator` require `{ data: { ... } }` payload shape from the client.

6. **Admin routes** go under `src/routes/_authenticated/` to inherit auth middleware.

## ESLint

- `server-only` import is banned (error)
- `react-refresh/only-export-components` is a warning
- `@typescript-eslint/no-unused-vars` is off
- Prettier is integrated via `eslint-plugin-prettier`

## JSX rules

- Never leave trailing commas after the last attribute in self-closing JSX: `<Component prop="val" />` not `<Component prop="val", />`
- `verbatimModuleSyntax: false` in tsconfig

## CSS architecture

`src/styles.css` is 36K+ lines — a monolithic file containing all marketing page styles. **Do not add new styles to it.** Use Tailwind utilities or CSS modules per route. The root layout imports it via `import appCss from "../styles.css?url"`.

## Design tokens

All design tokens are in `DESIGN.md`. Do not improvise colors or fonts.

- **Ink:** `#0A0A0A` (not `#000000`)
- **Action Blue:** `#1877F2` (CTAs, focus rings)
- **Calm Pink:** `#F43F5E` / surface `#FFF5F6` / border `#FFE4E8`
- **Fonts:** Sora (display), Manrope (body), JetBrains Mono (data)
- **Mobile floor:** 375px and 390px without horizontal clipping

## Security

- CSP with per-request nonce + `strict-dynamic` — see `src/start.ts`
- OWASP headers: `X-Content-Type-Options`, `X-Frame-Options`, `HSTS`, `Referrer-Policy`, `Permissions-Policy`
- Multi-tenant RLS on 100% of tables
- SVG uploads sanitized via `src/lib/media/svg-sanitizer.ts`
- Admin routes inherit auth middleware from `_authenticated/` layout

## Deployment

Manual deploy via `.github/workflows/deploy.yml` (workflow_dispatch only):
1. SSH to the production host → `git reset --hard` to the target SHA in /opt/quesystem2
2. Back up the current `.output` (`.output.bak-deploy-<sha>`)
3. `bun install --frozen-lockfile` → `bun run build:node`
4. `systemctl restart que.service`
5. Health check gate (`/api/public/healthz`) → auto-rollback on failure (restore backup, reset, restart)

## Conventions

- Path alias: `@/*` → `./src/*`
- Env vars: `VITE_*` are client-side (browser bundle), rest are server-only
- `src/lib/` has 277 files — business logic, server functions, integrations
- `src/components/` has 72 files — UI components, page components, shells
- Always verify build succeeds before pushing
- When fixing visuals, do not change business copy, section order, or nav hierarchy unless asked


## Evidence and release discipline

A green test command is evidence only for the code and environment it
actually exercised. Do not convert file-existence checks, compiled-route
presence, skipped tests, mocks, or unavailable infrastructure into claims
that a live integration works.

- Keep evidence levels explicit: `code-read`, `test-passed`,
  `staging-observed`, and `production-observed`. State the environment,
  commit, command, and result for each release-critical claim.
- Required gates must execute and pass. A required gate that is skipped
  (including missing Java/TLC) blocks the launch verdict. Optional skips
  remain visible and do not count as passes.
- The launch-gate `passRate` counts only passed gates, never skipped gates.
  Review the per-gate results; an aggregate PASS is not a substitute for
  inspecting what ran.
- The current launch runner contains checks of differing strength:
  some execute suites, while others check file presence or compiled
  artifacts. Treat the latter as structural signals, not runtime proof.
  Do not describe a file-presence check as a verified security, DR,
  accessibility, visual, or cross-tenant behavior.
- `bun run test:release:gate` runs release contracts, production build,
  and `git diff --check`; it is not equivalent to the full launch-gate
  runner, browser E2E, staging verification, or production certification.
- README claims and deployment descriptions must match the current
  topology and evidence. In particular, distinguish the documented
  target architecture from the actually deployed topology.
