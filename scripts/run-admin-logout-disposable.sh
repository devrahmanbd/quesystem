#!/usr/bin/env bash
# Disposable live proof for the per-user admin logout (post-beta fix, item 3).
#
# Boots a throwaway stack — supabase/postgres + real GoTrue v2.189.0
# (the production version) + PostgREST v14.12 with
# PGRST_DB_PRE_REQUEST=public.enforce_active_session — applies the FULL
# migration chain, then proves with real GoTrue-issued JWTs:
#   (a) admin revocation of user A kills ALL of A's sessions: both of
#       A's access tokens replay 403 through PostgREST, and A's refresh
#       token no longer refreshes;
#   (b) user B's session is unaffected: access token still 200s and
#       refresh still works;
#   (c) A is NOT deleted or banned: A can sign in again afterwards.
# The SQL-level companion (tests/security/admin-logout.local.sql) pins
# the same RPC + hook contract, including the negative cases.
#
# Nothing here touches staging/production. All containers run on a
# disposable docker network with 127.0.0.1-published ports only, all
# users/passwords/secrets are random per run and are never printed.
# Containers + network are removed at the end (unless KEEP=1).
# Run from anywhere; paths resolve to the repo root.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NET="logout-proof-net"
PG="logout-pg"
AUTH="logout-auth"
REST="logout-rest"
PG_PORT="${PG_PORT:-55441}"
AUTH_PORT="${AUTH_PORT:-55997}"
REST_PORT="${REST_PORT:-55998}"
LOG="/tmp/admin-logout-disposable.log"
: > "$LOG"
FAIL=0
note() { echo "$*" | tee -a "$LOG"; }
fail() { echo "FAIL: $*" | tee -a "$LOG"; FAIL=1; }
pass() { echo "PASS: $*" | tee -a "$LOG"; }

PGPASS="$(openssl rand -hex 16)"
AUTH_PW="$(openssl rand -hex 16)"
JWT_SECRET="$(openssl rand -hex 32)"
DB_URL="postgres://supabase_auth_admin:${AUTH_PW}@pg:5432/postgres"

note "== admin-logout disposable proof $(date -u +%FT%TZ) =="

cleanup() {
  if [[ "${KEEP:-0}" != "1" ]]; then
    docker rm -f "$REST" "$AUTH" "$PG" >/dev/null 2>&1 || true
    docker network rm "$NET" >/dev/null 2>&1 || true
    note "containers + network removed"
  else
    note "KEEP=1: containers left running ($PG $AUTH $REST on $NET)"
  fi
}
trap cleanup EXIT

docker network create "$NET" >>"$LOG" 2>&1 || true
docker rm -f "$REST" "$AUTH" "$PG" >/dev/null 2>&1 || true

# ── Postgres ─────────────────────────────────────────────────────────
docker run -d --name "$PG" --network "$NET" --network-alias pg \
  -e POSTGRES_PASSWORD="$PGPASS" -e POSTGRES_DB=postgres \
  -p 127.0.0.1:"$PG_PORT":5432 \
  supabase/postgres:17.6.1.136 >>"$LOG" 2>&1
# The supabase/postgres entrypoint runs its full init (migrate.sh +
# init-scripts + migrations) at first boot; under server load this can
# take several minutes. Poll for 10 minutes before giving up.
for i in $(seq 1 300); do
  if docker logs "$PG" 2>&1 | grep -q "PostgreSQL init process complete; ready for start up"; then break; fi
  sleep 2
done
docker logs "$PG" 2>&1 | grep -q "PostgreSQL init process complete; ready for start up" \
  || { fail "postgres init never completed"; docker logs "$PG" >>"$LOG" 2>&1; exit 1; }
sleep 3
docker exec "$PG" pg_isready -U postgres >/dev/null || { fail "postgres never ready"; exit 1; }
docker exec "$PG" psql -U supabase_admin -d postgres -qc "ALTER USER supabase_auth_admin WITH PASSWORD '$AUTH_PW'" >>"$LOG" 2>&1 \
  || { fail "could not set supabase_auth_admin password"; exit 1; }
