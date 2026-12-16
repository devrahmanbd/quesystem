import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { bookingAccountError, parseCustomerBookingSnapshot } from "./customer-booking-account";
import { trustedClientIp } from "@/lib/rate-limit.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCompanyOwner, resolveCallerCompanyId } from "./company-access";
import { resolveVerifiedEmail } from "./verified-email";
import type { Database } from "@/integrations/supabase/types";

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

// ── Customer bind/unbind rate limiting (WS17) ──────────────────────────
// `check_rate_limit` is SECURITY DEFINER with EXECUTE granted to
// service_role ONLY (WS13 §4 + ABUSE-3: PUBLIC/anon/authenticated are
// denied). The bind/unbind handlers previously called it through the
// caller's AUTHENTICATED user client (`context.supabase`), so every call
// failed permission-denied — and because the returned error was never
// inspected (`const { data: ok } = ...`, `ok === false` is false for the
// null data of a failed call), the limit was silently unenforced
// (fail-open). The calls now run through the privileged admin client,
// following the established auth-path pattern (evaluateAuthRateLimit in
// auth-protection.functions.ts), and fail CLOSED: an RPC failure denies
// the operation with a clear error instead of waving it through.
// Bucket names and limits are preserved EXACTLY from the original code.
export const CUSTOMER_BIND_RATE_LIMIT = {
  bucket: "customer_signup",
  limit: 10,
  windowSeconds: 3600,
  deniedMessage: "Too many sign-up attempts. Please wait.",
} as const;

export const CUSTOMER_UNBIND_RATE_LIMIT = {
  bucket: "customer_unbind",
  limit: 10,
  windowSeconds: 3600,
  deniedMessage: "Too many unbind attempts. Please wait.",
} as const;

export type CustomerRateLimitRpc = (
  bucket: string,
  key: string,
  limit: number,
  windowSeconds: number,
) => Promise<boolean>;

export type CustomerRateLimitDecision = { allowed: true } | { allowed: false; message: string };

/**
 * Pure decision core for the bind/unbind rate limit, driven by an
 * injected RPC so the semantics are unit-testable (same shape as
 * evaluateAuthRateLimit). The key is built HERE as
 * `${userId}|${ip}`: `userId` is the acting user's identity resolved
 * server-side from the authenticated session by the auth middleware,
 * and `ip` comes from trusted-proxy resolution (trustedClientIp) —
 * never from a client-supplied input field, and no longer from the raw
 * `cf-connecting-ip` / `x-forwarded-for` headers the old code trusted
 * verbatim (a client can set those freely wherever a trusted proxy
 * does not strip them, which would let it rotate its own rate-limit
 * key at will). Fail-closed: if the RPC throws, the operation is
 * denied.
 */
export async function evaluateCustomerRateLimit(opts: {
  config: {
    bucket: string;
    limit: number;
    windowSeconds: number;
    deniedMessage: string;
  };
  userId: string;
  ip: string;
  rpc: CustomerRateLimitRpc;
}): Promise<CustomerRateLimitDecision> {
  try {
    const ok = await opts.rpc(
      opts.config.bucket,
      `${opts.userId}|${opts.ip}`,
      opts.config.limit,
      opts.config.windowSeconds,
    );
    if (!ok) return { allowed: false, message: opts.config.deniedMessage };
    return { allowed: true };
  } catch {
    return {
      allowed: false,
      message: "Rate limit check unavailable. Please try again shortly.",
    };
  }
}

/**
 * Handler-side enforcement: invokes `check_rate_limit` through the
 * service-role admin client (the only role holding EXECUTE) and throws
 * the decision's message when the operation is denied — including on
 * RPC failure (fail-closed).
 */
async function enforceCustomerRateLimit(
  config: typeof CUSTOMER_BIND_RATE_LIMIT | typeof CUSTOMER_UNBIND_RATE_LIMIT,
  userId: string,
): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const ip = await trustedClientIp();
  const decision = await evaluateCustomerRateLimit({
    config,
    userId,
    ip,
    rpc: async (bucket, key, limit, windowSeconds) => {
      const { data: ok, error } = await supabaseAdmin.rpc("check_rate_limit", {
        _bucket: bucket,
        _key: key,
        _limit: limit,
        _window_seconds: windowSeconds,
      });
      if (error) {
        console.error("customer rate limit rpc failed — failing closed", error);
        throw error;
      }
      return Boolean(ok);
    },
  });
  if (!decision.allowed) throw new Error(decision.message);
}

// ── Durable self-unlink (WS1d / finding F-Q1-1) ──────────────────────
// Unbind deletes the customer_accounts row; without a tombstone, the
// login page's automatic bind on the next sign-in silently recreated
// the link and the verified-email fallback in the read handlers below
// re-surfaced the history — self-unlink was not a durable boundary.
// The tombstone lives in `customer_link_suppressions` (migration
// 20261204120000), written by BOTH unbind paths and consulted by bind
// and by the wallet reads. Only an explicit re-link (bind called with
// `relink: true`) clears it. All access goes through the service-role
// client: the table has no anon/authenticated surface at all.

