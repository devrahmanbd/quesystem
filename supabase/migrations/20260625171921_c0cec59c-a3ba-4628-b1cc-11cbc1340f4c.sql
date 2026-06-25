ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS customer_account_id uuid
  REFERENCES public.customer_accounts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS bookings_customer_account_id_idx
  ON public.bookings (customer_account_id);