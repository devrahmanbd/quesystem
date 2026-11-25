import { createServerFn } from "@tanstack/react-start";
import { getRequestIP, getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireCompanyOwner, resolveCallerCompanyId } from "./company-access";
import { resolveVerifiedEmail } from "./verified-email";

/**
 * Merge booking rows fetched by two identity lookups (account ids +
 * verified email) into one deduplicated list, newest (or oldest) first.
 * The two lookups replace the old string-interpolated `.or()` filters
 * (G8): PostgREST `.or()` takes a raw filter string, so an email
 * interpolated into it was unparameterized. Each lookup here is a
 * parameterized `.in()` / `.eq()` / `.ilike()`; the merge only dedupes
 * by id and orders — it never builds a filter string.
 */
export function mergeCustomerBookingRows<T extends { id: string; scheduled_at?: string }>(
  rows: readonly (T | null | undefined)[],
  opts?: { limit?: number; direction?: "asc" | "desc" },
): T[] {
  const byId = new Map<string, T>();
  for (const row of rows) {
    if (row && typeof row.id === "string" && !byId.has(row.id)) byId.set(row.id, row);
  }
  const merged = [...byId.values()];
  const dir = opts?.direction === "asc" ? 1 : -1;
  merged.sort(
    (a, b) => dir * (Date.parse(a.scheduled_at ?? "") - Date.parse(b.scheduled_at ?? "")),
  );
  return typeof opts?.limit === "number" ? merged.slice(0, opts.limit) : merged;
}

// The listMyCustomerBookings select. `duration_minutes` is NOT a
// bookings column — it lives on the joined service. Selecting it
// top-level made the whole query fail live (`column
// bookings.duration_minutes does not exist`). The account page renders
// `row.duration_minutes`, so the handler flattens the service duration
// onto each returned row (flattenMyCustomerBookingRow, below) instead
// of selecting a column that does not exist.
export const MY_CUSTOMER_BOOKINGS_SELECT =
  "id, scheduled_at, status, notes, customer_name, customer_email, company:companies(name, slug), service:services(name, duration_minutes), staff:staff_members(display_name)";

// Raw row of the select above, as PostgREST returns it.
type MyCustomerBookingSelectRow = {
  id: string;
  scheduled_at: string;
  status: string;
  notes: string | null;
  customer_name: string | null;
  customer_email: string | null;
  company: { name: string | null; slug: string | null } | null;
  service: { name: string | null; duration_minutes: number | null } | null;
  staff: { display_name: string | null } | null;
};

// One row as the account page reads it: the select row plus the service
// duration flattened to the top level.
export type MyCustomerBookingRow = MyCustomerBookingSelectRow & {
  duration_minutes: number | null;
};

/** Flatten the joined service duration onto a booking row for the account page. */
export function flattenMyCustomerBookingRow(row: MyCustomerBookingSelectRow): MyCustomerBookingRow {
  return { ...row, duration_minutes: row.service?.duration_minutes ?? null };
}

// Customer-facing: list bookings the authenticated user owns via
// customer_account_id (preferred) with a fallback to verified-email match.
export const listMyCustomerBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const claims = context.claims as { email?: string } | null;
    // Verified email comes from the user record, not the JWT (the JWT
    // never carries a verified-email claim).
    const { email, emailVerified } = await resolveVerifiedEmail(context.supabase, claims?.email);
    const select = MY_CUSTOMER_BOOKINGS_SELECT;

    // accounts the user owns
    const { data: accts } = await context.supabase
      .from("customer_accounts")
      .select("id")
      .eq("user_id", context.userId);
    const acctIds = (accts ?? []).map((a) => a.id);

    // G8: two parameterized lookups, merged — never a string-interpolated
    // `.or()`. The email branch runs only on a verified email.
    if (!acctIds.length && !(email && emailVerified)) return [];
    const lookups = [];
    if (acctIds.length) {
      lookups.push(
        context.supabase
          .from("bookings")
          .select(select)
          .in("customer_account_id", acctIds)
          .order("scheduled_at", { ascending: false })
          .limit(200),
      );
    }
    if (email && emailVerified) {
      lookups.push(
        context.supabase
          .from("bookings")
          .select(select)
          .ilike("customer_email", email)
          .order("scheduled_at", { ascending: false })
          .limit(200),
      );
    }
    const results = await Promise.all(lookups);
    for (const result of results) {
      if (result.error) throw result.error;
    }
    return mergeCustomerBookingRows(
      results.flatMap((result) => result.data ?? []) as unknown as MyCustomerBookingSelectRow[],
      { limit: 200 },
    ).map(flattenMyCustomerBookingRow);
  });

