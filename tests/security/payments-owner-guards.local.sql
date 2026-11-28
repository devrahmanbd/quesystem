-- Payments audit fixes — disposable-DB assertions (H-2, H-6, M-1).
--
-- Assumes the fixture (payments-owner-guards.fixture.sql), the
-- reporting migration (20261125053000_wallet_ledger_owner_only_read.sql
-- — owns the wallet-ledger policy after the WS21 dedupe), and the real
-- payments migration (supabase/migrations/20261125061000_*.sql) have
-- already been applied, in that order, to a DISPOSABLE database. Run
-- ONLY via scripts/run-payments-local.sh. Any failure raises an
-- exception and aborts the run (ON_ERROR_STOP=1).
--
-- Actors (see fixture):
--   owner-a  11111111-...  owns co-a (payments enabled)
--   staff-a  22222222-...  staff member of co-a
--   owner-b  33333333-...  owns co-b (payments DISABLED)
--   outsider 44444444-...  member of nothing
--   super    55555555-...  platform super admin

-- ================= A. Policy state after the migration =================
do $$
begin
  if exists (select 1 from pg_policies where tablename = 'subscriptions' and policyname = 'subscriptions member update') then
    raise exception 'H-2 FAIL: subscriptions member update still exists';
  end if;
  if not exists (select 1 from pg_policies where tablename = 'subscriptions' and policyname = 'Admins manage subscriptions') then
    raise exception 'H-2 FAIL: Admins manage subscriptions is gone (writes must stay super-admin-only)';
  end if;
  if not exists (select 1 from pg_policies where tablename = 'subscriptions' and policyname = 'subscriptions member read') then
    raise exception 'H-2 FAIL: subscriptions member read was dropped by accident';
  end if;
  if exists (select 1 from pg_policies where tablename = 'wallet_ledger' and policyname = 'members read ledger') then
    raise exception 'H-6 FAIL: members read ledger still exists';
  end if;
  if not exists (select 1 from pg_policies where tablename = 'wallet_ledger' and policyname = 'owners read ledger') then
    raise exception 'H-6 FAIL: owners read ledger missing';
  end if;
  if exists (select 1 from pg_policies where tablename = 'payment_accounts' and policyname = 'members manage payment accounts') then
    raise exception 'H-6 FAIL: members manage payment accounts still exists';
  end if;
  if not exists (select 1 from pg_policies where tablename = 'payment_accounts' and policyname = 'owners manage payment accounts') then
    raise exception 'H-6 FAIL: owners manage payment accounts missing';
  end if;
  if exists (select 1 from pg_policies where tablename = 'coupons' and policyname = 'members manage coupons') then
    raise exception 'H-6 FAIL: members manage coupons still exists';
  end if;
  if not exists (select 1 from pg_policies where tablename = 'coupons' and policyname = 'owners manage coupons') then
    raise exception 'H-6 FAIL: owners manage coupons missing';
  end if;
  if to_regclass('public.coupon_redemptions') is null then
    raise exception 'M-1 FAIL: coupon_redemptions table missing';
  end if;
  if to_regprocedure('public.redeem_coupon(uuid, text, uuid)') is null then
    raise exception 'M-1 FAIL: redeem_coupon function missing';
  end if;
  if has_function_privilege('anon', 'public.redeem_coupon(uuid, text, uuid)', 'execute') then
    raise exception 'M-1 FAIL: anon can execute redeem_coupon';
  end if;
  if not has_function_privilege('authenticated', 'public.redeem_coupon(uuid, text, uuid)', 'execute') then
    raise exception 'M-1 FAIL: authenticated cannot execute redeem_coupon';
  end if;
end $$;
select 'PASS A: policy state (H-2 + H-6 + M-1 objects present)' as result;

-- All role checks below run as `authenticated` with a stubbed auth.uid().
set role authenticated;

-- ================= B. Staff can no longer read/write financial tables =================
do $$
declare
  n int;
  rc int;
begin
  -- staff-a of co-a
  perform set_config('app.test_uid', '22222222-2222-2222-2222-222222222222', false);
  select count(*) into n from public.wallet_ledger;
  if n <> 0 then raise exception 'H-6 FAIL: staff reads % ledger rows (expected 0)', n; end if;
  select count(*) into n from public.payment_accounts;
  if n <> 0 then raise exception 'H-6 FAIL: staff reads % payment-account rows (expected 0)', n; end if;
  select count(*) into n from public.coupons;
  if n <> 0 then raise exception 'H-6 FAIL: staff reads % coupon rows (expected 0)', n; end if;

  -- staff UPDATE of the subscriptions row: no policy matches -> 0 rows.
  update public.subscriptions set status = 'cancelled'
    where company_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'H-2 FAIL: staff updated % subscription rows', rc; end if;

  -- staff INSERT of a payment account: no WITH CHECK policy -> 42501.
  begin
    insert into public.payment_accounts (company_id, provider, mode, credentials)
      values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'paypal', 'byo', '{"client_secret":"x"}'::jsonb);
    raise exception 'H-6 FAIL: staff payment-account insert succeeded';
  exception when insufficient_privilege then
    -- expected: refused by RLS
  end;

  -- staff INSERT of a coupon: same.
  begin
    insert into public.coupons (company_id, code, discount_type, discount_value)
      values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'STAFF10', 'percent', 10);
    raise exception 'H-6 FAIL: staff coupon insert succeeded';
  exception when insufficient_privilege then
    -- expected
  end;
