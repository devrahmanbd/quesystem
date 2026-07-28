# Shipping Checklist

A short, per-release gate. For full production setup see [`LAUNCH_CHECKLIST.md`](./LAUNCH_CHECKLIST.md).

## 1. Code

- [ ] `tsgo --noEmit` typecheck passes
- [ ] `bunx eslint .` clean
- [ ] `bunx vitest run` green
- [ ] `bun run build` succeeds
- [ ] No `console.log` / commented-out debug code in `src/`
- [ ] No secrets or service-role keys in the client bundle

## 2. Backend

- [ ] New migrations applied and reversible
- [ ] Every new `public` table has GRANTs + RLS policies
- [ ] Required secrets set in Workspace Settings → Secrets
- [ ] Server functions read `process.env` inside handlers only

## 3. Behaviour

- [ ] `bunx playwright test` passes (auth, rbac, personas, api-coverage)
- [ ] Manual smoke: sign up → create tenant → publish page → take a booking
- [ ] Public tenant site renders at `/u/:slug`
- [ ] 0 console errors, 0 unexpected 4xx/5xx on happy paths

## 4. Content & SEO

- [ ] Every route has a unique `head()` title, description, OG tags
- [ ] `sitemap.xml`, `news-sitemap.xml`, `robots.txt`, `rss.xml` return 200
- [ ] Favicon + OG image verified on `/`, `/pricing`, `/blog`

## 5. Safety net

- [ ] Fresh backup taken before deploy
- [ ] Security scan run — zero critical findings
- [ ] `/api/public/healthz` returns 200 after deploy
- [ ] Rollback tag/SHA noted: `________`

## 6. Ship

- [ ] Tag the release
- [ ] Publish
- [ ] Update `BUGS.md` / changelog with what changed
- [ ] Watch Sentry + error rate for 30 minutes