// Bind the signed-in user to a tenant as a customer.
// Security:
//  - Rate-limited per (user, ip) to deflect signup abuse.
//  - Refuses to mint a customer_accounts row if the user already has a
//    privileged role (super_admin/owner/staff) for that company.
//  - On first bind with a verified email, backfills customer_account_id on
//    any historical bookings made with the same email so future portal
//    reads use the account FK, not raw email matching. The backfill runs
//    on EVERY bind call (the login page invokes bind on each sign-in),
//    so a booking made while unverified is picked up on the next
//    verified login — there is no one-time-only backfill to miss.
export const bindCustomerAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ slug: z.string().min(1).max(80) }).parse(d))
  .handler(async ({ data, context }) => {
    const claims = context.claims as { email?: string } | null;
    // Verified email comes from the user record, not the JWT.
    const { email, emailVerified } = await resolveVerifiedEmail(context.supabase, claims?.email);
    if (!email) throw new Error("Email required");

    // Rate limit: 10 binds / hour per (user, ip)
    const ip =
      getRequestHeader("cf-connecting-ip") ??
      getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ??
      getRequestIP({ xForwardedFor: true }) ??
      "unknown";
    const { data: ok } = await context.supabase.rpc("check_rate_limit", {
      _bucket: "customer_signup",
      _key: `${context.userId}|${ip}`,
      _limit: 10,
      _window_seconds: 3600,
    });
    if (ok === false) throw new Error("Too many sign-up attempts. Please wait.");

    const { data: company } = await context.supabase
      .from("companies")
      .select("id")
      .eq("slug", data.slug)
      .maybeSingle();
    if (!company) throw new Error("Business not found");

    // Refuse if the user is already a privileged member of this tenant.
    const { data: member } = await context.supabase
      .from("company_members")
      .select("user_id")
      .eq("company_id", company.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    const { data: owned } = await context.supabase
      .from("companies")
      .select("id")
      .eq("id", company.id)
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (member || owned) {
      return { bound: false as const, reason: "privileged_member" };
    }

    const { data: acct, error } = await context.supabase
      .from("customer_accounts")
      .upsert(
        { user_id: context.userId, company_id: company.id, email },
        { onConflict: "user_id,company_id" },
      )
      .select("id")
      .single();
    if (error) throw error;

    // Backfill bookings only with a verified email — otherwise an attacker
    // could claim someone else's history by signing up with their address.
    // The backfill runs through the service-role client: the direct
    // user-client UPDATE was dead on any DB carrying the pre-existing
    // UPDATE revoke (20260827093000:60 / 20260827110000:122) and failed
    // silently (no error check). The verified-email guard and the
    // company/email/unlinked scoping are unchanged, and a backfill
    // failure now throws instead of leaving the account half-linked.
    if (emailVerified) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error: backfillError } = await supabaseAdmin
        .from("bookings")
        .update({ customer_account_id: acct.id })
        .eq("company_id", company.id)
        .eq("customer_email", email)
        .is("customer_account_id", null);
      if (backfillError) throw backfillError;
    }

    return { bound: true as const, accountId: acct.id };
  });

/**
 * Which unbind path an input selects. Pure, so the dispatch contract is
 * unit-testable without the request context:
 * - `accountId` or `email` → the OWNER path (server-resolved company,
 *   owner-only, account must exist in that company).
 * - `slug` alone → the SELF path (the caller unbinds their own account
 *   at that business; idempotent — an already-unbound caller succeeds).
 * - neither → null (the validator rejects it before the handler runs).
 */
export function unbindModeForInput(input: {
  slug?: string | null;
  accountId?: string | null;
  email?: string | null;
}): "self" | "owner" | null {
  if (input.accountId || input.email) return "owner";
  if (input.slug) return "self";
  return null;
}

/**
 * Clear the account link on a company's bookings, BEFORE the account
 * row is deleted. `bookings.customer_account_id` is ON DELETE SET NULL,
 * so the delete alone would unlink — but the explicit clear makes the
 * unlink deterministic and keeps the booking history intact: bookings
 * are kept, unlinked, never deleted with the account.
 */
async function clearCustomerAccountLinks(
  admin: any,
  companyId: string,
  accountId: string,
): Promise<void> {
  const { error } = await admin
    .from("bookings")
    .update({ customer_account_id: null })
    .eq("company_id", companyId)
    .eq("customer_account_id", accountId);
  if (error) throw error;
}

