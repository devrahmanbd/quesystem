-- Payments audit fixes (2026-11-25, branch muse/payments).
--
-- H-2: drop the `subscriptions member update` policy. Any company member
-- (including staff) could UPDATE the company's `subscriptions` row via
-- PostgREST — a self-service plan change bypassing the ticket flow.
-- After this drop, subscription writes are super-admin-only
-- (`Admins manage subscriptions`); member reads are unchanged.
--
-- H-6: payment-account writes and coupon writes become owner-only
-- (company owner via `companies.owner_id`, or a platform super admin).
-- Previously both were member-level (`is_company_member`), so staff
-- could manage payment accounts and coupons. The server functions
-- enforce the same rule in code (`requireCompanyOwner`); these
-- policies are the PostgREST backstop. Staff lose direct PostgREST
-- access to these tables; the dashboard pages for them are owner
-- surfaces (any staff visibility change is Codex's work, not this
-- migration). Wallet-ledger reads also became owner-only under H-6,
-- but that policy is NOT in this file — see the merge note below.
--
-- MERGE NOTE (WS21, 2026-11-28): this file was renumbered at merge
-- from 20261125060000 to 20261125061000 — 20261125060000 is the
-- APPLIED D5 actor-deletion migration (ON DELETE SET NULL) on staging
-- and production, and a timestamp must never name two migrations.
-- DEDUPE: the reporting round's wallet-ledger owner-only read landed
-- on main as `20261125053000_wallet_ledger_owner_only_read.sql`
-- (DROP "members read ledger" + CREATE "owners read ledger", same
-- predicate this branch carried). Per the merge brief, only one copy
-- lands: the wallet-ledger block was removed from this file at merge
-- and 20261125053000 owns that policy. This file keeps H-2, the
-- payment-accounts and coupons owner-only policies, and M-1.
--
-- M-1: coupon redemption primitive. `validateCoupon` could only read;
-- `used_count` was never incremented and no discount was ever applied.
-- `public.redeem_coupon` validates a code and atomically increments
-- `used_count` exactly once per booking (see `coupon_redemptions`),
-- gated behind `companies.payments_enabled`. It has no checkout caller
-- today and none is created here — the server fn
-- `redeemCoupon` (payments.functions.ts) is the only entry point.
--
-- Files-only migration: NOT applied to any live database. It lands
-- in the repo chain UNAPPLIED on every database (staging and
-- production included) and is applied only when Stripe is un-parked
-- by explicit owner decision — the on-disk chain is therefore NOT the
-- applied set; do not read it as one.
-- Timestamp 20261125061000 (renumbered at the WS21 merge, see above):
-- 20261125050000 was already used by four parallel branches and
-- 20261125060000 is the applied actor-deletion migration; do not
-- reuse either.

-- ================= H-2: subscriptions =================

drop policy if exists "subscriptions member update" on public.subscriptions;

-- ================= H-6: owner-only financial policies =================

-- Wallet ledger: NO policy block in this file. The owner-only read
-- ("members read ledger" dropped, "owners read ledger" created) is
-- owned by 20261125053000_wallet_ledger_owner_only_read.sql, which
-- sits earlier in the chain — deduped at the WS21 merge (see header).

-- Payment accounts: members could manage (insert/update/delete) every row.
drop policy if exists "members manage payment accounts" on public.payment_accounts;
drop policy if exists "owners manage payment accounts" on public.payment_accounts;
create policy "owners manage payment accounts"
  on public.payment_accounts for all to authenticated
  using (
    public.has_role(auth.uid(), 'super_admin')
    or exists (
      select 1 from public.companies c
      where c.id = payment_accounts.company_id and c.owner_id = auth.uid()
    )
  )
  with check (
    public.has_role(auth.uid(), 'super_admin')
    or exists (
      select 1 from public.companies c
      where c.id = payment_accounts.company_id and c.owner_id = auth.uid()
    )
  );

-- Coupons: members could manage (insert/update/delete) every row.
drop policy if exists "members manage coupons" on public.coupons;
drop policy if exists "owners manage coupons" on public.coupons;
create policy "owners manage coupons"
  on public.coupons for all to authenticated
  using (
    public.has_role(auth.uid(), 'super_admin')
    or exists (
      select 1 from public.companies c
      where c.id = coupons.company_id and c.owner_id = auth.uid()
    )
  )
  with check (
    public.has_role(auth.uid(), 'super_admin')
    or exists (
      select 1 from public.companies c
      where c.id = coupons.company_id and c.owner_id = auth.uid()
    )
  );

-- ================= M-1: coupon redemption =================

-- One redemption per booking: the idempotency key for `redeem_coupon`.
-- No policies for `authenticated` on purpose — the table is only ever
-- touched by the SECURITY DEFINER function below (and service_role).
create table if not exists public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  unique (booking_id)
);
grant all on public.coupon_redemptions to service_role;
alter table public.coupon_redemptions enable row level security;

