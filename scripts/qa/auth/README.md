# Disposable Auth Lab — adversarial proof environment

A self-contained GoTrue + PostgreSQL + PostgREST stack used to prove the
auth & session enforcement round's claims **without touching the shared
staging or production stacks**. Images match staging exactly
(`supabase/gotrue:v2.189.0`, `supabase/postgres:17.6.1.136`,
`postgrest/postgrest:v14.12`). All secrets are committed placeholders.

## Run

```bash
bash scripts/qa/auth/run.sh
```

`run.sh` boots the stack, applies `setup.sql` (an RLS fixture table + an
AAL2-gated probe RPC), runs `adversarial.ts --phase=baseline` (staging-
equivalent configuration — records where revoked tokens are still accepted),
then applies `enforcement.sql` (byte-identical to migration
`20261204140000_session_revocation_enforcement.sql`), recreates PostgREST
with `PGRST_DB_PRE_REQUEST=public.enforce_active_session`, and runs
`--phase=enforced`, which fails (exit 1) if any revoked/banned replay is
still accepted at the Data API. Output is teed to `evidence-baseline.txt` /
`evidence-enforced.txt`. Tear down with
`docker compose -f docker-compose.lab.yml down -v`.

## Recorded deviations from staging posture

- `GOTRUE_SECURITY_REFRESH_TOKEN_REUSE_INTERVAL=0` (staging leaves the
  GoTrue default, 10 s) so reuse behaviour is deterministic to probe. The
  harness additionally waits 13 s before its theft-grade reuse attempt, so
  the result holds for the default interval as well.
- `GOTRUE_MAILER_AUTOCONFIRM=true` matches staging.
- The lab PostgREST serves at its root; staging reaches PostgREST through
  Kong under `/rest/v1`. Paths in the harness are lab-shaped accordingly.
- The supabase/postgres image does not propagate `POSTGRES_PASSWORD` to the
  internal roles for peer (scram) connections; `run.sh` pins the
  `supabase_auth_admin` / `authenticator` passwords to the lab placeholder
  after init (lab-only fixture step).

## What the harness proves (per CHECK id)

- **S** — setup sanity: signup/signin, RLS isolation between two users.
- **R1–R4** — revocation matrix: logout, session-row deletion, password
  change (sibling sessions), ban — replayed at GoTrue `/user` and at the
  Data API, before and after enforcement.
- **R5** — refresh-token rotation + theft-grade reuse of a rotated-away
  token, and the bound: explicit logout kills refresh.
- **M** — native GoTrue TOTP MFA: enroll/challenge/verify → AAL2 claims;
  AAL-gated RPC accepts AAL2, rejects AAL1, unenrolled users and a forged
  `aal` claim signed with a wrong key.
- **E** — enumeration: recovery + sign-in error indistinguishability;
  re-signup behaviour under autoconfirm.
- **P** — password policy at GoTrue defaults.
- **L** — provider rate-limit behaviour at GoTrue defaults.