// Unbind a customer account from a tenant (G2) — the inverse of bind.
// Retention decision (recorded): unbind DELETES the `customer_accounts`
// row. The bookings stay: they are unlinked first (above) and remain
// as the business's booking history under the booking-time name/email.
// There is no tombstone, so after a delete the two paths report
// differently by design: the self path is idempotent (an already
// unbound caller gets `{ unbound: true, alreadyUnbound: true }`),
// while the owner path fails closed (`Customer account not found`) —
// an owner must never be told a never-existed / other-company account
// was "already unbound", which would confirm or deny nothing safely.
export const unbindCustomerAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        slug: z.string().min(1).max(80).optional(),
        accountId: z.string().uuid().optional(),
        email: z.string().email().max(254).optional(),
      })
      .refine((v) => v.slug || v.accountId || v.email, {
        message: "Provide a business slug or an account id/email.",
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const mode = unbindModeForInput(data);
    if (!mode) throw new Error("Provide a business slug or an account id/email.");

    // Rate limit: 10 unbinds / hour per (user, ip), mirroring bind.
    const ip =
      getRequestHeader("cf-connecting-ip") ??
      getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ??
      getRequestIP({ xForwardedFor: true }) ??
      "unknown";
    const { data: ok } = await context.supabase.rpc("check_rate_limit", {
      _bucket: "customer_unbind",
      _key: `${context.userId}|${ip}`,
      _limit: 10,
      _window_seconds: 3600,
    });
    if (ok === false) throw new Error("Too many unbind attempts. Please wait.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    if (mode === "self") {
      const { data: company } = await context.supabase
        .from("companies")
        .select("id")
        .eq("slug", data.slug as string)
        .maybeSingle();
      if (!company) throw new Error("Business not found");
      const { data: acct } = await context.supabase
        .from("customer_accounts")
        .select("id")
        .eq("user_id", context.userId)
        .eq("company_id", company.id)
        .maybeSingle();
      // Idempotent: nothing to unbind is a success, not an error.
      if (!acct?.id) return { unbound: true as const, alreadyUnbound: true as const };
      await clearCustomerAccountLinks(supabaseAdmin, company.id, acct.id);
      const { error } = await supabaseAdmin
        .from("customer_accounts")
        .delete()
        .eq("id", acct.id)
        .eq("company_id", company.id);
      if (error) throw error;
      return { unbound: true as const, accountId: acct.id as string };
    }

    // Owner path: company is server-resolved, never client-supplied, and
    // the account must exist inside that company — an other-company id
    // or email fails here, never unbinds across tenants.
    const companyId = await resolveCallerCompanyId(context.supabase, context.userId);
    await requireCompanyOwner(context.supabase, context.userId, companyId);
    let accountId: string | null = null;
    if (data.accountId) {
      const { data: acct } = await context.supabase
        .from("customer_accounts")
        .select("id")
        .eq("id", data.accountId)
        .eq("company_id", companyId)
        .maybeSingle();
      accountId = (acct?.id as string | undefined) ?? null;
    } else if (data.email) {
      const { data: acct } = await context.supabase
        .from("customer_accounts")
        .select("id")
        .eq("company_id", companyId)
        .ilike("email", data.email)
        .maybeSingle();
      accountId = (acct?.id as string | undefined) ?? null;
    }
    if (!accountId) throw new Error("Customer account not found");
    await clearCustomerAccountLinks(supabaseAdmin, companyId, accountId);
    const { error } = await supabaseAdmin
      .from("customer_accounts")
      .delete()
      .eq("id", accountId)
      .eq("company_id", companyId);
    if (error) throw error;
    return { unbound: true as const, accountId };
  });

/**
 * Returns whether the authenticated identity has at least one personal booking.
 * It is intentionally a tiny existence query for the workspace context switcher,
 * not a replacement for the account page's complete booking query.
 */
export const hasMyCustomerAppointmentContext = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const claims = context.claims as { email?: string } | null;
    // Verified email comes from the user record, not the JWT.
    const { email, emailVerified } = await resolveVerifiedEmail(context.supabase, claims?.email);
    const { data: accounts, error: accountsError } = await context.supabase
      .from("customer_accounts")
      .select("id")
      .eq("user_id", context.userId);
    if (accountsError) throw accountsError;

    const accountIds = (accounts ?? []).map((account) => account.id);
    // G8: two parameterized lookups, merged — never a string-interpolated
    // `.or()`. The email branch runs only on a verified email.
    if (!accountIds.length && !(email && emailVerified)) return false;
    const lookups = [];
    if (accountIds.length) {
      lookups.push(
        context.supabase
          .from("bookings")
          .select("id")
          .in("customer_account_id", accountIds)
          .limit(1),
      );
    }
    if (email && emailVerified) {
      lookups.push(
        context.supabase
          .from("bookings")
          .select("id")
          .ilike("customer_email", email)
          .limit(1),
      );
    }
    const results = await Promise.all(lookups);
    for (const result of results) {
      if (result.error) throw result.error;
    }
    return results.some((result) => (result.data?.length ?? 0) > 0);
  });
