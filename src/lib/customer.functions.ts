import { createServerFn } from "@tanstack/react-start";
import { getRequestIP, getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Customer-facing: list bookings the authenticated user owns via
// customer_account_id (preferred) with a fallback to verified-email match.
export const listMyCustomerBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const claims = context.claims as { email?: string; email_verified?: boolean } | null;
    const email = claims?.email;
    const select =
      "id, scheduled_at, duration_minutes, status, notes, customer_name, customer_email, company:companies(name, slug), service:services(name, duration_minutes), staff:staff_members(display_name)";

    // accounts the user owns
    const { data: accts } = await context.supabase
      .from("customer_accounts")
      .select("id")
      .eq("user_id", context.userId);
    const acctIds = (accts ?? []).map((a) => a.id);

    let query = context.supabase.from("bookings").select(select);
    if (acctIds.length && email && claims?.email_verified) {
      query = query.or(`customer_account_id.in.(${acctIds.join(",")}),customer_email.eq.${email}`);
    } else if (acctIds.length) {
      query = query.in("customer_account_id", acctIds);
    } else if (email && claims?.email_verified) {
      query = query.eq("customer_email", email);
    } else {
      return [];
    }
    const { data, error } = await query.order("scheduled_at", { ascending: false }).limit(200);
    if (error) throw error;
    return data ?? [];
  });

// Bind the signed-in user to a tenant as a customer.
// Security:
//  - Rate-limited per (user, ip) to deflect signup abuse.
//  - Refuses to mint a customer_accounts row if the user already has a
//    privileged role (super_admin/owner/staff) for that company.
//  - On first bind with a verified email, backfills customer_account_id on
//    any historical bookings made with the same email so future portal
//    reads use the account FK, not raw email matching.
export const bindCustomerAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ slug: z.string().min(1).max(80) }).parse(d))
  .handler(async ({ data, context }) => {
    const claims = context.claims as { email?: string; email_verified?: boolean } | null;
    const email = claims?.email;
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
    if (claims?.email_verified) {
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
 * Returns whether the authenticated identity has at least one personal booking.
 * It is intentionally a tiny existence query for the workspace context switcher,
 * not a replacement for the account page's complete booking query.
 */
export const hasMyCustomerAppointmentContext = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const claims = context.claims as { email?: string; email_verified?: boolean } | null;
    const email = claims?.email;
    const { data: accounts, error: accountsError } = await context.supabase
      .from("customer_accounts")
      .select("id")
      .eq("user_id", context.userId);
    if (accountsError) throw accountsError;

    const accountIds = (accounts ?? []).map((account) => account.id);
    let query = context.supabase.from("bookings").select("id").limit(1);
    if (accountIds.length && email && claims?.email_verified) {
      query = query.or(
        `customer_account_id.in.(${accountIds.join(",")}),customer_email.eq.${email}`,
      );
    } else if (accountIds.length) {
      query = query.in("customer_account_id", accountIds);
    } else if (email && claims?.email_verified) {
      query = query.eq("customer_email", email);
    } else {
      return false;
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data?.length ?? 0) > 0;
  });
