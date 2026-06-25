
create or replace function pg_temp.seed_user(_email text, _password text, _id uuid)
returns uuid language plpgsql as $$
declare uid uuid;
begin
  select id into uid from auth.users where email = _email;
  if uid is null then
    insert into auth.users (
      id, instance_id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      _id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      _email, crypt(_password, gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', split_part(_email,'@',1)),
      now(), now(), '', '', '', ''
    );
    uid := _id;
  else
    update auth.users set encrypted_password = crypt(_password, gen_salt('bf')), email_confirmed_at = coalesce(email_confirmed_at, now()) where id = uid;
  end if;
  insert into public.profiles (id, display_name) values (uid, split_part(_email,'@',1)) on conflict (id) do nothing;
  return uid;
end $$;

do $$
declare
  super_id uuid := '11111111-1111-1111-1111-111111111111';
  owner_a uuid := '22222222-2222-2222-2222-222222222222';
  owner_b uuid := '33333333-3333-3333-3333-333333333333';
  staff_a uuid := '44444444-4444-4444-4444-444444444444';
  cust_a  uuid := '55555555-5555-5555-5555-555555555555';
  co_a uuid; co_b uuid; svc_a uuid; svc_b uuid;
begin
  perform pg_temp.seed_user('super@test.lovable.dev','Test1234!', super_id);
  perform pg_temp.seed_user('owner-a@test.lovable.dev','Test1234!', owner_a);
  perform pg_temp.seed_user('owner-b@test.lovable.dev','Test1234!', owner_b);
  perform pg_temp.seed_user('staff-a@test.lovable.dev','Test1234!', staff_a);
  perform pg_temp.seed_user('customer-a@test.lovable.dev','Test1234!', cust_a);

  insert into public.user_roles (user_id, role) values
    (super_id, 'super_admin'),
    (owner_a, 'owner'),
    (owner_b, 'owner'),
    (staff_a, 'staff')
  on conflict (user_id, role) do nothing;

  insert into public.companies (owner_id, slug, name, tagline, description, accent_color, phone, email, address, is_published)
  values (owner_a, 'acme-studio', 'Acme Studio', 'Booking made simple', 'Demo tenant A for E2E tests.', '#af3003', '+15551110001', 'hello@acme.test', '100 Test St, San Francisco, CA', true)
  on conflict (owner_id) do update set name = excluded.name
  returning id into co_a;

  insert into public.services (company_id, name, description, duration_minutes, price_cents)
  select co_a, 'Consultation', 'Initial 30-min consult', 30, 5000
  where not exists (select 1 from public.services where company_id = co_a and name = 'Consultation')
  returning id into svc_a;
  if svc_a is null then select id into svc_a from public.services where company_id = co_a and name = 'Consultation' limit 1; end if;

  insert into public.staff_members (company_id, user_id, display_name, title, bio)
  select co_a, staff_a, 'Staff A', 'Senior Stylist', 'Seeded staff for tests'
  where not exists (select 1 from public.staff_members where company_id = co_a and user_id = staff_a);

  insert into public.company_members (company_id, user_id, role) values (co_a, staff_a, 'staff')
  on conflict do nothing;

  insert into public.companies (owner_id, slug, name, tagline, description, accent_color, phone, email, is_published)
  values (owner_b, 'beam-co', 'Beam Co', 'Bright bookings', 'Demo tenant B for isolation tests.', '#1d4ed8', '+15552220002', 'hi@beam.test', true)
  on conflict (owner_id) do update set name = excluded.name
  returning id into co_b;

  insert into public.services (company_id, name, duration_minutes, price_cents)
  select co_b, 'Strategy Session', 60, 15000
  where not exists (select 1 from public.services where company_id = co_b and name = 'Strategy Session')
  returning id into svc_b;

  insert into public.bookings (company_id, service_id, customer_name, customer_email, scheduled_at, status)
  select co_a, svc_a, 'Customer A', 'customer-a@test.lovable.dev', now() + interval '2 days', 'confirmed'
  where not exists (select 1 from public.bookings where company_id = co_a and customer_email = 'customer-a@test.lovable.dev');

  insert into public.cms_posts (kind, slug, title, excerpt, body_md, published, published_at) values
    ('legal','privacy','Privacy Policy','How we collect and use your data.','# Privacy Policy

Last updated: 2026-06-25.

This is a placeholder Privacy Policy for the QUE platform. Replace with your actual policy before going live.

## Data we collect
- Account info you provide (name, email)
- Booking and usage data
- Anonymous analytics

## How we use it
- To operate the service
- To send transactional emails

## Contact
hello@que.test', true, now()),
    ('legal','terms','Terms of Service','The terms that govern your use of QUE.','# Terms of Service

Last updated: 2026-06-25.

By using QUE you agree to these terms.

## Service
QUE provides booking software.

## Payment
Subscriptions are billed monthly or annually.

## Termination
You may cancel at any time.', true, now()),
    ('legal','refunds','Refund Policy','When and how we issue refunds.','# Refund Policy

Last updated: 2026-06-25.

## 14-day money back
Annual subscriptions are refundable within 14 days.

## Monthly plans
Cancel anytime to stop future charges.

## How to request
Email refunds@que.test with your account email.', true, now()),
    ('blog','welcome-to-que','Welcome to QUE','Our story and what we are building.','# Welcome to QUE

We are building the most editorial-grade booking platform for modern service businesses.

Stay tuned for product updates, customer stories, and behind-the-scenes posts.', true, now()),
    ('doc','getting-started','Getting started','Set up your first tenant in five minutes.','# Getting started

1. Sign up for an account.
2. Create your company profile.
3. Add a service.
4. Share your booking link.

That is it!', true, now())
  on conflict (kind, slug) do nothing;
end $$;
