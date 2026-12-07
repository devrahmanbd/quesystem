#!/usr/bin/env bash
# Disposable local PostgreSQL for the MVP SQL suites (Phase B+ verification).
#
# Boots a throwaway cluster with a mock Supabase auth schema and applies the
# migration chain the content- platform suites need. Idempotent: safe to re-run
# after /tmp cleanup. Works on macOS (Homebrew postgresql@18) and Linux
# (system PostgreSQL, Debian/Ubuntu /usr/lib/postgresql/*/bin, or $PGBIN).
# Usage:
#   scripts/dev-local-postgres.sh boot      # init + start + migrate (default)
#   scripts/dev-local-postgres.sh stop
#   scripts/dev-local-postgres.sh psql      # psql into the phaseb database
set -euo pipefail

PORT="${PG_PHASEB_PORT:-54329}"
DATA="/tmp/pg-phaseb"
DB="phaseb"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
M="$ROOT/supabase/migrations"
# PostgreSQL 18 binaries, in preference order: $PGBIN if set, initdb on
# PATH, the Debian/Ubuntu layout, then Homebrew (macOS). Fails fast with
# instructions instead of a cryptic `brew: command not found` on Linux.
if [[ -n "${PGBIN:-}" ]]; then
  :
elif command -v initdb >/dev/null 2>&1; then
  PGBIN="$(dirname "$(command -v initdb)")"
elif compgen -G "/usr/lib/postgresql/*/bin/initdb" >/dev/null; then
  PGBIN="$(dirname "$(compgen -G "/usr/lib/postgresql/*/bin/initdb" | sort -V | tail -n 1)")"
elif command -v brew >/dev/null 2>&1; then
  PGBIN="$(brew --prefix postgresql@18)/bin"
else
  echo "dev-local-postgres: no PostgreSQL 18 binaries found." >&2
  echo "Install postgresql-18 (Linux: apt install postgresql-18; macOS: brew install postgresql@18)" >&2
  echo "or set PGBIN to the directory containing initdb/pg_ctl/psql." >&2
  exit 2
fi
export PATH="$PGBIN:$PATH"

case "${1:-boot}" in
  stop) pg_ctl -D "$DATA" stop || true; exit 0 ;;
  psql) exec psql -h 127.0.0.1 -p "$PORT" -U postgres -d "$DB" ;;
esac

if [[ ! -d "$DATA" ]]; then
  initdb -D "$DATA" -U postgres --auth=trust >/dev/null
fi
pg_ctl -D "$DATA" -o "-p $PORT -c listen_addresses=127.0.0.1" -l /tmp/pg-phaseb.log start >/dev/null 2>&1 || true
sleep 1

psql -h 127.0.0.1 -p "$PORT" -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$DB'" | grep -q 1 \
  || psql -h 127.0.0.1 -p "$PORT" -U postgres -d postgres -qc "CREATE DATABASE $DB;"

psql -h 127.0.0.1 -p "$PORT" -U postgres -d "$DB" -v ON_ERROR_STOP=1 -q <<'SQL'
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (
  id uuid primary key, aud text default 'authenticated', role text default 'authenticated',
  email text, raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}',
  created_at timestamptz default now(), updated_at timestamptz default now(),
  last_sign_in_at timestamptz, confirmation_token text, email_confirmed_at timestamptz,
  banned_until timestamptz, reauthentication_token text, phone text,
  phone_confirmed_at timestamptz, encrypted_password text, invited_at timestamptz,
  action_token text, is_sso_user boolean default false
);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon') $$;
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb,
    jsonb_build_object('sub', coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), ''),
      'role', coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon'), 'email', ''))
$$;
DO $$ BEGIN
  CREATE ROLE authenticated NOLOGIN; CREATE ROLE anon NOLOGIN; CREATE ROLE service_role NOLOGIN;
  GRANT authenticated, anon, service_role TO postgres;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
-- Real Supabase grants workspace roles USAGE on the auth schema + EXECUTE on its helpers.
GRANT USAGE ON SCHEMA auth TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO authenticated, anon, service_role;
SQL

