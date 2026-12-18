import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT_NAV_GROUPS, ROOT_TABS } from "@/components/admin/root-nav";
import { deriveShellHealth, SHELL_HEALTH_STALE_MS } from "@/lib/control-plane/shell-health";

/**
 * Wave 2 shell: one nav registry with real destinations only (no
 * duplicates, every console tab reachable from the sidebar), measured
 * health (Unknown when unmeasured/stale/failed, never hardcoded
 * Healthy), panels extracted out of root.tsx, /admin redirect intact.
 */
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("root nav registry", () => {
  it("has unique tab ids and labels, all in known groups", () => {
    const ids = ROOT_TABS.map((t) => t.id);
    const labels = ROOT_TABS.map((t) => t.label);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(labels).size).toBe(labels.length);
    for (const tab of ROOT_TABS) expect(ROOT_NAV_GROUPS).toContain(tab.group);
    // Every group has at least one real destination.
    for (const group of ROOT_NAV_GROUPS) {
      expect(
        ROOT_TABS.some((t) => t.group === group),
        group,
      ).toBe(true);
    }
  });

  it("covers every tab the console renders (Wave 4 final registry; matrix/commission are sub-views)", () => {
    const root = read("src/routes/_authenticated/root.tsx");
    for (const tab of ROOT_TABS) {
      expect(root, tab.id).toContain(`tab === "${tab.id}"`);
    }
    expect(ROOT_TABS.map((t) => t.id)).toEqual(
      expect.arrayContaining(["support", "plans", "finance", "testimonials", "activity"]),
    );
  });

  it("shell renders nav from the registry with no decorative duplicates", () => {
    const shell = read("src/components/root-shell.tsx");
    expect(shell).toContain("ROOT_TABS.filter");
    expect(shell).not.toContain("Command center");
    expect(shell).not.toContain("Access & security");
    expect(shell).not.toContain("UsersRound");
  });
});

describe("measured shell health", () => {
  const now = 1_700_000_000_000;
  const fresh = { dataUpdatedAt: now - 1_000, now, isError: false };

  it("is Unknown when unmeasured, failed, or stale", () => {
    expect(
      deriveShellHealth({ metrics: undefined, dataUpdatedAt: 0, now, isError: false }).state,
    ).toBe("unknown");
    expect(
      deriveShellHealth({ metrics: { total: 0, byLevel: {}, since: "" }, ...fresh, isError: true })
        .state,
    ).toBe("unknown");
    expect(
      deriveShellHealth({
        metrics: { total: 0, byLevel: {}, since: "" },
        dataUpdatedAt: now - SHELL_HEALTH_STALE_MS - 1,
        now,
        isError: false,
      }).state,
    ).toBe("unknown");
  });

  it("is Healthy only on a fresh measurement with zero errors", () => {
    const h = deriveShellHealth({
      metrics: { total: 3, byLevel: { warning: 3 }, since: "" },
      ...fresh,
    });
    expect(h.state).toBe("healthy");
    expect(h.detail).toContain("0 errors, 3 warnings");
  });

  it("is Degraded when errors were measured in the last 24h", () => {
    const h = deriveShellHealth({
      metrics: { total: 2, byLevel: { error: 2 }, since: "" },
      ...fresh,
    });
    expect(h.state).toBe("degraded");
    expect(h.detail).toContain("2 errors");
  });

  it("shell has no hardcoded Healthy or boundary claim", () => {
    const shell = read("src/components/root-shell.tsx");
    expect(shell).not.toContain("Production boundary active");
    expect(shell).toContain("deriveShellHealth");
    expect(shell).toContain("getErrorMetrics");
    // The only "Healthy" text comes from the derived label.
    expect(shell).not.toMatch(/>\s*Healthy\s*</);
  });
});

describe("panel extraction + redirect compatibility", () => {
  it("root.tsx is composition; panels live in components/admin", () => {
    const root = read("src/routes/_authenticated/root.tsx");
    expect(root.split("\n").length).toBeLessThan(340);
    for (const panel of [
      "tenants-panel",
      "plans-panel",
      "finance-ledger-panel",
      "activity-panel",
      "testimonials-panel",
      "settings-panel",
    ]) {
      expect(root, panel).toContain(`@/components/admin/${panel}`);
    }
    expect(root).not.toContain("function TenantsPanel");
    expect(root).not.toContain("function SettingsPanel");
  });

  it("/admin still redirects authenticated users to /root", () => {
    const admin = read("src/routes/_authenticated/admin.tsx");
    expect(admin).toContain('to: "/root"');
    expect(admin).toContain("LEGACY_ADMIN_TAB");
  });
});
