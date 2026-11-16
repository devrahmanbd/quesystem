-- === supabase/migrations/20260621201632_786e4851-a692-4980-a229-0f370b3b1a73.sql ===

create table if not exists public.staff_calendar_connections (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff_members(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  provider text not null default 'google',
  google_email text,
  calendar_id text not null default 'primary',
  access_token text not null,
  refresh_token text not null,
  token_expires_at timestamptz,
  sync_token text,
  last_sync_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (staff_id, provider)
);

grant select, insert, update, delete on public.staff_calendar_connections to authenticated;
grant all on public.staff_calendar_connections to service_role;

alter table public.staff_calendar_connections enable row level security;

DROP POLICY IF EXISTS "Owners manage staff calendar connections" ON public.staff_calendar_connections;
create policy "Owners manage staff calendar connections"
  on public.staff_calendar_connections for all
  to authenticated
  using (exists (select 1 from public.companies c where c.id = staff_calendar_connections.company_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from public.companies c where c.id = staff_calendar_connections.company_id and c.owner_id = auth.uid()));

create table if not exists public.oauth_state (
  state text primary key,
  user_id uuid not null,
  staff_id uuid not null,
  created_at timestamptz not null default now()
);
grant all on public.oauth_state to service_role;
alter table public.oauth_state enable row level security;

alter table public.bookings
  add column if not exists google_event_id text,
  add column if not exists google_calendar_id text;

-- === supabase/migrations/20260621210439_a65020a6-1e7e-400e-85e2-a9d70b63d6b8.sql ===
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  booking_id UUID NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title TEXT,
  body TEXT,
  is_published BOOLEAN NOT NULL DEFAULT true,
  owner_reply TEXT,
  owner_replied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS reviews_company_id_idx ON public.reviews(company_id);
CREATE INDEX IF NOT EXISTS reviews_customer_id_idx ON public.reviews(customer_id);

GRANT SELECT ON public.reviews TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reviews TO authenticated;
GRANT ALL ON public.reviews TO service_role;

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Published reviews are viewable by anyone" ON public.reviews;
CREATE POLICY "Published reviews are viewable by anyone"
  ON public.reviews FOR SELECT USING (is_published = true);

DROP POLICY IF EXISTS "Customers can view their own reviews" ON public.reviews;
CREATE POLICY "Customers can view their own reviews"
  ON public.reviews FOR SELECT TO authenticated
  USING (customer_id = auth.uid());

DROP POLICY IF EXISTS "Company members can view their company reviews" ON public.reviews;
CREATE POLICY "Company members can view their company reviews"
  ON public.reviews FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = reviews.company_id AND cm.user_id = auth.uid()));

DROP POLICY IF EXISTS "Customers can create a review for their booking" ON public.reviews;
CREATE POLICY "Customers can create a review for their booking"
  ON public.reviews FOR INSERT TO authenticated
  WITH CHECK (
    customer_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = reviews.booking_id
        AND b.company_id = reviews.company_id
        AND lower(b.customer_email) = lower((auth.jwt() ->> 'email'))
        AND b.status IN ('completed', 'confirmed')
    )
  );

DROP POLICY IF EXISTS "Customers can update their own review" ON public.reviews;
CREATE POLICY "Customers can update their own review"
  ON public.reviews FOR UPDATE TO authenticated
  USING (customer_id = auth.uid()) WITH CHECK (customer_id = auth.uid());

DROP POLICY IF EXISTS "Customers can delete their own review" ON public.reviews;
CREATE POLICY "Customers can delete their own review"
  ON public.reviews FOR DELETE TO authenticated
  USING (customer_id = auth.uid());

DROP POLICY IF EXISTS "Company members can update reviews on their company" ON public.reviews;
CREATE POLICY "Company members can update reviews on their company"
  ON public.reviews FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = reviews.company_id AND cm.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = reviews.company_id AND cm.user_id = auth.uid()));

DROP TRIGGER IF EXISTS reviews_set_updated_at ON public.reviews;
CREATE TRIGGER reviews_set_updated_at
  BEFORE UPDATE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
-- === supabase/migrations/20260621210917_12c587b1-b430-4cd2-8c5c-e7a5c4f5d29e.sql ===
CREATE TABLE IF NOT EXISTS public.locations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  address TEXT,
  phone TEXT,
  timezone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS locations_company_id_idx ON public.locations(company_id);

ALTER TABLE public.services ADD COLUMN IF NOT EXISTS location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL;
ALTER TABLE public.staff_members ADD COLUMN IF NOT EXISTS location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL;

