import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  classifyAuthGuard,
  sanitizeReturnTo,
  resolvePostAuthDestination,
  formatPublicPrice,
  locationLabel,
  timezoneBanner,
  LOCATIONS_QUERY_KEY,
} from "@/lib/workspace-reliability";
import { withAbortableTimeout, QueryTimeoutError } from "@/lib/query-timeout";

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

describe("workspace reliability hotfix", () => {
  it("P1 guard: session enters, transient never reads as sign-out", () => {
    expect(classifyAuthGuard({ hasSessionUser: true })).toBe("authenticated");
    expect(classifyAuthGuard({ hasSessionUser: false })).toBe("anonymous");
    expect(classifyAuthGuard({ hasSessionUser: false, errorStatus: 401 })).toBe("anonymous");
    expect(classifyAuthGuard({ hasSessionUser: false, errorStatus: 503 })).toBe("transient");
    expect(classifyAuthGuard({ hasSessionUser: false, timedOut: true })).toBe("transient");
    const route = read("src/routes/_authenticated/route.tsx");
    expect(route).toContain("supabase.auth.getSession()");
    expect(route).not.toContain("supabase.auth.getUser()");
    expect(route).toContain("AuthTransientRetry");
    expect(route).toContain("returnTo");
  });

  it("P1 return-to: same-origin workspace paths only, honored after sign-in", () => {
    expect(sanitizeReturnTo("/dashboard/calendar")).toBe("/dashboard/calendar");
    expect(sanitizeReturnTo("/dashboard/bookings?day=2026-12-17")).toContain("/dashboard/bookings");
    expect(sanitizeReturnTo("https://evil.example/dashboard")).toBeUndefined();
    expect(sanitizeReturnTo("//evil.example/dashboard")).toBeUndefined();
    expect(sanitizeReturnTo("/auth")).toBeUndefined();
    expect(sanitizeReturnTo("/\\evil")).toBeUndefined();
    expect(resolvePostAuthDestination("/dashboard/calendar", "/dashboard")).toBe(
      "/dashboard/calendar",
    );
    expect(resolvePostAuthDestination("/admin/users", "/dashboard")).toBe("/dashboard");
    expect(resolvePostAuthDestination(undefined, "/admin")).toBe("/admin");
    const auth = read("src/routes/auth.tsx");
    expect(auth).toContain("resolvePostAuthDestination(search.returnTo");
  });

  it("P1 envelope/sidebar: retries, parallel permissions, skeleton + retry rail", () => {
    expect(read("src/hooks/use-roles.ts")).toContain("retry: 2");
    const perms = read("src/lib/permissions.functions.ts");
    expect(perms).toContain("const [rpResult, ucrResult] = await Promise.all([");
    const shell = read("src/components/team-shell.tsx");
    expect(shell).toContain("workspace-nav-skeleton");
    expect(shell).toContain("workspace-nav-retry");
    expect(shell).toContain("usePermissions({ enabled: !localVisualFixture })");
    expect(shell).toContain("hasPermissionData");
  });

  it("P2 transport: timeout aborts, QueryClient defaults bounded", async () => {
    let aborted = false;
    await expect(
      withAbortableTimeout(
        (signal) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener("abort", () => {
              aborted = true;
              reject(new Error("aborted"));
            });
          }),
        "Test",
        10,
      ),
    ).rejects.toBeInstanceOf(QueryTimeoutError);
    expect(aborted).toBe(true);
    const router = read("src/router.tsx");
    expect(router).toContain("createWorkspaceQueryClient");
    expect(router).toContain("refetchOnWindowFocus: false");
    expect(read("src/integrations/supabase/shared-client.ts")).toContain("AbortSignal.timeout");
  });

  it("P2 bookings/availability degradation is mutually exclusive and honest", () => {
    expect(timezoneBanner({ isError: true, hasLocalSentence: true })).toBe("utc-fallback");
    expect(timezoneBanner({ isError: false, hasLocalSentence: true })).toBe("local-time");
    expect(locationLabel({ locationId: "x", lookupSettled: false }).label).toContain("loading");
    expect(locationLabel({ locationId: "x", lookupSettled: true }).label).toBe(
      "Location unavailable",
    );
    expect(locationLabel({ locationId: null, lookupSettled: false }).label).toBe("Unassigned");
    const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");
    expect(bookings).toContain("timezoneBanner({");
    expect(bookings).toContain("retry: 2");
    const avail = read("src/routes/_authenticated/dashboard.availability.tsx");
    expect(avail).not.toContain("if (staffQ.error) throw");
    expect(avail).toContain("Business hours below are unaffected");
    const settings = read("src/components/availability-settings.tsx");
    expect(settings).toContain("Saved, but we couldn't refresh");
    expect(settings).toContain("LOCATIONS_QUERY_KEY");
    expect(bookings).toContain("LOCATIONS_QUERY_KEY");
    expect(LOCATIONS_QUERY_KEY).toEqual(["my-locations"]);
  });

  it("P3 public price carries currency; toasts bounded; indexes migration", () => {
    expect(formatPublicPrice(4500, "CAD")).toContain("45");
    expect(formatPublicPrice(4500, "CAD")).not.toBe("45.00");
    expect(formatPublicPrice(4500, null)).toContain("$");
    expect(formatPublicPrice(4500, "bogus!")).toContain("$");
    expect(read("src/components/tenant-host-render.tsx")).toContain("formatPublicPrice");
    expect(read("src/lib/pages.public.functions.ts")).toContain("default_currency");
    expect(read("src/routes/__root.tsx")).toContain("visibleToasts={3}");
    const sql = read("supabase/migrations/20261217200000_workspace_reliability_indexes.sql");
    for (const idx of [
      "companies_owner_id_idx",
      "company_members_user_id_idx",
      "staff_members_user_id_idx",
    ]) {
      expect(sql).toContain(idx);
    }
    expect(sql).toContain("IF NOT EXISTS");
  });
});