note "postgres up (auth-admin password set)"

# ── GoTrue (creates the real auth schema: users, sessions, refresh_tokens) ──
# GOTRUE_JWT_AUD + GOTRUE_JWT_DEFAULT_GROUP_NAME are REQUIRED (production
# sets both): without them GoTrue v2.189.0 creates users with empty
# aud/role columns, issues access tokens with role='' / aud='', and
# PostgREST rejects every JWT-bearing request with 401
# (role "" does not exist). With them, new users get
# aud='authenticated' / role='authenticated' and usable tokens.
docker run -d --name "$AUTH" --network "$NET" \
  -e GOTRUE_DB_DRIVER=postgres \
  -e GOTRUE_DB_DATABASE_URL="$DB_URL" \
  -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 \
  -e GOTRUE_JWT_SECRET="$JWT_SECRET" \
  -e GOTRUE_JWT_AUD=authenticated \
  -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
  -e GOTRUE_API_EXTERNAL_URL="http://127.0.0.1:$AUTH_PORT" \
  -e API_EXTERNAL_URL="http://127.0.0.1:$AUTH_PORT" \
  -e GOTRUE_SITE_URL="http://127.0.0.1:$AUTH_PORT" \
  -e GOTRUE_MAILER_AUTOCONFIRM=true \
  -e GOTRUE_SMTP_HOST=127.0.0.1 -e GOTRUE_SMTP_PORT=1025 \
  -e GOTRUE_SMTP_ADMIN_EMAIL=admin@example.invalid \
  -e GOTRUE_JWT_EXP=3600 \
  -p 127.0.0.1:"$AUTH_PORT":9999 \
  supabase/gotrue:v2.189.0 >>"$LOG" 2>&1
AUTH_BASE=""
for i in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:$AUTH_PORT/health" >/dev/null 2>&1; then AUTH_BASE="http://127.0.0.1:$AUTH_PORT"; break; fi
  if curl -fsS "http://127.0.0.1:$AUTH_PORT/auth/v1/health" >/dev/null 2>&1; then AUTH_BASE="http://127.0.0.1:$AUTH_PORT/auth/v1"; break; fi
  sleep 2
done
[[ -n "$AUTH_BASE" ]] || { fail "gotrue never became healthy"; docker logs "$AUTH" >>"$LOG" 2>&1; exit 1; }
note "gotrue up (base $AUTH_BASE)"
docker exec "$PG" psql -U postgres -d postgres -tAc "SELECT string_agg(proname, ',') FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'auth' AND proname IN ('uid','role','jwt')" >>"$LOG" 2>&1
docker exec "$PG" psql -U postgres -d postgres -tAc "SELECT count(*) FROM auth.sessions" >>"$LOG" 2>&1 \
  || note "note: auth.sessions not yet visible (gotrue migrates lazily; chain apply proceeds)"

# ── Mock Supabase auth helpers + workspace roles (D-1 runner shape) ──
# Runs as supabase_admin: postgres lost CREATE on schema auth in the
# image's 20250421084701 migration, and GoTrue has not booted yet, so
# only the schema owner can create auth.uid()/auth.jwt() here. (If
# GoTrue already created the real helpers, CREATE OR REPLACE keeps the
# same definitions.)
docker exec -i "$PG" psql -U supabase_admin -d postgres -q <<'SQL' >>"$LOG" 2>&1
CREATE SCHEMA IF NOT EXISTS auth;
-- Dual-read platform definitions (verbatim from production quebase):
-- legacy per-claim GUC first, claims JSON fallback. GoTrue v2.189.0
-- installs single-read (claim.sub-only) helpers at first boot; under
-- PostgREST with legacy GUCs off those return NULL for every live
-- session, so the hook 403s at baseline. Overwriting them here
-- reproduces production's actual state (its helpers predate GoTrue's
-- overwrite; versioned auth migrations never re-ran 00_init).
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid $$;
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
  )::text $$;
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')
  )::jsonb $$;
