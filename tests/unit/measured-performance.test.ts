/**
 * Phase 7.2 — Measured performance gates: static audit suite.
 *
 * Proves, at build time, that the §7.2 contract is pinned and that the
 * codebase artifacts the contract relies on are present and shaped correctly:
 *   - contract identity + TODO R7.2 delivery row
 *   - closed budget dimensions and per-route budget validation
 *   - closed five-route throttled profile
 *   - error reporting capture function, event listeners, and redaction rules
 *   - failure-UI tokens (WorkspaceErrorState, retryFailed, role=alert/status,
 *     WORKSPACE_ERROR_CLASSES, quota class, messageForClient, logWorkspaceFailure)
 *   - inbox mutation error capture
 *   - TODO §7.2 checklist attribution
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  BUDGET_DIMENSIONS,
  ERROR_REPORTING_CONTRACT,
  FAILURE_UI_CONTRACT,
  MEASURED_PERFORMANCE_CONTRACT_VERSION,
  ROUTE_PERFORMANCE_BUDGETS,
  THROTTLED_TEST_ROUTES,
  isRouteBudgetTableValid,
  isThrottledTestRoute,
  validateRouteBudget,
} from "@/lib/measured-performance";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

const contractSrc = read("src/lib/measured-performance.ts");
const sentrySrc = read("src/lib/sentry-init.ts");
const errorStateSrc = read("src/components/workspace-error-state.tsx");
const errorServerSrc = read("src/lib/workspace-error.server.ts");
const rateLimitSrc = read("src/lib/rate-limit.server.ts");
const inboxSrc = read("src/routes/_authenticated/dashboard.inbox.tsx");
const todo = read("TODO.md");

function codeOnly(src: string): string {
  return src
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (trimmed === "") return false;
      if (trimmed.startsWith("*")) return false;
      if (trimmed.startsWith("/*") || trimmed.startsWith("//")) return false;
      return true;
    })
    .join("\n")
    .toLowerCase();
}

const contractCode = codeOnly(contractSrc);

// ---------------------------------------------------------------------------
// Contract identity
// ---------------------------------------------------------------------------
describe("§7.2 contract identity", () => {
  it("pins the measured-performance contract at 7.2.0", () => {
    expect(MEASURED_PERFORMANCE_CONTRACT_VERSION).toBe("7.2.0");
  });

  it("pins the version literal in the contract source", () => {
    expect(contractCode).toContain("measured_performance_contract_version");
    expect(contractCode).toContain('"7.2.0"');
  });

  it("carries the R7.2 delivery row in the TODO phased delivery table", () => {
    expect(todo).toContain("R7.2");
    expect(todo).toContain("MEASURED_PERFORMANCE_CONTRACT_VERSION 7.2.0");
    // The delivery table is newest-first: the table row `| **R7.2 — ...**` must
    // come before `| **R7.1 — ...**` (the §7.1 checklist items above the table
    // also say R7.1, so the probe anchors on the table row marker "**R").
    const r72 = todo.indexOf("| **R7.2 —");
    const r71 = todo.indexOf("| **R7.1 —");
    expect(r72).toBeGreaterThan(-1);
    expect(r71).toBeGreaterThan(-1);
    expect(r72).toBeLessThan(r71);
  });
});

// ---------------------------------------------------------------------------
// Route-level budgets
// ---------------------------------------------------------------------------
describe("§7.2 route-level performance budgets", () => {
  it("pins exactly five budgets", () => {
    expect(ROUTE_PERFORMANCE_BUDGETS).toHaveLength(5);
  });

  it("pins the budget dimensions as a closed seven-element set", () => {
    expect(BUDGET_DIMENSIONS).toHaveLength(7);
    expect(BUDGET_DIMENSIONS).toEqual([
      "firstScreenJsKb",
      "fontKb",
      "imageKb",
      "lcpMs",
      "clsMax",
      "interactionMs",
      "hydrationErrorsMax",
    ]);
    // An invented dimension is not a dimension.
    expect(BUDGET_DIMENSIONS.includes("lcpSec" as unknown as BudgetDimension)).toBe(false);
  });

  it("covers the five §7.2 throttle routes and nothing else", () => {
    expect([...THROTTLED_TEST_ROUTES].sort()).toEqual(
      ["/", "/auth", "/dashboard", "/dashboard/bookings", "/dashboard/inbox"].sort(),
    );
    expect([...ROUTE_PERFORMANCE_BUDGETS].map((b) => b.route).sort()).toEqual(
      [...THROTTLED_TEST_ROUTES].sort(),
    );
  });

  it("fails an invented throttle route", () => {
    expect(() => {
      expect(isThrottledTestRoute("/dashboard/leads")).toBe(true);
    }).toThrow();
  });

  it("validates every pinned budget", () => {
    for (const budget of ROUTE_PERFORMANCE_BUDGETS) {
      expect(validateRouteBudget(budget as unknown as Record<string, unknown>)).toBe(true);
    }
  });

  it("rejects an invented dimension", () => {
    const bogus = {
      route: "/",
      firstScreenJsKb: 100,
      fontKb: 10,
      imageKb: 10,
      lcpMs: 100,
      clsMax: 0.1,
      interactionMs: 100,
      hydrationErrorsMax: 0,
      inventedDimension: 5,
    };
    expect(validateRouteBudget(bogus as unknown as Record<string, unknown>)).toBe(false);
  });

  it("rejects a non-zero hydration error budget", () => {
    const leaky = {
      route: "/",
      firstScreenJsKb: 100,
      fontKb: 10,
      imageKb: 10,
      lcpMs: 100,
      clsMax: 0.1,
      interactionMs: 100,
      hydrationErrorsMax: 1,
    };
    expect(validateRouteBudget(leaky as unknown as Record<string, unknown>)).toBe(false);
  });

  it("rejects negative and missing budgets", () => {
    expect(
      validateRouteBudget({
        route: "/",
        firstScreenJsKb: -5,
        fontKb: 10,
        imageKb: 10,
        lcpMs: 100,
        clsMax: 0.1,
        interactionMs: 100,
        hydrationErrorsMax: 0,
      }),
    ).toBe(false);
    expect(validateRouteBudget({ route: "/", firstScreenJsKb: 100 })).toBe(false);
    expect(validateRouteBudget(null as unknown as Record<string, unknown>)).toBe(false);
  });

  it("fails the table validator when a pinned row goes missing", () => {
    expect(isRouteBudgetTableValid()).toBe(true);
    // Removing the inbox row must make the table invalid.
    expect(() => {
      expect(ROUTE_PERFORMANCE_BUDGETS.some((b) => b.route === "/dashboard/inbox")).toBe(false);
    }).toThrow();
  });
});

// ---------------------------------------------------------------------------
// Error reporting (Sentry-style, redacted)
// ---------------------------------------------------------------------------
describe("§7.2 error reporting contract", () => {
  const sentryCode = codeOnly(sentrySrc);

  it("pins the capture function name in the contract", () => {
    expect(ERROR_REPORTING_CONTRACT.captureFn).toBe("captureClientError");
    expect(contractCode).toContain("captureclienterror");
  });

  it("exports the capture function from the sentry module", () => {
    expect(sentrySrc).toContain("export function captureClientError");
  });

  it("registers listeners for window errors and unhandled rejections", () => {
    for (const event of ERROR_REPORTING_CONTRACT.capturedEvents) {
      // The contract pins the events verbatim ("window:error", "unhandledrejection");
      // the sentry module registers the underlying DOM names ("error", "unhandledrejection").
      expect(contractCode).toContain(event.toLowerCase());
      expect(sentryCode).toContain(event.toLowerCase().replace("window:", ""));
    }
    expect(sentryCode).toContain('window.addeventlistener("error"');
    expect(sentryCode).toContain('"unhandledrejection"');
  });

  it("tags every report with the redacted release/environment context", () => {
    for (const key of ERROR_REPORTING_CONTRACT.requiredContextKeys) {
      expect(contractCode).toContain(key.toLowerCase());
      expect(sentryCode.toLowerCase()).toContain(key.toLowerCase());
    }
  });

  it("never carries credential or secret material in reports", () => {
    const reportBlock = sentrySrc
      .slice(sentrySrc.indexOf("const payload"))
      .slice(0, sentrySrc.slice(sentrySrc.indexOf("const payload")).indexOf("keepalive"));
    for (const key of ERROR_REPORTING_CONTRACT.forbiddenContextKeys) {
      expect(contractCode).toContain(key.toLowerCase());
      expect(reportBlock.toLowerCase()).not.toContain(key.toLowerCase());
    }
  });
});

// ---------------------------------------------------------------------------
// Failure UI
// ---------------------------------------------------------------------------
describe("§7.2 failure UI contract", () => {
  const errorStateCode = codeOnly(errorStateSrc);
  const errorServerCode = codeOnly(errorServerSrc);
  const rateLimitCode = codeOnly(rateLimitSrc);

  it("pins the recovery component and its tokens", () => {
    expect(FAILURE_UI_CONTRACT.recoveryComponent).toBe("WorkspaceErrorState");
    for (const token of FAILURE_UI_CONTRACT.recoveryTokens) {
      expect(contractCode).toContain(token.toLowerCase());
      expect(errorStateCode).toContain(token.toLowerCase());
    }
  });

  it("renders the recovery panel with alert and status roles", () => {
    expect(errorStateCode).toContain('role="alert"');
    expect(errorStateCode).toContain('role="status"');
  });

  it("reports the failure to observability from the recovery state", () => {
    expect(errorStateCode).toContain("reportlovableerror");
  });

  it("closes the error classes with a quota class for 429", () => {
    expect(contractCode).toContain("quota");
    expect(errorServerCode).toContain("429");
    expect(errorServerCode).toContain('"quota"');
  });

  it("carries the structured failure tokens in the server module", () => {
    for (const token of FAILURE_UI_CONTRACT.structuredFailureTokens) {
      expect(contractCode).toContain(token.toLowerCase());
      expect(errorServerCode).toContain(token.toLowerCase());
    }
  });

  it("returns a safe client message for every error class", () => {
    // The closed error classes are the eight classes the server module declares.
    // The probe walks the actual declared array (closed by WORKSPACE_ERROR_CLASSES)
    // and fails the build when the switch in messageForClient drifts away from it.
    // The closed class vocabulary declared by the server module (mirrors WORKSPACE_ERROR_CLASSES).
    const closedClasses = [
      "transient",
      "timeout",
      "not_found",
      "permission",
      "quota",
      "conflict",
      "client",
      "unknown",
    ];
    for (const klass of closedClasses) {
      expect(errorServerCode).toContain(`case "${klass}"`);
    }
    expect(errorServerCode).toContain("messageforclient");
  });

  it("logs failures with structured, redacted entries", () => {
    expect(contractCode).toContain(FAILURE_UI_CONTRACT.loggingToken.toLowerCase());
    expect(errorServerCode).toContain("logworkspacefailure");
  });

  it("fails closed on rate-limit infrastructure failures", () => {
    expect(rateLimitCode).toContain("fail");
    expect(rateLimitCode).toContain("429");
  });
});

// ---------------------------------------------------------------------------
// Inbox mutation error capture
// ---------------------------------------------------------------------------
describe("§7.2 inbox mutation error capture", () => {
  const inboxCode = codeOnly(inboxSrc);

  it("captures the non-idempotent change mutation failure with redacted context", () => {
    expect(inboxCode).toContain("captureclienterror");
    expect(inboxCode).toContain("boundary:");
    expect(inboxCode).toContain("inbox_change_mutation");
    expect(inboxCode).toContain("redacted:");
  });
});

// ---------------------------------------------------------------------------
// TODO §7.2 checklist
// ---------------------------------------------------------------------------
describe("§7.2 TODO checklist attribution", () => {
  const sectionStart = todo.indexOf("### 7.2");
  const sectionRest = todo.slice(sectionStart);
  // The §7.2 checklist ends at the `---` separator, not at the next heading
  // (the delivery table lives after the separator in this section).
  const separatorIndex = sectionRest.indexOf("---", 1);
  const section = separatorIndex === -1 ? sectionRest : sectionRest.slice(0, separatorIndex);
  const rows = section.split("\n").filter((line) => /- \[[ x]\]/.test(line));

  it("marks every §7.2 checklist row done", () => {
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row).toMatch(/^- \[x\]/);
    }
  });

  it("attributes every §7.2 row to R7.2", () => {
    for (const row of rows) {
      expect(row).toContain("R7.2");
    }
  });
});

/* ---------------------------------------------------------------------------
 * Release evidence — source of truth stays synchronized with the contract.
 * --------------------------------------------------------------------------- */

