-- === supabase/migrations/20260621150212_1dc9a5a2-026e-4918-80a7-02f1adab0e56.sql ===
-- =========================================================================
-- Phase 7 — Hosted CMS schema
-- =========================================================================

-- pages -------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  slug text NOT NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  published_version_id uuid,
  seo jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, slug)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.pages TO authenticated;
GRANT SELECT ON public.pages TO anon;
GRANT ALL ON public.pages TO service_role;

ALTER TABLE public.pages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pages_anon_select_published" ON public.pages;
CREATE POLICY "pages_anon_select_published" ON public.pages
  FOR SELECT TO anon
  USING (status = 'published' AND published_version_id IS NOT NULL);

DROP POLICY IF EXISTS "pages_auth_select_published_or_member" ON public.pages;
CREATE POLICY "pages_auth_select_published_or_member" ON public.pages
  FOR SELECT TO authenticated
  USING (
    (status = 'published' AND published_version_id IS NOT NULL)
    OR public.is_company_member(company_id, auth.uid())
  );

DROP POLICY IF EXISTS "pages_member_insert" ON public.pages;
CREATE POLICY "pages_member_insert" ON public.pages
  FOR INSERT TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

DROP POLICY IF EXISTS "pages_member_update" ON public.pages;
CREATE POLICY "pages_member_update" ON public.pages
  FOR UPDATE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

DROP POLICY IF EXISTS "pages_member_delete" ON public.pages;
CREATE POLICY "pages_member_delete" ON public.pages
  FOR DELETE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

DROP TRIGGER IF EXISTS pages_touch_updated_at ON public.pages;
CREATE TRIGGER pages_touch_updated_at
  BEFORE UPDATE ON public.pages
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS pages_company_idx ON public.pages(company_id);
CREATE INDEX IF NOT EXISTS pages_status_idx ON public.pages(status) WHERE status = 'published';

-- page_versions -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.page_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id uuid NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE,
  version_no integer NOT NULL,
  blocks jsonb NOT NULL DEFAULT '[]'::jsonb,
  seo jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (page_id, version_no)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.page_versions TO authenticated;
GRANT SELECT ON public.page_versions TO anon;
GRANT ALL ON public.page_versions TO service_role;

ALTER TABLE public.page_versions ENABLE ROW LEVEL SECURITY;

-- anon can ONLY read a version if it is the currently published version of a published page
DROP POLICY IF EXISTS "page_versions_anon_select_published" ON public.page_versions;
CREATE POLICY "page_versions_anon_select_published" ON public.page_versions
  FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.pages p
      WHERE p.id = page_versions.page_id
        AND p.status = 'published'
        AND p.published_version_id = page_versions.id
    )
  );

DROP POLICY IF EXISTS "page_versions_auth_select" ON public.page_versions;
CREATE POLICY "page_versions_auth_select" ON public.page_versions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pages p
      WHERE p.id = page_versions.page_id
        AND (
          (p.status = 'published' AND p.published_version_id = page_versions.id)
          OR public.is_company_member(p.company_id, auth.uid())
        )
    )
  );

DROP POLICY IF EXISTS "page_versions_member_insert" ON public.page_versions;
CREATE POLICY "page_versions_member_insert" ON public.page_versions
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.pages p
      WHERE p.id = page_versions.page_id
        AND public.is_company_member(p.company_id, auth.uid())
    )
  );

-- versions are immutable: no update/delete policies (only service_role can touch)

CREATE INDEX IF NOT EXISTS page_versions_page_idx ON public.page_versions(page_id);

-- Now that page_versions exists, wire FK from pages.published_version_id
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pages_published_version_fk') THEN
    EXECUTE $q$ALTER TABLE public.pages ADD CONSTRAINT pages_published_version_fk FOREIGN KEY (published_version_id) REFERENCES public.page_versions(id) ON DELETE SET NULL$q$;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS pages_published_version_idx ON public.pages(published_version_id);

