
-- ============ helpers ============
create or replace function public.slugify(input text)
returns text language sql immutable as $$
  select trim(both '-' from regexp_replace(lower(coalesce(input,'')), '[^a-z0-9]+', '-', 'g'))
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ============ profiles ============
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.profiles to authenticated;
grant select on public.profiles to anon;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "profiles readable" on public.profiles for select using (true);
create policy "profiles self update" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "profiles self insert" on public.profiles for insert with check (auth.uid() = id);
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

-- auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email,'@',1)),
    new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ roles ============
create type public.app_role as enum ('super_admin','owner','staff','admin','manager');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "user_roles self read" on public.user_roles for select to authenticated using (auth.uid() = user_id);

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

-- ============ companies ============
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$'),
  name text not null,
  tagline text,
  description text,
  logo_url text,
  hero_image_url text,
  accent_color text default '#af3003',
  phone text,
  email text,
  address text,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id)
);
grant select, insert, update, delete on public.companies to authenticated;
grant select on public.companies to anon;
grant all on public.companies to service_role;
alter table public.companies enable row level security;
create policy "companies public read" on public.companies for select using (is_published or auth.uid() = owner_id or public.has_role(auth.uid(),'super_admin'));
create policy "companies owner insert" on public.companies for insert to authenticated with check (auth.uid() = owner_id);
create policy "companies owner update" on public.companies for update to authenticated using (auth.uid() = owner_id or public.has_role(auth.uid(),'super_admin')) with check (auth.uid() = owner_id or public.has_role(auth.uid(),'super_admin'));
create policy "companies owner delete" on public.companies for delete to authenticated using (auth.uid() = owner_id or public.has_role(auth.uid(),'super_admin'));
create trigger companies_touch before update on public.companies for each row execute function public.touch_updated_at();
create index companies_slug_idx on public.companies (slug);

-- ============ company_members (staff) ============
create table public.company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null default 'staff',
  created_at timestamptz not null default now(),
  unique (company_id, user_id)
);
grant select, insert, update, delete on public.company_members to authenticated;
grant all on public.company_members to service_role;
alter table public.company_members enable row level security;

create or replace function public.is_company_member(_company uuid, _user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.company_members where company_id=_company and user_id=_user)
      or exists(select 1 from public.companies where id=_company and owner_id=_user)
$$;

create policy "members self read" on public.company_members for select to authenticated
  using (user_id = auth.uid() or exists(select 1 from public.companies c where c.id=company_id and c.owner_id=auth.uid()));
create policy "members owner manage" on public.company_members for all to authenticated
  using (exists(select 1 from public.companies c where c.id=company_id and c.owner_id=auth.uid()))
  with check (exists(select 1 from public.companies c where c.id=company_id and c.owner_id=auth.uid()));

-- ============ services ============
create table public.services (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  description text,
  duration_minutes integer not null default 30 check (duration_minutes > 0),
  price_cents integer not null default 0 check (price_cents >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.services to authenticated;
grant select on public.services to anon;
grant all on public.services to service_role;
alter table public.services enable row level security;
create policy "services public read" on public.services for select using (true);
create policy "services owner manage" on public.services for all to authenticated
  using (exists(select 1 from public.companies c where c.id=company_id and c.owner_id=auth.uid()))
  with check (exists(select 1 from public.companies c where c.id=company_id and c.owner_id=auth.uid()));
create trigger services_touch before update on public.services for each row execute function public.touch_updated_at();

-- ============ staff_members (people shown on public page) ============
create table public.staff_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  display_name text not null,
  title text,
  bio text,
  avatar_url text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.staff_members to authenticated;
grant select on public.staff_members to anon;
grant all on public.staff_members to service_role;
alter table public.staff_members enable row level security;
create policy "staff public read" on public.staff_members for select using (true);
create policy "staff owner manage" on public.staff_members for all to authenticated
  using (exists(select 1 from public.companies c where c.id=company_id and c.owner_id=auth.uid()))
  with check (exists(select 1 from public.companies c where c.id=company_id and c.owner_id=auth.uid()));
create trigger staff_touch before update on public.staff_members for each row execute function public.touch_updated_at();

-- ============ gallery ============
create table public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  title text,
  caption text,
  image_url text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.gallery_items to authenticated;
grant select on public.gallery_items to anon;
grant all on public.gallery_items to service_role;
alter table public.gallery_items enable row level security;
create policy "gallery public read" on public.gallery_items for select using (true);
create policy "gallery owner manage" on public.gallery_items for all to authenticated
  using (exists(select 1 from public.companies c where c.id=company_id and c.owner_id=auth.uid()))
  with check (exists(select 1 from public.companies c where c.id=company_id and c.owner_id=auth.uid()));

-- ============ bookings ============
create type public.booking_status as enum ('pending','confirmed','completed','cancelled','no_show');

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  service_id uuid references public.services(id) on delete set null,
  staff_id uuid references public.staff_members(id) on delete set null,
  customer_name text not null,
  customer_email text,
  customer_phone text,
  notes text,
  scheduled_at timestamptz not null,
  status public.booking_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.bookings to authenticated;
grant insert on public.bookings to anon;
grant all on public.bookings to service_role;
alter table public.bookings enable row level security;
create policy "bookings public create" on public.bookings for insert with check (true);
create policy "bookings company read" on public.bookings for select to authenticated
  using (public.is_company_member(company_id, auth.uid()) or public.has_role(auth.uid(),'super_admin'));
create policy "bookings company manage" on public.bookings for update to authenticated
  using (public.is_company_member(company_id, auth.uid()) or public.has_role(auth.uid(),'super_admin'))
  with check (public.is_company_member(company_id, auth.uid()) or public.has_role(auth.uid(),'super_admin'));
create policy "bookings company delete" on public.bookings for delete to authenticated
  using (public.is_company_member(company_id, auth.uid()) or public.has_role(auth.uid(),'super_admin'));
create trigger bookings_touch before update on public.bookings for each row execute function public.touch_updated_at();
create index bookings_company_time_idx on public.bookings (company_id, scheduled_at);
