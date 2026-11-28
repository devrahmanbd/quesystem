-- 20261128150000 — WS25: fix check_rate_limit's phantom window.
--
-- Defect (root-caused by WS23, 2026-11-28; evidence:
-- ~/workspace/que-core-first/ws23-observe-report.md §WS23-5): the
-- governing body (20260814093000) computed the window start as
--
--     ws := date_trunc('second', now())
--         - (extract(epoch from now())::int % _window_seconds)
--           * interval '1 second';
--
-- date_trunc TRUNCATES to the integer second E, but the numeric->int
-- cast ROUNDS: whenever now()'s fractional part was >= 0.5 the modulo
-- term used E+1 against base E, so window_start landed 1 second
-- BEFORE the true aligned window. WS23 reproduced it in ~45-47% of
-- calls via both psql and PostgREST (single-transaction testing masks
-- it — now() is transaction-frozen), and 242/483 pre-existing staging
-- rate_limits rows sit at seconds=59. Hits split ~50/50 across two
-- windows, so effective caps ran up to ~2x nominal on EVERY bucket
-- (auth signin/IP, customer bind/unbind, integration sync, reschedule
-- token reads, booking abuse). The WS17/WS19 fail-closed fixes govern
-- the error path and are unaffected; this is the counting path.
--
-- Fix: capture now() ONCE as a floored integer epoch and derive the
-- window start with pure integer math:
--
--     epoch_s := floor(extract(epoch from now()))::bigint;
--     ws      := to_timestamp(epoch_s - (epoch_s % _window_seconds));
--
-- epoch(ws) % _window_seconds = 0 for every call, in every
-- transaction, at every fractional offset.
--
-- BODY DIFF vs the governing 20260814093000 definition — the ONLY
-- behavioral change is the window computation above (the ws
-- declaration: two now() calls + the rounding cast are replaced by
-- one captured floored epoch). Everything else is byte-identical:
-- the signature, the (22023) configuration validation, the upsert
-- into public.rate_limits with ON CONFLICT (bucket, key,
-- window_start), the hits <= _limit return contract, LANGUAGE
-- plpgsql, VOLATILE, SECURITY DEFINER, SET search_path = public.
-- The REVOKE/GRANT pair below re-states the chain's deliberate final
-- privilege state (20260625141138 + WS13 audit: owner + service_role
-- only; PUBLIC/anon/authenticated have no EXECUTE) and is a no-op
-- against the current catalog.
--
-- Existing rate_limits rows are NOT rewritten: phantom rows age out
-- via cleanup_rate_limits (2-day retention). After this migration,
-- limits bind at their TRUE nominal values for the first time —
-- buckets whose limits were tuned against the diluted behavior will
-- feel roughly twice as strict.
--
-- Proof: tests/security/check-rate-limit-window.local.sql (WIN-1..
-- WIN-5) via scripts/run-core-merge-disposable.sh. The proof calls
-- the function in separate transactions on purpose: now() is frozen
-- inside one transaction, so a single-transaction proof cannot see
-- this defect (that is how it survived earlier testing).

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  _bucket text, _key text, _limit int, _window_seconds int
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  epoch_s bigint := floor(extract(epoch from now()))::bigint;
  ws timestamptz := to_timestamp(epoch_s - (epoch_s % _window_seconds));
  current_hits int;
BEGIN
  IF _limit < 1 OR _window_seconds < 1 THEN
    RAISE EXCEPTION 'Invalid rate limit configuration.' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.rate_limits(bucket, key, window_start, hits)
  VALUES (_bucket, _key, ws, 1)
  ON CONFLICT (bucket, key, window_start)
  DO UPDATE SET hits = public.rate_limits.hits + 1
  RETURNING hits INTO current_hits;
  RETURN current_hits <= _limit;
END $$;

REVOKE EXECUTE ON FUNCTION public.check_rate_limit(text, text, int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, text, int, int) TO service_role;
