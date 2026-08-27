#!/usr/bin/env bash
set -euo pipefail

# Phase 5 evidence is restricted to a disposable/restored local copy. The SQL
# fixture rolls every seed record back and this runner rejects non-loopback URLs.
if [[ "${SECURITY_TEST_TARGET:-}" != "p5-local-disposable" ]]; then
  printf '%s\n' 'Refusing to run: set SECURITY_TEST_TARGET=p5-local-disposable for the disposable Phase 5 authority test.' >&2
  exit 64
fi

if [[ -z "${P5_LOCAL_DATABASE_URL:-}" ]]; then
  printf '%s\n' 'Refusing to run: P5_LOCAL_DATABASE_URL must name an approved loopback restored-copy target.' >&2
  exit 64
fi

if [[ "${P5_LOCAL_DATABASE_URL}" == *"que.qubickle.com"* || "${P5_LOCAL_DATABASE_URL}" == *"production"* ]]; then
  printf '%s\n' 'Refusing to run: production-like database URL is forbidden.' >&2
  exit 64
fi

if [[ ! "${P5_LOCAL_DATABASE_URL}" =~ ^postgres(ql)?://[^/@]+@(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?/ ]]; then
  printf '%s\n' 'Refusing to run: P5_LOCAL_DATABASE_URL must use a localhost, 127.0.0.1, or ::1 PostgreSQL host.' >&2
  exit 64
fi

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
test_file="$project_root/tests/security/governed-page-publishing-authority.local.sql"

psql "${P5_LOCAL_DATABASE_URL}" --set=ON_ERROR_STOP=1 --tuples-only --no-align --command="
  SELECT CASE
    WHEN to_regclass('public.pages') IS NOT NULL
      AND to_regclass('public.page_versions') IS NOT NULL
      AND to_regclass('public.page_lifecycle_events') IS NOT NULL
      AND to_regclass('public.published_pages') IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'pages' AND column_name = 'operation_version'
      )
      AND to_regprocedure('public.create_page_draft_for_editor(uuid,text,text,jsonb,jsonb,uuid)') IS NOT NULL
      AND to_regprocedure('public.save_page_draft_for_editor(uuid,integer,uuid,text,jsonb,jsonb,text)') IS NOT NULL
      AND to_regprocedure('public.transition_page_for_governed_publication(uuid,integer,uuid,text,text)') IS NOT NULL
    THEN 'ready'
    ELSE 'missing'
  END;
" | grep -qx 'ready' || {
  printf '%s\n' 'Refusing to run: the loopback target is missing the migrated Phase 5 governed page authority contract.' >&2
  exit 69
}

psql "${P5_LOCAL_DATABASE_URL}" \
  --set=ON_ERROR_STOP=1 \
  --set=p5_target_marker=p5-disposable \
  --file="$test_file"
