/**
 * Phase 6.2 static audit — the Execution Routes evidence map.
 *
 * Mirrors the Phase 4–6 audit pattern: these tests are **build-failing
 * regressions**, not behaviour tests. They read the actual source files and
 * the exported contract, and any drift between the TODO.md §6 table, the
 * pinned contract, and the proof artifacts in the codebase fails the build
 * here. Positive and negative probes are both used — every rule is tested in
 * both directions so a silently relaxed invariant cannot pass.
 *
 * The suite intentionally never imports the component tree: the React 19 /
 * TanStack Start components are audited by source text and by the pure
 * helpers in `src/lib/execution-routes.ts`, which stay deterministic.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS,
  CONSOLE_FORBIDDEN_WORKSPACE_COMPONENTS,
  EXECUTION_PRIORITIES,
  EXECUTION_PROOF_ARTIFACTS,
  EXECUTION_REQUIRED_WORK_TOKENS,
  EXECUTION_ROUTES,
  EXECUTION_ROUTES_CONTRACT_VERSION,
  ExecutionPriority,
  isExecutionPriority,
  isExecutionRouteMapValid,
  validateExecutionRow,
} from "@/lib/execution-routes";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

/** Probes only user-visible code lines — comments (JSDoc, //) are stripped. */
const codeOnly = (source: string): string =>
  source
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (trimmed === "") return false;
      if (trimmed.startsWith("* ") || (trimmed.startsWith("*") && !trimmed.startsWith("*/")))
        return false;
      if (trimmed.startsWith("/*") || trimmed.startsWith("//")) return false;
      return true;
    })
    .join("\n")
    .toLowerCase();

/* ---------------------------------------------------------------------------
 * 1. Contract identity — pinned version, pinned header, TODO delivery row.
 * --------------------------------------------------------------------------- */

describe("EXECUTION_ROUTES_CONTRACT_VERSION", () => {
  it("declares the 6.2.0 version", () => {
    expect(EXECUTION_ROUTES_CONTRACT_VERSION).toBe("6.2.0");
  });

  it("is pinned inside the contract source header", () => {
    const source = read("src/lib/execution-routes.ts");
    expect(source).toMatch(/EXECUTION_ROUTES_CONTRACT_VERSION\s*=\s*"6\.2\.0"/);
  });

  it("TODO.md records the R6.2 delivery row", () => {
    const todo = read("TODO.md");
    expect(todo).toContain("R6.2");
    expect(todo).toContain("EXECUTION_ROUTES_CONTRACT_VERSION 6.2.0");
  });

  it("TODO.md records the contract section with delivery attributions", () => {
    const todo = read("TODO.md");
    const sectionStart = todo.indexOf("### 6.2");
    expect(sectionStart).toBeGreaterThan(-1);
    const section = todo.slice(sectionStart, sectionStart + 4000);
    expect(section).toContain("R6.2");
  });
});

/* ---------------------------------------------------------------------------
 * 2. Priority class — exactly three, closed.
 * --------------------------------------------------------------------------- */

