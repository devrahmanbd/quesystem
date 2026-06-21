
-- Phase 3: Staff dashboard support

-- Availability table
create table public.staff_availability (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff_members(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time)
);
grant select, insert, update, delete on public.staff_availability to authenticated;
grant select on public.staff_availability to anon;
grant all on public.staff_availability to service_role;
alter table public.staff_availability enable row level security;

create policy "availability public read" on public.staff_availability
  for select using (true);

create policy "availability owner manage" on public.staff_availability
  for all to authenticated
  using (exists(select 1 from public.staff_members s
                join public.companies c on c.id = s.company_id
                where s.id = staff_id and c.owner_id = auth.uid()))
  with check (exists(select 1 from public.staff_members s
                join public.companies c on c.id = s.company_id
                where s.id = staff_id and c.owner_id = auth.uid()));

create policy "availability self manage" on public.staff_availability
  for all to authenticated
  using (exists(select 1 from public.staff_members s where s.id = staff_id and s.user_id = auth.uid()))
  with check (exists(select 1 from public.staff_members s where s.id = staff_id and s.user_id = auth.uid()));

create trigger staff_availability_touch before update on public.staff_availability
  for each row execute function public.touch_updated_at();
create index staff_availability_staff_idx on public.staff_availability (staff_id, weekday);

-- Allow staff users to see and manage bookings assigned to them
create policy "bookings staff read" on public.bookings
  for select to authenticated
  using (exists(select 1 from public.staff_members s where s.id = bookings.staff_id and s.user_id = auth.uid()));

create policy "bookings staff update" on public.bookings
  for update to authenticated
  using (exists(select 1 from public.staff_members s where s.id = bookings.staff_id and s.user_id = auth.uid()))
  with check (exists(select 1 from public.staff_members s where s.id = bookings.staff_id and s.user_id = auth.uid()));

-- Allow staff to read their own row and update bio/avatar via owner-only policy split:
create policy "staff self read" on public.staff_members
  for select to authenticated using (user_id = auth.uid());
create policy "staff self update" on public.staff_members
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
