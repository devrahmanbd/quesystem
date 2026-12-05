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
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  evaluatePaths,
  loadDeclaration,
  matchGlob,
  resolveBase,
  resolveDeclarationSelection,
  validateDeclaration,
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
        ["M", "src/routes/dashboard/index.tsx"],
      ]),
    );
    expect(r.violations.map((v) => v.path)).toEqual([
      "src/components/today.tsx",
      "src/styles/app.css",
      "src/lib/brand.ts",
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

  it("permits the tracked root .env deletion only", () => {
    const result = evaluatePaths(config, backend, [{ status: "D", path: ".env" }]);
    expect(result.violations).toEqual([]);
    expect(result.inScope).toEqual([".env"]);
  });

  it.each([
    { status: "A", path: ".env" },
    { status: "M", path: ".env" },
    { status: "R", path: ".env", sourcePath: "public.txt" },
    { status: "R", path: "public.txt", sourcePath: ".env" },
    { status: "C", path: ".env", sourcePath: "public.txt" },
    { status: "D", path: "nested/.env" },
    { status: "D", path: "nested/.env.local" },
    { status: "D", path: ".env.local" },
  ])("continues to forbid $status $path", (entry) => {
    expect(evaluatePaths(config, backend, [entry]).violations[0].rule).toMatch(/^alwaysForbidden/);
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
    const noNote = evaluatePaths(
      config,
      { type: "mixed", ownerNote: "" },
      entries([["M", "src/lib/x.server.ts"]]),
    );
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
    const r = evaluatePaths(
      config,
      { type: "everything" },
      entries([["M", "src/lib/x.server.ts"]]),
    );
    expect(r.violations).toHaveLength(1);
    expect(r.violations[0].rule).toBe("declaration.type");
  });

  it("change-scope.json itself is always in scope", () => {
    const r = evaluatePaths(config, backend, entries([["A", "change-scope.json"]]));
    expect(r.violations).toEqual([]);
    expect(r.inScope).toEqual(["change-scope.json"]);
  });
});

