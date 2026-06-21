CREATE TABLE public.locations (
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
CREATE INDEX locations_company_id_idx ON public.locations(company_id);

ALTER TABLE public.services ADD COLUMN IF NOT EXISTS location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL;
ALTER TABLE public.staff_members ADD COLUMN IF NOT EXISTS location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL;

GRANT SELECT ON public.locations TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.locations TO authenticated;
GRANT ALL ON public.locations TO service_role;

ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Active locations of published companies are viewable"
  ON public.locations FOR SELECT
  USING (is_active = true AND EXISTS (
    SELECT 1 FROM public.companies c WHERE c.id = locations.company_id AND c.is_published = true
  ));

CREATE POLICY "Company members can view their locations"
  ON public.locations FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = locations.company_id AND cm.user_id = auth.uid()));

CREATE POLICY "Company members can insert locations"
  ON public.locations FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = locations.company_id AND cm.user_id = auth.uid()));

CREATE POLICY "Company members can update locations"
  ON public.locations FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = locations.company_id AND cm.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = locations.company_id AND cm.user_id = auth.uid()));

CREATE POLICY "Company members can delete locations"
  ON public.locations FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = locations.company_id AND cm.user_id = auth.uid()));

CREATE TRIGGER locations_set_updated_at
  BEFORE UPDATE ON public.locations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();