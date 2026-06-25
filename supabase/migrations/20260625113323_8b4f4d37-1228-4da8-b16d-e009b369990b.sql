DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'bookings',
    'notification_log',
    'marketing_leads',
    'cms_posts',
    'analytics_events',
    'newsletter_subscribers',
    'wallet_ledger',
    'reviews'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename=t)
       AND NOT EXISTS (
         SELECT 1 FROM pg_publication_tables
          WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename=t
       ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
      EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL', t);
    END IF;
  END LOOP;
END$$;