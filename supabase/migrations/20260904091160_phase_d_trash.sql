-- Phase D (TODO.md step 63) — trash retention purge + daily cron.
--
-- Design note: the Phase-10 page_lifecycle_events ledger is intentionally
-- constrained to the draft/publication lifecycle (next_status CHECK), so
-- trash/restore are recorded in audit_log by the governing server functions
-- (trashGovernedPage / restoreGovernedPage) instead of forcing the ledger
-- vocabulary open. This migration ships the 30-day retention purge.

CREATE OR REPLACE FUNCTION public.purge_trashed_pages()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE purged integer;
BEGIN
  -- Deleting the page cascades its versions and lifecycle events.
  DELETE FROM public.pages
   WHERE status = 'trashed'
     AND trashed_at < now() - interval '30 days';
  GET DIAGNOSTICS purged = ROW_COUNT;
  RETURN purged;
END;
$$;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('purge-trashed-pages')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'purge-trashed-pages');
    PERFORM cron.schedule('purge-trashed-pages', '41 4 * * *', $$SELECT public.purge_trashed_pages()$$);
  END IF;
END $do$;
