-- Phase 23: Outbound Customer Webhooks as a Product
-- customer_webhook_subscriptions: per-org webhook subscriptions
-- customer_webhook_deliveries: per-delivery logs with status/latency

-- --- Subscriptions ---
CREATE TABLE IF NOT EXISTS public.customer_webhook_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  secret TEXT NULL,
  kind TEXT NOT NULL DEFAULT 'generic',
  events TEXT[] NOT NULL DEFAULT '{}',
  enabled BOOLEAN NOT NULL DEFAULT true,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  auto_disabled BOOLEAN NOT NULL DEFAULT false,
  last_delivery_status TEXT NULL,
  last_delivery_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(company_id, url)
);

CREATE INDEX IF NOT EXISTS idx_cwh_subs_company ON public.customer_webhook_subscriptions (company_id);
CREATE INDEX IF NOT EXISTS idx_cwh_subs_enabled ON public.customer_webhook_subscriptions (enabled) WHERE enabled = true;

-- --- Deliveries ---
CREATE TABLE IF NOT EXISTS public.customer_webhook_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL REFERENCES public.customer_webhook_subscriptions(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  event TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending',
  status_code INTEGER NULL,
  latency_ms INTEGER NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  error TEXT NULL,
  next_retry_at TIMESTAMPTZ NULL,
  delivered_at TIMESTAMPTZ NULL,
  dead_lettered_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cwh_deliveries_sub ON public.customer_webhook_deliveries (subscription_id);
CREATE INDEX IF NOT EXISTS idx_cwh_deliveries_company ON public.customer_webhook_deliveries (company_id);
CREATE INDEX IF NOT EXISTS idx_cwh_deliveries_status ON public.customer_webhook_deliveries (status) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_cwh_deliveries_next_retry ON public.customer_webhook_deliveries (next_retry_at) WHERE next_retry_at IS NOT NULL;

-- --- RLS ---
ALTER TABLE public.customer_webhook_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_webhook_deliveries ENABLE ROW LEVEL SECURITY;

-- Subscriptions: company members can read
CREATE POLICY "cwh_subs: company members can read"
  ON public.customer_webhook_subscriptions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_members.company_id = customer_webhook_subscriptions.company_id
        AND company_members.user_id = auth.uid()
    )
  );

-- Subscriptions: service role only for write
CREATE POLICY "cwh_subs: service role only"
  ON public.customer_webhook_subscriptions
  FOR INSERT
  WITH CHECK (false);

-- Deliveries: company members can read their own
CREATE POLICY "cwh_deliveries: company members can read"
  ON public.customer_webhook_deliveries
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.company_members
      WHERE company_members.company_id = customer_webhook_deliveries.company_id
        AND company_members.user_id = auth.uid()
    )
  );

-- Deliveries: service role only for write
CREATE POLICY "cwh_deliveries: service role only"
  ON public.customer_webhook_deliveries
  FOR INSERT
  WITH CHECK (false);