-- navigation --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.navigation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  label text NOT NULL,
  href text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  parent_id uuid REFERENCES public.navigation(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.navigation TO authenticated;
GRANT SELECT ON public.navigation TO anon;
GRANT ALL ON public.navigation TO service_role;

ALTER TABLE public.navigation ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "navigation_anon_select" ON public.navigation;
CREATE POLICY "navigation_anon_select" ON public.navigation
  FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "navigation_auth_select" ON public.navigation;
CREATE POLICY "navigation_auth_select" ON public.navigation
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "navigation_member_write" ON public.navigation;
CREATE POLICY "navigation_member_write" ON public.navigation
  FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

DROP TRIGGER IF EXISTS navigation_touch_updated_at ON public.navigation;
CREATE TRIGGER navigation_touch_updated_at
  BEFORE UPDATE ON public.navigation
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS navigation_company_position_idx ON public.navigation(company_id, position);

-- === supabase/migrations/20260621161439_7315ff6f-1335-4e58-a5ff-d6c560fcc287.sql ===

-- Media assets registry (Phase 8). Files live in 'media' bucket under {company_id}/...
CREATE TABLE IF NOT EXISTS public.media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  mime_type text,
  size_bytes integer,
  width integer,
  height integer,
  alt text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, storage_path)
);

CREATE INDEX IF NOT EXISTS media_assets_company_idx ON public.media_assets(company_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.media_assets TO authenticated;
GRANT ALL ON public.media_assets TO service_role;

ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members read media" ON public.media_assets;
CREATE POLICY "members read media"
  ON public.media_assets FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

DROP POLICY IF EXISTS "members insert media" ON public.media_assets;
CREATE POLICY "members insert media"
  ON public.media_assets FOR INSERT TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

DROP POLICY IF EXISTS "members update media" ON public.media_assets;
CREATE POLICY "members update media"
  ON public.media_assets FOR UPDATE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

DROP POLICY IF EXISTS "members delete media" ON public.media_assets;
CREATE POLICY "members delete media"
  ON public.media_assets FOR DELETE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

DROP TRIGGER IF EXISTS touch_media_assets_updated_at ON public.media_assets;
CREATE TRIGGER touch_media_assets_updated_at
  BEFORE UPDATE ON public.media_assets
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Storage policies on 'media' bucket: first path segment is the company_id.
-- Members can read/write files only under their company's prefix.
DROP POLICY IF EXISTS "company members read media bucket" ON storage.objects;
CREATE POLICY "company members read media bucket"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'media'
    AND public.is_company_member((storage.foldername(name))[1]::uuid, auth.uid())
  );

DROP POLICY IF EXISTS "company members upload media bucket" ON storage.objects;
CREATE POLICY "company members upload media bucket"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'media'
    AND public.is_company_member((storage.foldername(name))[1]::uuid, auth.uid())
  );

DROP POLICY IF EXISTS "company members update media bucket" ON storage.objects;
CREATE POLICY "company members update media bucket"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'media'
    AND public.is_company_member((storage.foldername(name))[1]::uuid, auth.uid())
  );

DROP POLICY IF EXISTS "company members delete media bucket" ON storage.objects;
CREATE POLICY "company members delete media bucket"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'media'
    AND public.is_company_member((storage.foldername(name))[1]::uuid, auth.uid())
  );

-- Anyone can READ images embedded in public CMS pages (bucket is private; we serve via signed URLs,
-- but allow anon read of arbitrary media path so /u/$slug pages can use plain public URLs too).
-- We DO NOT grant anon insert/update/delete.
DROP POLICY IF EXISTS "public read media bucket" ON storage.objects;
CREATE POLICY "public read media bucket"
  ON storage.objects FOR SELECT TO anon
  USING (bucket_id = 'media');

-- === supabase/migrations/20260621165814_4b7c1190-bd60-4a76-9b44-52a7a9eac677.sql ===
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_company_member(uuid, uuid) TO anon, authenticated;
-- === supabase/migrations/20260621170321_475c755f-5466-42cf-81c4-0df6cd28cf25.sql ===
DROP POLICY IF EXISTS "bookings public create" ON public.bookings;

DROP POLICY IF EXISTS "bookings anon create" ON public.bookings;
CREATE POLICY "bookings anon create"
ON public.bookings
FOR INSERT
TO anon, authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM public.companies c WHERE c.id = bookings.company_id AND c.is_published)
  AND (service_id IS NULL OR EXISTS (SELECT 1 FROM public.services s WHERE s.id = service_id AND s.company_id = bookings.company_id))
  AND (staff_id IS NULL OR EXISTS (SELECT 1 FROM public.staff_members st WHERE st.id = staff_id AND st.company_id = bookings.company_id))
);

