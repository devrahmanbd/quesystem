-- === supabase/migrations/20260621123505_e3cd8888-6e75-4cc8-b50b-1824bb8679d3.sql ===

alter function public.slugify(text) set search_path = public;
alter function public.touch_updated_at() set search_path = public;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
revoke execute on function public.is_company_member(uuid, uuid) from public, anon;
-- authenticated still needs has_role / is_company_member for RLS policy evaluation? No — policies run as security definer evaluator; safe to keep granted to authenticated for use in policies via SECURITY DEFINER. RLS calls bypass EXECUTE checks anyway.
grant execute on function public.has_role(uuid, public.app_role) to authenticated;
grant execute on function public.is_company_member(uuid, uuid) to authenticated;

-- === supabase/migrations/20260621123533_61802273-0de5-4c38-8359-32950a2cf106.sql ===

drop policy if exists "bookings public create" on public.bookings;
DROP POLICY IF EXISTS "bookings public create" ON public.bookings;
create policy "bookings public create" on public.bookings for insert
  with check (
    exists (select 1 from public.companies c where c.id = company_id and c.is_published)
    and (service_id is null or exists (select 1 from public.services s where s.id = service_id and s.company_id = bookings.company_id))
    and (staff_id is null or exists (select 1 from public.staff_members st where st.id = staff_id and st.company_id = bookings.company_id))
  );

-- === supabase/migrations/20260621132652_c57590ce-8da0-4015-a456-d25b6b84905b.sql ===
-- Public read of every object in `media` (bucket is private, so this exposes
-- objects only through the storage API; signed URLs are still required for
-- direct browser fetches, which the app uses).
DROP POLICY IF EXISTS "media public read" ON storage.objects;
CREATE POLICY "media public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'media');

-- A company owner may upload/update/delete objects under
-- `companies/<their company id>/...`. The second path segment is the company id.
DROP POLICY IF EXISTS "media company owner insert" ON storage.objects;
CREATE POLICY "media company owner insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'media'
    AND (storage.foldername(name))[1] = 'companies'
    AND EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id::text = (storage.foldername(name))[2]
        AND c.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "media company owner update" ON storage.objects;
CREATE POLICY "media company owner update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'media'
    AND (storage.foldername(name))[1] = 'companies'
    AND EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id::text = (storage.foldername(name))[2]
        AND c.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "media company owner delete" ON storage.objects;
CREATE POLICY "media company owner delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'media'
    AND (storage.foldername(name))[1] = 'companies'
    AND EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id::text = (storage.foldername(name))[2]
        AND c.owner_id = auth.uid()
    )
  );
-- === supabase/migrations/20260621132708_51ecc075-7d5a-4e9d-8ce4-b6a3c1bdb454.sql ===
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_company_member(uuid, uuid) FROM PUBLIC, anon, authenticated;
-- === supabase/migrations/20260621133814_21ce9329-db17-4423-b837-36ad41421460.sql ===

-- Phase 3: Staff dashboard support

-- Availability table
create table IF NOT EXISTS public.staff_availability (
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

DROP POLICY IF EXISTS "availability public read" ON public.staff_availability;
create policy "availability public read" on public.staff_availability
  for select using (true);

DROP POLICY IF EXISTS "availability owner manage" ON public.staff_availability;
create policy "availability owner manage" on public.staff_availability
  for all to authenticated
  using (exists(select 1 from public.staff_members s
                join public.companies c on c.id = s.company_id
                where s.id = staff_id and c.owner_id = auth.uid()))
  with check (exists(select 1 from public.staff_members s
                join public.companies c on c.id = s.company_id
                where s.id = staff_id and c.owner_id = auth.uid()));

DROP POLICY IF EXISTS "availability self manage" ON public.staff_availability;
create policy "availability self manage" on public.staff_availability
  for all to authenticated
  using (exists(select 1 from public.staff_members s where s.id = staff_id and s.user_id = auth.uid()))
  with check (exists(select 1 from public.staff_members s where s.id = staff_id and s.user_id = auth.uid()));

DROP TRIGGER IF EXISTS staff_availability_touch ON public.staff_availability;
create trigger staff_availability_touch before update on public.staff_availability
  for each row execute function public.touch_updated_at();
create index IF NOT EXISTS staff_availability_staff_idx on public.staff_availability (staff_id, weekday);

-- Allow staff users to see and manage bookings assigned to them
DROP POLICY IF EXISTS "bookings staff read" ON public.bookings;
create policy "bookings staff read" on public.bookings
  for select to authenticated
  using (exists(select 1 from public.staff_members s where s.id = bookings.staff_id and s.user_id = auth.uid()));

DROP POLICY IF EXISTS "bookings staff update" ON public.bookings;
create policy "bookings staff update" on public.bookings
  for update to authenticated
  using (exists(select 1 from public.staff_members s where s.id = bookings.staff_id and s.user_id = auth.uid()))
  with check (exists(select 1 from public.staff_members s where s.id = bookings.staff_id and s.user_id = auth.uid()));

-- Allow staff to read their own row and update bio/avatar via owner-only policy split:
DROP POLICY IF EXISTS "staff self read" ON public.staff_members;
create policy "staff self read" on public.staff_members
  for select to authenticated using (user_id = auth.uid());
DROP POLICY IF EXISTS "staff self update" ON public.staff_members;
create policy "staff self update" on public.staff_members
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