end $$;
select 'PASS B: staff blocked from ledger/accounts/coupons/subscription writes' as result;

-- ================= C. Owner keeps access; subscription writes stay super-admin-only =================
do $$
declare
  n int;
  rc int;
begin
  -- owner-a of co-a
  perform set_config('app.test_uid', '11111111-1111-1111-1111-111111111111', false);
  select count(*) into n from public.wallet_ledger;
  if n <> 2 then raise exception 'H-6 FAIL: owner reads % ledger rows (expected 2)', n; end if;
  select count(*) into n from public.payment_accounts;
  if n <> 1 then raise exception 'H-6 FAIL: owner reads % payment-account rows (expected 1)', n; end if;
  select count(*) into n from public.coupons;
  if n <> 4 then raise exception 'H-6 FAIL: owner reads % coupon rows (expected 4)', n; end if;

  -- owner UPDATE of the subscriptions row: still refused (super-admin-only writes).
  update public.subscriptions set status = 'cancelled'
    where company_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'H-2 FAIL: owner updated % subscription rows (writes are super-admin-only)', rc; end if;

  -- super admin UPDATE: allowed.
  perform set_config('app.test_uid', '55555555-5555-5555-5555-555555555555', false);
  update public.subscriptions set status = 'paused'
    where company_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'H-2 FAIL: super admin updated % subscription rows (expected 1)', rc; end if;
  -- restore
  update public.subscriptions set status = 'active'
    where company_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
end $$;
select 'PASS C: owner reads kept, subscription writes super-admin-only' as result;

-- ================= D. redeem_coupon: happy path, replay, exhaustion =================
do $$
declare
  r record;
  n int;
begin
  -- staff-a redeems SAVE10 (max_uses 2) against bk-1
  perform set_config('app.test_uid', '22222222-2222-2222-2222-222222222222', false);
  select * into r from public.redeem_coupon(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'SAVE10', 'c0000000-0000-4000-8000-000000000001');
  if r is null then raise exception 'M-1 FAIL: first redemption returned no rows'; end if;
  if r.used_count <> 1 then raise exception 'M-1 FAIL: first redemption used_count=% (expected 1)', r.used_count; end if;
  if r.already_redeemed then raise exception 'M-1 FAIL: first redemption flagged already_redeemed'; end if;
  if r.discount_value <> 10 or r.discount_type <> 'percent' then
    raise exception 'M-1 FAIL: wrong terms returned (% %)', r.discount_type, r.discount_value;
  end if;

  -- replay the SAME booking: same terms, no second increment
  select * into r from public.redeem_coupon(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'SAVE10', 'c0000000-0000-4000-8000-000000000001');
  if r is null then raise exception 'M-1 FAIL: replay returned no rows'; end if;
  if r.used_count <> 1 then raise exception 'M-1 FAIL: replay incremented used_count to %', r.used_count; end if;
  if not r.already_redeemed then raise exception 'M-1 FAIL: replay did not flag already_redeemed'; end if;

  -- N2: replay with a DIFFERENT code returns the ORIGINALLY redeemed
  -- coupon's terms (SAVE10: percent 10), not the new code's terms.
  -- BIGFIXED (fixed 5000) passes its own validity checks against
  -- bk-1's total (10000), so it reaches the replay branch.
  select * into r from public.redeem_coupon(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'BIGFIXED', 'c0000000-0000-4000-8000-000000000001');
  if r is null then raise exception 'N2 FAIL: different-code replay returned no rows'; end if;
  if not r.already_redeemed then raise exception 'N2 FAIL: different-code replay did not flag already_redeemed'; end if;
  if r.code <> 'SAVE10' or r.discount_type <> 'percent' or r.discount_value <> 10 then
    raise exception 'N2 FAIL: replay returned % % % (expected SAVE10 percent 10)', r.code, r.discount_type, r.discount_value;
  end if;
  if r.used_count <> 1 then raise exception 'N2 FAIL: different-code replay incremented used_count to %', r.used_count; end if;

  -- second booking: second (last) use
  select * into r from public.redeem_coupon(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'SAVE10', 'c0000000-0000-4000-8000-000000000002');
  if r is null or r.used_count <> 2 then
    raise exception 'M-1 FAIL: second redemption wrong (used_count=%)', r.used_count;
  end if;

  -- third booking: exhausted -> no rows
  select * into r from public.redeem_coupon(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'SAVE10', 'c0000000-0000-4000-8000-000000000003');
  if r is not null then raise exception 'M-1 FAIL: exhausted coupon redeemed'; end if;

  -- final state
  select used_count into n from public.coupons where code = 'SAVE10';
  if n <> 2 then raise exception 'M-1 FAIL: final used_count=% (expected 2)', n; end if;
  -- (The coupon_redemptions row count is checked at the end of this
  -- file, after RESET ROLE: the table is RPC-only by design, so an
  -- authenticated caller cannot count it directly.)
