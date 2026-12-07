/**
 * Workspace Customers — server function.
 *
 * Contract 1.0.0 (2026-11-22 workspace redesign). One endpoint,
 * `listWorkspaceCustomers`, built only on what the backend genuinely returns:
 *
 * - Company resolution is `resolveCallerCompanyId` (owner or member), the
 *   same resolution `listMyBookings` uses.
 * - Authorization is the `can_view_booking_queue` RPC, the same check the
 *   bookings queue uses — owner and staff both hold `bookings.view`.
 * - Rows come from `bookings` only. `customer_accounts` is deliberately NOT
 *   read: its RLS restricts rows to the owning customer, so an operator list
 *   over it would return nothing (or, via a service-role bypass, would break
 *   the table's own privacy boundary). The wire therefore carries the
 *   `customer_account_id` FK presence only — never account profile fields.
 * - Staff scope: an owner (or super admin) sees the whole company; a staff
 *   member sees only customers from their own appointments (bookings whose
 *   `staff_id` is their `staff_members` row). A caller with the staff role
 *   but no staff row gets the governed `linked: false` envelope, mirroring
 *   the staff flow view — an honest state, never an empty list pretending
 *   to be complete.
 *
 * Ported to core/backend-integration 2026-11-24 from
 * design/workspace-redesign @ b6a49e77 (verbatim backend). The
 * dashboard.customers.tsx route was NOT ported: it imports the
 * design-only WorkspaceModuleHeader component and relies on
 * workspace-customers__* / workspace-module-* classes that exist
 * only in the design branch's dashboard-fixes.css additions, so the
 * route is follow-up for the frontend owner. Staff scoping here is
 * D7 by construction AND by masking: staff queries are filtered to
 * their own appointments' bookings and read through the service-role
 * projection with `maskBookingRowsForViewer` applied, mirroring
 * `listMyBookings` (Phase 01, 2026-11-24) — so they only ever receive
 * their own customers, and a non-own row is identity-less even if the
 * filter were ever dropped. The mask runs before aggregation: a masked
 * row carries neither name nor email, and `aggregateWorkspaceCustomers`
 * skips identity-less rows, so no phantom customer can surface. The
 * bookings read itself goes through `supabaseAdmin`, never the user
 * client — the user client is never the source of customer PII here.
 *
 * 2026-11-25 (Customers round, G1): the listing gained pagination,
 * search, and true totals. The envelope is additive — a no-input call
 * (the dashboard route's `list()`) still returns the whole list, now
 * with `totalCustomers`, the true `totalBookings` (`count: "exact"`,
 * not the fetched rows), and a `truncated` flag that says plainly
 * when the bookings safety cap cut the read short instead of silently
 * dropping customers past it. Pagination is over aggregated customers,
 * so `totalCustomers` is the distinct-customer count after the search
 * filter and before paging.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { resolveCallerCompanyId } from "./company-access";
import {
  aggregateWorkspaceCustomers,
  type CustomerSourceRow,
  type WorkspaceCustomer,
} from "./customers";
import { maskBookingRowsForViewer } from "./bookings.functions";
import { staffAssignmentOrFilter } from "./booking-assignment";

export const CUSTOMERS_ENDPOINT = "listWorkspaceCustomers" as const;

/** Bookings fetch page size for the chunked read below. */
const BOOKING_FETCH_PAGE_SIZE = 1000;
/**
 * Hard safety cap on the bookings read. Hitting it sets `truncated`
 * instead of silently dropping customers — the old silent 500-row
 * limit did exactly that. 5000 bookings is far above any single-company day
 * list the workspace renders; the flag, not the cap, is the contract.
 */
export const MAX_LIST_BOOKING_ROWS = 5000;

export type WorkspaceCustomersEnvelope =
  | {
      linked: true;
      /** "company" for owner/super admin, "own" for staff (own appointments only). */
      scope: "company" | "own";
      customers: WorkspaceCustomer[];
      /** True number of in-scope bookings (`count: "exact"`), not fetched rows. */
      totalBookings: number;
      /** Distinct customers after the search filter, before paging. */
      totalCustomers: number;
      /** True when the bookings read hit MAX_LIST_BOOKING_ROWS and more bookings exist. */
      truncated: boolean;
      /** True when another page exists (only meaningful when `limit` was given). */
      hasMore: boolean;
      /** Opaque cursor for the next page, or null when there is none. */
      nextCursor: string | null;
      fetchedAt: string;
    }
  | {
      linked: false;
      scope: "unlinked";
      customers: [];
      totalBookings: 0;
      totalCustomers: 0;
      truncated: false;
      hasMore: false;
      nextCursor: null;
      fetchedAt: string;
    };