/** Pure gate for bind: a suppressed (company, user) pair blocks the
 *  automatic re-bind unless the caller explicitly re-links. */
export function bindGateForSuppression(
  suppressed: boolean,
  relink?: boolean,
): "proceed" | "blocked_unlinked" {
  return suppressed && !relink ? "blocked_unlinked" : "proceed";
}

/** PostgREST `in` list for the suppressed-company exclusion, or null
 *  when nothing is suppressed. Ids come from our own table (server-side
 *  uuids), never from client input. */
export function suppressedCompanyFilter(ids: ReadonlySet<string>): string | null {
  if (ids.size === 0) return null;
  return `(${[...ids].join(",")})`;
}

async function loadSuppressedCompanyIds(
  admin: SupabaseClient<Database>,
  userId: string,
): Promise<Set<string>> {
  const { data, error } = await admin
    .from("customer_link_suppressions" as never)
    .select("company_id")
    .eq("user_id", userId);
  if (error) throw error;
  // customer_link_suppressions is absent from the generated Tables
  // union (stale generated types); the select returns company_id.
  return new Set(
    ((data ?? []) as unknown as Array<{ company_id: string }>).map((r) => r.company_id),
  );
}

async function isLinkSuppressed(
  admin: SupabaseClient<Database>,
  companyId: string,
  userId: string,
): Promise<boolean> {
  const { data, error } = await admin
    .from("customer_link_suppressions" as never)
    .select("id")
    .eq("company_id", companyId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return !!data;
}

async function recordLinkSuppression(
  admin: SupabaseClient<Database>,
  companyId: string,
  userId: string,
  email: string | null,
): Promise<void> {
  const { error } = await admin.from("customer_link_suppressions" as never).upsert(
    // Table absent from generated types; the payload matches its
    // columns (company_id, user_id, email).
    { company_id: companyId, user_id: userId, email } as never,
    { onConflict: "company_id,user_id" },
  );
  if (error) throw error;
}

async function clearLinkSuppression(
  admin: SupabaseClient<Database>,
  companyId: string,
  userId: string,
): Promise<void> {
  const { error } = await admin
    .from("customer_link_suppressions" as never)
    .delete()
    .eq("company_id", companyId)
    .eq("user_id", userId);
  if (error) throw error;
}

export const listMyCustomerBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { data: accounts, error: accountsError } = await context.supabase
      .from("customer_accounts")
      .select("id")
      .eq("user_id", context.userId);
    if (accountsError) throw accountsError;
    if (!accounts?.length) return [];

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const suppressedFilter = suppressedCompanyFilter(
      await loadSuppressedCompanyIds(supabaseAdmin, context.userId),
    );
    let query = context.supabase
      .from("bookings")
      .select(MY_CUSTOMER_BOOKINGS_SELECT)
      .in(
        "customer_account_id",
        accounts.map((account) => account.id),
      );
    if (suppressedFilter) {
      query = query.not("company_id", "in", suppressedFilter);
    }
    const { data, error } = await query.order("scheduled_at", { ascending: false }).limit(200);
    if (error) throw error;
    return ((data ?? []) as unknown as MyCustomerBookingSelectRow[]).map(
      flattenMyCustomerBookingRow,
    );
  });

const bookingActionFields = z.object({
  slug: z.string().min(1).max(80),
  bookingId: z.string().uuid(),
  expectedVersion: z.number().int().positive().max(2147483647),
});

const customerBookingChange = z.discriminatedUnion("action", [
  bookingActionFields.extend({ action: z.literal("confirm") }).strict(),
  bookingActionFields
    .extend({
      action: z.literal("cancel"),
      reason: z.string().trim().min(3).max(500),
    })
    .strict(),
  bookingActionFields
    .extend({
      action: z.literal("reschedule"),
      scheduledAt: z.string().datetime({ offset: true }),
    })
    .strict(),
]);

