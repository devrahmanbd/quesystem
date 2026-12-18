import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = (file: string) => readFileSync(file, "utf8");
const home = source("src/components/business-home.tsx");
const homeCss = source("src/components/business-home.css");
const shell = source("src/components/team-shell.tsx");
const shellCss = source("src/styles/dashboard-fixes.css");
const route = source("src/routes/_authenticated/dashboard.index.tsx");

describe("owner Home acceptance", () => {
  it("defines a persistent desktop rail with independently scrollable navigation", () => {
    expect(shellCss).toMatch(
      /\.que-workspace--mineral \.workspace-sidebar-v2\s*\{[^}]*block-size:\s*100dvh[^}]*display:\s*flex[^}]*flex-direction:\s*column/s,
    );
    expect(shellCss).toMatch(/\.workspace-sidebar-v2__nav--desktop\s*\{[^}]*overflow-y:\s*auto/s);
    const sidebar = source("src/components/workspace-sidebar-v2.tsx");
    expect(sidebar).toContain("aria-expanded={!collapsed}");
    expect(shell).toContain('localStorage.setItem("que.sidebar.collapsed"');
    expect(shellCss).toContain('[data-sidebar-collapsed="true"]');
  });

  it("shows workspace identity once on desktop and retains a mobile label", () => {
    expect(shell).toMatch(/workspace-topbar__mobile-identity/);
    expect(shell).not.toContain('data-cluster-member="active-role"');
    expect(shell).toContain("compact");
  });

  it("uses the analytics overview in the existing Owner shell", () => {
    // Stitch reference shell is dark charcoal, keyed on the route in
    // workspace-navigation.css so loading never flashes light.
    const navCss = source("src/components/workspace-navigation.css");
    expect(navCss).toContain("--shell-bg: #34363b");
    expect(navCss).toContain('[data-owner-home="true"]');
    expect(homeCss).not.toContain(":has(.owner-overview)");
    for (const section of [
      "Today’s bookings",
      "Bookings by service",
      "Bookings over time",
      "Upcoming appointments",
      "Needs attention",
    ]) {
      expect(home).toContain(section);
    }
    for (const retired of [
      "Today’s schedule",
      "Team on shift",
      "Finish setting up",
      "home-stat-strip",
    ]) {
      expect(home).not.toContain(retired);
    }
  });

  it("keeps the shared capability-gated booking drawer and role routing", () => {
    expect(home).toContain("getOwnerDecisionDeck");
    expect(home).toContain("<AppointmentDetailDrawer");
    expect(home).toContain("canOpen(bookingsPath)");
    expect(home).toContain("refreshBookingWorkspaces(queryClient)");
    expect(route).toContain('if (isStaff) return <Navigate to="/staff" replace />;');
  });

  it("uses scoped reporting and distinguishes loading, unavailable and empty results", () => {
    const reporting = source("src/lib/reporting.functions.ts");
    expect(home).toContain("getOwnerBookingReport");
    expect(home).toContain('["business-home", "report", days, staffId, locationId]');
    expect(home).toContain("Booking data is unavailable.");
    expect(home).toContain("No bookings in this date range.");
    expect(reporting).toContain('query.eq("staff_id", data.staffId)');
    expect(reporting).toContain('query.eq("location_id", data.locationId)');
    expect(reporting).toContain("count !== rows.length");
  });
});
