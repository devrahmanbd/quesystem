/**
 * QUE Customers module round (2026-11-25) — G1/G2/G3/G4/G5/G8.
 *
 * Pure-function tests where possible (pagination, search, cursor,
 * unbind dispatch, identity-merge); source probes where the
 * createServerFn handler is not unit-runnable (same convention as
 * customers-privacy-phase01.test.ts). They never touch a live database.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  aggregateWorkspaceCustomers,
  type CustomerSourceRow,
  type WorkspaceCustomer,
} from "@/lib/customers";
import {
  decodeCustomersCursor,
  encodeCustomersCursor,
  MAX_LIST_BOOKING_ROWS,
  pageWorkspaceCustomers,
  searchWorkspaceCustomers,
} from "@/lib/customers.functions";
import { mergeCustomerBookingRows, unbindModeForInput } from "@/lib/customer.functions";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

const NOW = new Date("2026-11-25T12:00:00.000Z");

function row(partial: Partial<CustomerSourceRow> & { scheduled_at: string }): CustomerSourceRow {
  return {
    id: `booking-${partial.scheduled_at}-${partial.customer_email ?? partial.customer_name ?? "x"}`,
    customer_name: null,
    customer_email: null,
    customer_phone: null,
    customer_account_id: null,
    status: "confirmed",
    serviceName: "Consultation",
    staffName: "Staff A",
    ...partial,
  };
}

function fiveCustomers(): WorkspaceCustomer[] {
  return aggregateWorkspaceCustomers(
    [
      row({
        customer_name: "Mara Haddad",
        customer_email: "mara@example.com",
        customer_phone: "+1 555 0100",
        scheduled_at: "2026-11-20T14:00:00.000Z",
      }),
      row({
        customer_name: "Ruth Alvarez",
        customer_email: "ruth@example.com",
        scheduled_at: "2026-11-21T15:00:00.000Z",
      }),
      row({
        customer_name: "Felix Andrade",
        customer_email: "felix@example.com",
        scheduled_at: "2026-11-22T15:00:00.000Z",
      }),
      row({
        customer_name: "Noor Patel",
        customer_email: "noor@example.com",
        scheduled_at: "2026-11-23T15:00:00.000Z",
      }),
      row({
        customer_name: "Iris Chen",
        customer_email: "iris@example.com",
        scheduled_at: "2026-11-24T15:00:00.000Z",
      }),
    ],
    NOW,
  );
}

describe("G1 — listWorkspaceCustomers pagination / search / totals", () => {
  it("no-input call still works: no limit returns the whole list", () => {
    const customers = fiveCustomers();
    expect(customers).toHaveLength(5);
    const page = pageWorkspaceCustomers(customers, {});
    expect(page.customers).toHaveLength(5);
    expect(page.totalCustomers).toBe(5);
    expect(page.hasMore).toBe(false);
    expect(page.nextCursor).toBeNull();
  });

  it("pagination returns disjoint pages that union to the whole list", () => {
    const customers = fiveCustomers();
    const seen = new Set<string>();
    let cursor: string | null = null;
    let pages = 0;
    for (;;) {
      const page = pageWorkspaceCustomers(customers, { limit: 2, cursor });
      expect(page.totalCustomers).toBe(5);
      for (const customer of page.customers) {
        expect(seen.has(customer.key)).toBe(false);
        seen.add(customer.key);
      }
      pages += 1;
      if (!page.hasMore) {
        expect(page.nextCursor).toBeNull();
        break;
      }
      expect(page.nextCursor).not.toBeNull();
      cursor = page.nextCursor;
      expect(pages).toBeLessThan(10);
    }
    expect(pages).toBe(3);
    expect(seen.size).toBe(5);
  });

  it("offset paging is disjoint and agrees with cursor paging", () => {
    const customers = fiveCustomers();
    const first = pageWorkspaceCustomers(customers, { limit: 2, offset: 0 });
    const second = pageWorkspaceCustomers(customers, { limit: 2, offset: 2 });
    const third = pageWorkspaceCustomers(customers, { limit: 2, offset: 4 });
    expect(first.customers).toHaveLength(2);
    expect(second.customers).toHaveLength(2);
    expect(third.customers).toHaveLength(1);
    expect(third.hasMore).toBe(false);
    const keys = [...first.customers, ...second.customers, ...third.customers].map((c) => c.key);
    expect(new Set(keys).size).toBe(5);
    expect(keys).toEqual(customers.map((c) => c.key));
  });

  it("search narrows by name, email, and phone, case-insensitively", () => {
    const customers = fiveCustomers();
    expect(searchWorkspaceCustomers(customers, "MARA")).toHaveLength(1);
    expect(searchWorkspaceCustomers(customers, "mara")[0].email).toBe("mara@example.com");
    expect(searchWorkspaceCustomers(customers, "ruth@example.com")).toHaveLength(1);
    expect(searchWorkspaceCustomers(customers, "555 0100")).toHaveLength(1);
    expect(searchWorkspaceCustomers(customers, "example.com")).toHaveLength(5);
    expect(searchWorkspaceCustomers(customers, "nobody")).toHaveLength(0);
    expect(searchWorkspaceCustomers(customers, "")).toHaveLength(5);
    expect(searchWorkspaceCustomers(customers, undefined)).toHaveLength(5);
  });

  it("search composes with pagination: totals reflect the filtered list", () => {
    const customers = fiveCustomers();
    const filtered = searchWorkspaceCustomers(customers, "example.com");
    const page = pageWorkspaceCustomers(filtered, { limit: 2 });
    expect(page.totalCustomers).toBe(5);
    expect(page.hasMore).toBe(true);
    const narrowed = searchWorkspaceCustomers(customers, "mara");
    const single = pageWorkspaceCustomers(narrowed, { limit: 2 });
    expect(single.totalCustomers).toBe(1);
    expect(single.hasMore).toBe(false);
  });

  it("cursor round-trips and garbage cursors throw", () => {
    expect(decodeCustomersCursor(encodeCustomersCursor(0))).toBe(0);
    expect(decodeCustomersCursor(encodeCustomersCursor(42))).toBe(42);
    expect(() => decodeCustomersCursor("not-a-cursor!!")).toThrow("Invalid pagination cursor");
    expect(() => decodeCustomersCursor(encodeCustomersCursor(-1))).toThrow(
      "Invalid pagination cursor",
    );
    expect(() => pageWorkspaceCustomers(fiveCustomers(), { limit: 2, cursor: "junk" })).toThrow(
      "Invalid pagination cursor",
    );
  });

  it("the handler pins the G1 contract in source", () => {
    const source = read("src/lib/customers.functions.ts");
    // All-optional input: the dashboard's no-input list() keeps working.
    expect(source).toContain("limit: z.number().int().min(1).max(100).optional()");
    expect(source).toContain("offset: z.number().int().min(0).optional()");
    expect(source).toContain("cursor: z.string().min(1).max(64).optional()");
    expect(source).toContain("search: z.string().trim().min(1).max(120).optional()");
    expect(source).toContain("listWorkspaceCustomersInput.parse(d ?? {})");
    // True totals + surfaced truncation, not a silent cap.
    expect(source).toContain('count: "exact"');
    expect(source).toContain("totalCustomers");
    expect(source).toContain("truncated");
    expect(source).toContain(".range(");
    expect(source).not.toContain(".limit(500)");
    expect(source).toContain("MAX_LIST_BOOKING_ROWS");
    expect(MAX_LIST_BOOKING_ROWS).toBe(5000);
    // Mask-before-aggregation order is unchanged (Phase 01 invariant).
    const maskCall = source.indexOf("const maskedRows = maskBookingRowsForViewer(");
    const aggregateMap = source.indexOf(".map((row) => toSourceRow(");
    expect(maskCall).toBeGreaterThan(-1);
    expect(aggregateMap).toBeGreaterThan(-1);
    expect(maskCall).toBeLessThan(aggregateMap);
  });
});

describe("G2 — unbindCustomerAccount contract", () => {
  it("dispatches self vs owner by input, and rejects empty input", () => {
    expect(unbindModeForInput({ slug: "salon-a" })).toBe("self");
    expect(unbindModeForInput({ accountId: "00000000-0000-0000-0000-000000000001" })).toBe("owner");
    expect(unbindModeForInput({ email: "mara@example.com" })).toBe("owner");
    // accountId/email win over slug: self-unbind is by slug only.
    expect(
      unbindModeForInput({ slug: "salon-a", accountId: "00000000-0000-0000-0000-000000000001" }),
    ).toBe("owner");
    expect(unbindModeForInput({})).toBeNull();
    expect(unbindModeForInput({ slug: null, accountId: null, email: null })).toBeNull();
  });

  it("the handler pins the G2 contract in source", () => {
    const source = read("src/lib/customer.functions.ts");
    expect(source).toContain("export const unbindCustomerAccount");
    // Rate-limited like bind, on its own bucket.
    expect(source).toContain('\"customer_unbind\"');
    // Owner path: server-resolved company + owner-only gate.
    expect(source).toContain("resolveCallerCompanyId");
    expect(source).toContain("requireCompanyOwner");
    // Self path is idempotent; owner path fails closed on unknown accounts.
    expect(source).toContain("alreadyUnbound: true");
    expect(source).toContain("Customer account not found");
    // Clear bookings FIRST, then delete the row — inside the unbind fn.
    const fn = source.slice(source.indexOf("export const unbindCustomerAccount"));
    const clearCall = fn.indexOf("clearCustomerAccountLinks(supabaseAdmin");
    const deleteCall = fn.indexOf('.from("customer_accounts")\n        .delete()');
    expect(clearCall).toBeGreaterThan(-1);
    expect(deleteCall).toBeGreaterThan(-1);
    expect(clearCall).toBeLessThan(deleteCall);
    // The clear itself unlinks (never deletes) bookings, scoped to the company.
    expect(source).toContain(".update({ customer_account_id: null })");
    expect(source).toContain('.eq("company_id", companyId)');
    // Retention decision is recorded in the source.
    expect(source).toContain("Retention decision");
  });
});

describe("G3 — booking-time auto-link requires a verified email", () => {
  it("the auto-link block guards on a verified email resolved from the user record, same as the bind backfill", () => {
    // CORRECTION (gate-3 fix, 2026-11-25): the previous pin asserted the
    // guard read a verified-email claim from the JWT. The release gate
    // proved the GoTrue JWT never carries that claim, so the guard was
    // always false and auto-link never fired. Verification is now
    // resolved from the user record (resolveVerifiedEmail).
    const source = read("src/lib/booking.functions.ts");
    const block = source.slice(
      source.indexOf("let customerAccountId: string | null = null;"),
      source.indexOf("create_public_booking_serialized"),
    );
    expect(block).toContain("resolveVerifiedEmail");
    expect(block).not.toContain("email_verified");
    expect(block).toContain(
      "if (\n          userEmail &&\n          emailVerified &&\n          userEmail.toLowerCase() === data.customerEmail.toLowerCase()\n        ) {",
    );
    expect(block).not.toContain(
      "if (userEmail && userEmail.toLowerCase() === data.customerEmail.toLowerCase())",
    );
    // The claims email is only the fallback input to the resolver.
    expect(block).toContain("context.claims");
  });

  it("bind still re-runs the verified-email backfill on each call", () => {
    const source = read("src/lib/customer.functions.ts");
    const bind = source.slice(
      source.indexOf("export const bindCustomerAccount"),
      source.indexOf("export function unbindModeForInput"),
    );
    // CORRECTION (gate-3 fix): the guard reads the verification
    // resolved from the user record, not the JWT claim (which the token
    // never carries).
    expect(bind).toContain("resolveVerifiedEmail");
    expect(bind).toContain("if (emailVerified)");
    expect(bind).not.toContain("email_verified");
    expect(bind).toContain(".update({ customer_account_id: acct.id })");
  });
});

describe("G4 — listMyReviewableBookings mirrors the account-first identity pattern", () => {
  it("accounts first, email only when verified, no interpolated .or()", () => {
    const source = read("src/lib/reviews.functions.ts");
    const fn = source.slice(
      source.indexOf("export const listMyReviewableBookings"),
      source.indexOf("export const createReview"),
    );
    expect(fn).toContain('.from("customer_accounts")');
    // CORRECTION (gate-3 fix): verification is resolved from the user
    // record, not the JWT claim.
    expect(fn).toContain("resolveVerifiedEmail");
    expect(fn).not.toContain("email_verified");
    expect(fn).toContain("if (!acctIds.length && !(email && emailVerified)) return [];");
    expect(fn).toContain('.in("customer_account_id", acctIds)');
    expect(fn).toContain('.ilike("customer_email", email)');
    expect(fn).not.toContain("query.or(");
    expect(fn).not.toContain("customer_account_id.in.(");
    expect(fn).toContain("mergeCustomerBookingRows");
  });
});

describe("G5 — review mutation is owner-only; public list stays public", () => {
  it("updateReview resolves the review company, requires the owner, scopes the update", () => {
    const source = read("src/lib/reviews.functions.ts");
    const fn = source.slice(source.indexOf("export const updateReview"));
    expect(fn).toContain('.from("reviews")\n      .select("company_id")');
    expect(fn).toContain("requireCompanyOwner(context.supabase, context.userId, companyId)");
    expect(fn).toContain('.eq("id", data.id)\n      .eq("company_id", companyId)');
    expect(fn).toContain('throw new Error("Review not found")');
  });

  it("listCompanyReviews is operator-only (membership check) and listPublicReviews stays public", () => {
    const source = read("src/lib/reviews.functions.ts");
    const list = source.slice(
      source.indexOf("export const listCompanyReviews"),
      source.indexOf("export const updateReview"),
    );
    expect(list).toContain(
      "requireCompanyAccess(context.supabase, context.userId, data.companyId)",
    );
    const pub = source.slice(
      source.indexOf("export const listPublicReviews"),
      source.indexOf("export const listMyReviewableBookings"),
    );
    expect(pub).not.toContain("requireSupabaseAuth");
    expect(pub).not.toContain("requireCompanyAccess");
    expect(pub).not.toContain("requireCompanyOwner");
  });
});

describe("G8 — no string-interpolated .or() filters in the identity lookups", () => {
  it("customer.functions.ts uses a parameterized persisted account lookup", () => {
    const source = read("src/lib/customer.functions.ts");
    expect(source).not.toContain("query.or(");
    expect(source).not.toContain("customer_account_id.in.(");
    expect(source).not.toContain("customer_email.eq.${");
    expect(source).toContain(
      '.in(\n        "customer_account_id",\n        accounts.map((account) => account.id),\n      )',
    );
    expect(source).not.toContain('.ilike("customer_email"');
  });

  it("persona-context.functions.ts uses parameterized lookups + merge", () => {
    const source = read("src/lib/persona-context.functions.ts");
    expect(source).not.toContain("query.or(");
    expect(source).not.toContain("customer_account_id.in.(");
    expect(source).not.toContain("customer_email.eq.${");
    expect(source).toContain('.in("customer_account_id", accountIds)');
    expect(source).toContain("mergeCustomerBookingRows");
  });

  it("mergeCustomerBookingRows dedupes, orders, and caps", () => {
    const rows = [
      { id: "b1", scheduled_at: "2026-11-20T14:00:00.000Z" },
      { id: "b2", scheduled_at: "2026-11-22T14:00:00.000Z" },
      { id: "b1", scheduled_at: "2026-11-20T14:00:00.000Z" },
      { id: "b3", scheduled_at: "2026-11-21T14:00:00.000Z" },
    ];
    const merged = mergeCustomerBookingRows(rows);
    expect(merged.map((r) => r.id)).toEqual(["b2", "b3", "b1"]);
    expect(mergeCustomerBookingRows(rows, { direction: "asc" }).map((r) => r.id)).toEqual([
      "b1",
      "b3",
      "b2",
    ]);
    expect(mergeCustomerBookingRows(rows, { limit: 2 }).map((r) => r.id)).toEqual(["b2", "b3"]);
    expect(mergeCustomerBookingRows([null, undefined, { id: "b9" }]).map((r) => r.id)).toEqual([
      "b9",
    ]);
  });
});
