import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const readSource = (relativePath: string) =>
  readFileSync(resolve(process.cwd(), relativePath), "utf8");

describe("admin disaster-recovery authority and disclosure contract", () => {
  it("keeps every DR server function behind authenticated super-admin authority", () => {
    const source = readSource("src/lib/admin.dr.functions.ts");

    expect(source).toContain('import { requireSupabaseAuth }');
    expect(source).toContain('rpc("has_role"');
    expect(source).toContain('_role: "super_admin"');
    expect((source.match(/middleware\(\[requireSupabaseAuth\]\)/g) ?? [])).toHaveLength(3);
    expect((source.match(/await assertAdmin\(context\)/g) ?? [])).toHaveLength(3);
  });

  it("shows unknown health as a truth state and does not add recovery mutation controls", () => {
    const source = readSource("src/routes/_authenticated/admin.dr.tsx");

    expect(source).toContain("EVIDENCE UNAVAILABLE");
    expect(source).toContain("WAL: UNKNOWN");
    expect(source).toContain("Do not assume backup or WAL coverage");
    expect(source).not.toMatch(/startDrill|completeDrill|updateWalArchiveState/);
  });
});
