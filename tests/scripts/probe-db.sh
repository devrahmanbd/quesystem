#!/usr/bin/env bash
# Read-only probe of the self-hosted Supabase Postgres: key QUE tables + row counts.
set -u
DB="postgresql://postgres.supabase-qubickle:f31563e3debb0859b7397b890257341798e0eb71@supabase.qubickle.com:5433/postgres?sslmode=require"
psql "$DB" -t -A <<'SQL'
DO $$
DECLARE r record; c bigint;
BEGIN
  FOR r IN SELECT t.relname FROM pg_class t JOIN pg_namespace n ON n.oid = t.relnamespace
           WHERE n.nspname = 'public' AND t.relkind = 'r'
             AND t.relname IN ('companies','bookings','services','staff_members','customer_accounts','profiles','auth_users_provided','media_assets','form_submissions','subscriptions','notifications','audit_log','rate_limits','seo_settings','platform_settings')
           ORDER BY t.relname
  LOOP
    EXECUTE format('SELECT count(*) FROM %I', r.relname) INTO c;
    RAISE NOTICE '%=%', r.relname, c;
  END LOOP;
END $$;
SQL
