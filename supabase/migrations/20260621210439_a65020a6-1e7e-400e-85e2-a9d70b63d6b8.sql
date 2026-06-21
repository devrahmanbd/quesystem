CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TABLE public.reviews (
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

CREATE INDEX reviews_company_id_idx ON public.reviews(company_id);
CREATE INDEX reviews_customer_id_idx ON public.reviews(customer_id);

GRANT SELECT ON public.reviews TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reviews TO authenticated;
GRANT ALL ON public.reviews TO service_role;

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Published reviews are viewable by anyone"
  ON public.reviews FOR SELECT USING (is_published = true);

CREATE POLICY "Customers can view their own reviews"
  ON public.reviews FOR SELECT TO authenticated
  USING (customer_id = auth.uid());

CREATE POLICY "Company members can view their company reviews"
  ON public.reviews FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = reviews.company_id AND cm.user_id = auth.uid()));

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

CREATE POLICY "Customers can update their own review"
  ON public.reviews FOR UPDATE TO authenticated
  USING (customer_id = auth.uid()) WITH CHECK (customer_id = auth.uid());

CREATE POLICY "Customers can delete their own review"
  ON public.reviews FOR DELETE TO authenticated
  USING (customer_id = auth.uid());

CREATE POLICY "Company members can update reviews on their company"
  ON public.reviews FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = reviews.company_id AND cm.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.company_members cm
    WHERE cm.company_id = reviews.company_id AND cm.user_id = auth.uid()));

CREATE TRIGGER reviews_set_updated_at
  BEFORE UPDATE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();