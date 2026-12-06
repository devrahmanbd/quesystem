import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const readSource = (relativePath: string) =>
  readFileSync(resolve(process.cwd(), relativePath), "utf8");

describe("governed DR-health authority and truthful disclosure contract", () => {
  it("makes the database read model super-admin only and removes direct application table access", () => {
    const migration = readSource(
      "supabase/migrations/20260827160000_governed_dr_health_read_model.sql",
    );

    expect(migration).toContain("assert_governed_dr_health_reader");
    expect(migration).toContain("public.has_role(auth.uid(), 'super_admin'::public.app_role)");
    expect(migration).toContain("CREATE OR REPLACE FUNCTION public.get_governed_dr_health()");
    expect(migration).toContain(
      "CREATE OR REPLACE FUNCTION public.list_governed_dr_drills(_limit integer DEFAULT 20)",
    );
    expect(migration).toContain("REVOKE ALL ON TABLE public.backup_runs FROM anon, authenticated");
    expect(migration).toContain(
      "REVOKE ALL ON TABLE public.wal_archive_state FROM anon, authenticated",
    );
    expect(migration).toContain(
      "REVOKE ALL ON TABLE public.drill_results FROM anon, authenticated",
    );
    expect(migration).not.toContain("singleton_key");
    expect(migration).not.toMatch(
      /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.(?:start|restore|run|complete|update|send)/i,
    );
  });

  it("keeps server and legacy compatibility functions authenticated, super-admin-read-only, or fail closed", () => {
    const governed = readSource("src/lib/governed-dr-health.functions.ts");
    const compatibility = readSource("src/lib/admin.dr.functions.ts");
    const backup = readSource("src/lib/backup.functions.ts");

    expect(governed).toContain("import { requireSupabaseAuth }");
    expect(governed).toContain('rpc("has_role"');
    expect(governed).toContain('_role: "super_admin"');
    expect(governed).toContain("get_governed_dr_health");
    expect(governed).toContain("list_governed_dr_drills");
    expect(compatibility).toContain("retiredDisasterRecoveryOperation");
    expect(compatibility).toContain("export const getDrHealth = getGovernedDrHealth");
    expect(backup).toContain("retiredDisasterRecoveryOperation");
    expect(backup).not.toMatch(
      /createBackupRun|restoreBackup|startDrill|completeDrill|updateWalArchiveState/,
    );
  });

  it("uses a canonical read-only console that exposes unknown and stale evidence without recovery controls", () => {
    const source = readSource("src/routes/_authenticated/dashboard.reliability.tsx");
    const legacyRoute = readSource("src/routes/_authenticated/admin.dr.tsx");

    expect(source).toContain("Recovery health, without control");
    expect(source).toContain("DR_READ_ONLY_DISCLOSURE");
    expect(source).toContain("No healthy state is assumed");
    expect(source).toContain('has("reliability.view")');
    expect(source).toContain("governed-dr-health-fixture");
    expect(source).not.toMatch(
      /startDrill|completeDrill|restoreBackup|runBackup|updateWalArchiveState/,
    );
    expect(legacyRoute).toContain("/dashboard/reliability");
    expect(legacyRoute).not.toMatch(/startDrill|completeDrill|updateWalArchiveState/);
  });
});
