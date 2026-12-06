/**
 * Phase B (core-first), item 3 — replay-vs-live RLS policy diff gate.
 *
 * Verifies the gate in scripts/ops/policy-diff-gate.mjs:
 * 1. It parses the CREATE/DROP POLICY forms used across the chain.
 * 2. Replay in file order reproduces the July-28 re-dump failure mode
 *    (a dropped-then-recreated policy ends up live) and flags a
 *    duplicate CREATE as a replay error.
 * 3. Its expression normalizer folds the four Postgres deparse rewrites
 *    (casts, table qualification, IN -> = ANY (ARRAY[...]),
 *    single-element IN -> =) while still distinguishing real changes.
 * 4. diffPolicies + isBaselined detect missing/extra/mismatched policies
 *    and honour the baseline file.
 * 5. The two Phase B migrations contain the statements that close the
 *    three live RLS holes, and the baseline never exempts them.
 * 6. The CLI passes on a matching fixture set and fails on a divergent one.
 */

import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  parsePolicyStatement,
  parseMigrationPolicies,
  normalizeExpr,
  normalizeRoles,
  replayPolicies,
  parseLiveTsv,
  diffPolicies,
  isBaselined,
  main,
} from "../../scripts/ops/policy-diff-gate.mjs";

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(TEST_DIR, "..", "..");
const MIG_A = "20261120183000_phaseb_owner_billing_calendar_permissions.sql";
const MIG_B = "20261120183100_phaseb_close_rls_holes_oauth_checkout_payment_settings.sql";

function readMigration(name: string): string {
  return readFileSync(join(REPO_ROOT, "supabase", "migrations", name), "utf8");
}

describe("policy-diff-gate — statement parsing", () => {
  it("parses SELECT with TO authenticated and a USING clause", () => {
    const op = parsePolicyStatement(
      `CREATE POLICY "user_roles self read" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id)`,
    );
    expect(op).toMatchObject({
      op: "create",
      policyname: "user_roles self read",
      table: "user_roles",
      cmd: "SELECT",
      roles: ["authenticated"],
      qual: "auth.uid() = user_id",
    });
  });

  it("parses INSERT with WITH CHECK only (no USING)", () => {
    const op = parsePolicyStatement(
      `CREATE POLICY "companies owner insert" ON public.companies FOR INSERT TO authenticated WITH CHECK (auth.uid() = owner_id)`,
    );
    expect(op).toMatchObject({ op: "create", cmd: "INSERT", withCheck: "auth.uid() = owner_id" });
    expect(op?.qual).toBeNull();
  });

  it("defaults a missing TO clause to PUBLIC", () => {
    const op = parsePolicyStatement(
      `CREATE POLICY "oauth_tokens_system" ON oauth_tokens FOR ALL USING (true)`,
    );
    expect(op).toMatchObject({ op: "create", roles: ["public"], qual: "true" });
  });

  it("parses a service_role-only replacement policy", () => {
    const op = parsePolicyStatement(
      `CREATE POLICY "oauth_tokens_system" ON public.oauth_tokens FOR ALL TO service_role USING (true) WITH CHECK (true)`,
    );
    expect(op).toMatchObject({ op: "create", roles: ["service_role"], cmd: "ALL" });
  });

  it("parses DROP POLICY IF EXISTS", () => {
    expect(
      parsePolicyStatement(
        `DROP POLICY IF EXISTS "read settings" ON public.platform_payment_settings`,
      ),
    ).toMatchObject({
      op: "drop",
      policyname: "read settings",
      table: "platform_payment_settings",
      ifExists: true,
    });
  });

  it("ignores non-policy statements", () => {
    expect(
      parsePolicyStatement(`ALTER TABLE public.reminders ADD COLUMN attempts integer`),
    ).toBeNull();
    expect(parsePolicyStatement(`REVOKE SELECT ON public.oauth_tokens FROM anon`)).toBeNull();
  });
});

