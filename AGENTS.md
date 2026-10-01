# AGENTS.md — QUE System

> Connected to Lovable. Never rewrite published git history (force push, rebase, amend on pushed commits). Commits sync back to Lovable and show up in the editor.

## Commands

| Task | Command |
|------|---------|
| Dev server | `bun run dev` (http://localhost:8080) |
| Lint | `bunx eslint .` |
| Typecheck | `bunx tsc --noEmit` (non-blocking in CI — `|| true`) |
| Unit tests | `bun run test` → `vitest run tests/unit` |
| Production build | `bun run build:production` (multi-step: scripts + patch + verify) |
| E2E smoke | `bash scripts/ops/smoke.sh` (builds if needed, starts server, runs Playwright) |
| E2E release | `bunx playwright test tests/e2e/release-smoke.spec.ts --project=chromium` |
| E2E security | `bunx playwright test tests/e2e/rls-regression.spec.ts tests/e2e/cross-tenant.spec.ts tests/e2e/rbac.spec.ts --project=chromium` |
| QA contrast | `bun run test:qa:contrast` |
| QA a11y | `bun run test:qa:public-a11y` |
| Release gate | `bun run test:release:gate` (contracts + build + git diff check) |

**Package manager:** `bun` for local dev. `pnpm@9.15.5` for Docker/CI production builds (`package.json` declares `packageManager: "pnpm@9.15.5"`). The Dockerfile uses `pnpm install --frozen-lockfile`. Do not mix.

**Node:** `>=22.0.0 <23`

## Architecture

- **Framework:** TanStack Start (React 19, Vite 8, Nitro SSR)
- **Styling:** Tailwind v4 + `src/styles.css` (monolithic, 36K lines — avoid adding to it)
- **Backend:** Supabase (Postgres + Auth + Storage + Realtime)
- **Deploy:** Blue-green Docker via GitHub Actions on push to `main`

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

Blue-green Docker deploy on push to `main` via `.github/workflows/deploy.yml`:
1. Build Docker image → push to GHCR
2. SSH to production → start green on alt port 8081
3. Health check gate (`/api/public/healthz`)
4. Atomic symlink swap → promote green to blue
5. Post-swap health check → auto-rollback on failure
6. Prune old releases (keep last 5)

## Conventions

- Path alias: `@/*` → `./src/*`
- Env vars: `VITE_*` are client-side (browser bundle), rest are server-only
- `src/lib/` has 277 files — business logic, server functions, integrations
- `src/components/` has 72 files — UI components, page components, shells
- Always verify build succeeds before pushing
- When fixing visuals, do not change business copy, section order, or nav hierarchy unless asked