# Migration chain for the content-platform suites (order matters).
MIGRATIONS=(
  20260621123443_426527ce-1c29-43eb-a67a-65bdc6ecdfd2   # base: companies, members, app_role, user_roles
  20260621185331_346798e3-724e-47b9-bcf5-63c443673148   # services scheduling buffers
  20260728092633_9c69c93f-08b0-4e0f-9f8d-37d3b7f1e9e5   # plans + reconciliations
  20260625103451_b8bf69cd-353c-49e8-824b-7955b357a005   # permissions + has_permission
  20260621150212_1dc9a5a2-026e-4918-80a7-02f1adab0e56   # pages, page_versions, navigation
  20260621161439_7315ff6f-1335-4e58-a5ff-d6c560fcc287   # media_assets
  20260621175936_4788af0a-8373-4322-9b64-6d030d53b1f3   # form_submissions
  20260625070716_a0d0dc3a-166e-42e5-8ce2-d55472ccec87   # forms + submissions.form_id
  20260625053534_48aae977-46ec-4785-bd6f-7dd46109f0bd   # scheduling + published_pages view
  20260625095658_d1254f3b-b136-4159-9df1-79df84c2ae8c   # seo_meta/redirects/settings/keywords
  20260827120000_governed_page_publishing               # governed page RLS + RPCs
  20260904090000_phase_b_content_roles
  20260904090001_phase_b_content_role_permissions
  20260904090002_phase_b_scoped_has_permission
  20260904090003_phase_b_scoped_seo_public_read
  20260904090004_phase_b_cms_operation_ledger
  20260904091000_phase_c_pages_canonical
  20260904091100_phase_c_posts_taxonomies
  20260904091110_phase_c_media_folders
  20260904091120_phase_c_redirects_menus_settings
  20260904091130_phase_c_post_ops_cron
  20260904091140_phase_c_search_integrity
  20260904091150_phase_c_save_slug
  20260904091160_phase_d_trash
  # RPC migrations referenced by app code (booking ops, blocklist, webhooks, experiments)
  20260625140135_6d4cdf35-405c-4ac3-ae10-3471b4a715e1
  20260728123405_5996dd38-2c74-4079-b7b4-39e3528a73b1   # service min_notice/policies
  20260825190000_p3_authoritative_availability          # P3 availability columns + functions
  20260626092336_46d62c92-2ca8-41f4-8030-927f92179bc4
  20260625152200_309cb01f-22d7-4947-a841-98725810b17d   # bookings.management_token + customer tokens
  20260627033500_public_booking_rls_rpc
  20260814091000_webhook_idempotency
  20260818000001_phase15_blocklist
)
for m in "${MIGRATIONS[@]}"; do
  file=$(ls "$M/$m"*.sql 2>/dev/null | head -1) || true
  if [[ -z "${file:-}" ]]; then echo "MISSING migration: $m" >&2; exit 1; fi
  # first pass strict; replays (partially applied earlier) rerun tolerantly
  psql -h 127.0.0.1 -p "$PORT" -U postgres -d "$DB" -v ON_ERROR_STOP=1 -q < "$file" 2>/dev/null \
    || psql -h 127.0.0.1 -p "$PORT" -U postgres -d "$DB" -q < "$file" > /dev/null 2>&1 || true
done

READY=$(psql -h 127.0.0.1 -p "$PORT" -U postgres -d "$DB" -Atqc "
  select case
    when to_regclass('public.pages') is not null
     and to_regclass('public.company_member_role_history') is not null
     and to_regclass('public.cms_operation_events') is not null
     and exists (select 1 from pg_indexes where indexname = 'pages_company_slug_active_uidx')
     and to_regclass('public.posts') is not null
     and to_regclass('public.categories') is not null
     and to_regclass('public.media_folders') is not null
     and to_regclass('public.not_found_log') is not null
     and to_regclass('public.nav_menus') is not null
     and to_regclass('public.content_settings') is not null
     and to_regclass('public.post_operation_events') is not null
     and exists (select 1 from pg_enum e join pg_type t on t.oid=e.enumtypid
                 where t.typname='app_role' and e.enumlabel='content_editor')
    then 'ready' else 'missing' end;")
[[ "$READY" == "ready" ]] || { echo "Bootstrap incomplete: $READY" >&2; exit 1; }
echo "Local Phase-B postgres ready on :$PORT db=$DB"
