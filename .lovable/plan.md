# Big batch plan — SEO, content pages, analytics, monitoring, E2E

This is a large request spanning ~6 distinct workstreams. I'll do it in ordered chunks so each is testable and you can stop me between chunks if priorities change.

## Chunk 1 — SEO/OG + sitemap + robots (no DB)
- Add per-route `head()` (title, description, og:title/description/url/type, twitter card) to every public route: `/`, `/auth`, `/u/$slug`, `/u/$slug/book`, `/u/$slug/$pageSlug`.
- Sitewide defaults + WebSite/Organization JSON-LD in `__root.tsx`.
- Replace `public/sitemap.xml` (if static) with dynamic `src/routes/sitemap[.]xml.ts` that enumerates static routes + every published tenant page + blog/docs once those exist.
- Add `public/robots.txt` (Allow: /, Disallow: /dashboard, /admin, /account, /staff, /api/).
- Self-referencing canonical on every leaf.
- "GEO" interpretation: add `LocalBusiness` JSON-LD on `/u/$slug` using `companies` address/geo + `hreflang` defaults. Confirm if you meant something else.

## Chunk 2 — Public content pages
- New routes: `/blog`, `/blog/$slug`, `/docs`, `/docs/$slug`, `/legal/privacy`, `/legal/terms`, `/legal/refunds`.
- DB: `cms_posts` (kind: 'blog'|'doc'|'legal', slug, title, excerpt, body_md, cover_url, seo_title, seo_description, published, published_at, author_id). Global (not per-tenant) — these are platform pages. RLS: anon SELECT where published; authenticated super_admin write.
- Dashboard editor under `/admin/content` (super_admin only) — list/create/edit/publish.
- Markdown render via existing renderer or `react-markdown` (will add if missing).
- Article/FAQPage JSON-LD per post.

## Chunk 3 — Analytics + cart abandonment
- DB: `analytics_events` (session_id, user_id?, tenant_id?, event_type, path, referrer, utm_*, country, props jsonb, created_at). Index on (tenant_id, created_at), (event_type, created_at).
- DB: `checkout_sessions` (session_id, tenant_id, service_id, step, last_path, abandoned_at, completed_at, customer_email?, amount). Updated as the user moves through `/u/$slug/book`.
- Client tracker `src/lib/analytics.ts`: auto page_view on route change, custom `track(event, props)`, beacon via `navigator.sendBeacon` to `/api/public/track`.
- Route `/api/public/track` (rate-limited, no PII echo, country from CF header).
- Booking flow: emit `checkout_started`, `checkout_step`, `checkout_completed`. A `pg_cron` job marks `abandoned_at` after 30 min idle.
- Dashboard widget `/dashboard/analytics`: visitors, top pages, abandonment funnel by page.

## Chunk 4 — Monitoring (Sentry + uptime)
- Sentry: client + server init via `@sentry/react` + `@sentry/tanstackstart-react`. Needs `SENTRY_DSN` secret — I'll request it via add_secret. Releases tagged via build commit.
- Prometheus/Grafana: not feasible inside the Lovable runtime (no persistent metrics scrape target on Workers). Practical substitute:
  - `/api/public/healthz` (db ping + version) — point UptimeRobot/BetterStack free at it.
  - `/api/public/metrics` (basic counters from `analytics_events` aggregated) gated by a shared `METRICS_TOKEN` if you want Grafana Cloud to scrape via the synthetic-monitor URL pull.
- Tell me if you have a Grafana Cloud account already; otherwise I'll wire Sentry + UptimeRobot-ready endpoint and skip the Grafana push.

## Chunk 5 — E2E + reusable test script
- `tests/e2e/` Playwright specs:
  - `auth.spec.ts` — signup, login, logout, guarded redirects.
  - `tenant-isolation.spec.ts` — owner A cannot see owner B data (pages, bookings, wallet).
  - `cms.spec.ts` — create draft → schedule → publish → revert.
  - `public.spec.ts` — `/`, `/u/$slug`, `/blog`, `/legal/*` render + no console errors + valid og/canonical + 200 status.
  - `crawl.spec.ts` — read sitemap.xml, hit every URL, assert 200, assert non-empty `<title>` and `meta[name=description]`, fail on console errors.
- `scripts/smoke.sh` — boots dev server if not running, runs all specs headless, dumps junit + screenshots to `tests/.artifacts/`.
- `playwright.config.ts` with project = chromium, baseURL from env.

## Chunk 6 — Seed test customers
- Migration creates: `owner-a@test.lovable.dev` + `owner-b@test.lovable.dev` (different tenants, different plans for quota-isolation testing), `staff-a@test.lovable.dev`, `customer-a@test.lovable.dev`, `super@test.lovable.dev`.
- Passwords minted in the migration via `auth.users` direct insert + `crypt()` (deterministic) — committed to `CREDS.md` in repo root as you requested (repo is private + disposable).
- Each tenant seeded with: 1 service, 1 location, 1 staff member, 2 pages (draft + published), 1 booking, wallet ledger entries.

## Technical notes
- All new tables get the GRANT block + RLS policies in the same migration.
- `/api/public/track` and `/healthz` bypass auth (public prefix) — track endpoint validates payload with zod, rate-limits by IP.
- Sentry init goes in `src/start.ts` + `src/router.tsx` only (no module-scope reads of `process.env` in client files).
- Canonical/og:url use relative paths until you publish a custom domain.
- `og:image` only on routes where one exists in DB (tenant cover, blog cover); skipped elsewhere to avoid generic placeholders.

## Order of execution
1, 2, 6, 3, 4, 5 — content + seed first so analytics/E2E have real data to assert against.

## Confirm before I start
- **Sentry DSN**: do you have one, or should I provision via Sentry free tier? (You'd paste the DSN — I'll request via add_secret.)
- **Grafana**: skip unless you have a Grafana Cloud workspace ready.
- **GEO**: confirm you meant `LocalBusiness` schema + hreflang (vs. geo-IP routing or multi-region deploy — different work).
- **CREDS.md in repo**: confirmed OK since repo is private + disposable. I'll also add it to `.gitignore.example` with a warning so it doesn't follow you to a public fork.

Reply "go" (or "go, skip chunk N") and I'll execute end-to-end.