describe("scope guard declaration selection (SCOPE_DECLARATION)", () => {
  const roots: string[] = [];
  const makeRoot = (files: Record<string, string>): string => {
    const root = mkdtempSync(path.join(tmpdir(), "scope-guard-test-"));
    roots.push(root);
    for (const [rel, content] of Object.entries(files)) {
      const abs = path.join(root, rel);
      mkdirSync(path.dirname(abs), { recursive: true });
      writeFileSync(abs, content);
    }
    return root;
  };
  afterEach(() => {
    while (roots.length > 0) {
      rmSync(roots.pop() as string, { recursive: true, force: true });
    }
  });

  it("unset SCOPE_DECLARATION falls back to the root change-scope.json", () => {
    const root = makeRoot({
      "change-scope.json": JSON.stringify({ type: "backend", base: "origin/main" }),
    });
    expect(resolveDeclarationSelection(root, undefined)).toMatchObject({
      ok: true,
      explicit: false,
      relPath: "change-scope.json",
    });
    const r = loadDeclaration(root, config, undefined);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.explicit).toBe(false);
      expect(r.relPath).toBe("change-scope.json");
      expect(r.declaration.type).toBe("backend");
    }
  });

  it("a missing root declaration fails closed with the legacy message", () => {
    const root = makeRoot({});
    const r = loadDeclaration(root, config, undefined);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/missing scope declaration at the repo root/);
  });

  it("an explicit selection loads the agent file, not the root file", () => {
    const root = makeRoot({
      "change-scope.json": JSON.stringify({ type: "backend", base: "origin/main" }),
      ".scope/muse.json": JSON.stringify({
        type: "mixed",
        base: "afb7fb82b80f672dcd2c9e3913590a825cba76e7",
        ownerNote: "agent scope",
      }),
    });
    const r = loadDeclaration(root, config, ".scope/muse.json");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.explicit).toBe(true);
      expect(r.relPath).toBe(".scope/muse.json");
      expect(r.declaration.type).toBe("mixed");
      expect(r.declaration.base).toBe("afb7fb82b80f672dcd2c9e3913590a825cba76e7");
    }
    // An absolute path inside the repo selects the same file and
    // normalizes to its repo-relative metadata path.
    const abs = loadDeclaration(root, config, path.join(root, ".scope/muse.json"));
    expect(abs.ok).toBe(true);
    if (abs.ok) expect(abs.relPath).toBe(".scope/muse.json");
  });

  it("an explicitly selected missing file fails closed — no silent fallback", () => {
    const root = makeRoot({
      "change-scope.json": JSON.stringify({ type: "backend", base: "origin/main" }),
    });
    const r = loadDeclaration(root, config, ".scope/muse.json");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/does not exist/);
  });

  it("malformed JSON in the selected file fails closed", () => {
    const root = makeRoot({ ".scope/muse.json": "{ not json" });
    const r = loadDeclaration(root, config, ".scope/muse.json");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/not valid JSON/);
  });

  it("an invalid selected declaration fails closed", () => {
    const root = makeRoot({
      ".scope/bad-type.json": JSON.stringify({ type: "everything" }),
      ".scope/no-note.json": JSON.stringify({ type: "mixed", ownerNote: "  " }),
      ".scope/not-object.json": JSON.stringify(["mixed"]),
    });
    for (const rel of [".scope/bad-type.json", ".scope/no-note.json", ".scope/not-object.json"]) {
      expect(loadDeclaration(root, config, rel).ok).toBe(false);
    }
    expect(validateDeclaration(config, { type: "everything" })).toHaveLength(1);
    expect(validateDeclaration(config, { type: "mixed", ownerNote: "" })).toHaveLength(1);
    expect(validateDeclaration(config, { type: "mixed", ownerNote: "spans both sides" })).toEqual(
      [],
    );
    expect(validateDeclaration(config, { type: "backend" })).toEqual([]);
  });

  it("selections resolving outside the repository are rejected", () => {
    const root = makeRoot({});
    for (const bad of ["../outside.json", "../../etc/passwd", "/etc/passwd", ".", ""]) {
      expect(resolveDeclarationSelection(root, bad).ok).toBe(false);
    }
  });

  it("a symlink inside the repo pointing outside it is rejected at load", () => {
    const outside = makeRoot({ "decl.json": JSON.stringify({ type: "backend" }) });
    const root = makeRoot({});
    symlinkSync(path.join(outside, "decl.json"), path.join(root, "linked.json"));
    const r = loadDeclaration(root, config, "linked.json");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/outside the repository/);
  });

  it("SCOPE_BASE overrides the selected declaration's base; declaration base next; origin/main last", () => {
    const decl = {
      type: "mixed",
      base: "afb7fb82b80f672dcd2c9e3913590a825cba76e7",
      ownerNote: "n",
    };
    expect(resolveBase({ SCOPE_BASE: "refs/heads/other" }, decl)).toBe("refs/heads/other");
    expect(resolveBase({}, decl)).toBe("afb7fb82b80f672dcd2c9e3913590a825cba76e7");
    expect(resolveBase({}, { type: "backend" })).toBe("origin/main");
    expect(resolveBase({ SCOPE_BASE: "" }, { type: "backend", base: "origin/develop" })).toBe(
      "origin/develop",
    );
  });
});

describe("scope guard declaration metadata exemption", () => {
  it("the selected declaration file is metadata, not a change", () => {
    const r = evaluatePaths(config, backend, entries([["A", ".scope/muse.json"]]), {
      declarationPath: ".scope/muse.json",
    });
    expect(r.violations).toEqual([]);
    expect(r.inScope).toEqual([".scope/muse.json"]);
  });

  it("without a selection naming it, a peer scope file is default-denied like any other path", () => {
    // .scope/muse.json itself is allow-listed under backend (Muse's own
    // coordination metadata — see the backend reconciliation tests), so the
    // default-deny control uses a peer file, which no allow rule covers.
    const r = evaluatePaths(config, backend, entries([["A", ".scope/codex.json"]]));
    expect(r.violations).toHaveLength(1);
    expect(r.violations[0].rule).toBe("backend.allow");
  });

  it("a peer scope file gets NO exemption from another agent's selection", () => {
    const r = evaluatePaths(
      config,
      backend,
      entries([
        ["A", ".scope/codex.json"],
        ["A", ".scope/antigravity.json"],
      ]),
      { declarationPath: ".scope/muse.json" },
    );
    expect(r.inScope).toEqual([]);
    expect(r.violations.map((v) => v.path)).toEqual([
      ".scope/codex.json",
      ".scope/antigravity.json",
    ]);
  });

  it("declaration violations are reported against the selected file, not the root file", () => {
    const r = evaluatePaths(config, { type: "everything" }, entries([]), {
      declarationPath: ".scope/muse.json",
    });
    expect(r.violations).toHaveLength(1);
    expect(r.violations[0].path).toBe(".scope/muse.json");
    expect(r.violations[0].rule).toBe("declaration.type");
  });
});

