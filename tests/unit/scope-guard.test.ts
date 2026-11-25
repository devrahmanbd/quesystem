/**
 * FS-2 (Phase 8) — scope guard unit tests.
 *
 * The guard's evaluation is pure: these tests feed it the real committed
 * rule table (scripts/scope-guard/scope.config.json) and synthetic change
 * entries, and assert the verdicts the CLI would print. They prove the
 * matcher and the precedence (alwaysForbidden > humanReview > forbid >
 * allow > default deny) behave as the Phase 7 P1 design specifies. They do
 * not prove a real branch's diff is in scope — that is the CLI run against
 * the branch itself (recorded in the Phase 8 evidence).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  evaluatePaths,
  matchGlob,
  type ScopeEntry,
} from "../../scripts/scope-guard/check-scope.mjs";

const config = JSON.parse(
  readFileSync(path.resolve(__dirname, "../../scripts/scope-guard/scope.config.json"), "utf8"),
);

const backend = { type: "backend", base: "origin/main", ownerNote: "" };
const entries = (list: Array<[string, string]>): ScopeEntry[] =>
  list.map(([status, p]) => ({ status, path: p }));

describe("scope guard glob matching", () => {
  it("** crosses directories, * does not", () => {
    expect(matchGlob("src/**/*.server.ts", "src/lib/x.server.ts")).toBe(true);
    expect(matchGlob("src/**/*.server.ts", "src/x.server.ts")).toBe(true);
    expect(matchGlob("src/lib/*.functions.ts", "src/lib/a.functions.ts")).toBe(true);
    expect(matchGlob("src/lib/*.functions.ts", "src/lib/sub/a.functions.ts")).toBe(false);
    expect(matchGlob("**/*.css", "src/styles/app.css")).toBe(true);
    expect(matchGlob("**/*.css", "app.css")).toBe(true);
  });

  it("a pattern without a slash matches the basename at any depth", () => {
    expect(matchGlob(".env*", ".env")).toBe(true);
    expect(matchGlob(".env*", "apps/x/.env.local")).toBe(true);
    expect(matchGlob("*.md", "docs/guide.md")).toBe(true);
    expect(matchGlob("*.md", "docs/guide.txt")).toBe(false);
  });
});

describe("scope guard evaluation — backend type", () => {
  it("allows the backend surface", () => {
    const r = evaluatePaths(
      config,
      backend,
      entries([
        ["A", "supabase/migrations/20261126000000_new.sql"],
        ["M", "src/lib/notifications.server.ts"],
        ["A", "src/routes/api/public/cron.x.ts"],
        ["M", "src/lib/booking.functions.ts"],
        ["A", "tests/unit/new.test.ts"],
        ["A", "scripts/new-script.mjs"],
        ["A", "docs/fault-precedence.md"],
        ["M", "package.json"],
      ]),
    );
    expect(r.violations).toEqual([]);
    expect(r.reviews).toEqual([]);
    expect(r.inScope).toHaveLength(8);
  });

  it("forbids the frontend surface, naming the rule", () => {
    const r = evaluatePaths(
      config,
      backend,
      entries([
        ["M", "src/components/today.tsx"],
        ["M", "src/styles/app.css"],
        ["M", "src/lib/brand.ts"],
        ["A", "tests/e2e/dashboard.spec.ts"],
        ["M", "src/routes/dashboard/index.tsx"],
      ]),
    );
    expect(r.violations.map((v) => v.path)).toEqual([
      "src/components/today.tsx",
      "src/styles/app.css",
      "src/lib/brand.ts",
      "tests/e2e/dashboard.spec.ts",
      "src/routes/dashboard/index.tsx",
    ]);
    for (const v of r.violations) expect(v.rule).toMatch(/^backend\.forbid\[\d+\]$/);
  });

  it("default-denies paths no allow rule covers", () => {
    const r = evaluatePaths(config, backend, entries([["M", "src/routes/u.$slug.book.tsx"]]));
    expect(r.violations).toHaveLength(1);
    expect(r.violations[0].rule).toBe("backend.allow");
  });

  it("alwaysForbidden wins over every type, including mixed", () => {
    const paths: Array<[string, string]> = [
      ["A", ".env.local"],
      ["A", "config/secrets/keys.txt"],
      ["M", ".github/workflows/deploy.yml"],
    ];
    for (const decl of [backend, { type: "mixed", ownerNote: "x" }]) {
      const r = evaluatePaths(config, decl, entries(paths));
      expect(r.violations.map((v) => v.rule)).toEqual([
        "alwaysForbidden[0]",
        "alwaysForbidden[2]",
        "alwaysForbidden[3]",
      ]);
    }
  });

  it("an edited applied migration is human review; a new one is in scope", () => {
    const edited = evaluatePaths(
      config,
      backend,
      entries([["M", "supabase/migrations/20261125050000_admission_hardening.sql"]]),
    );
    expect(edited.violations).toEqual([]);
    expect(edited.reviews).toHaveLength(1);
    expect(edited.reviews[0].rule).toMatch(/^humanReviewModifiedPaths/);

    const added = evaluatePaths(
      config,
      backend,
      entries([["A", "supabase/migrations/20261126000000_new.sql"]]),
    );
    expect(added.reviews).toEqual([]);
    expect(added.inScope).toEqual(["supabase/migrations/20261126000000_new.sql"]);
  });

  it("CSP/auth/RLS/workflow paths are human review, not pass or fail", () => {
    const r = evaluatePaths(
      config,
      backend,
      entries([
        ["M", "src/lib/security-headers.ts"],
        ["M", "src/integrations/supabase/auth-middleware.ts"],
        ["M", ".github/workflows/ci.yml"],
      ]),
    );
    expect(r.violations).toEqual([]);
    expect(r.reviews).toHaveLength(3);
  });
});