describe("policy-diff-gate — replay", () => {
  it("a policy dropped and later re-created (July-28 re-dump pattern) ends up live", () => {
    const { policies, replayErrors } = replayPolicies([
      {
        name: "20260625140846_fix.sql",
        text: `DROP POLICY IF EXISTS "read settings" ON public.platform_payment_settings;`,
      },
      {
        name: "20260728122932_redump.sql",
        text: `CREATE POLICY "read settings" ON public.platform_payment_settings FOR SELECT TO authenticated USING (true);`,
      },
    ]);
    expect(replayErrors).toEqual([]);
    expect(policies.get("platform_payment_settings.read settings")).toMatchObject({
      cmd: "SELECT",
      roles: ["authenticated"],
    });
  });

  it("flags CREATE POLICY on an already-existing name as a replay error", () => {
    const { replayErrors } = replayPolicies([
      { name: "a.sql", text: `CREATE POLICY "p" ON public.t FOR SELECT USING (true);` },
      { name: "b.sql", text: `CREATE POLICY "p" ON public.t FOR SELECT USING (true);` },
    ]);
    expect(replayErrors.length).toBe(1);
    expect(replayErrors[0]).toContain("already exists");
  });

  it("a dropped policy is gone from the replay set", () => {
    const { policies } = replayPolicies([
      { name: "a.sql", text: `CREATE POLICY "p" ON public.t FOR SELECT USING (true);` },
      { name: "b.sql", text: `DROP POLICY IF EXISTS "p" ON public.t;` },
    ]);
    expect(policies.has("t.p")).toBe(false);
  });
});

describe("policy-diff-gate — expression normalization", () => {
  const tables = new Set(["user_roles", "companies", "company_members", "reviews", "bookings"]);

  it("folds Postgres deparse casts", () => {
    expect(normalizeExpr(`has_role(auth.uid(), 'super_admin')`, tables)).toBe(
      normalizeExpr(`has_role(auth.uid(), 'super_admin'::app_role)`, tables),
    );
  });

  it("folds table qualification added by deparse (aliases stay distinct)", () => {
    expect(normalizeExpr(`c.id = company_id AND c.owner_id = auth.uid()`, tables)).toBe(
      normalizeExpr(`c.id = company_members.company_id AND c.owner_id = auth.uid()`, tables),
    );
    // ...but c.id and s.id must NOT collapse into each other.
    expect(normalizeExpr(`c.id = 1`, tables)).not.toBe(normalizeExpr(`s.id = 1`, tables));
  });

  it("accepts a Set or an array of table names", () => {
    const expr = `SELECT user_id FROM user_roles WHERE role = 'super_admin'`;
    expect(normalizeExpr(expr, tables)).toBe(normalizeExpr(expr, [...tables]));
  });

  it("folds IN -> = ANY (ARRAY[...]) and single-element IN -> =", () => {
    expect(normalizeExpr(`b.status IN ('completed', 'confirmed')`, tables)).toBe(
      normalizeExpr(
        `b.status = ANY (ARRAY['completed'::booking_status, 'confirmed'::booking_status])`,
        tables,
      ),
    );
    expect(normalizeExpr(`role IN ('user')`, tables)).toBe(
      normalizeExpr(`role = 'user'::text`, tables),
    );
    // Multi-element IN must not be folded into =.
    expect(normalizeExpr(`role IN ('a', 'b')`, tables)).not.toBe(
      normalizeExpr(`role = 'a'`, tables),
    );
  });

  it("folds the AS alias Postgres adds to a scalar subquery", () => {
    expect(normalizeExpr(`(SELECT has_role(auth.uid(), 'super_admin'))`, tables)).toBe(
      normalizeExpr(`(SELECT has_role(auth.uid(), 'super_admin'::app_role) AS has_role)`, tables),
    );
  });

  it("still distinguishes real predicate changes", () => {
    expect(normalizeExpr(`USING (true)`, tables)).not.toBe(
      normalizeExpr(`USING (auth.uid() = owner_id)`, tables),
    );
    expect(normalizeExpr(`role = 'super_admin'`, tables)).not.toBe(
      normalizeExpr(`role = 'owner'`, tables),
    );
  });

  it("normalizes pg role arrays", () => {
    expect(normalizeRoles("{anon,authenticated}")).toEqual(["anon", "authenticated"]);
    expect(normalizeRoles("{public}")).toEqual(["public"]);
  });
});

describe("policy-diff-gate — diff and baseline", () => {
  const liveTsv = [
    "schemaname\ttablename\tpolicyname\tcmd\troles\tqual\twith_check",
    "public\tt\tp\tSELECT\t{authenticated}\ttrue\t",
    "public\tt\tq\tSELECT\t{authenticated}\ttrue\t",
  ].join("\n");

  it("detects missing, extra and mismatched policies", () => {
    const { policies: expected } = replayPolicies([
      {
        name: "a.sql",
        text: `CREATE POLICY "p" ON public.t FOR SELECT TO authenticated USING (true);
               CREATE POLICY "r" ON public.t FOR SELECT TO authenticated USING (auth.uid() = owner_id);`,
      },
    ]);
    const live = parseLiveTsv(liveTsv);
    const diffs = diffPolicies(expected, live);
    expect(diffs).toContainEqual(expect.objectContaining({ key: "t.r", kind: "missing-in-live" }));
    expect(diffs).toContainEqual(expect.objectContaining({ key: "t.q", kind: "extra-in-live" }));
    expect(diffs.filter((d) => d.kind === "mismatch")).toEqual([]);
  });

  it("a baseline entry exempts exactly the diff it names", () => {
    const diff = { key: "t.p", kind: "mismatch", field: "qual", expected: "a", live: "b" };
    expect(
      isBaselined(diff, [{ key: "t.p", kind: "mismatch", field: "qual", reason: "reviewed" }]),
    ).toBe(true);
    expect(
      isBaselined(diff, [{ key: "t.p", kind: "mismatch", field: "roles", reason: "reviewed" }]),
    ).toBe(false);
    expect(isBaselined(diff, [{ key: "other.p", reason: "reviewed" }])).toBe(false);
  });
});

