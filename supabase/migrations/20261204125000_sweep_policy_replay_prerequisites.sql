-- The recorded staging sweep drops two policy names that an earlier
-- repository migration already removed. Keep that applied sweep immutable.
-- On a clean replay only, supply empty policies for it to drop. They
-- authorize no access. If the sweep is already installed there is no work.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public'
      AND tablename = 'payment_accounts' AND policyname = 'payment accounts owner manage'
  ) THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public'
      AND tablename = 'subscriptions' AND policyname = 'subscriptions member update'
  ) THEN
    CREATE POLICY "subscriptions member update" ON public.subscriptions
      FOR UPDATE TO authenticated USING (false) WITH CHECK (false);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public'
      AND tablename = 'payment_accounts' AND policyname = 'members manage payment accounts'
  ) THEN
    CREATE POLICY "members manage payment accounts" ON public.payment_accounts
      FOR ALL TO authenticated USING (false) WITH CHECK (false);
  END IF;
END;
$$;