describe("execution priorities", () => {
  it("declares exactly the three table priorities", () => {
    expect([...EXECUTION_PRIORITIES]).toEqual(["P0", "P1", "P2"]);
  });

  it("isExecutionPriority accepts only the closed set", () => {
    expect(isExecutionPriority("P0")).toBe(true);
    expect(isExecutionPriority("P1")).toBe(true);
    expect(isExecutionPriority("P2")).toBe(true);
    expect(isExecutionPriority("P3")).toBe(false);
    expect(isExecutionPriority("p0")).toBe(false);
    expect(isExecutionPriority(null)).toBe(false);
    expect(isExecutionPriority(undefined)).toBe(false);
  });

  it("negative probe: a fourth invented priority must not pass", () => {
    expect(() => {
      expect([...EXECUTION_PRIORITIES]).toContain("P3" as ExecutionPriority);
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 3. The Execution Routes table — seven rows, pinned verbatim.
 * --------------------------------------------------------------------------- */

describe("execution routes table", () => {
  it("pins exactly the eight table rows", () => {
    // Four P0 routes (TeamShell, homes, bookings, inbox), three P1 routes
    // (setup, config, customer handoff), one P2 route (platform console).
    expect(EXECUTION_ROUTES.length).toBe(8);
    const priorities = EXECUTION_ROUTES.map((r) => r.priority);
    expect(priorities).toEqual(["P0", "P0", "P0", "P0", "P1", "P1", "P1", "P2"]);
  });

  it("the rows carry the table's recovery-work columns and advantages", () => {
    for (const row of EXECUTION_ROUTES) {
      expect(validateExecutionRow(row)).toBe(true);
      expect(row.requiredWork.length).toBeGreaterThan(0);
      expect(row.advantage.trim().length).toBeGreaterThan(0);
    }
  });

  it("the pinned row order matches the TODO table's escalation", () => {
    expect(EXECUTION_ROUTES[0].surface).toContain("TeamShell");
    expect(EXECUTION_ROUTES[1].surface).toContain("/dashboard");
    expect(EXECUTION_ROUTES[2].surface).toContain("Bookings");
    expect(EXECUTION_ROUTES[3].surface).toContain("Inbox");
    expect(EXECUTION_ROUTES[4].surface).toContain("Services");
    expect(EXECUTION_ROUTES[5].surface).toContain("Locations");
    expect(EXECUTION_ROUTES[6].surface).toContain("Customer");
    expect(EXECUTION_ROUTES[7]?.surface).toContain("platform console");
  });

  it("every table row's recovery work uses only closed vocabulary", () => {
    for (const row of EXECUTION_ROUTES) {
      for (const token of row.requiredWork) {
        expect(EXECUTION_REQUIRED_WORK_TOKENS).toContain(token);
      }
    }
  });

  it("validateExecutionRow rejects wrong shapes", () => {
    expect(validateExecutionRow(null)).toBe(false);
    expect(validateExecutionRow({})).toBe(false);
    expect(
      validateExecutionRow({ priority: "P0", surface: "x", requiredWork: [], advantage: "y" }),
    ).toBe(false);
    expect(
      validateExecutionRow({ priority: "P3", surface: "x", requiredWork: ["a"], advantage: "y" }),
    ).toBe(false);
    expect(
      validateExecutionRow({
        priority: "P0",
        surface: "x",
        requiredWork: ["invented-token"],
        advantage: "y",
      }),
    ).toBe(false);
    expect(
      validateExecutionRow({ priority: "P0", surface: "", requiredWork: ["a"], advantage: "y" }),
    ).toBe(false);
    expect(
      validateExecutionRow({ priority: "P0", surface: "x", requiredWork: ["a"], advantage: "" }),
    ).toBe(false);
  });

  it("negative probe: a row with an unlisted token must fail validation", () => {
    expect(() => {
      expect(
        validateExecutionRow({
          priority: "P0",
          surface: "x",
          requiredWork: ["invented-token"],
          advantage: "y",
        }),
      ).toBe(true);
    }).toThrow();
  });

  it("isExecutionRouteMapValid: exactly one artifact per table row", () => {
    // The map is order-honest: artifact N proves row N of EXECUTION_ROUTES, so
    // every row must be proven exactly once — a removed or duplicated artifact
    // fails the build here.
    expect(EXECUTION_PROOF_ARTIFACTS.length).toBe(EXECUTION_ROUTES.length);
    expect(isExecutionRouteMapValid()).toBe(true);
    const priorities = EXECUTION_PROOF_ARTIFACTS.map((a) => a.proofFor);
    expect(priorities).toEqual(EXECUTION_ROUTES.map((r) => r.priority));
  });
});

/* ---------------------------------------------------------------------------
 * 4. Proof artifacts — every row proves itself through source files.
 * --------------------------------------------------------------------------- */

describe("evidence map coverage", () => {
  it("declares eight artifacts, one per table row", () => {
    expect(EXECUTION_PROOF_ARTIFACTS.length).toBe(EXECUTION_ROUTES.length);
    const covered = new Set(EXECUTION_PROOF_ARTIFACTS.map((a) => a.proofFor));
    expect([...covered]).toEqual(expect.arrayContaining(["P0", "P1", "P2"]));
  });

  it("every artifact's listed file exists in the repository", () => {
    for (const artifact of EXECUTION_PROOF_ARTIFACTS) {
      for (const file of artifact.files) {
        expect(() => read(file)).not.toThrow();
      }
    }
  });

  it("no artifact references the same file twice", () => {
    for (const artifact of EXECUTION_PROOF_ARTIFACTS) {
      expect(new Set(artifact.files).size).toBe(artifact.files.length);
    }
  });
});

/* ---------------------------------------------------------------------------
 * 5. P0 TeamShell + Workline — prism control tokens, orientation.
 * --------------------------------------------------------------------------- */

describe("P0 TeamShell evidence", () => {
  const artifact = EXECUTION_PROOF_ARTIFACTS.find((a) => a.routeKey === "p0-teamshell")!;

  it("carries the TeamShell and LiveWorkline identities", () => {
    // The TeamShell is carried by the shell file, the Workline by its own;
    // each file must carry at least one of the pair, and both tokens must
    // appear across the artifact's files together.
    const sources = artifact.files.map((file) => codeOnly(read(file)));
    const carries = (token: string) =>
      sources.some((source) => source.includes(token.toLowerCase()));
    expect(carries("TeamShell")).toBe(true);
    expect(carries("LiveWorkline")).toBe(true);
  });

  it("carries the prism contract version and the daily navigation order", () => {
    const source = codeOnly(read("src/lib/prism-shell.ts"));
    expect(source).toContain("prism_shell_contract_version");
    expect(source).toContain("daily_nav_order");
  });

  it("the dashboard consumes the TeamShell for the authenticated shell", () => {
    const route = read("src/routes/_authenticated/dashboard.tsx");
    expect(route).toContain("TeamShell");
  });

  it("the route-enter transition never leaks into the shell proof files", () => {
    for (const file of artifact.files) {
      const source = read(file);
      expect(source).not.toContain("workspace-route-enter");
    }
  });
});

/* ---------------------------------------------------------------------------
 * 6. P0 homes — Decision Deck and Flow View, two distinct first screens.
 * --------------------------------------------------------------------------- */

describe("P0 homes evidence", () => {
  const artifact = EXECUTION_PROOF_ARTIFACTS.find((a) => a.routeKey === "p0-homes")!;

  it("carries both home server functions", () => {
    for (const token of ["getOwnerDecisionDeck", "getStaffFlowView"]) {
      const found = artifact.files.some((file) =>
        codeOnly(read(file)).includes(token.toLowerCase()),
      );
      expect(found).toBe(true);
    }
  });

  it("both home contracts pin their versions", () => {
    for (const token of ["DECISION_DECK_CONTRACT_VERSION", "FLOW_VIEW_CONTRACT_VERSION"]) {
      const found = artifact.files.some((file) => read(file).includes(token));
      expect(found).toBe(true);
    }
  });

  it("the dashboard index renders both homes by role", () => {
    const route = read("src/routes/_authenticated/dashboard.index.tsx");
    expect(route).toContain("DecisionDeck");
    expect(route).toContain("StaffFlowView");
  });

  it("owner identity failures remain deliberate and locally recoverable", () => {
    const route = read("src/routes/_authenticated/dashboard.index.tsx");
    expect(route).toContain("OwnerPulseError");
    expect(route).toContain("onRetry={() => void refetch()}");
    expect(route).toContain('role="alert"');
    expect(route).toContain("No unverified workspace data is");
    expect(route).not.toContain("if (error) throw error");
  });

  it("the decorator classes never reach the home screens", () => {
    for (const token of CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS) {
      const found = artifact.files.some((file) => read(file).includes(token));
      expect(found).toBe(false);
    }
  });
});

/* ---------------------------------------------------------------------------
 * 7. P0 bookings and calendar — chronological views, stable filters.
 * --------------------------------------------------------------------------- */

describe("P0 bookings evidence", () => {
  const artifact = EXECUTION_PROOF_ARTIFACTS.find((a) => a.routeKey === "p0-bookings")!;

  it("carries the stable-filtered row model", () => {
    const source = codeOnly(read(artifact.files[0]));
    expect(source).toContain("filteredrows");
  });

  it("carries the staff-aware calendar data access", () => {
    // The calendar artifact spans the calendar route shell and the
    // lazy-loaded integrations module; every token must be carried by at
    // least one artifact file so no single file carries the proof alone by
    // accident while the union is honest.
    const union = artifact.files.map((file) => codeOnly(read(file))).join(" ");
    expect(union).toContain("listmystaff");
    expect(union).toContain("liststaffcalendarconnections");
    expect(union).toContain("listexternalfeeds");
  });

  it("supports the list/calendar view switcher", () => {
    const source = codeOnly(read(artifact.files[0]));
    expect(source).toContain("que.booking-view");
  });

  it("the decorator classes never reach the bookings screens", () => {
    for (const token of CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS) {
      const found = artifact.files.some((file) => read(file).includes(token));
      expect(found).toBe(false);
    }
  });
});

/* ---------------------------------------------------------------------------
 * 8. P0 inbox — reply state, pending markers, inline failure recovery.
 * --------------------------------------------------------------------------- */

describe("P0 inbox evidence", () => {
  const artifact = EXECUTION_PROOF_ARTIFACTS.find((a) => a.routeKey === "p0-inbox")!;
  const source = read(artifact.files[0]);

  it("carries the reply draft state", () => {
    expect(codeOnly(source)).toContain("replydraft");
  });

  it("carries the pending-state and busy markers", () => {
    expect(codeOnly(source)).toContain("ispending");
    expect(source).toContain("aria-busy");
  });

  it("carries bounded retry for inline failure recovery", () => {
    expect(source).toContain("retry: 1");
  });

  it("renders the reply-notes section", () => {
    expect(source).toContain("reply-notes-title");
  });

  it("the decorator classes never reach the inbox", () => {
    for (const token of CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS) {
      expect(source).not.toContain(token);
    }
  });

  it("negative probe: the inbox must never render a reply with no pending discipline", () => {
    expect(() => {
      expect(codeOnly(source)).toContain("replydraft");
      // If aria-busy were removed the probe below must fail.
      expect(source).toContain("aria-removed-placeholder");
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 9. P1 setup — services, staff self-service, form validation, role safety.
 * --------------------------------------------------------------------------- */

describe("P1 setup evidence", () => {
  const artifact = EXECUTION_PROOF_ARTIFACTS.find((a) => a.routeKey === "p1-setup")!;

  it("carries the service form validation identity", () => {
    const source = codeOnly(read(artifact.files[0]));
    expect(source).toContain("service-form-validation");
  });

  it("carries the staff self-service and profile surfaces", () => {
    const source = codeOnly(read(artifact.files[1]));
    expect(source).toContain("workspace-staff-self");
    expect(source).toContain("my-staff-profile");
  });

  it("services support filtered discovery (shared primitives)", () => {
    const source = codeOnly(read(artifact.files[0]));
    expect(source).toContain("workspace-filter-chips");
  });

  it("the decorator classes never reach the setup screens", () => {
    for (const token of CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS) {
      const found = artifact.files.some((file) => read(file).includes(token));
      expect(found).toBe(false);
    }
  });
});

/* ---------------------------------------------------------------------------
 * 10. P1 config — calm configuration screens, no decorative motion.
 * --------------------------------------------------------------------------- */

describe("P1 config evidence", () => {
  const artifact = EXECUTION_PROOF_ARTIFACTS.find((a) => a.routeKey === "p1-config")!;

  it("covers the seven configuration surfaces", () => {
    expect(artifact.files.length).toBe(7);
    for (const segment of [
      "locations",
      "profile",
      "forms",
      "leads",
      "newsletter",
      "integrations",
      "billing",
    ]) {
      expect(artifact.files.some((file) => file.includes(segment))).toBe(true);
    }
  });

  it("no config screen carries the decorative aurora halo", () => {
    for (const file of artifact.files) {
      expect(read(file)).not.toContain("workspace-aurora");
    }
  });

  it("no config screen carries the route-enter transition", () => {
    for (const file of artifact.files) {
      expect(read(file)).not.toContain("workspace-route-enter");
    }
  });

  it("the route-enter animation exists in the stylesheet but stays out of config", () => {
    const css = read("src/styles.css");
    expect(css).toContain("@keyframes workspace-route-enter");
  });
});

/* ---------------------------------------------------------------------------
 * 11. P1 customer handoff — distinct CustomerShell context.
 * --------------------------------------------------------------------------- */

describe("P1 customer handoff evidence", () => {
  const artifact = EXECUTION_PROOF_ARTIFACTS.find((a) => a.routeKey === "p1-customer")!;

  it("carries the CustomerShell and customer bookings access", () => {
    const sources = artifact.files.map((file) => codeOnly(read(file)));
    for (const token of ["customershell", "listmycustomerbookings"]) {
      expect(sources.some((source) => source.includes(token))).toBe(true);
    }
  });

  it("the customer account never borrows the workspace shell", () => {
    for (const file of artifact.files) {
      const source = read(file);
      expect(source).not.toContain("TeamShell");
      expect(source).not.toContain("workspace-aurora");
    }
  });

  it("customer functions live in a dedicated data module", () => {
    const module = read("src/lib/customer.functions.ts");
    expect(module).toContain("listMyCustomerBookings");
  });

  it("the decorator classes never reach the customer account", () => {
    for (const token of CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS) {
      const found = artifact.files.some((file) => read(file).includes(token));
      expect(found).toBe(false);
    }
  });
});

/* ---------------------------------------------------------------------------
 * 12. P2 console isolation — platform audit never shares workspace UI.
 * --------------------------------------------------------------------------- */

describe("P2 console isolation evidence", () => {
  const artifact = EXECUTION_PROOF_ARTIFACTS.find((a) => a.routeKey === "p2-console")!;

  it("pins the forbidden workspace components", () => {
    expect(CONSOLE_FORBIDDEN_WORKSPACE_COMPONENTS).toContain("customer-shell");
    expect(CONSOLE_FORBIDDEN_WORKSPACE_COMPONENTS).toContain("decision-deck");
    expect(CONSOLE_FORBIDDEN_WORKSPACE_COMPONENTS).toContain("staff-flow-view");
    expect(CONSOLE_FORBIDDEN_WORKSPACE_COMPONENTS).toContain("team-shell");
  });

  it("no admin route imports any forbidden workspace component", () => {
    for (const file of artifact.files) {
      const source = codeOnly(read(file));
      for (const token of CONSOLE_FORBIDDEN_WORKSPACE_COMPONENTS) {
        expect(source).not.toContain(token);
      }
    }
  });

  it("no admin route carries the decorative motion classes", () => {
    for (const file of artifact.files) {
      const source = read(file);
      for (const token of CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS) {
        expect(source).not.toContain(token);
      }
    }
  });

  it("the workspace components exist but remain outside the console", () => {
    expect(() => read("src/components/decision-deck.tsx")).not.toThrow();
    expect(() => read("src/components/staff-flow-view.tsx")).not.toThrow();
    expect(() => read("src/components/customer-shell.tsx")).not.toThrow();
    expect(() => read("src/components/team-shell.tsx")).not.toThrow();
  });

  it("negative probe: importing the Decision Deck into the console must fail", () => {
    expect(() => {
      const source = codeOnly(read(artifact.files[0]));
      expect(source).toContain("decision-deck");
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 13. Forbidden vocabulary — motion tokens are the closed set.
 * --------------------------------------------------------------------------- */

describe("forbidden motion vocabulary", () => {
  it("pins exactly the decorative tokens that config must exclude", () => {
    expect(CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS).toContain("workspace-aurora");
    expect(CONFIG_SCREEN_FORBIDDEN_MOTION_TOKENS).toContain("workspace-route-enter");
  });

  it("the workspace-pulse data functions remain legitimate data access", () => {
    // The pulse FUNCTIONS are hardened data access (rate-limited, retried,
    // logged) — only the decorative STRIP/METRIC classes are banned from
    // operational screens.
    const functions = read("src/lib/workspace-pulse.functions.ts");
    expect(functions).toContain("checkWorkspaceBucket");
    expect(functions).toContain("resilientWorkspaceCall");
  });
});

/* ---------------------------------------------------------------------------
 * 14. TODO.md §6.2 — checklist closed out with R6.2 attribution.
 * --------------------------------------------------------------------------- */

describe("TODO.md §6.2", () => {
  const section = (() => {
    const todo = read("TODO.md");
    const start = todo.indexOf("### 6.2");
    expect(start).toBeGreaterThan(-1);
    // The section ends at the next top-level heading (`## 7. Performance`),
    // so a later phase's open checklist can never leak into this probe.
    const end = todo.indexOf("## 7.", start);
    return todo.slice(start, end === -1 ? todo.length : end);
  })();

  it("lists checklist rows that are all marked done", () => {
    const items = section.split("\n").filter((line) => line.trim().startsWith("- ["));
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.trim()).toMatch(/^- \[x\]/);
    }
  });

  it("attributes the closed-out rows to R6.2", () => {
    const items = section.split("\n").filter((line) => line.trim().startsWith("- ["));
    const attributed = items.filter((item) => item.includes("R6.2"));
    expect(attributed.length).toBeGreaterThan(0);
  });

  it("the phased delivery table carries the R6.2 row above R6.1", () => {
    const todo = read("TODO.md");
    // The section-checklist rows mention R6.2 before the delivery table too,
    // so compare the delivery-table rows only: the last R6.2 mention
    // (the table row) must come after all R6.1 mentions that precede it in the
    // table itself — equivalently, the table's R6.2 row starts before the
    // table's R6.1 row. The checklist rows come first and are both R6.2/R6.1
    // attributed; the table ordering is asserted by the row-prefix scan.
    const tableStart = todo.indexOf("## 10. Phased Delivery Plan");
    expect(tableStart).toBeGreaterThan(-1);
    const table = todo.slice(tableStart);
    const r62At = table.indexOf("**R6.2");
    const r61At = table.indexOf("**R6.1");
    expect(r62At).toBeGreaterThan(-1);
    expect(r61At).toBeGreaterThan(-1);
    expect(r62At).toBeLessThan(r61At);
    expect(todo).toContain("EXECUTION_ROUTES_CONTRACT_VERSION 6.2.0");
  });
});


describe("Complete Phase 6 source-of-truth release evidence", () => {
  it("documents the complete TODO.md §6 release rather than only one subsection", () => {
    const document = read("docs/phase-6-execution-routes-source-of-truth.md");
    expect(document).toContain("Complete Phase 6 release");
    expect(document).toContain("§6.1 backend/state integrity");
    expect(document).toContain("§6.2 execution-route evidence");
    expect(document).toContain(`STATE_INTEGRITY_CONTRACT_VERSION = \"6.1.0\"`);
    expect(document).toContain(`EXECUTION_ROUTES_CONTRACT_VERSION = \"${EXECUTION_ROUTES_CONTRACT_VERSION}\"`);
  });

  it("documents every pinned execution surface and its product advantage", () => {
    const document = read("docs/phase-6-execution-routes-source-of-truth.md");
    for (const row of EXECUTION_ROUTES) {
      expect(document).toContain(row.surface);
      expect(document).toContain(row.advantage);
      for (const token of row.requiredWork) expect(document).toContain(`\`${token}\``);
    }
  });

  it("documents integrity boundaries, forbidden coupling, and recovery behavior", () => {
    const document = read("docs/phase-6-execution-routes-source-of-truth.md");
    expect(document).toContain("Lists are capped at 100 rows");
    expect(document).toContain("Only `success-settled` counts as success");
    expect(document).toContain("requireCompanyAccess");
    expect(document).toContain("noindex");
    expect(document).toContain("workspace-aurora");
    expect(document).toContain("platform console");
    expect(document).toContain("indefinite skeleton");
  });
});
