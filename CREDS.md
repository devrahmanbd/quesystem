# Test credentials

Seeded by `supabase/migrations/*seed*.sql`. Repo is private + disposable — do **not** push these to a public fork.

All accounts share the same password:

```
Test1234!
```

| Role          | Email                            | Notes                                   |
| ------------- | -------------------------------- | --------------------------------------- |
| Super admin   | super@test.lovable.dev           | Has `super_admin` role                  |
| Owner A       | owner-a@test.lovable.dev         | Tenant: `/u/acme-studio` (free plan)    |
| Owner B       | owner-b@test.lovable.dev         | Tenant: `/u/beam-co` (pro plan)         |
| Staff A       | staff-a@test.lovable.dev         | Staff at tenant A                       |
| Customer A    | customer-a@test.lovable.dev      | Has a booking with tenant A             |

## Public URLs

- `/` — landing
- `/u/acme-studio` — tenant A profile
- `/u/beam-co` — tenant B profile
- `/blog` `/blog/welcome-to-que`
- `/docs` `/docs/getting-started`
- `/legal/privacy` `/legal/terms` `/legal/refunds`
- `/api/public/healthz` — uptime probe (200 OK + JSON)
- `/sitemap.xml`
- `/robots.txt`

## Running E2E

```bash
bash scripts/ops/smoke.sh          # full crawl + auth + isolation
bunx playwright test           # all specs
bunx playwright test public    # public crawl only
```