export const listWorkspaceCustomersInput = z.object({
  /** Select the caller's own appointment history even when they also own the company. */
  ownOnly: z.boolean().optional(),
  /** Page size, 1–100. Omitted: return the whole (search-filtered) list. */
  limit: z.number().int().min(1).max(100).optional(),
  /** Zero-based offset into the (search-filtered) customer list. */
  offset: z.number().int().min(0).optional(),
  /** Opaque cursor from a previous page's `nextCursor`; wins over `offset`. */
  cursor: z.string().min(1).max(64).optional(),
  /** Case-insensitive substring match on name, email, or phone. */
  search: z.string().trim().min(1).max(120).optional(),
});
export type ListWorkspaceCustomersInput = z.infer<typeof listWorkspaceCustomersInput>;

/** Opaque cursor: base64url of `{"o": <offset>}`. */
export function encodeCustomersCursor(offset: number): string {
  return Buffer.from(JSON.stringify({ o: offset }), "utf8").toString("base64url");
}

/** Decodes a cursor from `encodeCustomersCursor`; throws on anything else. */
export function decodeCustomersCursor(cursor: string): number {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    const offset = (parsed as { o?: unknown } | null)?.o;
    if (typeof offset !== "number" || !Number.isInteger(offset) || offset < 0) {
      throw new Error("bad cursor");
    }
    return offset;
  } catch {
    throw new Error("Invalid pagination cursor");
  }
}

/** Server-side search: name, email, or phone contains the needle (case-insensitive). */
export function searchWorkspaceCustomers(
  customers: WorkspaceCustomer[],
  search?: string | null,
): WorkspaceCustomer[] {
  const needle = typeof search === "string" ? search.trim().toLowerCase() : "";
  if (!needle) return customers;
  return customers.filter(
    (customer) =>
      customer.displayName.toLowerCase().includes(needle) ||
      (customer.email ?? "").toLowerCase().includes(needle) ||
      (customer.phone ?? "").includes(needle),
  );
}

/**
 * Paginates an already-aggregated (and search-filtered) customer list.
 * No `limit` means the whole list from `start` — the no-input call's
 * behaviour. `cursor` wins over `offset` when both are given.
 */
export function pageWorkspaceCustomers(
  customers: WorkspaceCustomer[],
  input: { limit?: number; offset?: number; cursor?: string | null },
): {
  customers: WorkspaceCustomer[];
  totalCustomers: number;
  hasMore: boolean;
  nextCursor: string | null;
} {
  const totalCustomers = customers.length;
  const start = input.cursor ? decodeCustomersCursor(input.cursor) : (input.offset ?? 0);
  if (input.limit === undefined) {
    return { customers: customers.slice(start), totalCustomers, hasMore: false, nextCursor: null };
  }
  const page = customers.slice(start, start + input.limit);
  const nextOffset = start + page.length;
  const hasMore = nextOffset < totalCustomers;
  return {
    customers: page,
    totalCustomers,
    hasMore,
    nextCursor: hasMore ? encodeCustomersCursor(nextOffset) : null,
  };
}

const BOOKING_SELECT =
  "id, staff_id, customer_name, customer_email, customer_phone, customer_account_id, scheduled_at, status, service:services(name), staff:staff_members(display_name)";

function toSourceRow(row: Record<string, unknown>): CustomerSourceRow | null {
  if (typeof row.id !== "string" || typeof row.scheduled_at !== "string") return null;
  const service = row.service as { name?: unknown } | null;
  const staff = row.staff as { display_name?: unknown } | null;
  return {
    id: row.id,
    customer_name: typeof row.customer_name === "string" ? row.customer_name : null,
    customer_email: typeof row.customer_email === "string" ? row.customer_email : null,
    customer_phone: typeof row.customer_phone === "string" ? row.customer_phone : null,
    customer_account_id:
      typeof row.customer_account_id === "string" ? row.customer_account_id : null,
    scheduled_at: row.scheduled_at,
    status: typeof row.status === "string" ? row.status : "unknown",
    serviceName: typeof service?.name === "string" ? service.name : null,
    staffName: typeof staff?.display_name === "string" ? staff.display_name : null,
  };
}

