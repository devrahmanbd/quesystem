/**
 * Bookings privacy boundary — static probes for the 2026-11-24 Core
 * backend privacy work (decision A: "bookings staff read" is the D7
 * mechanism and is NOT dropped by migration 20261124000000).
 *
 * These tests read the actual sources and pin, per read/write path,
 * which Supabase client is used and which columns/tokens may travel.
 * A silently reverted projection or reroute fails the build here.
 * They never touch a live database.
 */
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { STAFF_ASSIGNED_BOOKING_SELECT } from "@/lib/staff-portal.functions";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

describe("staff-portal booking projection (A6)", () => {
  it("selects an explicit display-only column list, never *", () => {
    expect(STAFF_ASSIGNED_BOOKING_SELECT).not.toContain("*");
    expect(STAFF_ASSIGNED_BOOKING_SELECT).toContain("operation_version");
    expect(STAFF_ASSIGNED_BOOKING_SELECT).toContain("customer_name");
    expect(STAFF_ASSIGNED_BOOKING_SELECT).toContain("scheduled_at");
    expect(STAFF_ASSIGNED_BOOKING_SELECT).toContain("status");
  });

  it("never selects management_token or payment/secret columns", () => {
    for (const forbidden of [
      "management_token",
      "stripe_session_id",
      "stripe_payment_intent",
      "idempotency_key",
      "question_answers",
      "customer_account_id",
      "google_event_id",
      "meeting_url",
    ]) {
      expect(STAFF_ASSIGNED_BOOKING_SELECT).not.toContain(forbidden);
    }
  });

  it("listMyAssignedBookings uses that projection, not select(*)", () => {
    const source = read("src/lib/staff-portal.functions.ts");
    expect(source).toContain("STAFF_ASSIGNED_BOOKING_SELECT");
    expect(source).not.toMatch(/\.from\("bookings"\)\s*\n\s*\.select\("\*"/);
  });
});

describe("staff status update reroute (A20)", () => {
  it("has no direct bookings table update anywhere in the staff portal", () => {
    const source = read("src/lib/staff-portal.functions.ts");
    expect(source).not.toMatch(/\.from\("bookings"\)\s*\n\s*\.update/);
    expect(source).not.toContain('.from("bookings")\n      .update');
  });

  it("routes non-cancel statuses through transition_booking_for_operator", () => {
    const source = read("src/lib/staff-portal.functions.ts");
    expect(source).toContain('"transition_booking_for_operator"');
    expect(source).toContain("_expected_version: data.expectedVersion");
    expect(source).toContain("_operation_id: operationId");
  });

  it("routes cancellations through the dedicated cancel RPC, not the generic one", () => {
    const source = read("src/lib/staff-portal.functions.ts");
    expect(source).toContain('"cancel_booking_for_authorized_operator"');
    expect(source).toContain("STAFF_PORTAL_DEFAULT_CANCEL_REASON");
  });

  it("verifies own-assignment before calling either RPC", () => {
    const source = read("src/lib/staff-portal.functions.ts");
    // muse-frontend Slice B (2026-12-02): the pre-check now selects the
    // assignment columns and applies the complete assignment model
    // (primary staff_id OR membership in assigned_staff_ids) via
    // isBookingAssignedToStaff. The primary-only select/eq shape is
    // superseded: it denied secondary assignees the RPC path entirely.
    expect(source).toMatch(
      /\.from\("bookings"\)\s*\n\s*\.select\("id, staff_id, assigned_staff_ids"\)/,
    );
    expect(source).toContain("isBookingAssignedToStaff(owned, staff.id)");
  });

  it("the staff page passes each row's operation_version to the update", () => {
    const page = read("src/routes/_authenticated/staff_.bookings.tsx");
    expect(page).toContain("expectedVersion: b.operation_version");
    expect(page).toContain("operationId: crypto.randomUUID()");
  });
});

describe("customer portal booking list", () => {
  it("selects an explicit display-only projection, never * or the token", () => {
    const page = read("src/routes/u.$slug.account.tsx");
    expect(page).toContain("readCustomerBookingHistory(\n        supabase,\n        slug,");
    expect(page).not.toContain('.from("bookings")');
    expect(page).not.toContain("b.management_token");
    expect(page).not.toMatch(/\.from\("bookings"\)\s*\n\s*\.select\("\*"/);
  });
});

describe("bindCustomerAccount backfill", () => {
  const bindSlice = () => {
    const source = read("src/lib/customer.functions.ts");
    const start = source.indexOf("export const bindCustomerAccount");
    const end = source.indexOf("export const", start + 10);
    return source.slice(start, end === -1 ? undefined : end);
  };

  it("runs the backfill through the service-role client, with the verified-email guard", () => {
    const slice = bindSlice();
    // CORRECTION (gate-3 fix): the backfill guard reads the verification
    // resolved from the user record, not the JWT claim.
    expect(slice).toContain("resolveVerifiedEmail");
    expect(slice).toContain("if (emailVerified)");
    expect(slice).not.toContain("email_verified");
    expect(slice).toMatch(
      /supabaseAdmin\s*\n\s*\.from\("bookings"\)\s*\n\s*\.update\(\{ customer_account_id/,
    );
  });

  it("no longer performs a silent user-client bookings update", () => {
    const slice = bindSlice();
    expect(slice).not.toMatch(/context\.supabase\s*\n\s*\.from\("bookings"\)\s*\n\s*\.update/);
    expect(slice).toContain("backfillError");
  });
});

describe("migration 20261124000000 policy set (decision A)", () => {
  const migration = () =>
    read("supabase/migrations/20261124000000_bookings_staff_customer_privacy.sql");

  it("drops the operator read policy and creates the owner raw read policy", () => {
    expect(migration()).toContain('DROP POLICY IF EXISTS "bookings operator read with permission"');
    expect(migration()).toContain('CREATE POLICY "bookings owner raw read"');
  });

  it("does NOT drop the surviving bookings staff read policy", () => {
    expect(migration()).not.toContain('DROP POLICY IF EXISTS "bookings staff read"');
    expect(migration()).toContain("bookings staff read");
  });

  it("the staff read policy still exists in the chain with its own-appointment predicate", () => {
    const recreated = read(
      "supabase/migrations/20260728092159_8ff8388f-e9c8-4822-a13d-121a800e5a82.sql",
    );
    expect(recreated).toContain('create policy "bookings staff read" on public.bookings');
    expect(recreated).toContain("s.id = bookings.staff_id and s.user_id = auth.uid()");
  });
});

describe("C5: booking_round_robin_staff / booking_team_has_clash are SECURITY DEFINER", () => {
  const file = "supabase/migrations/20260627033500_public_booking_rls_rpc.sql";

  it("both RPCs are defined SECURITY DEFINER in the 20260627 RPC migration", () => {
    const source = read(file);
    const roundRobin = source.slice(source.indexOf("booking_round_robin_staff"));
    expect(roundRobin.slice(0, 400)).toContain("SECURITY DEFINER");
    const clash = source.slice(source.indexOf("booking_team_has_clash"));
    expect(clash.slice(0, 400)).toContain("SECURITY DEFINER");
  });

  it("no other migration redefines either RPC", () => {
    const dir = resolve(ROOT, "supabase/migrations");
    const definers = readdirSync(dir).filter((name) => {
      if (!name.endsWith(".sql")) return false;
      if (name === "20260627033500_public_booking_rls_rpc.sql") return false;
      const text = readFileSync(resolve(dir, name), "utf8");
      return [
        "CREATE FUNCTION public.booking_round_robin_staff(",
        "CREATE OR REPLACE FUNCTION public.booking_round_robin_staff(",
        "CREATE FUNCTION public.booking_team_has_clash(",
        "CREATE OR REPLACE FUNCTION public.booking_team_has_clash(",
      ].some((definition) => text.includes(definition));
    });
    expect(definers).toEqual([]);
  });
});

describe("which client each bookings read uses", () => {
  it("listMyBookings reads bookings through supabaseAdmin (masked projection)", () => {
    const source = read("src/lib/bookings.functions.ts");
    expect(source).toMatch(/supabaseAdmin\s*\n\s*\.from\("bookings"\)/);
    expect(source).toContain("maskBookingRowsForViewer");
  });

  it("getStaffFlowView reads bookings through supabaseAdmin only", () => {
    const source = read("src/lib/flow-view.functions.ts");
    expect(source).toMatch(/supabaseAdmin\s*\n\s*\.from\("bookings"\)/);
    expect(source).not.toMatch(/context\.supabase\s*\n\s*\.from\("bookings"\)/);
  });

  it("getStaffTodaySchedule scopes the composer to the viewer's own lane (D7)", () => {
    // B2: the staff schedule is the staff member's OWN lane, not the
    // whole-company feed with masked names. The composer call must pass
    // both the viewer id (per-row name masking) and staffIds (lane,
    // booking, waitlist, and capacity scoping).
    const source = read("src/lib/flow-view.functions.ts");
    expect(source).toContain("viewerStaffId: staffId");
    expect(source).toContain("staffIds: [staffId");
  });

  it("getStaffWorkspacePulse reads bookings through supabaseAdmin only", () => {
    const source = read("src/lib/workspace-pulse.functions.ts");
    const staffPulse = source.slice(
      source.indexOf("export const getStaffWorkspacePulse"),
      source.indexOf("/* Workline"),
    );
    expect(staffPulse).toMatch(/supabaseAdmin\s*\n\s*\.from\("bookings"\)/);
    expect(staffPulse).not.toMatch(/context\.supabase\s*\n\s*\.from\("bookings"\)/);
  });

  it("the staff workline path reads bookings through supabaseAdmin only", () => {
    const source = read("src/lib/workspace-pulse.functions.ts");
    const staffPath = source.slice(source.indexOf("// Staff path."));
    expect(staffPath).toMatch(/supabaseAdmin\s*\n\s*\.from\("bookings"\)/);
    expect(staffPath).not.toMatch(/context\.supabase\s*\n\s*\.from\("bookings"\)/);
  });

  it("listWorkspaceCustomers reads bookings through the service-role D7 projection (Phase 01)", () => {
    const source = read("src/lib/customers.functions.ts");
    expect(source).toContain("can_view_booking_queue");
    // muse-frontend Slice B (2026-12-02): the own-scope page query uses
    // the complete assignment model via staffAssignmentOrFilter (primary
    // staff_id OR assigned_staff_ids), matching the D7 mask it feeds.
    // The primary-only eq filter is superseded.
    expect(source).toContain(".or(staffAssignmentOrFilter(staffId))");
    // Phase 01 (2026-11-24): the bookings read mirrors listMyBookings —
    // service-role client, then the D7 mask, never the user client.
    expect(source).toContain("supabaseAdmin");
    expect(source).toContain("maskBookingRowsForViewer");
    expect(source).toMatch(/supabaseAdmin\s*\n\s*\.from\("bookings"\)/);
    expect(source).not.toMatch(/context\.supabase\s*\n\s*\.from\("bookings"\)/);
    expect(source).not.toContain("management_token");
  });
});

describe("linkStaffByEmail provisions workspace access (staff RPC gate)", () => {
  const linkSlice = () => {
    const source = read("src/lib/staff.functions.ts");
    const start = source.indexOf("export const linkStaffByEmail");
    return source.slice(start);
  };

  it("grants the global staff role via the service-role client", () => {
    const slice = linkSlice();
    expect(slice).toContain("supabaseAdmin");
    expect(slice).toContain('.from("user_roles")');
    expect(slice).toContain('{ user_id: userId, role: "staff" }');
    expect(slice).toContain('onConflict: "user_id,role"');
  });

  it("creates the company membership the RPC gate checks", () => {
    const slice = linkSlice();
    expect(slice).toContain('.from("company_members")');
    expect(slice).toContain('{ company_id: companyId, user_id: userId, role: "staff" }');
    expect(slice).toContain('onConflict: "company_id,user_id"');
  });

  it("fails loudly when provisioning fails, instead of leaving a half-linked staff member", () => {
    const slice = linkSlice();
    expect(slice).toContain("roleGrant.error || membershipGrant.error");
    expect(slice).toContain("workspace access provisioning failed");
  });

  it("removes the company membership on unlink when nothing else links that login", () => {
    const slice = linkSlice();
    expect(slice).toContain("stillLinked");
    expect(slice).toContain('.from("company_members")');
    // The unlink path is the only delete() on company_members in this file.
    expect(slice).toMatch(/\.from\("company_members"\)\s*\n\s*\.delete\(\)/);
  });
});
