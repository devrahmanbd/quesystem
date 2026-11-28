-- Payments audit fixes — disposable-DB fixture (H-2, H-6, M-1).
--
-- Minimal schema reproducing the PRE-migration state, assembled from the
-- real migration files (verbatim policy/function text where it matters):
--   app_role enum + user_roles + has_role ......... 20260621123443:46-60
--   companies / company_members / is_company_member 20260621123443:63-110
--   subscriptions + member read/update policies ... 20260728092319:651-682
--   Admins manage subscriptions .................. 20260728092633:236-240
--   coupons + member/anon policies ............... 20260728122648:62-89
--   wallet_ledger + members read ................. 20260728122648:91-108
--   payment_accounts + members manage ............ 20260728122932:400-418
--   payouts ...................................... 20260728122932:447-472
--   wallet_ledger extra columns .................. 20260728122932:475-481
--
-- Run ONLY against a disposable database (scripts/run-payments-local.sh).
-- `auth.uid()` is stubbed to read the `app.test_uid` session setting so
-- RLS can be exercised per role without a Supabase auth server.
-- Never point this at staging or production.

-- ---------- roles (vanilla postgres has no Supabase roles) ----------
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;

create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid
  language sql stable as $$
    select nullif(current_setting('app.test_uid', true), '')::uuid
  $$;
grant execute on function auth.uid() to anon, authenticated, service_role;

-- ---------- base types / helpers (verbatim from 20260621123443) ----------
create type public.app_role as enum ('super_admin', 'owner', 'staff', 'admin', 'manager');

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null unique,
  name text not null,
  is_published boolean not null default true,
  payments_enabled boolean not null default false,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.companies to authenticated;
grant all on public.companies to service_role;
alter table public.companies enable row level security;
-- Verbatim from 20260621123443:85-88. These matter here: the migration's
-- owner predicates read `companies` from inside RLS policies, so the
-- table needs its real read policy or owners would see zero rows.
create policy "companies public read" on public.companies for select using (is_published or auth.uid() = owner_id or public.has_role(auth.uid(),'super_admin'));
create policy "companies owner insert" on public.companies for insert to authenticated with check (auth.uid() = owner_id);
create policy "companies owner update" on public.companies for update to authenticated using (auth.uid() = owner_id or public.has_role(auth.uid(),'super_admin')) with check (auth.uid() = owner_id or public.has_role(auth.uid(),'super_admin'));
create policy "companies owner delete" on public.companies for delete to authenticated using (auth.uid() = owner_id or public.has_role(auth.uid(),'super_admin'));

create table if not exists public.company_members (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null default 'staff',
  created_at timestamptz not null default now(),
  unique (company_id, user_id)
);
grant select, insert, update, delete on public.company_members to authenticated;
grant all on public.company_members to service_role;
alter table public.company_members enable row level security;
-- Verbatim from 20260621123443:111-116. Needed so the "Owners view
-- their subscription" policy (which reads company_members) can see rows.
create policy "members self read" on public.company_members for select to authenticated
  using (user_id = auth.uid() or exists(select 1 from public.companies c where c.id=company_id and c.owner_id=auth.uid()));
create policy "members owner manage" on public.company_members for all to authenticated
  using (exists(select 1 from public.companies c where c.id=company_id and c.owner_id=auth.uid()))
  with check (exists(select 1 from public.companies c where c.id=company_id and c.owner_id=auth.uid()));

create or replace function public.is_company_member(_company uuid, _user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.company_members where company_id=_company and user_id=_user)
      or exists(select 1 from public.companies where id=_company and owner_id=_user)
$$;
grant execute on function public.is_company_member(uuid, uuid) to anon, authenticated, service_role;

-- ---------- plans / subscriptions (pre-migration policies, verbatim) ----------
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  name text not null
);

