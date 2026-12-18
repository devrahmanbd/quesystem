-- QUE Platform Control Plane (Wave 2): platform financial ledger.
--
-- QUE-the-platform's own money record (subscription charges/refunds,
-- promotion discounts, credits, commission, payouts, adjustments),
-- deliberately separate from public.wallet_ledger, which is the
-- tenant booking-money ledger. Entries are immutable: the only
-- permitted UPDATE is a reconciliation-state transition guarded by
-- trigger (every other column must be unchanged); corrections are new
-- reversal entries referencing the original. Amounts are signed cents
-- (positive = value to QUE, negative = value from QUE); no entry may
-- claim a provider settlement — external_ref records a provider
-- reference only when one genuinely exists (Stripe remains parked).
--
-- Writes go through record_platform_ledger_entry (atomic, idempotent
-- on idempotency_key, authorization inside the boundary) or
-- service_role. RLS: super-admin SELECT only for authenticated.

CREATE TABLE IF NOT EXISTS public.platform_financial_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_type text NOT NULL CHECK (entry_type IN (
    'subscription_charge', 'subscription_refund', 'promotion_discount',
    'credit_grant', 'credit_consumption', 'commission', 'payout',
    'adjustment', 'reversal'
  )),
  amount_cents bigint NOT NULL CHECK (amount_cents <> 0),
  currency text NOT NULL CHECK (char_length(currency) = 3),
  company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  promotion_redemption_id uuid
    REFERENCES public.platform_promotion_redemptions(id) ON DELETE SET NULL,
  payout_id uuid REFERENCES public.payouts(id) ON DELETE SET NULL,
  reference_type text,
  reference_id text,
  external_ref text,
  idempotency_key text CHECK (
    idempotency_key IS NULL OR char_length(idempotency_key) BETWEEN 8 AND 200),
  reconciliation_state text NOT NULL DEFAULT 'unreconciled'
    CHECK (reconciliation_state IN ('unreconciled', 'reconciled', 'disputed', 'written_off')),
  reconciled_at timestamptz,
  reconciled_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reverses_entry_id uuid REFERENCES public.platform_financial_ledger(id) ON DELETE RESTRICT,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (idempotency_key),
  CHECK (entry_type <> 'reversal' OR reverses_entry_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS platform_financial_ledger_company_created_idx
  ON public.platform_financial_ledger (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS platform_financial_ledger_type_created_idx
  ON public.platform_financial_ledger (entry_type, created_at DESC);
CREATE INDEX IF NOT EXISTS platform_financial_ledger_reconciliation_idx
  ON public.platform_financial_ledger (reconciliation_state, created_at DESC);
CREATE INDEX IF NOT EXISTS platform_financial_ledger_external_ref_idx
  ON public.platform_financial_ledger (external_ref) WHERE external_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS platform_financial_ledger_reference_idx
  ON public.platform_financial_ledger (reference_type, reference_id);

CREATE OR REPLACE FUNCTION public.platform_financial_ledger_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'platform_financial_ledger is immutable; DELETE is not permitted'
      USING ERRCODE = '42501';
  END IF;
  -- Only reconciliation fields may change, and only forward from
  -- unreconciled (a reconciled/disputed/written-off entry is final;
  -- correct it with a reversal entry instead).
  IF OLD.reconciliation_state <> 'unreconciled'
     OR NEW.entry_type IS DISTINCT FROM OLD.entry_type
     OR NEW.amount_cents IS DISTINCT FROM OLD.amount_cents
     OR NEW.currency IS DISTINCT FROM OLD.currency
     OR NEW.company_id IS DISTINCT FROM OLD.company_id
     OR NEW.subscription_id IS DISTINCT FROM OLD.subscription_id
     OR NEW.promotion_redemption_id IS DISTINCT FROM OLD.promotion_redemption_id
     OR NEW.payout_id IS DISTINCT FROM OLD.payout_id
     OR NEW.reference_type IS DISTINCT FROM OLD.reference_type
     OR NEW.reference_id IS DISTINCT FROM OLD.reference_id
     OR NEW.external_ref IS DISTINCT FROM OLD.external_ref
     OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
     OR NEW.reverses_entry_id IS DISTINCT FROM OLD.reverses_entry_id
     OR NEW.actor_id IS DISTINCT FROM OLD.actor_id
     OR NEW.metadata IS DISTINCT FROM OLD.metadata
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'platform_financial_ledger entries are immutable except reconciliation state'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.platform_financial_ledger_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS platform_financial_ledger_immutable ON public.platform_financial_ledger;
CREATE TRIGGER platform_financial_ledger_immutable
  BEFORE UPDATE OR DELETE ON public.platform_financial_ledger
  FOR EACH ROW EXECUTE FUNCTION public.platform_financial_ledger_guard();

ALTER TABLE public.platform_financial_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_financial_ledger FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.platform_financial_ledger TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.platform_financial_ledger TO service_role;

DROP POLICY IF EXISTS "super admins read platform financial ledger"
  ON public.platform_financial_ledger;
CREATE POLICY "super admins read platform financial ledger"
  ON public.platform_financial_ledger
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.record_platform_ledger_entry(
  _entry_type text,
  _amount_cents bigint,
  _currency text,
  _company_id uuid DEFAULT NULL,
  _subscription_id uuid DEFAULT NULL,
  _promotion_redemption_id uuid DEFAULT NULL,
  _payout_id uuid DEFAULT NULL,
  _reference_type text DEFAULT NULL,
  _reference_id text DEFAULT NULL,
  _external_ref text DEFAULT NULL,
  _idempotency_key text DEFAULT NULL,
  _reverses_entry_id uuid DEFAULT NULL,
  _metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_existing public.platform_financial_ledger%ROWTYPE;
  v_id uuid;
BEGIN
  IF v_actor IS NULL
     OR NOT public.current_session_active()
     OR NOT public.has_role(v_actor, 'super_admin'::public.app_role)
     OR (auth.jwt() ->> 'aal') IS DISTINCT FROM 'aal2' THEN
    RAISE EXCEPTION 'super-admin AAL2 access required' USING ERRCODE = '42501';
  END IF;

  IF _idempotency_key IS NOT NULL THEN
    SELECT * INTO v_existing FROM public.platform_financial_ledger
     WHERE idempotency_key = _idempotency_key;
    IF FOUND THEN
      RETURN jsonb_build_object('entry_id', v_existing.id, 'idempotent_replay', true);
    END IF;
  END IF;

  INSERT INTO public.platform_financial_ledger (
    entry_type, amount_cents, currency, company_id, subscription_id,
    promotion_redemption_id, payout_id, reference_type, reference_id,
    external_ref, idempotency_key, reverses_entry_id, actor_id, metadata)
  VALUES (
    _entry_type, _amount_cents, upper(_currency), _company_id,
    _subscription_id, _promotion_redemption_id, _payout_id,
    _reference_type, _reference_id, _external_ref, _idempotency_key,
    _reverses_entry_id, v_actor, coalesce(_metadata, '{}'::jsonb))
  RETURNING id INTO v_id;

  INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata)
  VALUES (v_actor, 'finance.ledger_entry_record', 'platform_financial_ledger',
          v_id::text,
          jsonb_build_object('entry_type', _entry_type,
                             'amount_cents', _amount_cents,
                             'currency', upper(_currency),
                             'company_id', _company_id));

  RETURN jsonb_build_object('entry_id', v_id, 'idempotent_replay', false);
END;
$$;
REVOKE ALL ON FUNCTION public.record_platform_ledger_entry(
  text, bigint, text, uuid, uuid, uuid, uuid, text, text, text, text, uuid, jsonb)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_platform_ledger_entry(
  text, bigint, text, uuid, uuid, uuid, uuid, text, text, text, text, uuid, jsonb)
  TO authenticated, service_role;