GRANT INSERT ON public.bookings TO anon;
-- === supabase/migrations/20260621171815_24e18944-385a-477a-9451-99aa78f4f3a0.sql ===
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'UTC';
-- === supabase/migrations/20260621175936_4788af0a-8373-4322-9b64-6d030d53b1f3.sql ===

-- Form submissions captured from public CMS form blocks
CREATE TABLE IF NOT EXISTS public.form_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  page_id uuid REFERENCES public.pages(id) ON DELETE SET NULL,
  block_id text,
  form_name text,
  name text,
  email text,
  phone text,
  subject text,
  message text,
  fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','read','replied','archived')),
  reply text,
  replied_at timestamptz,
  replied_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT INSERT ON public.form_submissions TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.form_submissions TO authenticated;
GRANT ALL ON public.form_submissions TO service_role;

ALTER TABLE public.form_submissions ENABLE ROW LEVEL SECURITY;

-- Anyone may insert (public form). We don't return rows to anon.
DROP POLICY IF EXISTS "anon can submit" ON public.form_submissions;
CREATE POLICY "anon can submit"
  ON public.form_submissions FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- Company members can read / update / delete their submissions
DROP POLICY IF EXISTS "members read" ON public.form_submissions;
CREATE POLICY "members read"
  ON public.form_submissions FOR SELECT
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

DROP POLICY IF EXISTS "members update" ON public.form_submissions;
CREATE POLICY "members update"
  ON public.form_submissions FOR UPDATE
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

DROP POLICY IF EXISTS "members delete" ON public.form_submissions;
CREATE POLICY "members delete"
  ON public.form_submissions FOR DELETE
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

DROP TRIGGER IF EXISTS touch_form_submissions_updated_at ON public.form_submissions;
CREATE TRIGGER touch_form_submissions_updated_at
  BEFORE UPDATE ON public.form_submissions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS form_submissions_company_created_idx
  ON public.form_submissions (company_id, created_at DESC);

-- Customer self-view: authenticated user can read bookings made with their email
DROP POLICY IF EXISTS "customer reads own bookings by email" ON public.bookings;
CREATE POLICY "customer reads own bookings by email"
  ON public.bookings FOR SELECT
  TO authenticated
  USING (customer_email = (auth.jwt() ->> 'email'));

-- === supabase/migrations/20260621185331_346798e3-724e-47b9-bcf5-63c443673148.sql ===

-- Phase 1: Booking engine parity (ported from QUE)

-- Services: add buffer, capacity, recurrence, cancellation policy
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS buffer_before_min integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS buffer_after_min integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS capacity integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_recurring boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS recurrence_rule text,
  ADD COLUMN IF NOT EXISTS cancellation_window_hours integer NOT NULL DEFAULT 24;

-- Bookings: support group bookings (party size)
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS party_size integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_reason text;

-- Company holidays (full-day closures across all staff)
CREATE TABLE IF NOT EXISTS public.company_holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  holiday_date date NOT NULL,
  label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, holiday_date)
);

GRANT SELECT ON public.company_holidays TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_holidays TO authenticated;
GRANT ALL ON public.company_holidays TO service_role;

ALTER TABLE public.company_holidays ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Holidays readable for published companies" ON public.company_holidays;
CREATE POLICY "Holidays readable for published companies"
  ON public.company_holidays FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.companies c
            WHERE c.id = company_holidays.company_id AND c.is_published)
    OR public.is_company_member(company_id, auth.uid())
  );

DROP POLICY IF EXISTS "Members can insert holidays" ON public.company_holidays;
CREATE POLICY "Members can insert holidays"
  ON public.company_holidays FOR INSERT
  TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

DROP POLICY IF EXISTS "Members can update holidays" ON public.company_holidays;
CREATE POLICY "Members can update holidays"
  ON public.company_holidays FOR UPDATE
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

DROP POLICY IF EXISTS "Members can delete holidays" ON public.company_holidays;
CREATE POLICY "Members can delete holidays"
  ON public.company_holidays FOR DELETE
  TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