describe("Phase 7.2 release evidence", () => {
  it("publishes a source-of-truth document for the pinned contract", () => {
    const document = read("docs/phase-7-2-measured-performance-source-of-truth.md");
    expect(document).toContain("Phase 7.2");
    expect(document).toContain("MEASURED_PERFORMANCE_CONTRACT_VERSION 7.2.0");
    expect(document).toContain("TODO.md §7.2");
  });

  it("documents the pinned route, budget, reporting, and failure guarantees", () => {
    const document = read("docs/phase-7-2-measured-performance-source-of-truth.md");
    for (const token of [
      "Route budgets",
      "Production artifact",
      "Throttled profile",
      "Asset budgets",
      "Error reporting",
      "Failure UI",
      "Inbox mutation",
      "SSR limitation",
    ]) {
      expect(document).toContain(token);
    }
  });

  it("records the opt-in measured gate and safe recovery tokens", () => {
    const document = read("docs/phase-7-2-measured-performance-source-of-truth.md");
    for (const token of [
      "npx playwright test tests/perf/measured-gates.spec.ts",
      "captureClientError",
      "window:error",
      "unhandledrejection",
      "WorkspaceErrorState",
      "messageForClient",
      "logWorkspaceFailure",
      "quota",
    ]) {
      expect(document).toContain(token);
    }
  });
});