create type public.subscription_status as enum ('trialing','active','past_due','cancelled','paused');

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null unique references public.companies(id) on delete cascade,
  plan_id uuid not null references public.plans(id),
  status public.subscription_status not null default 'trialing',
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.subscriptions to authenticated;
grant select on public.subscriptions to anon;
grant all on public.subscriptions to service_role;
alter table public.subscriptions enable row level security;
drop policy if exists "subscriptions member read" on public.subscriptions;
create policy "subscriptions member read"
  on public.subscriptions for select to authenticated
  using (public.is_company_member(company_id, auth.uid()));
drop policy if exists "subscriptions member update" on public.subscriptions;
create policy "subscriptions member update"
  on public.subscriptions for update to authenticated
  using (public.is_company_member(company_id, auth.uid()))
  with check (public.is_company_member(company_id, auth.uid()));
drop policy if exists "Admins manage subscriptions" on public.subscriptions;
create policy "Admins manage subscriptions"
  on public.subscriptions for all to authenticated
  using (public.has_role(auth.uid(), 'super_admin'))
  with check (public.has_role(auth.uid(), 'super_admin'));
drop policy if exists "Owners view their subscription" on public.subscriptions;
create policy "Owners view their subscription"
  on public.subscriptions for select to authenticated
  using (
    public.has_role(auth.uid(), 'super_admin')
    or exists (select 1 from public.company_members cm
      where cm.company_id = subscriptions.company_id and cm.user_id = auth.uid())
  );

-- ---------- coupons / wallet_ledger (pre-migration policies, verbatim) ----------
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  code text not null,
  discount_type text not null default 'percent',
  discount_value integer not null,
  max_uses integer,
  used_count integer not null default 0,
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, code)
);
grant select, insert, update, delete on public.coupons to authenticated;
grant select on public.coupons to anon;
grant all on public.coupons to service_role;
alter table public.coupons enable row level security;
drop policy if exists "members manage coupons" on public.coupons;
create policy "members manage coupons" on public.coupons for all to authenticated
  using (public.is_company_member(company_id, auth.uid()))
  with check (public.is_company_member(company_id, auth.uid()));
drop policy if exists "anon can read active coupons for validation" on public.coupons;
create policy "anon can read active coupons for validation" on public.coupons
  for select to anon using (is_active = true);

-- ---------- payouts / bookings first: wallet_ledger references both ----------
create table if not exists public.payouts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  provider text not null,
  amount_cents integer not null,
  commission_cents integer not null default 0,
  net_cents integer not null,
  currency text not null default 'usd',
  status text not null default 'pending' check (status in ('pending','processing','paid','failed','reversed')),
  external_ref text,
  scheduled_for timestamptz,
  paid_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.payouts to authenticated;
grant all on public.payouts to service_role;
alter table public.payouts enable row level security;
drop policy if exists "members read payouts" on public.payouts;
create policy "members read payouts" on public.payouts for select to authenticated
  using (public.is_company_member(company_id, auth.uid()) or public.has_role(auth.uid(),'super_admin'));
drop policy if exists "super admin manages payouts" on public.payouts;
create policy "super admin manages payouts" on public.payouts for all to authenticated
  using (public.has_role(auth.uid(),'super_admin'))
  with check (public.has_role(auth.uid(),'super_admin'));

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  total_cents integer not null default 0,
  customer_email text,
  payment_status text not null default 'unpaid',
  scheduled_at timestamptz not null default now()
);
grant select, insert, update, delete on public.bookings to authenticated;
grant all on public.bookings to service_role;
alter table public.bookings enable row level security;

create table if not exists public.wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete set null,
  kind text not null,
  amount_cents integer not null,
  currency text not null default 'usd',
  description text,
  external_ref text,
  provider text,
  gross_cents integer,
  platform_fee_cents integer not null default 0,
  net_to_tenant_cents integer,
  payout_id uuid references public.payouts(id) on delete set null,
  payout_status text not null default 'unpaid',
  created_at timestamptz not null default now()
);
grant select on public.wallet_ledger to authenticated;
grant all on public.wallet_ledger to service_role;
alter table public.wallet_ledger enable row level security;
drop policy if exists "members read ledger" on public.wallet_ledger;
create policy "members read ledger" on public.wallet_ledger for select to authenticated
  using (public.is_company_member(company_id, auth.uid()));