end $$;
select 'PASS D: redeem happy path + replay idempotency + N2 different-code replay terms + max_uses exhaustion' as result;

-- ================= E. redeem_coupon: refusals =================
do $$
declare
  r record;
  n int;
begin
  -- N1: cross-company booking — staff-a redeems co-a's SAVE10 against
  -- co-b's booking bk-5: explicit rejection (42501), no use consumed.
  -- (SAVE10 is exhausted by this point in the run, so this also proves
  -- the booking-scope check runs before the coupon lookup.)
  perform set_config('app.test_uid', '22222222-2222-2222-2222-222222222222', false);
  begin
    select * into r from public.redeem_coupon(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'SAVE10', 'c0000000-0000-4000-8000-000000000005');
    raise exception 'N1 FAIL: cross-company redemption succeeded';
  exception when insufficient_privilege then
    -- expected
  end;

  -- N1: nonexistent booking UUID: explicit rejection, no use consumed.
  begin
    select * into r from public.redeem_coupon(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'SAVE10', 'c0000000-0000-4000-8000-000000000099');
    raise exception 'N1 FAIL: nonexistent-booking redemption succeeded';
  exception when insufficient_privilege then
    -- expected
  end;

  -- N1/N2: neither rejected attempt consumed a use (SAVE10 stays at 2).
  select used_count into n from public.coupons where code = 'SAVE10';
  if n <> 2 then raise exception 'N1 FAIL: rejected redemptions consumed a use (used_count=%)', n; end if;

  -- outsider (not a member): 42501
  perform set_config('app.test_uid', '44444444-4444-4444-4444-444444444444', false);
  begin
    select * into r from public.redeem_coupon(
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'SAVE10', 'c0000000-0000-4000-8000-000000000003');
    raise exception 'M-1 FAIL: outsider redemption succeeded';
  exception when insufficient_privilege then
    -- expected
  end;

  -- staff-a, but the company has payments disabled (co-b): 42501.
  -- (Use owner-b as the caller: a member of co-b, so the failure is the
  -- payments gate, not the membership gate.)
  perform set_config('app.test_uid', '33333333-3333-3333-3333-333333333333', false);
  begin
    select * into r from public.redeem_coupon(
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'SAVE10', 'c0000000-0000-4000-8000-000000000005');
    raise exception 'M-1 FAIL: redemption succeeded with payments disabled';
  exception when insufficient_privilege then
    -- expected
  end;

  -- expired coupon: no rows (staff-a, co-a)
  perform set_config('app.test_uid', '22222222-2222-2222-2222-222222222222', false);
  select * into r from public.redeem_coupon(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'EXPIRED', 'c0000000-0000-4000-8000-000000000003');
  if r is not null then raise exception 'M-1 FAIL: expired coupon redeemed'; end if;

  -- unknown code: no rows
  select * into r from public.redeem_coupon(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'NOPE', 'c0000000-0000-4000-8000-000000000003');
  if r is not null then raise exception 'M-1 FAIL: unknown coupon redeemed'; end if;

  -- legacy 500% percent coupon: no rows (M-5 defense-in-depth)
  select * into r from public.redeem_coupon(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'BADPCT', 'c0000000-0000-4000-8000-000000000003');
  if r is not null then raise exception 'M-1 FAIL: 500%% coupon redeemed'; end if;

  -- fixed discount larger than the booking total (5000 > 100): no rows
  select * into r from public.redeem_coupon(
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'BIGFIXED', 'c0000000-0000-4000-8000-000000000004');
  if r is not null then raise exception 'M-1 FAIL: fixed discount above booking total redeemed'; end if;
end $$;
select 'PASS E: redeem refusals (N1 cross-company + nonexistent booking, non-member, payments disabled, expired, unknown, 500%, over-total)' as result;

reset role;

-- The redemptions table is RPC-only (RLS, no authenticated policy), so
-- its row count is verified here as the session owner, after RESET ROLE.
do $$
declare
  n int;
begin
  select count(*) into n from public.coupon_redemptions;
  if n <> 2 then raise exception 'M-1 FAIL: % redemption rows (expected 2)', n; end if;
end $$;
select 'PASS F: coupon_redemptions holds exactly the two redemptions' as result;

select 'ALL PAYMENTS PROBE CHECKS PASSED' as result;
