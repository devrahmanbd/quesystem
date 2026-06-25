alter table public.services
  add column if not exists min_notice_minutes int not null default 0,
  add column if not exists booking_window_days int not null default 60;

alter table public.bookings
  add column if not exists management_token uuid not null default gen_random_uuid();

create unique index if not exists bookings_management_token_idx
  on public.bookings(management_token);