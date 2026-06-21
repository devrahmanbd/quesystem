
create table if not exists public.staff_calendar_connections (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff_members(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  provider text not null default 'google',
  google_email text,
  calendar_id text not null default 'primary',
  access_token text not null,
  refresh_token text not null,
  token_expires_at timestamptz,
  sync_token text,
  last_sync_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (staff_id, provider)
);

grant select, insert, update, delete on public.staff_calendar_connections to authenticated;
grant all on public.staff_calendar_connections to service_role;

alter table public.staff_calendar_connections enable row level security;

create policy "Owners manage staff calendar connections"
  on public.staff_calendar_connections for all
  to authenticated
  using (exists (select 1 from public.companies c where c.id = staff_calendar_connections.company_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from public.companies c where c.id = staff_calendar_connections.company_id and c.owner_id = auth.uid()));

create table if not exists public.oauth_state (
  state text primary key,
  user_id uuid not null,
  staff_id uuid not null,
  created_at timestamptz not null default now()
);
grant all on public.oauth_state to service_role;
alter table public.oauth_state enable row level security;

alter table public.bookings
  add column if not exists google_event_id text,
  add column if not exists google_calendar_id text;