export const changeCustomerBooking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => customerBookingChange.parse(input))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await (context.supabase as SupabaseClient).rpc(
      "change_customer_account_booking",
      {
        _slug: data.slug,
        _booking_id: data.bookingId,
        _expected_version: data.expectedVersion,
        _action: data.action,
        _scheduled_at: data.action === "reschedule" ? data.scheduledAt : null,
        _reason: data.action === "cancel" ? data.reason : null,
      },
    );
    if (error) return { ok: false as const, ...bookingAccountError(error.code) };
    const booking = parseCustomerBookingSnapshot(result);

    if (data.action === "reschedule") {
      try {
        const { replanReminderWaves } = await import("@/lib/reminder-orchestration");
        await replanReminderWaves(booking.id);
      } catch {
        console.error("[customer account] reminder replanning failed", booking.id);
      }
    }
    return { ok: true as const, booking };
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
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) =>
    z
      .object({
        slug: z.string().min(1).max(80),
        // WS1d: an explicit, intentional re-link after a prior unlink.
        // The login page's automatic bind never sets this; only a
        // deliberate re-link action may clear a link suppression.
        relink: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const claims = context.claims as { email?: string } | null;
    // Verified email comes from the user record, not the JWT.
    const { email, emailVerified } = await resolveVerifiedEmail(context.supabase, claims?.email);
    if (!email) throw new Error("Email required");

    // Rate limit: 10 binds / hour per (user, ip) — enforced through the
    // service-role admin client, fail-closed (WS17; see
    // evaluateCustomerRateLimit above).
    await enforceCustomerRateLimit(CUSTOMER_BIND_RATE_LIMIT, context.userId);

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

    // WS1d: a prior unlink is durable. The automatic bind (login page,
    // every sign-in) must not silently recreate a link the customer
    // deliberately removed; only an explicit re-link may.
    const { supabaseAdmin: bindAdmin } = await import("@/integrations/supabase/client.server");
    const suppressed = await isLinkSuppressed(bindAdmin, company.id, context.userId);
    if (bindGateForSuppression(suppressed, data.relink) === "blocked_unlinked") {
      return { bound: false as const, reason: "unlinked" as const };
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

    // WS1d: an explicit re-link that reached this point has fully
    // re-associated the account (row + backfill above) — clear the
    // suppression so the link behaves as a first-class link again.
    if (suppressed) {
      await clearLinkSuppression(bindAdmin, company.id, context.userId);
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
  admin: SupabaseClient<Database>,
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
// After a delete the two paths report differently by design: the self
// path is idempotent (an already unbound caller gets
// `{ unbound: true, alreadyUnbound: true }`), while the owner path
// fails closed (`Customer account not found`) — an owner must never be
// told a never-existed / other-company account was "already unbound",
// which would confirm or deny nothing safely.
// WS1d (F-Q1-1): unbind now ALSO writes a `customer_link_suppressions`
// tombstone for the (company, user) pair. The original no-tombstone
// design made self-unlink non-durable — the login page's automatic
// bind recreated the link and backfilled the history at the next
// sign-in. The tombstone makes the unlink stick until the customer
// explicitly re-links.
export const unbindCustomerAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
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

    // Rate limit: 10 unbinds / hour per (user, ip), mirroring bind —
    // enforced through the service-role admin client, fail-closed
    // (WS17; see evaluateCustomerRateLimit above).
    await enforceCustomerRateLimit(CUSTOMER_UNBIND_RATE_LIMIT, context.userId);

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
        .select("id, email")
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
      // WS1d: tombstone the unlink so the login page's automatic bind
      // cannot silently undo it at the next sign-in.
      await recordLinkSuppression(supabaseAdmin, company.id, context.userId, acct.email ?? null);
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
    // WS1d: capture the account's identity before the delete so the
    // unlink leaves the same durable tombstone the self path writes —
    // an owner-initiated unlink must not be silently undone by the
    // customer's next login bind either.
    const { data: acctRow } = await supabaseAdmin
      .from("customer_accounts")
      .select("user_id, email")
      .eq("id", accountId)
      .eq("company_id", companyId)
      .maybeSingle();
    await clearCustomerAccountLinks(supabaseAdmin, companyId, accountId);
    const { error } = await supabaseAdmin
      .from("customer_accounts")
      .delete()
      .eq("id", accountId)
      .eq("company_id", companyId);
    if (error) throw error;
    if (acctRow?.user_id) {
      await recordLinkSuppression(
        supabaseAdmin,
        companyId,
        acctRow.user_id as string,
        (acctRow.email as string | null) ?? null,
      );
    }
    return { unbound: true as const, accountId };
  });

/**
 * Returns whether the authenticated identity has at least one personal booking.
 * It is intentionally a tiny existence query for the workspace context switcher,
 * not a replacement for the account page's complete booking query.
 */
export const hasMyCustomerAppointmentContext = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { data: accounts, error: accountsError } = await context.supabase
      .from("customer_accounts")
      .select("id")
      .eq("user_id", context.userId);
    if (accountsError) throw accountsError;
    if (!accounts?.length) return false;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const suppressedFilter = suppressedCompanyFilter(
      await loadSuppressedCompanyIds(supabaseAdmin, context.userId),
    );
    let query = context.supabase
      .from("bookings")
      .select("id")
      .in(
        "customer_account_id",
        accounts.map((account) => account.id),
      );
    if (suppressedFilter) {
      query = query.not("company_id", "in", suppressedFilter);
    }
    const { data, error } = await query.limit(1);
    if (error) throw error;
    return Boolean(data?.length);
  });
