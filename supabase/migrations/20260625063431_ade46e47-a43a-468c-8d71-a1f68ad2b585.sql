
-- ============================================================
-- 1. CMS posts (blog / docs / legal pages)
-- ============================================================
create type public.cms_kind as enum ('blog','doc','legal');

create table public.cms_posts (
  id uuid primary key default gen_random_uuid(),
  kind public.cms_kind not null,
  slug text not null,
  title text not null,
  excerpt text,
  body_md text not null default '',
  cover_url text,
  seo_title text,
  seo_description text,
  published boolean not null default false,
  published_at timestamptz,
  author_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kind, slug)
);

grant select on public.cms_posts to anon, authenticated;
grant insert, update, delete on public.cms_posts to authenticated;
grant all on public.cms_posts to service_role;

alter table public.cms_posts enable row level security;

create policy "cms public read published"
  on public.cms_posts for select
  using (published = true);

create policy "cms super admin read all"
  on public.cms_posts for select to authenticated
  using (public.has_role(auth.uid(), 'super_admin'));

create policy "cms super admin write"
  on public.cms_posts for all to authenticated
  using (public.has_role(auth.uid(), 'super_admin'))
  with check (public.has_role(auth.uid(), 'super_admin'));

create trigger cms_posts_touch_updated_at
  before update on public.cms_posts
  for each row execute function public.touch_updated_at();

create index cms_posts_kind_published_idx on public.cms_posts (kind, published, published_at desc);

-- ============================================================
-- 2. Analytics events (page views + custom events)
-- ============================================================
create table public.analytics_events (
  id bigserial primary key,
  session_id text not null,
  user_id uuid references auth.users(id) on delete set null,
  tenant_id uuid references public.companies(id) on delete set null,
  event_type text not null,
  path text,
  referrer text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  country text,
  user_agent text,
  props jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

grant insert on public.analytics_events to anon, authenticated;
grant select on public.analytics_events to authenticated;
grant all on public.analytics_events to service_role;

alter table public.analytics_events enable row level security;

create policy "analytics anon insert"
  on public.analytics_events for insert to anon, authenticated
  with check (true);

create policy "analytics tenant + super read"
  on public.analytics_events for select to authenticated
  using (
    public.has_role(auth.uid(), 'super_admin')
    or (tenant_id is not null and public.is_company_member(tenant_id, auth.uid()))
  );

create index analytics_events_tenant_time_idx on public.analytics_events (tenant_id, created_at desc);
create index analytics_events_type_time_idx on public.analytics_events (event_type, created_at desc);
create index analytics_events_session_idx on public.analytics_events (session_id, created_at);

-- ============================================================
-- 3. Checkout sessions (cart abandonment tracking)
-- ============================================================
create table public.checkout_sessions (
  id uuid primary key default gen_random_uuid(),
  session_id text not null,
  tenant_id uuid not null references public.companies(id) on delete cascade,
  service_id uuid references public.services(id) on delete set null,
  step text not null default 'started',
  last_path text,
  customer_email text,
  amount_cents integer,
  abandoned_at timestamptz,
  completed_at timestamptz,
  booking_id uuid references public.bookings(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant insert, update on public.checkout_sessions to anon, authenticated;
grant select on public.checkout_sessions to authenticated;
grant all on public.checkout_sessions to service_role;

alter table public.checkout_sessions enable row level security;

create policy "checkout anon insert"
  on public.checkout_sessions for insert to anon, authenticated
  with check (true);

create policy "checkout anon update by session"
  on public.checkout_sessions for update to anon, authenticated
  using (true) with check (true);

create policy "checkout tenant + super read"
  on public.checkout_sessions for select to authenticated
  using (
    public.has_role(auth.uid(), 'super_admin')
    or public.is_company_member(tenant_id, auth.uid())
  );

create trigger checkout_sessions_touch
  before update on public.checkout_sessions
  for each row execute function public.touch_updated_at();

create index checkout_sessions_tenant_time_idx on public.checkout_sessions (tenant_id, created_at desc);
create index checkout_sessions_session_idx on public.checkout_sessions (session_id);

-- ============================================================
-- 4. Abandonment sweeper (cron every 5 min)
-- ============================================================
create or replace function public.mark_abandoned_checkouts()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  update public.checkout_sessions
     set abandoned_at = now()
   where abandoned_at is null
     and completed_at is null
     and updated_at < now() - interval '30 minutes';
  get diagnostics n = row_count;
  return n;
end;
$$;

create extension if not exists pg_cron;

select cron.schedule(
  'mark-abandoned-checkouts',
  '*/5 * * * *',
  $$ select public.mark_abandoned_checkouts(); $$
);