-- Validate a coupon and atomically increment `used_count` once per booking.
--
-- Returns one row (the discount terms + the new `used_count`) on success,
-- one row with `already_redeemed = true` when this booking already
-- redeemed a coupon (no second increment) — the row carries the
-- ORIGINALLY redeemed coupon's terms, even if a different code was
-- passed in the replay call — and zero rows when the code is invalid,
-- inactive, expired, exhausted, or a fixed discount larger than the
-- booking total.
--
-- Raises 42501 when the caller is not a member of the company, when
-- the company has not enabled payments, or when the booking does not
-- exist or belongs to another company (N1: the booking lookup is
-- scoped to `p_company_id`). The membership check runs on
-- `auth.uid()`, so this function MUST be called as the authenticated
-- user (user client) — calling it as service_role sees no caller and
-- is refused. That is deliberate: redemption is always attributable
-- to the member who performed it.
create or replace function public.redeem_coupon(
  p_company_id uuid,
  p_code text,
  p_booking_id uuid
)
returns table (
  coupon_id uuid,
  code text,
  discount_type text,
  discount_value integer,
  used_count integer,
  already_redeemed boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_coupon record;
  v_original record;
  v_inserted boolean := null;
  v_booking_total integer := 0;
begin
  if not public.is_company_member(p_company_id, auth.uid()) then
    raise exception 'forbidden: caller is not a member of this company'
      using errcode = '42501';
  end if;

  -- Redemption is gated behind payments being enabled. There is no
  -- checkout caller today; when one is built it must pass through here.
  if not exists (
    select 1 from public.companies
    where id = p_company_id and coalesce(payments_enabled, false)
  ) then
    raise exception 'payments not enabled for this business'
      using errcode = '42501';
  end if;

  -- N1: the booking must exist AND belong to this company. The
  -- lookup used to be unscoped (`where id = p_booking_id`), so a
  -- member could redeem against another company's — or a nonexistent
  -- — booking, consuming a use and writing a cross-company
  -- redemption row. Reject explicitly instead; nothing is consumed.
  -- The total is read here too, for the fixed-discount cap below.
  select coalesce(bookings.total_cents, 0) into v_booking_total
    from public.bookings
    where bookings.id = p_booking_id
      and bookings.company_id = p_company_id;
  if not found then
    raise exception 'booking not found for this business'
      using errcode = '42501';
  end if;

  -- Lock the coupon row: concurrent redemptions of the last use serialize
  -- here instead of racing `used_count` past `max_uses`. Columns are
  -- table-qualified: the RETURNS TABLE output names (`code`,
  -- `used_count`) are also PL/pgSQL variables, and an unqualified
  -- reference would be ambiguous.
  select * into v_coupon
    from public.coupons
    where coupons.company_id = p_company_id
      and coupons.code = upper(p_code)
      and coupons.is_active = true
    for update;
  if not found then
    return;
  end if;

  if v_coupon.expires_at is not null and v_coupon.expires_at < now() then
    return;
  end if;
  -- A percent discount above 100% must never redeem (see M-5: the
  -- creation cap in `upsertCoupon`; this is the defense-in-depth read).
  if v_coupon.discount_type = 'percent'
    and (v_coupon.discount_value < 1 or v_coupon.discount_value > 100) then
    return;
  end if;
  if v_coupon.discount_type = 'fixed' and v_coupon.discount_value < 1 then
    return;
  end if;
  if v_coupon.max_uses is not null and v_coupon.used_count >= v_coupon.max_uses then
    return;
  end if;

  -- A fixed discount must not exceed the booking total (when known).
  -- v_booking_total was read with the scoped booking lookup above.
  if v_coupon.discount_type = 'fixed'
    and v_booking_total > 0
    and v_coupon.discount_value > v_booking_total then
    return;
  end if;

  -- Idempotency: one redemption per booking. A replay inserts nothing
  -- and returns the current terms without incrementing.
  insert into public.coupon_redemptions (coupon_id, company_id, booking_id)
    values (v_coupon.id, p_company_id, p_booking_id)
    on conflict (booking_id) do nothing
    returning true into v_inserted;
  if v_inserted is null then
    -- Replay: return the ORIGINALLY redeemed coupon's terms (N2).
    -- The code passed in this call may differ from the one first
    -- redeemed; returning the new code's terms would let a caller
    -- apply the wrong discount.
    select orig.id, orig.code, orig.discount_type, orig.discount_value, orig.used_count
      into v_original
      from public.coupon_redemptions red
      join public.coupons orig on orig.id = red.coupon_id
      where red.booking_id = p_booking_id;
    if v_original.id is null then
      -- Defensive fallback (unreachable while the FK holds: deleting
      -- the coupon cascades the redemption row). Return this call's
      -- coupon terms rather than a row of nulls.
      return query
        select v_coupon.id, v_coupon.code, v_coupon.discount_type,
          v_coupon.discount_value, v_coupon.used_count, true;
      return;
    end if;
    return query
      select v_original.id, v_original.code, v_original.discount_type,
        v_original.discount_value, v_original.used_count, true;
    return;
  end if;

  -- Atomic increment, still bounded by max_uses under the row lock.
  -- (The SET right-hand side must also be qualified: `used_count` is
  -- an output parameter name as well as the column.)
  update public.coupons
    set used_count = coupons.used_count + 1
    where coupons.id = v_coupon.id
      and (coupons.max_uses is null or coupons.used_count < coupons.max_uses);
  if not found then
    -- Lost the race on max_uses: roll the redemption row back and
    -- report the coupon as no longer redeemable.
    delete from public.coupon_redemptions where booking_id = p_booking_id;
    return;
  end if;

  return query
    select v_coupon.id, v_coupon.code, v_coupon.discount_type,
      v_coupon.discount_value, v_coupon.used_count + 1, false;
end;
$$;

revoke execute on function public.redeem_coupon(uuid, text, uuid) from public, anon;
grant execute on function public.redeem_coupon(uuid, text, uuid) to authenticated, service_role;
