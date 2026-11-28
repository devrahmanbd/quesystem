-- check_rate_limit window alignment + cap integrity (WS25,
-- 2026-11-28; migration 20261128150000_check_rate_limit_window_floor).
-- The runner (scripts/run-core-merge-disposable.sh) applies the FULL
-- migration chain to a disposable database, then executes this file.
--
-- WHY THIS FILE DOES NOT WRAP ITS CALLS IN ONE TRANSACTION: the
-- defect it proves against (WS23) is a rounding-vs-truncation
-- mismatch in check_rate_limit's window math that only manifests
-- when now() ADVANCES between calls. now() is frozen inside a
-- transaction, so the established BEGIN...ROLLBACK proof shape
-- cannot see it (that is exactly how it survived: WS17's "direct
-- psql computes correctly" observation was a one-transaction
-- artifact). Instead, every call below is issued as its own
-- statement under psql autocommit — its own transaction, its own
-- now() — via \gexec. Probe rows use dedicated ws25.* buckets and
-- are deleted at the end; assertion DO blocks only READ the
-- committed rows the calls left behind.
--
--   WIN-1  alignment, W=60: 80 separate-transaction calls; every
--          created row's window_start satisfies epoch % 60 = 0 and
--          all 80 hits are accounted for.
--   WIN-2  alignment, W=3600: 60 calls; epoch % 3600 = 0 for every
--          row; all 60 hits accounted for.
--   WIN-3  cap integrity inside one window (W=3600, limit 5): a
--          12-call burst admits exactly 5 and lands in ONE row with
--          hits = 12 (no phantom split). The burst is first parked
--          away from the hour boundary so it cannot straddle.
--   WIN-4  boundary straddle (W=2, limit 3): 3 calls just before a
--          boundary, then 5 just after. Each window admits exactly
--          its own 3; two rows, both aligned, hits 3 and 5.
--   WIN-5  no-regression anchors: the pre-fix error contract is
--          unchanged (limit < 1 raises 22023; window < 1 still
--          fails in the DECLARE modulo, 22012 — identical before
--          and after), and the privilege/security posture is the
--          chain's deliberate state (SECURITY DEFINER, search_path
--          pinned to public, VOLATILE, EXECUTE for service_role
--          only — anon/authenticated/PUBLIC denied).
\set ON_ERROR_STOP on

SET statement_timeout = '180s';

DELETE FROM public.rate_limits WHERE bucket LIKE 'ws25.%';

CREATE TEMP TABLE ws25_cap_results (admitted boolean);
CREATE TEMP TABLE ws25_straddle_a (admitted boolean);
CREATE TEMP TABLE ws25_straddle_b (admitted boolean);

-- ── WIN-1 / WIN-2: alignment across many separate transactions ────
SELECT format('SELECT public.check_rate_limit(%L, %L, 100000, 60);', 'ws25.align60', 'probe')
  FROM generate_series(1, 80) \gexec
SELECT format('SELECT public.check_rate_limit(%L, %L, 100000, 3600);', 'ws25.align3600', 'probe')
  FROM generate_series(1, 60) \gexec

DO $$
DECLARE
  bad int;
  total int;
  distinct_ws int;
BEGIN
  SELECT count(*) INTO bad FROM public.rate_limits
   WHERE bucket = 'ws25.align60'
     AND extract(epoch FROM window_start)::bigint % 60 <> 0;
  IF bad <> 0 THEN
    RAISE EXCEPTION 'WIN-1 FAIL: % misaligned rows for W=60', bad;
  END IF;
  SELECT coalesce(sum(hits), 0), count(*) INTO total, distinct_ws
    FROM public.rate_limits WHERE bucket = 'ws25.align60';
  IF total <> 80 OR distinct_ws > 2 THEN
    RAISE EXCEPTION 'WIN-1 FAIL: hits=% rows=% (want hits=80, rows<=2)', total, distinct_ws;
  END IF;

  SELECT count(*) INTO bad FROM public.rate_limits
   WHERE bucket = 'ws25.align3600'
     AND extract(epoch FROM window_start)::bigint % 3600 <> 0;
  IF bad <> 0 THEN
    RAISE EXCEPTION 'WIN-2 FAIL: % misaligned rows for W=3600', bad;
  END IF;
  SELECT coalesce(sum(hits), 0), count(*) INTO total, distinct_ws
    FROM public.rate_limits WHERE bucket = 'ws25.align3600';
  IF total <> 60 OR distinct_ws > 2 THEN
    RAISE EXCEPTION 'WIN-2 FAIL: hits=% rows=% (want hits=60, rows<=2)', total, distinct_ws;
  END IF;
  RAISE NOTICE 'WIN-1/WIN-2 PASS: 140 multi-transaction calls, every window_start aligned (W=60 and W=3600)';
END $$;

-- ── WIN-3: cap integrity inside one window ────────────────────────
-- Park the burst away from the hour boundary (only sleeps when the
-- current position is within 300s of it).
SELECT pg_sleep(CASE WHEN f > 3300 THEN 3600 - f + 2 ELSE 0 END)
  FROM (SELECT extract(epoch FROM now())::bigint % 3600 AS f) s;

SELECT format('INSERT INTO ws25_cap_results SELECT public.check_rate_limit(%L, %L, 5, 3600);', 'ws25.cap', 'probe')
  FROM generate_series(1, 12) \gexec

DO $$
DECLARE
  n_admitted int;
  n_rows int;
  n_hits int;