describe("scope guard evaluation — backend reconciliation (Phase 01 continuation)", () => {
  it("backend allows the full testing stack, including tests/e2e, and ops artifacts", () => {
    const r = evaluatePaths(
      config,
      backend,
      entries([
        ["A", "tests/e2e/cross-tenant-booking.spec.ts"],
        ["A", "tests/e2e/fixtures/auth.ts"],
        ["A", "ops/prometheus/que-alerts.yml"],
        ["A", "ops/grafana/que-backend-observability.json"],
        ["M", "src/lib/adapters/errors.ts"],
        ["M", "AGENTS.md"],
        ["M", "bombadil/README.md"],
        ["A", ".scope/muse.json"],
      ]),
      { declarationPath: "change-scope.json" },
    );
    expect(r.violations).toEqual([]);
    expect(r.reviews).toEqual([]);
    expect(r.inScope).toHaveLength(8);
  });

  it("backend still denies the authenticated dashboard surface and its stylesheet", () => {
    const r = evaluatePaths(
      config,
      backend,
      entries([
        ["M", "src/routes/_authenticated/dashboard.bookings.tsx"],
        ["M", "src/components/dashboard-shell.tsx"],
        ["M", "src/styles/dashboard-fixes.css"],
      ]),
    );
    expect(r.inScope).toEqual([]);
    expect(r.violations.map((v) => v.path)).toEqual([
      "src/routes/_authenticated/dashboard.bookings.tsx",
      "src/components/dashboard-shell.tsx",
      "src/styles/dashboard-fixes.css",
    ]);
    for (const v of r.violations) expect(v.rule).toMatch(/^backend\.forbid\[\d+\]$/);
  });
});

