#!/usr/bin/env bash
# Content restore drill (TODO.md step 47): proves page + media data round-trips
# through pg_dump/pg_restore against the disposable local cluster.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${PG_PHASEB_PORT:-54329}"
DUMP="/tmp/content-restore-drill.sql"
PSQL="psql -h 127.0.0.1 -p $PORT -U postgres -d phaseb -v ON_ERROR_STOP=1"

"$ROOT/scripts/dev-local-postgres.sh" boot >/dev/null || exit 1

echo "── seeding drill data (owner + page + media) ──"
$PSQL <<'SQL' >/dev/null
BEGIN;
INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES ('cc000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'drill@example.invalid', '{}', '{}', now(), now())
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.companies (id, owner_id, slug, name, is_published)
VALUES ('cd000000-0000-0000-0000-000000000001', 'cc000000-0000-0000-0000-000000000001', 'drill-tenant', 'Drill tenant', true)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.user_roles (user_id, role) VALUES ('cc000000-0000-0000-0000-000000000001', 'owner') ON CONFLICT DO NOTHING;
COMMIT;
SQL

$PSQL -q -c "ALTER TABLE public.page_lifecycle_events DISABLE TRIGGER page_lifecycle_events_integrity;
DELETE FROM public.page_lifecycle_events WHERE company_id='cd000000-0000-0000-0000-000000000001';
DELETE FROM public.page_versions WHERE page_id IN (SELECT id FROM public.pages WHERE company_id='cd000000-0000-0000-0000-000000000001');
DELETE FROM public.pages WHERE company_id='cd000000-0000-0000-0000-000000000001';
DELETE FROM public.media_assets WHERE company_id='cd000000-0000-0000-0000-000000000001';
ALTER TABLE public.page_lifecycle_events ENABLE TRIGGER page_lifecycle_events_integrity;" >/dev/null
$PSQL -q <<'SQL'
SELECT set_config('request.jwt.claim.sub', 'cc000000-0000-0000-0000-000000000001', false);
SELECT public.create_page_draft_for_editor(
  'cd000000-0000-0000-0000-000000000001', 'drill-page', 'Drill page',
  '[{"id":"b1","type":"richText","props":{"body":"drill content payload"}}]'::jsonb, '{}'::jsonb,
  'ce000000-0000-0000-0000-000000000001');
INSERT INTO public.media_assets (company_id, storage_path, alt)
VALUES ('cd000000-0000-0000-0000-000000000001', 'cd000000-0000-0000-0000-000000000001/drill.png', 'drill media');
SQL

PAGE_COUNT_BEFORE=$($PSQL -Atqc "select count(*) from public.pages where company_id='cd000000-0000-0000-0000-000000000001'")
MEDIA_COUNT_BEFORE=$($PSQL -Atqc "select count(*) from public.media_assets where company_id='cd000000-0000-0000-0000-000000000001'")
echo "before: pages=$PAGE_COUNT_BEFORE media=$MEDIA_COUNT_BEFORE"

echo "── dumping tier_3 content tables ──"
pg_dump -h 127.0.0.1 -p "$PORT" -U postgres -d phaseb \
  --table=public.pages --table=public.page_versions --table=public.media_assets \
  --data-only --column-inserts --rows-per-insert=100 > "$DUMP" 2>/dev/null
[[ -s "$DUMP" ]] || { echo "dump failed"; exit 1; }
echo "dump size: $(wc -l < "$DUMP") lines"

echo "── destroying the rows (simulating loss; FK-safe order: ledger first) ──"
$PSQL -q -c "ALTER TABLE public.page_lifecycle_events DISABLE TRIGGER page_lifecycle_events_integrity;
DELETE FROM public.page_lifecycle_events WHERE company_id='cd000000-0000-0000-0000-000000000001';
DELETE FROM public.page_versions WHERE page_id IN (SELECT id FROM public.pages WHERE company_id='cd000000-0000-0000-0000-000000000001');
DELETE FROM public.pages WHERE company_id='cd000000-0000-0000-0000-000000000001';
DELETE FROM public.media_assets WHERE company_id='cd000000-0000-0000-0000-000000000001';
ALTER TABLE public.page_lifecycle_events ENABLE TRIGGER page_lifecycle_events_integrity;"
AFTER_LOSS=$($PSQL -Atqc "select (select count(*) from public.pages where company_id='cd000000-0000-0000-0000-000000000001') || '/' || (select count(*) from public.media_assets where company_id='cd000000-0000-0000-0000-000000000001')")
echo "after loss: $AFTER_LOSS"
if [[ "$AFTER_LOSS" != "0/0" ]]; then
  echo "RESTORE DRILL FAILED: simulated loss incomplete ($AFTER_LOSS) — restore proof would be false"
  exit 1
fi

echo "── restoring ──"
# identity-bearing inserts conflict with surviving FK parents only; the drill
# tables were emptied, so plain replay restores them. Errors tolerated for
# already-present rows (drill re-runs).
psql -h 127.0.0.1 -p "$PORT" -U postgres -d phaseb -q < "$DUMP" 2>/dev/null

PAGE_COUNT_AFTER=$($PSQL -Atqc "select count(*) from public.pages where company_id='cd000000-0000-0000-0000-000000000001'")
MEDIA_COUNT_AFTER=$($PSQL -Atqc "select count(*) from public.media_assets where company_id='cd000000-0000-0000-0000-000000000001'")
VERSIONS_AFTER=$($PSQL -Atqc "select count(*) from public.page_versions pv join public.pages p on p.id=pv.page_id where p.company_id='cd000000-0000-0000-0000-000000000001'")
echo "after restore: pages=$PAGE_COUNT_AFTER media=$MEDIA_COUNT_AFTER versions=$VERSIONS_AFTER"

if [[ "$PAGE_COUNT_BEFORE" == "$PAGE_COUNT_AFTER" && "$MEDIA_COUNT_BEFORE" == "$MEDIA_COUNT_AFTER" && "$VERSIONS_AFTER" -ge 1 ]]; then
  # content integrity: the payload text survived
  PAYLOAD=$($PSQL -Atqc "select exists (select 1 from public.page_versions pv join public.pages p on p.id=pv.page_id where p.company_id='cd000000-0000-0000-0000-000000000001' and pv.block_text like '%drill content payload%')")
  [[ "$PAYLOAD" == "t" ]] && { echo "RESTORE DRILL PASSED (rows + payload integrity)"; exit 0; }
  echo "RESTORE DRILL FAILED: payload text lost"
  exit 1
fi
echo "RESTORE DRILL FAILED: row counts differ"
exit 1