DROP TRIGGER IF EXISTS company_holidays_touch ON public.company_holidays;
CREATE TRIGGER company_holidays_touch
  BEFORE UPDATE ON public.company_holidays
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Staff time off (partial-day or full-day blocks)
CREATE TABLE IF NOT EXISTS public.staff_time_off (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

GRANT SELECT ON public.staff_time_off TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_time_off TO authenticated;
GRANT ALL ON public.staff_time_off TO service_role;

ALTER TABLE public.staff_time_off ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Time off readable for published companies" ON public.staff_time_off;
CREATE POLICY "Time off readable for published companies"
  ON public.staff_time_off FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.staff_members s
      JOIN public.companies c ON c.id = s.company_id
      WHERE s.id = staff_time_off.staff_id AND c.is_published
    )
    OR EXISTS (
      SELECT 1 FROM public.staff_members s
      WHERE s.id = staff_time_off.staff_id
        AND public.is_company_member(s.company_id, auth.uid())
    )
  );

DROP POLICY IF EXISTS "Members manage time off" ON public.staff_time_off;
CREATE POLICY "Members manage time off"
  ON public.staff_time_off FOR ALL
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.staff_members s
    WHERE s.id = staff_time_off.staff_id
      AND public.is_company_member(s.company_id, auth.uid())
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.staff_members s
    WHERE s.id = staff_time_off.staff_id
      AND public.is_company_member(s.company_id, auth.uid())
  ));

DROP TRIGGER IF EXISTS staff_time_off_touch ON public.staff_time_off;
CREATE TRIGGER staff_time_off_touch
  BEFORE UPDATE ON public.staff_time_off
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Helpful index for slot generation
CREATE INDEX IF NOT EXISTS bookings_company_scheduled_idx
  ON public.bookings (company_id, scheduled_at)
  WHERE status <> 'cancelled';

-- === supabase/migrations/20260621192700_9ee8fb0b-74f1-4ee1-8df5-c69006c0580d.sql ===
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS secondary_color text,
  ADD COLUMN IF NOT EXISTS font_heading text,
  ADD COLUMN IF NOT EXISTS font_body text,
  ADD COLUMN IF NOT EXISTS custom_css text,
  ADD COLUMN IF NOT EXISTS custom_domain text,
  ADD COLUMN IF NOT EXISTS template_key text NOT NULL DEFAULT 'editorial';

CREATE UNIQUE INDEX IF NOT EXISTS companies_custom_domain_unique
  ON public.companies (lower(custom_domain))
  WHERE custom_domain IS NOT NULL;

-- Allow public read of the custom_domain → slug mapping for tenant routing.
DROP POLICY IF EXISTS "Public can resolve published companies by domain" ON public.companies;
DROP POLICY IF EXISTS "Public can resolve published companies by domain" ON public.companies;
CREATE POLICY "Public can resolve published companies by domain"
  ON public.companies FOR SELECT
  TO anon
  USING (is_published = true);
-- === supabase/migrations/20260621195301_adb67abb-28d2-4fe7-8b72-99e2297289dd.sql ===

-- Phase 4: Notifications schema

-- Notification config per company (provider credentials + channel toggles)
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS notify_email_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_sms_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notify_whatsapp_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notify_from_email text,
  ADD COLUMN IF NOT EXISTS notify_from_name text,
  ADD COLUMN IF NOT EXISTS resend_api_key text,
  ADD COLUMN IF NOT EXISTS twilio_account_sid text,
  ADD COLUMN IF NOT EXISTS twilio_auth_token text,
  ADD COLUMN IF NOT EXISTS twilio_from_number text,
  ADD COLUMN IF NOT EXISTS ultramsg_instance_id text,
  ADD COLUMN IF NOT EXISTS ultramsg_token text,
  ADD COLUMN IF NOT EXISTS reminder_hours_before integer NOT NULL DEFAULT 24;

-- Per-event templates
CREATE TABLE IF NOT EXISTS public.notification_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  event_key text NOT NULL CHECK (event_key IN (
    'booking_confirmed','booking_reminder','booking_cancelled','staff_notify'
  )),
  channel text NOT NULL CHECK (channel IN ('email','sms','whatsapp')),
  subject text,
  body text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, event_key, channel)
);

GRANT SELECT ON public.notification_templates TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_templates TO authenticated;
GRANT ALL ON public.notification_templates TO service_role;

ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notification_templates public read" ON public.notification_templates;
CREATE POLICY "notification_templates public read"
  ON public.notification_templates FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.companies c WHERE c.id = notification_templates.company_id AND c.is_published));

