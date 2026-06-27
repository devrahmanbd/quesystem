# Developer Guide

You ship features without breaking tenants, RLS, or the deploy pipeline.

## Local setup

```bash
bun install
cp .env.example .env   # fill SUPABASE_*, STRIPE_*, SMTP_*
bun run dev            # http://localhost:8080
bunx playwright install --with-deps chromium
```

Seeded test accounts: [`CREDS.md`](../CREDS.md).

## Stack cheatsheet

- **Framework**: TanStack Start v1 (React 19, Vite 7). File-based routing in `src/routes/`. Never create `src/pages/`.
- **Styling**: Tailwind v4 via `src/styles.css`. No `tailwind.config.js`. Use semantic tokens — never `text-white`, `bg-[#...]`.
- **Data layer**: Supabase (Postgres + Auth + Storage + Realtime).
- **App-internal server logic**: `createServerFn` from `@tanstack/react-start` in `src/lib/*.functions.ts`.
- **Webhooks / public APIs / cron**: file routes under `src/routes/api/public/*`.
- **Client reads**: loader → `ensureQueryData` + component `useSuspenseQuery`. No `useEffect + fetch`.

## Where things live

| Concern | Path |
|---|---|
| Routes | `src/routes/` (flat dot-separated; `__root.tsx` is the shell) |
| Server fns | `src/lib/*.functions.ts` |
| Server-only helpers | `src/lib/*.server.ts` |
| Components | `src/components/` |
| Supabase clients | `src/integrations/supabase/` (do NOT edit auto-gen files) |
| Migrations | created via the `supabase--migration` tool, applied automatically |
| Tests | `tests/e2e/*.spec.ts` (Playwright), `tests/load/*.k6.js` |

## Non-negotiable rules

1. **Every public table** in a migration MUST include `GRANT` + `ENABLE ROW LEVEL SECURITY` + policies.
2. **Roles** live in `public.user_roles`, checked via `public.has_role()` (security definer). Never store roles on profile rows.
3. **No `supabaseAdmin` in client modules**. If you must use it server-side, dynamic-import inside the handler:
   ```ts
   const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
   ```
4. **Server fns calling protected logic** use `.middleware([requireSupabaseAuth])`. Never call them from a public-route loader.
5. **No secrets in `VITE_*`**. Browser-safe keys only.
6. **No hardcoded colors / fonts**. Use design tokens; respect tenant `brand-style`.
7. **Never edit** `routeTree.gen.ts`, `src/integrations/supabase/*` auto-gen files, or `.env` Supabase keys.

## Shipping a feature — checklist

- [ ] New table? → migration with GRANT + RLS + policies.
- [ ] New server fn? → Zod `inputValidator`, `requireSupabaseAuth` if not public.
- [ ] New page? → own route file with unique `head()` (title, description, og:*).
- [ ] New permission gate? → add to `src/lib/route-permissions.ts` and `use-permissions.tsx`.
- [ ] Quota-bound feature? → enforce in `src/lib/quota.functions.ts`.
- [ ] Plan-gated feature? → toggle in **Admin → Plan Matrix**, read via `use-feature.ts`.
- [ ] Tests: at least one Playwright spec covering the happy path + one RBAC negative.
- [ ] `bunx tsgo --noEmit` clean.
- [ ] `bunx playwright test tests/e2e/rbac.spec.ts tests/e2e/rls-regression.spec.ts` green.
- [ ] Updated docs page (`src/routes/docs.*` or CMS doc) if user-facing.

## Common pitfalls

- **`Unauthorized` in build:dev** → a protected server fn is called from a public loader. Move the call into the component via `useServerFn`.
- **`Expected 3 parts in JWT`** → using `supabaseAdmin` for a Data API read. Use the request-scoped `context.supabase` instead.
- **Empty page, URL correct** → parent layout route is missing `<Outlet />`.
- **`window is not defined` at SSR** → top-level import of a browser-only lib. Move into the handler or rename to `*.client.ts`.

## Tests + CI

- `bun run test` — Vitest unit.
- `bunx playwright test` — full E2E (164+ specs, persona matrix).
- `tests/e2e/rls-regression.spec.ts` — tenant isolation guard. Don't merge if it fails.
- CI: `.github/workflows/ci.yml` (lint → typecheck → unit → Playwright → Lighthouse → k6 smoke).

## Release

1. Tag in GitHub → release notes.
2. Super admin runs **Admin → System → Dry-run preflight** → Deploy.
3. `deploy-worker.sh` runs backup → build → migrate → health-check → atomic symlink swap.
4. Auto-rollback on health-check failure. Watch `DeployProgressPanel`.
