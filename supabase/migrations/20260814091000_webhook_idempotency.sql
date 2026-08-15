-- Inbound provider webhook ledger. A webhook event may be retried at any point;
-- claim the event before side effects and permit a retry only after a recorded failure.

CREATE TABLE IF NOT EXISTS public.inbound_webhook_events (
  provider text NOT NULL,
  event_id text NOT NULL,
  event_type text NOT NULL,
  payload_sha256 text NOT NULL,
  status text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'processed', 'failed')),
  attempts integer NOT NULL DEFAULT 1,
  processing_started_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  failed_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, event_id)
);

ALTER TABLE public.inbound_webhook_events ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.inbound_webhook_events TO service_role;

CREATE OR REPLACE FUNCTION public.claim_inbound_webhook_event(
  _provider text,
  _event_id text,
  _event_type text,
  _payload_sha256 text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  claimed boolean := false;
BEGIN
  INSERT INTO public.inbound_webhook_events(
    provider, event_id, event_type, payload_sha256, status, attempts, processing_started_at
  ) VALUES (
    _provider, _event_id, _event_type, _payload_sha256, 'processing', 1, now()
  ) ON CONFLICT (provider, event_id) DO UPDATE
    SET status = 'processing',
        attempts = public.inbound_webhook_events.attempts + 1,
        processing_started_at = now(),
        failed_at = NULL,
        last_error = NULL,
        updated_at = now()
    WHERE public.inbound_webhook_events.status = 'failed'
       OR (
         public.inbound_webhook_events.status = 'processing'
         AND public.inbound_webhook_events.processing_started_at < now() - interval '10 minutes'
       )
  RETURNING true INTO claimed;

  RETURN COALESCE(claimed, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_inbound_webhook_event(
  _provider text,
  _event_id text
) RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.inbound_webhook_events
  SET status = 'processed', processed_at = now(), updated_at = now(), last_error = NULL
  WHERE provider = _provider AND event_id = _event_id;
$$;

CREATE OR REPLACE FUNCTION public.fail_inbound_webhook_event(
  _provider text,
  _event_id text,
  _error text
) RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.inbound_webhook_events
  SET status = 'failed', failed_at = now(), updated_at = now(), last_error = left(COALESCE(_error, 'unknown failure'), 500)
  WHERE provider = _provider AND event_id = _event_id;
$$;

REVOKE ALL ON FUNCTION public.claim_inbound_webhook_event(text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.complete_inbound_webhook_event(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fail_inbound_webhook_event(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_inbound_webhook_event(text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_inbound_webhook_event(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.fail_inbound_webhook_event(text, text, text) TO service_role;

-- Ledger rows are independently idempotent so a process crash between a booking
-- update and event completion cannot duplicate money movement on the next retry.
CREATE UNIQUE INDEX IF NOT EXISTS wallet_ledger_provider_kind_external_ref_uidx
  ON public.wallet_ledger(provider, kind, external_ref)
  WHERE external_ref IS NOT NULL;
