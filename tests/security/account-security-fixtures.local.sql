INSERT INTO auth.users (id,email,email_confirmed_at) VALUES
  ('a3100000-0000-4000-8000-000000000001','account-owner@example.invalid',now()),
  ('a3100000-0000-4000-8000-000000000002','account-staff@example.invalid',now()),
  ('a3100000-0000-4000-8000-000000000003','account-other@example.invalid',now()),
  ('a3100000-0000-4000-8000-000000000004','account-unverified@example.invalid',NULL);

INSERT INTO public.companies (id,owner_id,slug,name) VALUES
  ('a3200000-0000-4000-8000-000000000001','a3100000-0000-4000-8000-000000000001','account-security-fixture','Account Security Fixture');

INSERT INTO auth.sessions (id,user_id,created_at,updated_at,not_after) VALUES
  ('a3300000-0000-4000-8000-000000000001','a3100000-0000-4000-8000-000000000002',now() - interval '1 hour',now(),now()+interval '1 day'),
  ('a3300000-0000-4000-8000-000000000002','a3100000-0000-4000-8000-000000000002',now(),now(),now()+interval '1 day'),
  ('a3300000-0000-4000-8000-000000000003','a3100000-0000-4000-8000-000000000003',now(),now(),now()+interval '1 day'),
  ('a3300000-0000-4000-8000-000000000004','a3100000-0000-4000-8000-000000000002',now(),now(),now()-interval '1 day'),
  ('a3300000-0000-4000-8000-000000000005','a3100000-0000-4000-8000-000000000004',now(),now(),now()+interval '1 day');

INSERT INTO public.invite_tokens (company_id,token_hash,email,role,issued_by,expires_at) VALUES
  ('a3200000-0000-4000-8000-000000000001',repeat('a',64),'account-staff@example.invalid','staff',
    'a3100000-0000-4000-8000-000000000001',now()+interval '1 day'),
  ('a3200000-0000-4000-8000-000000000001',repeat('b',64),'account-other@example.invalid','owner',
    'a3100000-0000-4000-8000-000000000001',now()+interval '1 day'),
  ('a3200000-0000-4000-8000-000000000001',repeat('c',64),'account-unverified@example.invalid','staff',
    'a3100000-0000-4000-8000-000000000001',now()+interval '1 day');