export const listWorkspaceCustomers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => listWorkspaceCustomersInput.parse(d ?? {}))
  .handler(async ({ data, context }): Promise<WorkspaceCustomersEnvelope> => {
    const fetchedAt = new Date().toISOString();
    const companyId = await resolveCallerCompanyId(context.supabase, context.userId);

    const { data: canView, error: authorizationError } = await context.supabase.rpc(
      "can_view_booking_queue",
      { _company_id: companyId },
    );
    if (authorizationError) throw new Error("BOOKING_OPERATIONS_UNAVAILABLE");
    if (!canView) throw new Error("BOOKING_TRANSITION_FORBIDDEN");

    // Scope: owner or super admin sees the company; anyone else must resolve
    // to a staff row and sees only their own appointments' customers.
    const [{ data: owned }, { data: isSuperAdmin }] = await Promise.all([
      context.supabase
        .from("companies")
        .select("id")
        .eq("id", companyId)
        .eq("owner_id", context.userId)
        .maybeSingle(),
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "super_admin" }),
    ]);
    let scope: "company" | "own" = "company";
    let staffId: string | null = null;
    if (data.ownOnly || (!owned && isSuperAdmin !== true)) {
      const { data: staffRow, error: staffError } = await context.supabase
        .from("staff_members")
        .select("id")
        .eq("company_id", companyId)
        .eq("user_id", context.userId)
        .maybeSingle();
      if (staffError) throw new Error("BOOKING_OPERATIONS_UNAVAILABLE");
      if (!staffRow?.id) {
        return {
          linked: false,
          scope: "unlinked",
          customers: [],
          totalBookings: 0,
          totalCustomers: 0,
          truncated: false,
          hasMore: false,
          nextCursor: null,
          fetchedAt,
        };
      }
      scope = "own";
      staffId = String(staffRow.id);
    }

    // Phase 01: the bookings read goes through the service-role client,
    // mirroring listMyBookings — the user client is never the source of
    // customer PII here. The staff_id filter is kept so the result set
    // is identical; the mask below is the fail-closed layer underneath
    // it. Only the projected, viewer-masked rows leave this function.
    //
    // G1: the read is chunked (`.range()`) with `count: "exact"` on the
    // first page, so `totalBookings` is the true in-scope count. The
    // old silent 500-row limit is gone: if the safety cap cuts the
    // read short, `truncated` says so instead of dropping customers.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const fetchedRows: Record<string, unknown>[] = [];
    let totalBookings: number | null = null;
    let from = 0;
    while (fetchedRows.length < MAX_LIST_BOOKING_ROWS) {
      const pageSize = Math.min(
        BOOKING_FETCH_PAGE_SIZE,
        MAX_LIST_BOOKING_ROWS - fetchedRows.length,
      );
      let pageQuery = supabaseAdmin
        .from("bookings")
        .select(BOOKING_SELECT, { count: "exact" })
        .eq("company_id", companyId)
        .order("scheduled_at", { ascending: false })
        .range(from, from + pageSize - 1);
      if (scope === "own" && staffId)
        // Complete assignment model, matching the mask below: a staff
        // member's own scope covers bookings they serve as a secondary
        // assignee too, not only primaries.
        pageQuery = pageQuery.or(staffAssignmentOrFilter(staffId));
      const { data: pageRows, error, count } = await pageQuery;
      if (error) throw error;
      if (totalBookings === null) totalBookings = count ?? null;
      const page = (pageRows ?? []) as Record<string, unknown>[];
      fetchedRows.push(...page);
      from += page.length;
      if (page.length < pageSize) break;
    }
    if (totalBookings === null) totalBookings = fetchedRows.length;
    const truncated = totalBookings > fetchedRows.length;

    // Mask BEFORE aggregation: a masked row carries neither name nor
    // email, and aggregateWorkspaceCustomers skips identity-less rows,
    // so a non-own customer can never surface as a phantom entry even
    // if the filter above were ever dropped.
    type MaskableBookingRow = {
      staff_id?: string | null;
      customer_name?: string | null;
      customer_email?: string | null;
      customer_phone?: string | null;
      question_answers?: unknown;
    };
    const maskedRows = maskBookingRowsForViewer(
      fetchedRows as MaskableBookingRow[],
      scope,
      staffId,
    );
    const sourceRows = maskedRows
      .map((row) => toSourceRow(row as Record<string, unknown>))
      .filter((row): row is CustomerSourceRow => row !== null);
    const allCustomers = aggregateWorkspaceCustomers(sourceRows, new Date());
    const searched = searchWorkspaceCustomers(allCustomers, data.search);
    const page = pageWorkspaceCustomers(searched, {
      limit: data.limit,
      offset: data.offset,
      cursor: data.cursor,
    });
    return {
      linked: true,
      scope,
      customers: page.customers,
      totalBookings,
      totalCustomers: page.totalCustomers,
      truncated,
      hasMore: page.hasMore,
      nextCursor: page.nextCursor,
      fetchedAt,
    };
  });
