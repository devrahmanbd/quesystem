
drop policy if exists "bookings public create" on public.bookings;
create policy "bookings public create" on public.bookings for insert
  with check (
    exists (select 1 from public.companies c where c.id = company_id and c.is_published)
    and (service_id is null or exists (select 1 from public.services s where s.id = service_id and s.company_id = bookings.company_id))
    and (staff_id is null or exists (select 1 from public.staff_members st where st.id = staff_id and st.company_id = bookings.company_id))
  );