GRANT SELECT ON public.locations TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.locations TO authenticated;
GRANT ALL ON public.locations TO service_role;

ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active locations of published companies are viewable" ON public.locations;
CREATE POLICY "Active locations of published companies are viewable"
  ON public.locations FOR SELECT
  USING (is_active = true AND EXISTS (
    SELECT 1 FROM public.companies c WHERE c.id = locations.company_id AND c.is_published = true
  ));

DROP POLICY IF EXISTS "Company members can view their locations" ON public.locations;
CREATE POLICY "Company members can view their locations"
  ON public.locations FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = locations.company_id AND cm.user_id = auth.uid()));

DROP POLICY IF EXISTS "Company members can insert locations" ON public.locations;
CREATE POLICY "Company members can insert locations"
  ON public.locations FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = locations.company_id AND cm.user_id = auth.uid()));

DROP POLICY IF EXISTS "Company members can update locations" ON public.locations;
CREATE POLICY "Company members can update locations"
  ON public.locations FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = locations.company_id AND cm.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = locations.company_id AND cm.user_id = auth.uid()));

DROP POLICY IF EXISTS "Company members can delete locations" ON public.locations;
CREATE POLICY "Company members can delete locations"
  ON public.locations FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = locations.company_id AND cm.user_id = auth.uid()));

DROP TRIGGER IF EXISTS locations_set_updated_at ON public.locations;
CREATE TRIGGER locations_set_updated_at
  BEFORE UPDATE ON public.locations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
-- === supabase/migrations/20260621212407_8ebb431d-ad94-4682-b702-94566aae675d.sql ===

CREATE TABLE IF NOT EXISTS public.plans (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'usd',
  features JSONB NOT NULL DEFAULT '{}'::jsonb,
  max_bookings_per_month INTEGER,
  max_staff INTEGER,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.plans TO anon, authenticated;
GRANT ALL ON public.plans TO service_role;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Plans are public" ON public.plans;
CREATE POLICY "Plans are public" ON public.plans FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admins manage plans" ON public.plans;
CREATE POLICY "Admins manage plans" ON public.plans FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.plans(id),
  status TEXT NOT NULL DEFAULT 'active',
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  stripe_subscription_id TEXT,
  stripe_customer_id TEXT,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscriptions TO service_role;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Owners view their subscription" ON public.subscriptions;
CREATE POLICY "Owners view their subscription" ON public.subscriptions FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR EXISTS (SELECT 1 FROM public.company_members cm WHERE cm.company_id = subscriptions.company_id AND cm.user_id = auth.uid())
  );
DROP POLICY IF EXISTS "Admins manage subscriptions" ON public.subscriptions;
CREATE POLICY "Admins manage subscriptions" ON public.subscriptions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE TABLE IF NOT EXISTS public.audit_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  actor_id UUID,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.audit_log TO authenticated;
GRANT ALL ON public.audit_log TO service_role;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins view audit log" ON public.audit_log;
CREATE POLICY "Admins view audit log" ON public.audit_log FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'));
DROP POLICY IF EXISTS "Admins insert audit log" ON public.audit_log;
CREATE POLICY "Admins insert audit log" ON public.audit_log FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS suspended_reason TEXT;

DROP POLICY IF EXISTS "Admins view all companies" ON public.companies;
CREATE POLICY "Admins view all companies" ON public.companies FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'));
DROP POLICY IF EXISTS "Admins update all companies" ON public.companies;
CREATE POLICY "Admins update all companies" ON public.companies FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

DROP TRIGGER IF EXISTS plans_updated_at ON public.plans;
CREATE TRIGGER plans_updated_at BEFORE UPDATE ON public.plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS subscriptions_updated_at ON public.subscriptions;
CREATE TRIGGER subscriptions_updated_at BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


-- === supabase/migrations/20260621231816_0f2f872a-dabe-4f53-a579-774bce3726c1.sql ===
DO $$
DECLARE
  new_user_id uuid := gen_random_uuid();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'admin@test.local') THEN
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data, is_super_admin, confirmation_token, email_change, email_change_token_new, recovery_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', new_user_id, 'authenticated', 'authenticated',
      'admin@test.local', crypt('Admin123!', gen_salt('bf')),
      now(), now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, false, '', '', '', ''
    );
    INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    VALUES (gen_random_uuid(), new_user_id, jsonb_build_object('sub', new_user_id::text, 'email', 'admin@test.local'), 'email', new_user_id::text, now(), now(), now());
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  SELECT id, 'super_admin'::app_role FROM auth.users WHERE email = 'admin@test.local'
  ON CONFLICT (user_id, role) DO NOTHING;
END $$;