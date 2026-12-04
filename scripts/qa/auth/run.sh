#!/bin/bash
# Orchestrates the disposable auth lab proof:
#   phase baseline  — GoTrue + PostgREST at staging-equivalent config
#   phase enforced  — + enforcement.sql + PGRST_DB_PRE_REQUEST, rest recreated
# Leaves the lab running for inspection; tear down with:
#   docker compose -f docker-compose.lab.yml down -v
set -euo pipefail
cd "$(dirname "$0")"
export PATH=/root/.bun/bin:$PATH
dc() { docker compose -f docker-compose.lab.yml "$@"; }

dc up -d db mail auth rest
echo "waiting for DB init (auth-admin TCP login)…"
for i in $(seq 1 90); do
  if docker exec que-auth-lab-db bash -c 'PGPASSWORD=$POSTGRES_PASSWORD psql -h 127.0.0.1 -U supabase_auth_admin -d postgres -tAc "select 1"' >/dev/null 2>&1 </dev/null; then break; fi
  sleep 2
done
# GoTrue exits fatally if it boots before the DB init finishes; (re)start it
# now that the DB is fully ready. The supabase/postgres image does not set the
# internal roles' passwords from POSTGRES_PASSWORD for peer (scram)
# connections, so pin them to the lab password explicitly (lab-only fixture).
docker exec que-auth-lab-db bash -c 'PGPASSWORD=$POSTGRES_PASSWORD psql -U supabase_admin -d postgres -q -c "ALTER ROLE supabase_auth_admin PASSWORD '\''lab-postgres-password'\''; ALTER ROLE authenticator PASSWORD '\''lab-postgres-password'\'';"' </dev/null
dc up -d auth rest
echo "waiting for GoTrue health…"
for i in $(seq 1 90); do
  if curl -sf http://127.0.0.1:18901/health >/dev/null 2>&1; then break; fi
  sleep 2
done
curl -s http://127.0.0.1:18901/health; echo
for i in $(seq 1 30); do
  if curl -sf http://127.0.0.1:18902/ >/dev/null 2>&1; then break; fi
  sleep 2
done

docker cp setup.sql que-auth-lab-db:/tmp/setup.sql
docker exec que-auth-lab-db bash -c 'PGPASSWORD=$POSTGRES_PASSWORD psql -U postgres -d postgres -q -f /tmp/setup.sql' </dev/null

echo "════════ PHASE baseline ════════"
bun adversarial.ts --phase=baseline | tee evidence-baseline.txt

docker cp enforcement.sql que-auth-lab-db:/tmp/enforcement.sql
docker exec que-auth-lab-db bash -c 'PGPASSWORD=$POSTGRES_PASSWORD psql -U postgres -d postgres -q -f /tmp/enforcement.sql' </dev/null
LAB_PRE_REQUEST=public.enforce_active_session dc up -d rest
for i in $(seq 1 30); do
  if curl -sf http://127.0.0.1:18902/ >/dev/null 2>&1; then break; fi
  sleep 2
done

echo "════════ PHASE enforced ════════"
bun adversarial.ts --phase=enforced | tee evidence-enforced.txt
echo "lab left running; teardown: docker compose -f docker-compose.lab.yml down -v"