describe("scope guard evaluation — other types", () => {
  it("mixed requires an ownerNote", () => {
    const noNote = evaluatePaths(config, { type: "mixed", ownerNote: "" }, entries([["M", "src/lib/x.server.ts"]]));
    expect(noNote.violations.map((v) => v.rule)).toContain("mixed.ownerNote");
    const withNote = evaluatePaths(
      config,
      { type: "mixed", ownerNote: "contract change spans server + client" },
      entries([
        ["M", "src/lib/x.server.ts"],
        ["M", "src/components/y.tsx"],
      ]),
    );
    expect(withNote.violations).toEqual([]);
  });

  it("docs type allows docs and markdown only", () => {
    const r = evaluatePaths(
      config,
      { type: "docs" },
      entries([
        ["A", "docs/new.md"],
        ["M", "src/lib/x.server.ts"],
      ]),
    );
    expect(r.inScope).toEqual(["docs/new.md"]);
    expect(r.violations.map((v) => v.path)).toEqual(["src/lib/x.server.ts"]);
  });

  it("ui type mirrors backend: UI allowed, backend forbidden", () => {
    const r = evaluatePaths(
      config,
      { type: "ui" },
      entries([
        ["M", "src/components/today.tsx"],
        ["M", "src/lib/brand.ts"],
        ["A", "supabase/migrations/20261126000000_new.sql"],
        ["M", "src/routes/api/public/x.ts"],
      ]),
    );
    expect(r.inScope).toEqual(["src/components/today.tsx", "src/lib/brand.ts"]);
    expect(r.violations.map((v) => v.path)).toEqual([
      "supabase/migrations/20261126000000_new.sql",
      "src/routes/api/public/x.ts",
    ]);
  });

  it("an unknown type is a declaration violation", () => {
    const r = evaluatePaths(config, { type: "everything" }, entries([["M", "src/lib/x.server.ts"]]));
    expect(r.violations).toHaveLength(1);
    expect(r.violations[0].rule).toBe("declaration.type");
  });

  it("change-scope.json itself is always in scope", () => {
    const r = evaluatePaths(config, backend, entries([["A", "change-scope.json"]]));
    expect(r.violations).toEqual([]);
    expect(r.inScope).toEqual(["change-scope.json"]);
  });
});