describe("scope guard evaluation — dashboard-ui type (Codex)", () => {
  const dashboardUi = { type: "dashboard-ui", base: "origin/main", ownerNote: "" };

  it("allows the real authenticated dashboard surface", () => {
    const r = evaluatePaths(
      config,
      dashboardUi,
      entries([
        ["M", "src/routes/_authenticated/dashboard.bookings.tsx"],
        ["M", "src/routes/_authenticated/dashboard.tsx"],
        ["A", "src/routes/_authenticated/dashboard/index.tsx"],
        ["M", "src/components/dashboard-shell.tsx"],
        ["M", "src/components/workspace-operational-home.tsx"],
        ["M", "src/components/ui/button.tsx"],
        ["M", "src/components/builder/builder-shell.tsx"],
        ["M", "src/styles/dashboard-fixes.css"],
        ["M", "src/lib/brand.ts"],
        ["M", "docs/handoffs/codex.md"],
      ]),
      { declarationPath: ".scope/codex.json" },
    );
    expect(r.violations).toEqual([]);
    expect(r.reviews).toEqual([]);
    expect(r.inScope).toHaveLength(10);
  });

  it("denies a server function", () => {
    const r = evaluatePaths(config, dashboardUi, entries([["M", "src/lib/booking.functions.ts"]]), {
      declarationPath: ".scope/codex.json",
    });
    expect(r.inScope).toEqual([]);
    expect(r.violations).toHaveLength(1);
    expect(r.violations[0].rule).toMatch(/^dashboard-ui\.forbid\[\d+\]$/);
  });

  it("denies a *.server.ts module", () => {
    const r = evaluatePaths(
      config,
      dashboardUi,
      entries([["M", "src/lib/notifications.server.ts"]]),
      { declarationPath: ".scope/codex.json" },
    );
    expect(r.inScope).toEqual([]);
    expect(r.violations).toHaveLength(1);
    expect(r.violations[0].rule).toMatch(/^dashboard-ui\.forbid\[\d+\]$/);
  });

  it("denies an API route", () => {
    const r = evaluatePaths(
      config,
      dashboardUi,
      entries([["A", "src/routes/api/public/healthz.ts"]]),
      { declarationPath: ".scope/codex.json" },
    );
    expect(r.inScope).toEqual([]);
    expect(r.violations).toHaveLength(1);
    expect(r.violations[0].rule).toMatch(/^dashboard-ui\.forbid\[\d+\]$/);
  });

  it("denies a migration / any SQL", () => {
    const r = evaluatePaths(
      config,
      dashboardUi,
      entries([
        ["A", "supabase/migrations/20261126000000_new.sql"],
        ["A", "tests/security/proof.local.sql"],
      ]),
      { declarationPath: ".scope/codex.json" },
    );
    expect(r.inScope).toEqual([]);
    expect(r.violations.map((v) => v.path)).toEqual([
      "supabase/migrations/20261126000000_new.sql",
      "tests/security/proof.local.sql",
    ]);
  });

  it("denies a test file", () => {
    const r = evaluatePaths(config, dashboardUi, entries([["A", "tests/unit/new.test.ts"]]), {
      declarationPath: ".scope/codex.json",
    });
    expect(r.inScope).toEqual([]);
    expect(r.violations).toHaveLength(1);
    expect(r.violations[0].rule).toMatch(/^dashboard-ui\.forbid\[\d+\]$/);
  });

  it("denies public marketing and public booking surfaces (default deny — not enumerated as allowed)", () => {
    const r = evaluatePaths(
      config,
      dashboardUi,
      entries([
        ["M", "src/routes/pricing.tsx"],
        ["M", "src/routes/u.$slug.book.tsx"],
        ["M", "src/components/marketing-page.tsx"],
        ["M", "src/styles.css"],
      ]),
      { declarationPath: ".scope/codex.json" },
    );
    expect(r.inScope).toEqual([]);
    expect(r.violations.map((v) => v.path)).toEqual([
      "src/routes/pricing.tsx",
      "src/routes/u.$slug.book.tsx",
      "src/components/marketing-page.tsx",
      "src/styles.css",
    ]);
    for (const v of r.violations) expect(v.rule).toBe("dashboard-ui.allow");
  });

  it("denies observability artifacts, CI config, peer handoffs and Muse's policy file", () => {
    const r = evaluatePaths(
      config,
      dashboardUi,
      entries([
        ["M", "ops/prometheus/que-alerts.yml"],
        ["A", ".github/CODEOWNERS"],
        ["M", "docs/handoffs/muse.md"],
        ["M", "docs/handoffs/README.md"],
        ["M", "AGENTS.md"],
        ["A", ".scope/muse.json"],
      ]),
      { declarationPath: ".scope/codex.json" },
    );
    expect(r.inScope).toEqual([]);
    expect(r.violations).toHaveLength(6);
    for (const v of r.violations) expect(v.rule).toMatch(/^dashboard-ui\.forbid\[\d+\]$/);
  });

  it("denies the admin and account route families — not the business dashboard", () => {
    const r = evaluatePaths(
      config,
      dashboardUi,
      entries([
        ["M", "src/routes/_authenticated/admin.tsx"],
        ["M", "src/routes/_authenticated/account.bookings.tsx"],
        ["M", "src/routes/_authenticated/-dashboard.analytics-page.tsx"],
      ]),
      { declarationPath: ".scope/codex.json" },
    );
    expect(r.inScope).toEqual([]);
    expect(r.violations).toHaveLength(3);
  });

  it("a dashboard-ui declaration validates against the contract", () => {
    expect(validateDeclaration(config, { type: "dashboard-ui" })).toEqual([]);
    expect(validateDeclaration(config, { type: "dashboard-ui", base: "origin/main" })).toEqual([]);
  });
});
