-- Idempotency guard: ensure testimonials seed cannot duplicate on re-runs.
-- The original seed migration used a plain INSERT with no conflict guard.
-- We add a UNIQUE constraint on author_name + quote so future runs (and any
-- replay of the original seed against a fresh DB) are conflict-protected.
ALTER TABLE public.testimonials
  ADD CONSTRAINT testimonials_quote_author_uniq
  UNIQUE (author_name, quote);