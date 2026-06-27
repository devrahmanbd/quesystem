
CREATE TABLE public.experiments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  description text,
  enabled boolean NOT NULL DEFAULT true,
  variants jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.experiments TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.experiments TO authenticated;
GRANT ALL ON public.experiments TO service_role;

ALTER TABLE public.experiments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read enabled experiments"
  ON public.experiments FOR SELECT
  USING (enabled = true OR public.has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Super admins manage experiments"
  ON public.experiments FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'::app_role));

CREATE TRIGGER experiments_touch_updated_at
  BEFORE UPDATE ON public.experiments
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

INSERT INTO public.experiments (key, description, enabled, variants) VALUES (
  'home_hero',
  'Landing page hero copy + CTA A/B test',
  true,
  '[
    {
      "key": "A",
      "weight": 1,
      "copy": {
        "badge": "2,400+ owners booked 38,000 clients last month",
        "headlineLead": "Get your evenings back. Let Que run the ",
        "headlineEm": "bookings",
        "headlineTail": ".",
        "sub": "Every week you wait, another six hours disappear into DMs, no-shows and \"did you get my deposit?\" texts. Que ends that — quietly, in the background — starting today.",
        "cta": "Claim your free 14 days",
        "secondary": "See it in 90 seconds"
      }
    },
    {
      "key": "B",
      "weight": 1,
      "copy": {
        "badge": "Trusted by 2,400+ owners — 38,000 clients booked last month",
        "headlineLead": "Stop chasing bookings.",
        "headlineEm": "Start filling your calendar",
        "headlineTail": " — on autopilot.",
        "sub": "You''re losing $1,800 a month to no-shows and DMs you forgot to answer. Que plugs that leak in under 7 minutes.",
        "cta": "Start free — keep every client",
        "secondary": "Watch the 90-second tour"
      }
    }
  ]'::jsonb
) ON CONFLICT (key) DO NOTHING;
