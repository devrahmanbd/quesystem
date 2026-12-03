## PRODUCTION APPLY — 20261128170000 marketing_leads + bookings grant restoration (2026-12-03)

- **Owner go-ahead:** given 2026-12-03, after the staging apply and full
  probe set recorded in the GRANT RESTORATION section above.
- **Applied:** `supabase/migrations/20261128170000_restore_chain_grants_marketing_leads_bookings.sql`
  exactly as committed on this branch @ a3108593 (sha256
  `6a164d7dbdf4d62bb5f5af57fd50d49f865260808efaf75e1a4f9bd0527074ff`,
  re-verified at apply time), in a single transaction
  (REVOKE / GRANT / REVOKE / GRANT, exit 0). Grants-only: no code deploy,
  no service restart, Caddy untouched, nothing else in production changed.
- **Pre-state (captured before applying; matched the expected drift
  exactly):** bookings `{postgres=arwdDxtm/postgres, anon=rwdDxtm/postgres,
  authenticated=rDxtm/postgres, service_role=arwdDxtm/postgres}`;
  marketing_leads `{postgres=arwdDxtm/postgres, anon=arwdDxtm/postgres,
  authenticated=arwdDxtm/postgres, service_role=arwdDxtm/postgres}` — the
  same hosted-era residue as staging. Full per-role privilege matrix
  recorded with the pre-state.
- **Reversal SQL saved BEFORE applying** (mode 600):
  `/var/lib/que/backups/marketing-leads-bookings-grants-reversal-prod-20261203.sql`
  — revokes the restored grants and re-grants the exact pre-apply
  (drifted) privilege sets on both tables.
- **Post-apply state == the chain state, identical to staging's
  post-apply state:** bookings `{postgres=arwdDxtm/postgres,
  service_role=arwdDxtm/postgres, authenticated=r/postgres}` — anon has
  NO ACL entry; marketing_leads `{postgres=arwdDxtm/postgres,
  service_role=arwdDxtm/postgres, anon=a/postgres,
  authenticated=a/postgres}`. Privilege matrix verified per role:
  bookings — anon all false, authenticated SELECT only, service_role
  ALL; marketing_leads — anon INSERT only, authenticated INSERT only,
  service_role ALL.
- **RLS policy sets on both tables are byte-identical pre/post** (diff
  of the canonical pg_policies dump: no changes). The migration changed
  grants only, as designed.
- **Live probes (production PostgREST, quebase.qubickle.com, public
  anon key):** anonymous marketing_leads INSERT → **HTTP 201** (the
  public form contract intact); the probe lead
  (`grant-probe-20261203@probe.invalid`) was deleted via the service
  role immediately afterwards — DELETE 1, verified 0 probe rows
  remaining and the table total back to 0. Anonymous bookings INSERT →
  **HTTP 401, Postgres 42501 "permission denied for table bookings"**;
  anonymous bookings SELECT → **HTTP 401 / 42501** (grant-level denial);
  bookings row count unchanged (0 before and after).
- **Production healthz:** `{"status":"ok","db":"ok"}` (HTTP 200).
- The migration is now applied in BOTH environments; its file still
  lives on this unmerged branch pending PR #30's merge. PR #30 remains
  draft; its head follows this record commit.
