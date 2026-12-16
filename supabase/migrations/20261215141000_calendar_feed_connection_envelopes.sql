-- New feeds hold all connection material in the service-role-only envelope.
-- Existing legacy rows are retained for operator-controlled reconnection.
ALTER TABLE public.external_calendar_feeds
  ADD COLUMN connection_ciphertext text,
  ALTER COLUMN url DROP NOT NULL;

REVOKE SELECT, INSERT, UPDATE ON public.external_calendar_feeds FROM PUBLIC, anon, authenticated;
REVOKE SELECT (url, caldav_home, username, password, last_sync_error, etag, busy_blocks, connection_ciphertext),
       UPDATE (url, caldav_home, username, password, last_sync_error, etag, busy_blocks, connection_ciphertext),
       INSERT (url, caldav_home, username, password, connection_ciphertext)
  ON public.external_calendar_feeds FROM PUBLIC, anon, authenticated;

GRANT SELECT (id, company_id, staff_id, label, kind, sync_status, last_sync_at,
  last_event_count, writable, created_at, updated_at)
  ON public.external_calendar_feeds TO authenticated;
GRANT UPDATE (label, writable, sync_status) ON public.external_calendar_feeds TO authenticated;

CREATE FUNCTION public.enforce_calendar_feed_envelope()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.url IS NOT NULL OR NEW.caldav_home IS NOT NULL OR NEW.username IS NOT NULL OR NEW.password IS NOT NULL
     OR NEW.connection_ciphertext IS NULL OR left(NEW.connection_ciphertext, 3) <> 'v1:' THEN
    RAISE EXCEPTION 'calendar_feed_connection_requires_envelope' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER calendar_feed_connection_envelope
  BEFORE INSERT OR UPDATE OF url, caldav_home, username, password, connection_ciphertext
  ON public.external_calendar_feeds FOR EACH ROW EXECUTE FUNCTION public.enforce_calendar_feed_envelope();
REVOKE ALL ON FUNCTION public.enforce_calendar_feed_envelope() FROM PUBLIC, anon, authenticated;
