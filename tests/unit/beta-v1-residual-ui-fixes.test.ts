import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  formatHoursTime,
  publicCompanyHoursLines,
  publicHoursLines,
} from "@/lib/public-tenant-locations";
import { setupSteps, shouldShowSetupChecklist } from "@/lib/setup-checklist";

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

describe("beta v1 residual UI fixes", () => {
  it("1: account button colours outrank the mineral shell-text rule; menu shows identity", () => {
    const css = read("src/components/workspace-navigation.css");
    // One class above dashboard-fixes' mineral rule, so sheet order (the
    // dashboard head link reloads dashboard-fixes last) cannot repaint
    // near-white shell text on the white topbar.
    // Selector formatting (single-line vs wrapped) is not the contract;
    // the compound selector itself is.
    expect(css.replace(/\s+/g, " ")).toContain(
      ".que-workspace.que-workspace--mineral.que-stitch-navigation .workspace-topbar .workspace-menu-button",
    );
    const shell = read("src/components/team-shell.tsx");
    expect(shell).toContain("workspace-account-menu__identity");
    expect(shell).toContain("supabase.auth");
    expect(shell).toContain("getSession()");
    expect(shell).toContain("accountIdentity.email");
  });

  it("2: shell covers previous page with a delayed skeleton while navigating", () => {
    const shell = read("src/components/team-shell.tsx");
    expect(shell).toContain("state.isLoading");
    expect(shell).toContain("workspace-route-pending");
    expect(shell).toContain("aria-busy={isNavigating || undefined}");
    const css = read("src/components/workspace-navigation.css");
    expect(css).toContain("animation: workspace-route-pending-in 160ms ease-out 150ms forwards");
    expect(css).toContain("prefers-reduced-motion");
  });

  it("3: tenant payload carries public-safe locations/hours and the page renders them", () => {
    const fn = read("src/lib/pages.public.functions.ts");
    expect(fn).toContain('.from("locations")');
    expect(fn).toContain('.select("id, name, address, phone, timezone")');
    expect(fn).toContain('.eq("is_active", true)');
    expect(fn).toContain('.from("location_business_hours")');
    expect(fn).toContain('.from("company_business_hours")');
    const page = read("src/components/tenant-host-render.tsx");
    expect(page).toContain("Location &amp; hours");
    expect(page).toContain("publicHoursLines(location.id, locationHours, companyHours)");
  });

  it("3: hours lines prefer location rows, fall back to company rows, never invent closed days", () => {
    const company = [{ weekday: 1, start_time: "09:00:00", end_time: "17:00:00" }];
    expect(publicHoursLines("loc-1", [], company)).toEqual([
      { weekday: 1, label: "Monday · 09:00–17:00" },
    ]);
    const own = [
      { location_id: "loc-1", weekday: 0, is_closed: true, start_time: null, end_time: null },
      {
        location_id: "loc-1",
        weekday: 2,
        is_closed: false,
        start_time: "10:30",
        end_time: "18:00",
      },
      {
        location_id: "loc-2",
        weekday: 3,
        is_closed: false,
        start_time: "08:00",
        end_time: "12:00",
      },
    ];
    expect(publicHoursLines("loc-1", own, company)).toEqual([
      { weekday: 0, label: "Sunday · Closed" },
      { weekday: 2, label: "Tuesday · 10:30–18:00" },
    ]);
    expect(publicCompanyHoursLines(company)).toEqual([
      { weekday: 1, label: "Monday · 09:00–17:00" },
    ]);
    expect(formatHoursTime("25:00")).toBeNull();
    expect(formatHoursTime(null)).toBeNull();
  });

  it("4: public booking calendar header is a grid; title cannot overlap Today", () => {
    const book = read("src/routes/u.$slug.book.tsx");
    expect(book).toContain("grid-cols-[2.25rem_minmax(0,1fr)_auto]");
    expect(book).toContain("min-w-0 truncate text-center");
  });

  it("5: landing boot overlay is intentional, bounded, and lifts on css+router idle", () => {
    const root = read("src/routes/__root.tsx");
    expect(root).toContain("data-que-boot");
    expect(root).toContain('routerStatus !== "idle"');
    expect(root).toContain("30_000");
    expect(read("src/lib/deferred-stylesheet.ts")).toContain("Never rejects");
  });

  it("6: setup checklist shows only for an incomplete real workspace", () => {
    const empty = {
      hasCompany: true,
      hasService: false,
      hasStaff: false,
      hasAvailability: false,
      isPublished: false,
    };
    expect(shouldShowSetupChecklist(empty)).toBe(true);
    expect(shouldShowSetupChecklist({ ...empty, hasCompany: false })).toBe(false);
    expect(
      shouldShowSetupChecklist({
        hasCompany: true,
        hasService: true,
        hasStaff: true,
        hasAvailability: true,
        isPublished: true,
      }),
    ).toBe(false);
    expect(shouldShowSetupChecklist(null)).toBe(false);
    const steps = setupSteps(empty);
    expect(steps.map((s) => s.id)).toEqual(["service", "staff", "hours", "publish"]);
    const home = read("src/components/business-home.tsx");
    expect(home).not.toContain("getOnboardingReadiness");
    expect(home).not.toContain("Finish setting up");
  });

  it("7: owner-as-staff stays manual and the checklist says so", () => {
    const staff = setupSteps({
      hasCompany: true,
      hasService: true,
      hasStaff: false,
      hasAvailability: false,
      isPublished: false,
    }).find((s) => s.id === "staff");
    expect(staff?.detail).toContain("including yourself");
    expect(staff?.detail).toContain("not added automatically");
    // Company creation bootstraps owner membership only — no staff profile.
    const companies = read("src/lib/companies.functions.ts");
    const create = companies.slice(companies.indexOf("createMyCompany"));
    expect(create.slice(0, create.indexOf("updateMyCompany"))).not.toContain(
      '.from("staff_members")\n        .insert',
    );
  });

  it("8: blank booking questions filtered and analytics scope labelled", () => {
    const book = read("src/routes/u.$slug.book.tsx");
    expect(book).toContain("q.label.trim().length > 0");
    const perf = read("src/components/owner-performance.tsx");
    expect(perf).toContain("Future bookings are not");
    const home = read("src/components/business-home.tsx");
    expect(home).toContain("Booking analytics filters");
    expect(home).toContain("Next 4 hours");
    expect(home).not.toContain("Team on shift");
  });
});