describe("Phase B migrations — source contract", () => {
  it("migration (a) seeds the missing capability keys, then grants them to owner", () => {
    const sql = readMigration(MIG_A);
    expect(sql).toContain("'billing.manage'");
    expect(sql).toContain("'calendar.view'");
    expect(sql).toContain("INSERT INTO public.permissions");
    expect(sql).toContain("INSERT INTO public.role_permissions");
    expect(sql).toContain("('owner'::public.app_role, 'billing.manage')");
    expect(sql).toContain("('owner'::public.app_role, 'calendar.view')");
    expect(sql).toContain("ON CONFLICT DO NOTHING");
    // Data-level fix only: no policy or grant changes in this migration.
    expect(sql).not.toContain("CREATE POLICY");
    expect(sql).not.toContain("DROP POLICY");
    expect(sql).not.toContain("REVOKE");
  });

  it("migration (b) drops the three hole policies and revokes the anon grants", () => {
    const sql = readMigration(MIG_B);
    expect(sql).toContain(`DROP POLICY IF EXISTS "oauth_tokens_system" ON public.oauth_tokens`);
    expect(sql).toContain(`FOR ALL TO service_role`);
    expect(sql).toContain("REVOKE DELETE, INSERT, SELECT, UPDATE, TRUNCATE");
    expect(sql).toContain("ON public.oauth_tokens FROM anon");
    expect(sql).toContain(
      `DROP POLICY IF EXISTS "checkout anon update by session" ON public.checkout_sessions`,
    );
    expect(sql).toContain("REVOKE SELECT ON public.checkout_sessions FROM anon");
    expect(sql).toContain(
      `DROP POLICY IF EXISTS "read settings" ON public.platform_payment_settings`,
    );
    expect(sql).toContain(`"platform_payment_settings super admin read"`);
    // Bookings policies are out of scope for this migration.
    expect(sql).not.toContain("ON public.bookings");
  });

  it("the baseline file exists, is valid, and never exempts the three protected tables", () => {
    const baselinePath = join(REPO_ROOT, "scripts", "ops", "policy-diff-baseline.json");
    expect(existsSync(baselinePath)).toBe(true);
    const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
    expect(Array.isArray(baseline.entries)).toBe(true);
    for (const entry of baseline.entries) {
      expect(entry.key).not.toMatch(
        /^(oauth_tokens|checkout_sessions|platform_payment_settings)\./,
      );
    }
  });
});

describe("policy-diff-gate — CLI on fixtures", () => {
  it("passes on a matching fixture set and fails when a policy is re-added", () => {
    const dir = mkdtempSync(join(tmpdir(), "policy-gate-test-"));
    try {
      const migDir = join(dir, "migrations");
      mkdirSync(migDir);
      writeFileSync(
        join(migDir, "20261120183100_fix.sql"),
        `DROP POLICY IF EXISTS "read settings" ON public.platform_payment_settings;\n` +
          `CREATE POLICY "platform_payment_settings super admin read" ON public.platform_payment_settings FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'super_admin'::public.app_role));\n`,
      );
      const liveTsv = [
        "schemaname\ttablename\tpolicyname\tcmd\troles\tqual\twith_check",
        "public\tplatform_payment_settings\tplatform_payment_settings super admin read\tSELECT\t{authenticated}\thas_role(auth.uid(), 'super_admin'::app_role)\t",
      ].join("\n");
      const livePath = join(dir, "live.tsv");
      writeFileSync(livePath, liveTsv);
      expect(main(["--migrations", migDir, "--live-tsv", livePath])).toBe(0);

      // Re-add the dropped policy (the July-28 re-dump failure mode).
      writeFileSync(
        join(migDir, "20261120183200_redump.sql"),
        `CREATE POLICY "read settings" ON public.platform_payment_settings FOR SELECT TO authenticated USING (true);\n`,
      );
      expect(main(["--migrations", migDir, "--live-tsv", livePath])).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
