
CREATE TABLE public.testimonials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote text NOT NULL,
  author_name text NOT NULL,
  author_role text,
  author_avatar_url text,
  rating int NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
  is_published boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.testimonials TO anon, authenticated;
GRANT ALL ON public.testimonials TO service_role;

ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read published testimonials"
  ON public.testimonials FOR SELECT
  USING (is_published = true);

CREATE POLICY "Super admin manages testimonials"
  ON public.testimonials FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

INSERT INTO public.testimonials (quote, author_name, author_role, rating, sort_order) VALUES
  ('We stopped chasing no-shows. Our calendar just fills itself and our clients feel cared for.', 'Maya Rivera', 'Owner, Halo Studio', 5, 1),
  ('Bookings used to be a part-time job. Now it runs quietly in the background while we focus on clients.', 'Theo Karlsson', 'Founder, Vertex', 5, 2),
  ('Our online presence finally matches the quality of our service. Clients notice the difference.', 'Léa Dubois', 'Director, Resonate', 5, 3),
  ('Setup took an afternoon. A week later we were taking deposits and sending reminders without lifting a finger.', 'Sam Patel', 'Manager, Nordik Spa', 5, 4);