DROP POLICY IF EXISTS "notification_templates member manage" ON public.notification_templates;
CREATE POLICY "notification_templates member manage"
  ON public.notification_templates FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

DROP TRIGGER IF EXISTS touch_notification_templates ON public.notification_templates;
CREATE TRIGGER touch_notification_templates
  BEFORE UPDATE ON public.notification_templates
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Notification queue / log
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  event_key text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('email','sms','whatsapp')),
  recipient text NOT NULL,
  subject text,
  body text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed','bounced')),
  error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications member read" ON public.notifications;
CREATE POLICY "notifications member read"
  ON public.notifications FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

DROP POLICY IF EXISTS "notifications member manage" ON public.notifications;
CREATE POLICY "notifications member manage"
  ON public.notifications FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

DROP TRIGGER IF EXISTS touch_notifications ON public.notifications;
CREATE TRIGGER touch_notifications
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS notifications_company_status_idx
  ON public.notifications (company_id, status, created_at DESC);

-- === supabase/migrations/20260621200511_2f417156-0f88-4a19-a372-80fd36333889.sql ===

-- Phase 10: Plans, billing, subscriptions

DO $$ BEGIN
  CREATE TYPE public.subscription_status AS ENUM ('trialing','active','past_due','cancelled','paused');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  price_cents integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'USD',
  billing_interval text NOT NULL DEFAULT 'month' CHECK (billing_interval IN ('month','year')),
  is_active boolean NOT NULL DEFAULT true,
  highlight boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  trial_days integer NOT NULL DEFAULT 14,
  max_staff integer NOT NULL DEFAULT 1,
  max_services integer NOT NULL DEFAULT 3,
  max_pages integer NOT NULL DEFAULT 0,
  max_storage_mb integer NOT NULL DEFAULT 100,
  max_bookings_per_month integer NOT NULL DEFAULT 50,
  allow_custom_domain boolean NOT NULL DEFAULT false,
  allow_remove_branding boolean NOT NULL DEFAULT false,
  allow_white_label boolean NOT NULL DEFAULT false,
  allow_priority_support boolean NOT NULL DEFAULT false,
  features jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.plans TO anon;
GRANT SELECT ON public.plans TO authenticated;
GRANT ALL ON public.plans TO service_role;

ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "plans public read" ON public.plans;
CREATE POLICY "plans public read"
  ON public.plans FOR SELECT USING (true);

DROP TRIGGER IF EXISTS touch_plans ON public.plans;
CREATE TRIGGER touch_plans
  BEFORE UPDATE ON public.plans
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL UNIQUE REFERENCES public.companies(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.plans(id),
  status public.subscription_status NOT NULL DEFAULT 'trialing',
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  payment_provider text,
  provider_subscription_id text,
  provider_customer_id text,
  trial_ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.subscriptions TO authenticated;
GRANT SELECT ON public.subscriptions TO anon;
GRANT ALL ON public.subscriptions TO service_role;

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "subscriptions member read" ON public.subscriptions;
CREATE POLICY "subscriptions member read"
  ON public.subscriptions FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

DROP POLICY IF EXISTS "subscriptions member update" ON public.subscriptions;
CREATE POLICY "subscriptions member update"
  ON public.subscriptions FOR UPDATE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

DROP TRIGGER IF EXISTS touch_subscriptions ON public.subscriptions;
CREATE TRIGGER touch_subscriptions
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX IF NOT EXISTS subscriptions_company_idx ON public.subscriptions(company_id);

-- Feature flags table (overrides plan limits per tenant)
CREATE TABLE IF NOT EXISTS public.feature_flags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  key text NOT NULL,
  value jsonb NOT NULL DEFAULT 'true'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.feature_flags TO authenticated;
GRANT SELECT ON public.feature_flags TO anon;
GRANT ALL ON public.feature_flags TO service_role;

ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "feature_flags public read" ON public.feature_flags;
CREATE POLICY "feature_flags public read"
  ON public.feature_flags FOR SELECT USING (true);

DROP POLICY IF EXISTS "feature_flags member manage" ON public.feature_flags;
CREATE POLICY "feature_flags member manage"
  ON public.feature_flags FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

DROP TRIGGER IF EXISTS touch_feature_flags ON public.feature_flags;
CREATE TRIGGER touch_feature_flags
  BEFORE UPDATE ON public.feature_flags
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
