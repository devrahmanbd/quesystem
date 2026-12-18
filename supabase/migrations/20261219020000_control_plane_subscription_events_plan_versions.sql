-- QUE Platform Control Plane (Wave 2): subscription history + plan
-- versioning.
--
-- Before this migration a plan change existed only as audit_log
-- metadata, plans had no versioning/grandfathering, and a subscription
-- carried no price snapshot (editing a plan silently repriced every
-- tenant on it). Additive only:
--   * plan_versions       — immutable price/entitlement snapshots per plan
--   * subscription_events — append-only lifecycle history
--   * subscriptions gain plan_version_id + price/currency/interval
--     snapshot columns (nullable; existing rows keep NULL = "no
--     snapshot recorded", never backfilled with invented values).
--
-- New tables: RLS enabled, super-admin SELECT policy, no anon or
-- authenticated write grants (writes go through SECURITY DEFINER RPCs
-- or service_role). Append-only tables also get a mutation-blocking
-- trigger so even service_role cannot rewrite history silently.

CREATE OR REPLACE FUNCTION public.control_plane_forbid_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION '% is append-only; % is not permitted', TG_TABLE_NAME, TG_OP
    USING ERRCODE = '42501';
END;
$$;
REVOKE ALL ON FUNCTION public.control_plane_forbid_mutation() FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.plan_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.plans(id) ON DELETE RESTRICT,
  version integer NOT NULL CHECK (version >= 1),
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  currency text NOT NULL CHECK (char_length(currency) = 3),
  billing_interval text,
  trial_days integer CHECK (trial_days IS NULL OR trial_days >= 0),
  features jsonb NOT NULL DEFAULT '{}'::jsonb,
  quotas jsonb NOT NULL DEFAULT '{}'::jsonb,
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_to timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (plan_id, version),
  CHECK (effective_to IS NULL OR effective_to > effective_from)
);
CREATE UNIQUE INDEX IF NOT EXISTS plan_versions_one_open_idx
  ON public.plan_versions (plan_id) WHERE effective_to IS NULL;
CREATE INDEX IF NOT EXISTS plan_versions_plan_effective_idx
  ON public.plan_versions (plan_id, effective_from DESC);

CREATE TABLE IF NOT EXISTS public.subscription_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  event text NOT NULL CHECK (event IN (
    'created', 'plan_changed', 'status_changed', 'trial_started',
    'trial_extended', 'cancel_scheduled', 'cancelled', 'reactivated',
    'period_renewed', 'promotion_applied', 'manual_adjustment'
  )),
  from_plan_id uuid REFERENCES public.plans(id) ON DELETE SET NULL,
  to_plan_id uuid REFERENCES public.plans(id) ON DELETE SET NULL,
  from_status text,
  to_status text,
  reason text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS subscription_events_company_created_idx
  ON public.subscription_events (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS subscription_events_subscription_created_idx
  ON public.subscription_events (subscription_id, created_at DESC);
CREATE INDEX IF NOT EXISTS subscription_events_event_created_idx
  ON public.subscription_events (event, created_at DESC);

DROP TRIGGER IF EXISTS subscription_events_append_only ON public.subscription_events;
CREATE TRIGGER subscription_events_append_only
  BEFORE UPDATE OR DELETE ON public.subscription_events
  FOR EACH ROW EXECUTE FUNCTION public.control_plane_forbid_mutation();

ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS plan_version_id uuid REFERENCES public.plan_versions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS price_cents_snapshot integer CHECK (price_cents_snapshot IS NULL OR price_cents_snapshot >= 0),
  ADD COLUMN IF NOT EXISTS currency_snapshot text CHECK (currency_snapshot IS NULL OR char_length(currency_snapshot) = 3),
  ADD COLUMN IF NOT EXISTS billing_interval_snapshot text;

ALTER TABLE public.plan_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.plan_versions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.subscription_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.plan_versions TO authenticated;
GRANT SELECT ON public.subscription_events TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.plan_versions TO service_role;
GRANT SELECT, INSERT ON public.subscription_events TO service_role;

DROP POLICY IF EXISTS "super admins read plan versions" ON public.plan_versions;
CREATE POLICY "super admins read plan versions" ON public.plan_versions
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));

DROP POLICY IF EXISTS "super admins read subscription events" ON public.subscription_events;
CREATE POLICY "super admins read subscription events" ON public.subscription_events
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));
