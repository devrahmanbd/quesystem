# Self-Host & Docker Deployment

The app is a TanStack Start SSR bundle that talks to Supabase over standard
env vars. It runs unchanged against **self-hosted Supabase** (Docker, k8s,
bare metal) — only environment values change.

## 1. Prepare self-hosted Supabase

Follow https://supabase.com/docs/guides/self-hosting/docker. After it's up:

```bash
# Apply schema (run from project root, against your self-hosted DB)
supabase db push --db-url "postgres://postgres:PASSWORD@db.your-domain.com:5432/postgres"

# Or apply migrations directly
for f in supabase/migrations/*.sql; do psql "$DB_URL" -f "$f"; done
```

Create a private storage bucket named `media` in Supabase Studio.

## 2. Environment variables

Copy `.env.example` → `.env` and fill in values from your Supabase instance
(`Settings → API`):

| Var | Scope | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | build | Browser Supabase URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | build | Browser anon key |
| `VITE_SUPABASE_PROJECT_ID` | build | Auth storage namespace |
| `SUPABASE_URL` | runtime | Server Supabase URL |
| `SUPABASE_PUBLISHABLE_KEY` | runtime | Server anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | runtime | Admin/service-role key |
| `STRIPE_SECRET_KEY` | runtime | Optional, payments |
| `STRIPE_WEBHOOK_SECRET` | runtime | Optional, Stripe webhook verify |
| `LOVABLE_API_KEY` | runtime | Optional, AI Gateway |

> `VITE_*` are baked into the JS bundle at build time — rebuild the image
> after changing them.

## 3. Build & run with Docker

```bash
docker compose --env-file .env up -d --build
# App: http://localhost:3000
# Health: http://localhost:3000/api/public/healthz
```

Direct Docker (no compose):

```bash
docker build \
  --build-arg VITE_SUPABASE_URL="$VITE_SUPABASE_URL" \
  --build-arg VITE_SUPABASE_PUBLISHABLE_KEY="$VITE_SUPABASE_PUBLISHABLE_KEY" \
  --build-arg VITE_SUPABASE_PROJECT_ID="$VITE_SUPABASE_PROJECT_ID" \
  -t que-saas:latest .

docker run -d -p 3000:3000 --env-file .env que-saas:latest
```

## 4. Realtime

The app uses Supabase Realtime via the `useRealtime(table, queryKey)` hook
(`src/hooks/use-realtime.ts`). Tables in the `supabase_realtime` publication
push live updates to subscribers and trigger TanStack Query refetches.

The migration `enable_realtime_on_core_tables` adds: `bookings`,
`notification_log`, `marketing_leads`, `cms_posts`, `analytics_events`,
`newsletter_subscribers`, `wallet_ledger`. To add another table:

```sql
ALTER PUBLICATION supabase_realtime ADD TABLE public.your_table;
```

Then in any component:

```tsx
useRealtime("bookings", ["bookings", companyId]);
```

## 5. Cron jobs

Wire `/api/public/cron/reminders` (and any other `/api/public/cron/*`) to a
scheduler. Two options:

**pg_cron (inside Supabase):**

```sql
SELECT cron.schedule(
  'send-reminders',
  '0 * * * *',
  $$ SELECT net.http_post(
       url := 'https://your-domain.com/api/public/cron/reminders',
       headers := '{"Content-Type":"application/json","apikey":"YOUR_ANON_KEY"}'::jsonb,
       body := '{}'::jsonb
     ) $$
);
```

**External (GitHub Actions, systemd timer, k8s CronJob):** simple HTTP POST.

## 6. Webhooks

Point Stripe → `https://your-domain.com/api/public/webhook.stripe` and paste
the signing secret into `STRIPE_WEBHOOK_SECRET`.

## 7. Reverse proxy (TLS)

Front the container with Caddy / nginx / Traefik for HTTPS. Example Caddyfile:

```
your-domain.com {
  reverse_proxy localhost:3000
}
```

## 8. Verifying the deploy

```bash
curl https://your-domain.com/api/public/healthz   # → 200 ok
curl https://your-domain.com/sitemap.xml          # → XML
```

That's the full self-host path — no app code changes required.
