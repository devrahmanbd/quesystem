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

 * Ported to core/backend-integration 2026-11-24 from
 * design/workspace-redesign @ b6a49e77 (verbatim backend). The
 * dashboard.customers.tsx route was NOT ported: it imports the
 * design-only WorkspaceModuleHeader component and relies on
 * workspace-customers__* / workspace-module-* classes that exist
 * only in the design branch's dashboard-fixes.css additions, so the
 * route is follow-up for the frontend owner. Staff scoping here is
 * D7 by construction: staff queries are filtered to their own
 * appointments' bookings, so they only ever receive their own
 * customers.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { resolveCallerCompanyId } from "./company-access";
import {
  aggregateWorkspaceCustomers,
  type CustomerSourceRow,
  type WorkspaceCustomer,
} from "./customers";

export const CUSTOMERS_ENDPOINT = "listWorkspaceCustomers" as const;

export type WorkspaceCustomersEnvelope =
  | {
      linked: true;
      /** "company" for owner/super admin, "own" for staff (own appointments only). */
      scope: "company" | "own";
      customers: WorkspaceCustomer[];
      totalBookings: number;
      fetchedAt: string;
    }
  | {
      linked: false;
      scope: "unlinked";
      customers: [];
      totalBookings: 0;
      fetchedAt: string;
    };

const BOOKING_SELECT =
  "id, customer_name, customer_email, customer_phone, customer_account_id, scheduled_at, status, service:services(name), staff:staff_members(display_name)";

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
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<WorkspaceCustomersEnvelope> => {
    const fetchedAt = new Date().toISOString();
    const companyId = await resolveCallerCompanyId(context.supabase, context.userId);

    const { data: canView, error: authorizationError } = await (context.supabase as any).rpc(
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
    if (!owned && isSuperAdmin !== true) {
      const { data: staffRow, error: staffError } = await context.supabase
        .from("staff_members")
        .select("id")
        .eq("company_id", companyId)
        .eq("user_id", context.userId)
        .maybeSingle();
      if (staffError) throw new Error("BOOKING_OPERATIONS_UNAVAILABLE");
      if (!staffRow?.id) {
        return { linked: false, scope: "unlinked", customers: [], totalBookings: 0, fetchedAt };
      }
      scope = "own";
      staffId = String(staffRow.id);
    }

    let query = context.supabase
      .from("bookings")
      .select(BOOKING_SELECT)
      .eq("company_id", companyId)
      .order("scheduled_at", { ascending: false })
      .limit(500);
    if (scope === "own" && staffId) query = query.eq("staff_id", staffId);
    const { data: rows, error } = await query;
    if (error) throw error;

    const sourceRows = (rows ?? [])
      .map((row) => toSourceRow(row as Record<string, unknown>))
      .filter((row): row is CustomerSourceRow => row !== null);
    return {
      linked: true,
      scope,
      customers: aggregateWorkspaceCustomers(sourceRows, new Date()),
      totalBookings: sourceRows.length,
      fetchedAt,
    };
  });