DO $$ BEGIN
  CREATE ROLE authenticated NOLOGIN; CREATE ROLE anon NOLOGIN; CREATE ROLE service_role NOLOGIN;
  GRANT authenticated, anon, service_role TO postgres;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT USAGE ON SCHEMA auth TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO authenticated, anon, service_role;
CREATE SCHEMA IF NOT EXISTS storage;
SQL
note "auth mock ready"

# ── Full migration chain ─────────────────────────────────────────────
FAILED=""; APPLIED=0
for f in "$ROOT"/supabase/migrations/*.sql; do
  name="$(basename "$f")"
  if docker exec -i "$PG" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q < "$f" >>"$LOG" 2>&1; then
    APPLIED=$((APPLIED+1))
  else
    FAILED="$FAILED $name"
    note "CHAIN FAILED: $name"
  fi
done
note "chain applied: $APPLIED files; failed:$FAILED"
for req in 20261204140000_session_revocation_enforcement.sql 20261204160000_account_security_transactions.sql 20261207140000_admin_revoke_user_sessions.sql; do
  case "$FAILED" in *"$req"*) fail "required migration failed: $req";; *) pass "required migration applied: $req";; esac
done
docker exec "$PG" psql -U postgres -d postgres -tAc "SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='revoke_user_auth_sessions'" | grep -q 1 \
  && pass "revoke_user_auth_sessions present" || fail "revoke_user_auth_sessions missing"

# ── SQL-level proof ──────────────────────────────────────────────────
if docker exec -i "$PG" psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 < "$ROOT/tests/security/admin-logout.local.sql" >>"$LOG" 2>&1; then
  grep -q "ADMIN_LOGOUT_LOCAL_SQL_OK" "$LOG" && pass "admin-logout.local.sql (L-1..L-7)" || fail "local.sql marker missing"
else
  fail "admin-logout.local.sql errored"
fi

# ── PostgREST with the enforcement hook ──────────────────────────────
# NOTE: bare PostgREST serves at / — /rest/v1/ is the Kong path prefix
# and 404s here, which is why the health and replay probes use /.
# PostgREST connects as postgres (its own URI): the GoTrue URI uses
# supabase_auth_admin, which is not a member of the anon/authenticated
# roles, so PostgREST's SET ROLE would fail with 42501.
docker run -d --name "$REST" --network "$NET" \
  -e PGRST_DB_URI="postgres://postgres:${PGPASS}@pg:5432/postgres" \
  -e PGRST_DB_SCHEMAS=public \
  -e PGRST_DB_ANON_ROLE=anon \
  -e PGRST_JWT_SECRET="$JWT_SECRET" \
  -e PGRST_DB_PRE_REQUEST=public.enforce_active_session \
  -e PGRST_DB_USE_LEGACY_GUCS=false \
  -e PGRST_SERVER_PORT=3000 \
  -p 127.0.0.1:"$REST_PORT":3000 \
  postgrest/postgrest:v14.12 >>"$LOG" 2>&1
# Long poll: under CPU load (chain apply / typecheck running alongside)
# the schema-cache load can take well over a minute.
for i in $(seq 1 120); do
  curl -fsS "http://127.0.0.1:$REST_PORT/" >/dev/null 2>&1 && break
  sleep 2
done
REST_UP=0
for i in 1 2 3 4 5; do
  curl -fsS "http://127.0.0.1:$REST_PORT/" >/dev/null 2>&1 && { REST_UP=1; break; }
  sleep 3
done
[[ "$REST_UP" == "1" ]] \
  && pass "postgrest up with pre-request hook" || { fail "postgrest never came up"; docker logs "$REST" >>"$LOG" 2>&1; exit 1; }
docker inspect -f "rest state: {{.State.Status}}" "$REST" >>"$LOG" 2>&1

# ── JWT minting (service_role + anon apikeys) ────────────────────────
mint_jwt() {
  python3 - "$JWT_SECRET" "$1" <<'PY'
import base64, hashlib, hmac, json, sys, time
def b64(b): return base64.urlsafe_b64encode(b).rstrip(b"=").decode()
secret, role = sys.argv[1], sys.argv[2]
now = int(time.time())
h = {"alg": "HS256", "typ": "JWT"}
p = {"iss": "supabase", "ref": "logout-proof", "role": role, "aud": "authenticated", "iat": now, "exp": now + 3600}
m = b64(json.dumps(h, separators=(",", ":")).encode()) + "." + b64(json.dumps(p, separators=(",", ":")).encode())
print(m + "." + b64(hmac.new(secret.encode(), m.encode(), hashlib.sha256).digest()))
PY
}
SERVICE_JWT="$(mint_jwt service_role)"
ANON_JWT="$(mint_jwt anon)"
jget() { python3 -c 'import json,sys; print(json.load(sys.stdin).get(sys.argv[1], ""))' "$1"; }

# ── Disposable users (never real users, random passwords) ───────────
PW_A="A-$(openssl rand -hex 12)"; PW_B="B-$(openssl rand -hex 12)"
mkuser() {
  curl -fsS -X POST "$AUTH_BASE/admin/users" \
    -H "apikey: $SERVICE_JWT" -H "Authorization: Bearer $SERVICE_JWT" -H "Content-Type: application/json" \
    -d "{\"email\": \"$1\", \"password\": \"$2\", \"email_confirm\": true}"
}
# The chain seeds admin@test.local (super_admin) — reuse it. The seed
# password is the chain's own ('Admin123!'); disposable DB only.
ADMIN_ID="$(docker exec "$PG" psql -U postgres -d postgres -tA -c "SELECT id FROM auth.users WHERE email = 'admin@test.local'")"
USER_A_ID="$(mkuser "logout-target-a@example.invalid" "$PW_A" | jget id)"
USER_B_ID="$(mkuser "logout-other-b@example.invalid" "$PW_B" | jget id)"
[[ -n "$ADMIN_ID" && -n "$USER_A_ID" && -n "$USER_B_ID" ]] \
  && pass "seeded admin reused + 2 disposable users created via GoTrue Admin API" || { fail "user setup failed"; exit 1; }

signin() {
  curl -fsS -X POST "$AUTH_BASE/token?grant_type=password" \
    -H "apikey: $ANON_JWT" -H "Content-Type: application/json" \
    -d "{\"email\": \"$1\", \"password\": \"$2\"}"
}
A1="$(signin "logout-target-a@example.invalid" "$PW_A")"
A2="$(signin "logout-target-a@example.invalid" "$PW_A")"
B1="$(signin "logout-other-b@example.invalid" "$PW_B")"
A1_AT="$(echo "$A1" | jget access_token)"; A2_AT="$(echo "$A2" | jget access_token)"
B1_AT="$(echo "$B1" | jget access_token)"
A1_RT="$(echo "$A1" | jget refresh_token)"; B1_RT="$(echo "$B1" | jget refresh_token)"
[[ -n "$A1_AT" && -n "$A2_AT" && -n "$B1_AT" ]] \
  && pass "A signed in twice (2 sessions), B once" || { fail "sign-in failed"; exit 1; }

rest_get() {
  local code body
  body="$(curl -s -w "\n%{http_code}" "http://127.0.0.1:$REST_PORT/companies?select=id" -H "Authorization: Bearer $1")"
  code="${body##*$'\n'}"
  if [[ "$code" != "200" && "$code" != "403" ]]; then
    echo "rest_get unexpected $code: $(echo "$body" | head -c 300)" >>"$LOG"
  fi
  echo "$code"
}
refresh() {
  curl -s -o /dev/null -w "%{http_code}" -X POST "$AUTH_BASE/token?grant_type=refresh_token" \
    -H "apikey: $ANON_JWT" -H "Content-Type: application/json" \
    -d "{\"refresh_token\": \"$1\"}"
}

# ── Baseline: both users live ────────────────────────────────────────
S_A1="$(rest_get "$A1_AT")"; S_A2="$(rest_get "$A2_AT")"; S_B="$(rest_get "$B1_AT")"
note "baseline statuses: A1=$S_A1 A2=$S_A2 B=$S_B"
[[ "$S_A1" == "200" ]] && pass "baseline A token 1 -> 200" || fail "baseline A token 1 not 200 (got $S_A1)"
[[ "$S_A2" == "200" ]] && pass "baseline A token 2 -> 200" || fail "baseline A token 2 not 200 (got $S_A2)"
[[ "$S_B" == "200" ]] && pass "baseline B token -> 200" || fail "baseline B token not 200 (got $S_B)"

# ── Negative: non-admin revoke refused ───────────────────────────────
if docker exec "$PG" psql -U postgres -d postgres -tAc "SELECT public.revoke_user_auth_sessions('$USER_B_ID', '$USER_A_ID')" >>"$LOG" 2>&1; then
  fail "non-admin revoke unexpectedly succeeded"
else
  pass "non-admin revoke refused (42501)"
fi

# ── Admin revokes ALL of A's sessions ───────────────────────────────
REVOKED="$(docker exec "$PG" psql -U postgres -d postgres -tA -v ON_ERROR_STOP=1 -c "SELECT public.revoke_user_auth_sessions('$ADMIN_ID', '$USER_A_ID')" 2>>"$LOG")"
[[ "$REVOKED" == "2" ]] && pass "admin revoke returned 2 (both A sessions)" || fail "admin revoke returned '$REVOKED', expected 2"

# ── (a) A is logged out everywhere ───────────────────────────────────
R_A1="$(rest_get "$A1_AT")"; R_A2="$(rest_get "$A2_AT")"
note "replay statuses: A1=$R_A1 A2=$R_A2"
[[ "$R_A1" == "403" ]] && pass "replay A token 1 -> 403" || fail "replay A token 1 not 403 (got $R_A1)"
[[ "$R_A2" == "403" ]] && pass "replay A token 2 -> 403" || fail "replay A token 2 not 403 (got $R_A2)"
[[ "$(refresh "$A1_RT")" == "400" ]] && pass "A refresh token rejected (400)" || fail "A refresh unexpectedly worked"
# ── (b) B unaffected ─────────────────────────────────────────────────
R_B="$(rest_get "$B1_AT")"
note "replay status: B=$R_B"
[[ "$R_B" == "200" ]] && pass "replay B token -> 200 (unaffected)" || fail "replay B token not 200 (got $R_B)"
[[ "$(refresh "$B1_RT")" == "200" ]] && pass "B refresh still works (200)" || fail "B refresh failed"
# ── (c) A is not deleted/banned: fresh sign-in works ────────────────
A3="$(signin "logout-target-a@example.invalid" "$PW_A")"
A3_AT="$(echo "$A3" | jget access_token)"
[[ -n "$A3_AT" ]] && [[ "$(rest_get "$A3_AT")" == "200" ]] \
  && pass "A signs in again after logout (logout, not ban/delete)" || fail "A could not sign in again"

if [[ "$FAIL" != "0" ]]; then
  note "--- logout-rest logs (tail) ---"
  docker logs "$REST" 2>&1 | tail -20 >>"$LOG" || true
fi
note "== done (FAIL=$FAIL) =="
[[ "$FAIL" == "0" ]] && echo "ADMIN_LOGOUT_PROOF_OK" | tee -a "$LOG" || echo "ADMIN_LOGOUT_PROOF_FAILED" | tee -a "$LOG"
exit "$FAIL"
