-- Forward-only guard: re-assert the six-value actor_kind union on
-- booking_lifecycle_events, whatever earlier constraint definition a
-- database happens to carry.
--
-- 20261203090000 and 20261203210000 each replaced this constraint with a
-- five-value set that omitted the sibling feature's actor kind
-- ('customer_session' and 'customer_account' respectively); the union
-- was only restored at 20261204170000. A database that applied one of
-- the five-value definitions — or only the original four-value
-- definition from 20261125052000 — can be widened to the union by this
-- file without touching any other object. The replacement matches the
-- shape used by 20261204170000: one ALTER TABLE, drop and re-add.
-- Idempotent: on a database already carrying the union the constraint
-- is dropped and re-added with an identical definition, and the file
-- can be applied repeatedly.
ALTER TABLE public.booking_lifecycle_events
  DROP CONSTRAINT booking_lifecycle_events_actor_kind_check,
  ADD CONSTRAINT booking_lifecycle_events_actor_kind_check CHECK (
    actor_kind IN ('operator', 'customer_token', 'customer_email', 'customer_account', 'system', 'customer_session')
  );
