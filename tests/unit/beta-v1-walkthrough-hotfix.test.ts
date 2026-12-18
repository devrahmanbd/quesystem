import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CAPABILITIES } from "@/lib/capability-registry";
import { filterPaletteEntries } from "@/lib/workspace-command-palette";

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");
const MIGRATION = "supabase/migrations/20261217190000_beta_v1_walkthrough_hotfix.sql";

describe("beta v1 walkthrough hotfix", () => {
  const sql = read(MIGRATION);

  it("A: re-seeds every registry capability and grants owner all but admin.manage", () => {
    for (const key of CAPABILITIES) {
      expect(sql, key).toContain(`('${key}'`);
    }
    expect(sql).toContain("WHERE key <> 'admin.manage'");
    expect(sql).toContain("ON CONFLICT DO NOTHING");
  });

  it("A: permission envelope errors are not swallowed into empty permissions", () => {
    const fn = read("src/lib/permissions.functions.ts");
    expect(fn).toContain("rpResult.error");
    expect(fn).toContain("ucrResult.error");
    expect(read("src/hooks/use-permissions.tsx")).toContain("retry: 2");
  });

  it("A: palette matches plain-language aliases", () => {
    const entries = [
      { to: "/dashboard/locations", label: "Locations", staged: true },
      { to: "/dashboard/bookings", label: "Bookings", staged: false },
    ];
    expect(filterPaletteEntries(entries, "branch")).toHaveLength(1);
    expect(filterPaletteEntries(entries, "location")).toHaveLength(1);
    expect(filterPaletteEntries(entries, "Bookings")).toHaveLength(1);
  });

  it("B: staff save invalidates every staff-listing surface", () => {
    const staff = read("src/routes/_authenticated/dashboard.staff.tsx");
    for (const key of ["my-staff", "staff", "booking-filter-professionals"]) {
      expect(staff).toContain(`"${key}"`);
    }
  });

  it("B: staff delete invalidates every staff-listing surface like save", () => {
    const staff = read("src/routes/_authenticated/dashboard.staff.tsx");
    const start = staff.indexOf("const remove = useMutation");
    expect(start).toBeGreaterThan(-1);
    const block = staff.slice(start, staff.indexOf("onError", start));
    for (const key of [
      "my-staff",
      "staff",
      "operator-booking-options",
      "booking-filter-professionals",
      "my-services",
    ]) {
      expect(block, key).toContain(`"${key}"`);
    }
  });

  it("B: booking drawer re-derives from refreshed rows", () => {
    const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");
    expect(bookings).toContain("rows.find((row) => row.id === drawerRow.id)");
  });

  it("C: owners can read their own locations; location edits cross-invalidate", () => {
    expect(sql).toContain("Company owners can view their locations");
    const locations = read("src/routes/_authenticated/dashboard.locations.tsx");
    expect(locations).toContain("team-location-summary");
    expect(locations).toContain("staff-availability-locations");
  });

  it("D: booking total snapshots service price; company timezone aligns/editable", () => {
    expect(sql).toContain("snapshot_booking_total_cents");
    expect(sql).toContain("BEFORE INSERT ON public.bookings");
    expect(read("src/lib/companies.functions.ts")).toContain("isValidTimezone(tz)");
    expect(read("src/routes/_authenticated/dashboard.settings.tsx")).toContain("Primary timezone");
  });

  it("E: price in dollars, reschedule defaults to booking day, sign-in in header", () => {
    const services = read("src/routes/_authenticated/dashboard.services.tsx");
    expect(services).not.toContain("Price (cents)");
    expect(services).toContain("value.price_cents / 100");
    expect(read("src/components/operator-reschedule.tsx")).toContain("bookingDay");
    expect(read("src/components/public-site-nav.tsx")).toContain("Sign in");
    expect(read("src/components/tenant-host-render.tsx")).toContain("Our team");
  });
});