-- ---------- payment_accounts (pre-migration policy, verbatim) ----------
create table if not exists public.payment_accounts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  provider text not null check (provider in ('stripe','paypal','twocheckout','authorizenet')),
  mode text not null default 'platform' check (mode in ('platform','byo')),
  account_id text,
  credentials jsonb not null default '{}'::jsonb,
  commission_bps integer,
  commission_flat_cents integer,
  charges_enabled boolean not null default false,
  payouts_enabled boolean not null default false,
  details_submitted boolean not null default false,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, provider)
);
grant select, insert, update, delete on public.payment_accounts to authenticated;
grant all on public.payment_accounts to service_role;
alter table public.payment_accounts enable row level security;
drop policy if exists "members manage payment accounts" on public.payment_accounts;
create policy "members manage payment accounts" on public.payment_accounts for all to authenticated
  using (public.is_company_member(company_id, auth.uid()) or public.has_role(auth.uid(),'super_admin'))
  with check (public.is_company_member(company_id, auth.uid()) or public.has_role(auth.uid(),'super_admin'));

-- ---------- seed ----------
insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'), -- owner-a
  ('22222222-2222-2222-2222-222222222222'), -- staff-a (member of co-a)
  ('33333333-3333-3333-3333-333333333333'), -- owner-b (payments disabled)
  ('44444444-4444-4444-4444-444444444444'), -- outsider (no membership)
  ('55555555-5555-5555-5555-555555555555')  -- super admin
on conflict do nothing;

insert into public.user_roles (user_id, role) values
  ('55555555-5555-5555-5555-555555555555', 'super_admin')
on conflict do nothing;

insert into public.companies (id, owner_id, slug, name, payments_enabled) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'acme', 'Acme', true),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '33333333-3333-3333-3333-333333333333', 'beta', 'Beta', false)
on conflict (id) do nothing;

insert into public.company_members (company_id, user_id, role) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'staff'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '33333333-3333-3333-3333-333333333333', 'owner')
on conflict do nothing;

insert into public.plans (id, name) values
  ('d0000000-0000-4000-8000-000000000001', 'Free')
on conflict do nothing;

insert into public.subscriptions (company_id, plan_id, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd0000000-0000-4000-8000-000000000001', 'active')
on conflict (company_id) do nothing;

insert into public.bookings (id, company_id, total_cents, customer_email) values
  ('c0000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 10000, 'a@example.com'),
  ('c0000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 10000, 'b@example.com'),
  ('c0000000-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 10000, 'c@example.com'),
  ('c0000000-0000-4000-8000-000000000004', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 100, 'd@example.com'),
  ('c0000000-0000-4000-8000-000000000005', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 10000, 'e@example.com')
on conflict (id) do nothing;

insert into public.coupons (company_id, code, discount_type, discount_value, max_uses, used_count, expires_at, is_active) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'SAVE10', 'percent', 10, 2, 0, null, true),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'EXPIRED', 'percent', 10, null, 0, '2020-01-01', true),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'BADPCT', 'percent', 500, null, 0, null, true),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'BIGFIXED', 'fixed', 5000, null, 0, null, true)
on conflict (company_id, code) do nothing;

insert into public.wallet_ledger (company_id, booking_id, kind, amount_cents, gross_cents, platform_fee_cents, net_to_tenant_cents, provider, external_ref) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c0000000-0000-4000-8000-000000000001', 'earning', 10000, 10000, 500, 9500, 'stripe', 'cs_test_1'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 'domain_addon', 2000, 2000, 0, 2000, null, 'example.com')
on conflict do nothing;

insert into public.payment_accounts (company_id, provider, mode, account_id, credentials) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'stripe', 'platform', 'acct_test', '{}'::jsonb)
on conflict (company_id, provider) do nothing;

select 'FIXTURE OK' as fixture;