BEGIN
  SELECT count(*) FILTER (WHERE ws25_cap_results.admitted), count(*) INTO n_admitted, n_rows
    FROM ws25_cap_results;
  IF n_rows <> 12 OR n_admitted <> 5 THEN
    RAISE EXCEPTION 'WIN-3 FAIL: admitted=% of % (want exactly 5 of 12)', n_admitted, n_rows;
  END IF;
  SELECT count(*), coalesce(sum(hits), 0) INTO n_rows, n_hits
    FROM public.rate_limits WHERE bucket = 'ws25.cap';
  IF n_rows <> 1 OR n_hits <> 12 THEN
    RAISE EXCEPTION 'WIN-3 FAIL: rate_limits rows=% hits=% (want 1 row, hits=12 — no phantom split)', n_rows, n_hits;
  END IF;
  RAISE NOTICE 'WIN-3 PASS: burst of 12 admitted exactly 5, single aligned row with hits=12';
END $$;

-- ── WIN-4: boundary-straddling burst (W=2, limit 3) ───────────────
-- Sleep until ~0.8s before the next 2-second boundary, fire 3,
-- sleep across the boundary, fire 5.
SELECT pg_sleep(((1.2 - (extract(epoch FROM now()) % 2)) + 2) % 2);

SELECT format('INSERT INTO ws25_straddle_a SELECT public.check_rate_limit(%L, %L, 3, 2);', 'ws25.straddle', 'probe')
  FROM generate_series(1, 3) \gexec

SELECT pg_sleep(1.4);

SELECT format('INSERT INTO ws25_straddle_b SELECT public.check_rate_limit(%L, %L, 3, 2);', 'ws25.straddle', 'probe')
  FROM generate_series(1, 5) \gexec

DO $$
DECLARE
  a int;
  b int;
  rows int;
  h1 int;
  h2 int;
  bad int;
BEGIN
  SELECT count(*) FILTER (WHERE admitted) INTO a FROM ws25_straddle_a;
  SELECT count(*) FILTER (WHERE admitted) INTO b FROM ws25_straddle_b;
  IF a <> 3 OR b <> 3 THEN
    RAISE EXCEPTION 'WIN-4 FAIL: admitted before=% after=% (want 3 and 3 — each window binds its own cap)', a, b;
  END IF;
  SELECT count(*) INTO bad FROM public.rate_limits
   WHERE bucket = 'ws25.straddle'
     AND extract(epoch FROM window_start)::bigint % 2 <> 0;
  SELECT count(*) INTO rows FROM public.rate_limits WHERE bucket = 'ws25.straddle';
  SELECT hits INTO h1 FROM public.rate_limits WHERE bucket = 'ws25.straddle' ORDER BY window_start LIMIT 1;
  SELECT hits INTO h2 FROM public.rate_limits WHERE bucket = 'ws25.straddle' ORDER BY window_start DESC LIMIT 1;
  IF bad <> 0 OR rows <> 2 OR h1 <> 3 OR h2 <> 5 THEN
    RAISE EXCEPTION 'WIN-4 FAIL: misaligned=% rows=% hits=(%,%) (want 0, 2, (3,5))', bad, rows, h1, h2;
  END IF;
  RAISE NOTICE 'WIN-4 PASS: straddle burst — window A admitted 3/3, window B admitted 3/5, both rows aligned';
END $$;

-- ── WIN-5: error contract + privilege posture unchanged ───────────
DO $$
DECLARE
  code text;
BEGIN
  BEGIN
    PERFORM public.check_rate_limit('ws25.cfg', 'k', 0, 60);
    RAISE EXCEPTION 'WIN-5 FAIL: limit=0 did not raise';
  EXCEPTION WHEN sqlstate '22023' THEN
    NULL; -- expected: configuration validation, unchanged
  END;
  BEGIN
    PERFORM public.check_rate_limit('ws25.cfg', 'k', 5, 0);
    RAISE EXCEPTION 'WIN-5 FAIL: window=0 did not raise';
  EXCEPTION WHEN sqlstate '22012' THEN
    NULL; -- expected: DECLARE-time modulo, identical before and after the fix
  END;

  IF NOT has_function_privilege('service_role', 'public.check_rate_limit(text,text,int,int)', 'EXECUTE') THEN
    RAISE EXCEPTION 'WIN-5 FAIL: service_role lost EXECUTE';
  END IF;
  IF has_function_privilege('anon', 'public.check_rate_limit(text,text,int,int)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.check_rate_limit(text,text,int,int)', 'EXECUTE')
     OR has_function_privilege('public', 'public.check_rate_limit(text,text,int,int)', 'EXECUTE') THEN
    RAISE EXCEPTION 'WIN-5 FAIL: EXECUTE leaked beyond service_role';
  END IF;
  SELECT CASE WHEN prosecdef AND provolatile = 'v'
              AND proconfig @> ARRAY['search_path=public'] THEN 'ok' ELSE 'bad' END
    INTO code
    FROM pg_proc
   WHERE proname = 'check_rate_limit' AND pronamespace = 'public'::regnamespace;
  IF code <> 'ok' THEN
    RAISE EXCEPTION 'WIN-5 FAIL: definer/volatility/search_path posture changed';
  END IF;
  RAISE NOTICE 'WIN-5 PASS: error contract (22023 / 22012) and privilege posture unchanged';
END $$;

DELETE FROM public.rate_limits WHERE bucket LIKE 'ws25.%';

SELECT 'CHECK_RATE_LIMIT_WINDOW_PROOFS_PASS' AS result;
