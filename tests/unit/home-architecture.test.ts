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

  it("uses the agreed typography levels", () => {
    // Updated (muse-frontend, 2026-12-02): WORKSPACE-DESIGN contract
    // (typography.ts v2.3) sets the page title at 30px and H2 at 18px,
    // superseding the earlier 46/23 display scale.
    expect(homeCss).toContain("--home-display-size: 30px");
    expect(homeCss).toContain("--home-heading-size: 18px");
    expect(homeCss).toContain("--home-subheading-size: 16px");
    expect(homeCss).toContain("--home-body-size: 14px");
    expect(homeCss).toContain("--home-support-size: 12px");
    expect(homeCss).toContain("--home-kpi-size: 32px");
  });

  it("keeps agenda and contextual actions in an open workspace", () => {
    expect(home).toContain("Your day at a glance");
    expect(home).toContain('aria-labelledby="home-decisions"');
    expect(home).not.toContain("Review Agent readiness");
    expect(homeCss).toMatch(/\.home-main-flow\s*\{[^}]*background:\s*transparent[^}]*border:\s*0/s);
  });

  it("preserves day scope, role separation and the shared booking drawer", () => {
    expect(home).toContain("getOwnerDecisionDeck");
    expect(home).toContain("day: selectedDay ?? undefined");
    expect(home).toContain("<AppointmentDetailDrawer");
    expect(home).toContain("canOpen(destinations.bookings)");
    expect(route).toContain('if (isStaff) return <Navigate to="/staff" replace />;');
  });

  it("uses booked demand and all-status exact counts independently of the agenda list", () => {
    const performance = source("src/components/owner-performance.tsx");
    const feed = source("src/lib/decision-deck.functions.ts");
    expect(performance).toContain('aria-label="Staff schedule timeline"');
    expect(performance).toContain('aria-label="Selected-day booking status"');
    expect(home).toContain("deck?.dayStatusCounts");
    expect(performance).toContain("layoutInRange(span.startMinutes, span.endMinutes, start, end)");
    expect(performance).toContain("filter((status) => status.count > 0)");
    expect(feed).toContain('select("status", { count: "exact" })');
    expect(feed).toContain("count !== statuses.length");
    expect(performance).not.toMatch(/runSheet/);
  });

  it("keeps the contextual rail focused on actionable booking decisions", () => {
    expect(home).toContain("item.show && canOpen(item.path)");
    for (const duplicate of [
      "BusyTimes",
      "Business insights",
      "Business tools",
      "Team availability",
      "View schedule &amp; Workline",
      "Next appointment",
    ]) {
      expect(home).not.toContain(duplicate);
    }
  });

  it("renders only authorized aggregate reporting windows beside the independent agenda", () => {
    const performance = source("src/components/owner-performance.tsx");
    expect(performance).toContain("isOwner && !loading && !error");
    expect(performance).toContain("enabled: canReadReporting");
    expect(performance).toContain("getReport({ data: {} })");
    expect(performance).toContain("windows?.current7 : windows?.current30");
    expect(performance).toContain("windows?.previous7 : windows?.previous30");
    expect(performance).toContain("points(previousDays)");
    expect(performance).toContain("current?.daily?.length === reportDays");
    expect(performance).toContain('report?.revenue.status === "ok"');
  });

  it("uses explicit unavailable KPI states and separates period reporting from the agenda date", () => {
    expect(home).toContain("<OwnerPerformance");
    const performance = source("src/components/owner-performance.tsx");
    expect(performance).toContain("Complete status counts are unavailable for this day.");
    expect(home).toContain("schedule.data.viewedDay === viewedDay");
    expect(home).toContain("schedule.data.isToday === deck?.isToday");
    expect(home).toContain("scheduleBlockToBookingRow(block)");
    expect(performance).toContain('aria-label="Performance period"');
    expect(performance).toContain("getTenantAnalytics");
    expect(performance).toContain('aria-label="Business reporting period"');
    expect(home).toContain("canReadRevenue={canOpen(destinations.payments)}");
    expect(performance).toContain("lane.freeIntervals");
    expect(performance).not.toMatch(/runSheet|selectedDay/);
    expect(performance).toContain("<details");
  });
});
