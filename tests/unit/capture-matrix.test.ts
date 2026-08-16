/**
 * Phase 9.2 static audit — Capture matrix.
 *
 * Proves the §9.2 contract is closed, honest, and attributed:
 *   1. Contract identity and version pin.
 *   2. Every closed set (viewports, states, surfaces, matrix rows) rejects
 *      invented tokens by positive probe — the build fails when someone
 *      invents a surface instead of amending the contract.
 *   3. The TODO §9.2 triplet (1440/768/375) is the only viewport set, with
 *      real pixel specs for Playwright.
 *   4. Every §9.2 surface from the TODO is present in the matrix.
 *   5. Provenance validation fails entries missing any required field.
 *   6. The review contract refuses concept/static/generated/mock claims
 *      as live-dashboard claims (positive probes).
 *   7. The regression policy cannot pass with a missing baseline, its
 *      threshold is inside the sane band, and it covers exactly the §9.2
 *      viewports.
 *   8. The register refuses customer-identifying keys and validates
 *      sign-offs.
 *   9. The reduced-motion capture policy requires real media emulation
 *      and pins the Phase 8 decorative-motion vocabulary.
 *   10. TODO.md §9.2 is attributed to R9.2 and the delivery table carries
 *       the R9.2 row.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CAPTURE_MATRICES,
  CAPTURE_MATRIX_CONTRACT_VERSION,
  CAPTURE_MATRIX_VIEWPORTS,
  CAPTURE_MATRIX_VIEWPORT_SPECS,
  CAPTURE_STATES,
  CAPTURE_STATE_LABELS,
  FORBIDDEN_CAPTURE_CLAIMS,
  LEGITIMATE_CAPTURE_CLAIM_MARKERS,
  REDUCED_MOTION_CAPTURE_POLICY,
  REGISTER_FORBIDDEN_KEYS,
  VISUAL_REGRESSION_POLICY,
  buildCaptureMatrixPolicy,
  isCaptureMatrixViewport,
  isCaptureState,
  isReducedMotionCapturePolicyValid,
  scanReviewClaims,
  validateCaptureEntryProvenance,
  validateCaptureMatrixPolicy,
  validateCaptureMatrixRows,
  validateCaptureMatrixViewport,
  validateCaptureState,
  validateRegisterEntry,
  validateVisualRegressionPolicy,
} from "../../src/lib/capture-matrix";

const REPO = resolve(import.meta.dirname ?? __dirname, "../..");
const TODO_PATH = resolve(REPO, "TODO.md");

/* ---------------------------------------------------------------------------
 * 1. Contract identity.
 * --------------------------------------------------------------------------- */
describe("Phase 9.2 contract identity", () => {
  it("pins contract version 9.2.0", () => {
    expect(CAPTURE_MATRIX_CONTRACT_VERSION).toBe("9.2.0");
  });

  it("builds a policy whose version matches the contract", () => {
    const policy = buildCaptureMatrixPolicy();
    expect(policy.version).toBe("9.2.0");
    expect(validateCaptureMatrixPolicy(policy)).toEqual({ valid: true, reasons: [] });
  });
});

/* ---------------------------------------------------------------------------
 * 2. Closed sets reject invented tokens.
 * --------------------------------------------------------------------------- */
describe("closed viewport set", () => {
  it("covers exactly the TODO §9.2 triplet", () => {
    expect([...CAPTURE_MATRIX_VIEWPORTS]).toEqual(["desktop-1440", "tablet-768", "mobile-375"]);
  });

  it("carries real Playwright pixel specs for all three viewports", () => {
    for (const viewport of CAPTURE_MATRIX_VIEWPORTS) {
      const spec = CAPTURE_MATRIX_VIEWPORT_SPECS[viewport];
      expect(spec.width).toBeGreaterThan(300);
      expect(spec.height).toBeGreaterThan(500);
      expect(typeof spec.humanLabel).toBe("string");
    }
    expect(CAPTURE_MATRIX_VIEWPORT_SPECS["desktop-1440"].width).toBe(1440);
    expect(CAPTURE_MATRIX_VIEWPORT_SPECS["tablet-768"].width).toBe(768);
    expect(CAPTURE_MATRIX_VIEWPORT_SPECS["mobile-375"].width).toBe(375);
  });

  it("rejects an invented viewport token", () => {
    expect(isCaptureMatrixViewport("invented-1200")).toBe(false);
    expect(() => validateCaptureMatrixViewport("invented-1200")).toThrow(
      /CAPTURE_MATRIX_VIEWPORTS violation/,
    );
  });

  it("accepts every viewport in the closed set", () => {
    for (const v of CAPTURE_MATRIX_VIEWPORTS) {
      expect(isCaptureMatrixViewport(v)).toBe(true);
      expect(() => validateCaptureMatrixViewport(v)).not.toThrow();
    }
  });
});

describe("closed capture-state set", () => {
  it("rejects an invented surface token", () => {
    expect(isCaptureState("inventedSurface")).toBe(false);
    expect(() => validateCaptureState("inventedSurface")).toThrow(/CAPTURE_STATES violation/);
  });

  it("labels every declared state", () => {
    for (const state of CAPTURE_STATES) {
      expect(typeof CAPTURE_STATE_LABELS[state]).toBe("string");
      expect(CAPTURE_STATE_LABELS[state].length).toBeGreaterThan(3);
    }
  });
});

/* ---------------------------------------------------------------------------
 * 3. The matrix rows are contract-clean and cover the TODO §9.2 surfaces.
 * --------------------------------------------------------------------------- */
describe("capture matrix coverage", () => {
  const todoSurfaces = [
    "decisionDeck",
    "flowView",
    "workline",
    "worklineStates",
    "bookingTimeline",
    "inboxTriage",
    "serviceSetup",
    "availabilityException",
    "contextSwitcher",
    "loading",
    "empty",
    "error",
    "reducedMotion",
  ] as const;

  it("validates every matrix row against the contract", () => {
    expect(validateCaptureMatrixRows(CAPTURE_MATRICES)).toBe(true);
  });

  it("covers every TODO §9.2 surface exactly once", () => {
    const surfaces = CAPTURE_MATRICES.map((row) => row.surface);
    for (const surface of todoSurfaces) {
      expect(surfaces).toContain(surface);
      expect(surfaces.filter((s) => s === surface)).toHaveLength(1);
    }
    // Nothing extra: the matrix is closed to the TODO's list.
    expect(surfaces.length).toBe(todoSurfaces.length);
  });

  it("requires the TODO-mandated viewport trio on operational surfaces", () => {
    const operational = [
      "decisionDeck",
      "flowView",
      "workline",
      "bookingTimeline",
      "inboxTriage",
      "serviceSetup",
      "availabilityException",
      "contextSwitcher",
    ] as const;
    for (const row of CAPTURE_MATRICES) {
      if (operational.includes(row.surface)) {
        expect([...row.viewports]).toEqual(["desktop-1440", "tablet-768", "mobile-375"]);
      }
    }
  });

  it("pairs each surface with its owning persona from the TODO", () => {
    const byPersona = new Map(CAPTURE_MATRICES.map((row) => [row.surface, row.persona]));
    expect(byPersona.get("decisionDeck")).toBe("owner");
    expect(byPersona.get("flowView")).toBe("staff");
    expect(byPersona.get("workline")).toBe("owner");
    expect(byPersona.get("bookingTimeline")).toBe("owner");
    expect(byPersona.get("inboxTriage")).toBe("owner");
    expect(byPersona.get("serviceSetup")).toBe("owner");
    expect(byPersona.get("availabilityException")).toBe("owner");
    expect(byPersona.get("contextSwitcher")).toBe("owner");
  });

  it("routes each surface to a real application route", () => {
    for (const row of CAPTURE_MATRICES) {
      expect(row.route.startsWith("/")).toBe(true);
      expect(row.route).not.toContain(" ");
    }
    const routes = new Set(CAPTURE_MATRICES.map((row) => row.route));
    expect(routes.has("/dashboard")).toBe(true);
    expect(routes.has("/dashboard/bookings")).toBe(true);
    expect(routes.has("/dashboard/inbox")).toBe(true);
    expect(routes.has("/dashboard/services")).toBe(true);
    expect(routes.has("/dashboard/staff-overrides")).toBe(true);
  });

  it("rejects a matrix containing an invented row", () => {
    const withFake = [
      ...CAPTURE_MATRICES,
      {
        surface: "inventedSurface" as never,
        route: "/dashboard",
        persona: "owner",
        viewports: ["desktop-1440"],
        mustShow: "something invented",
      },
    ];
    expect(validateCaptureMatrixRows(withFake)).toBe(false);
  });
});

/* ---------------------------------------------------------------------------
 * 4. Provenance — every entry must carry persona, route, viewport, seed
 *    revision, capture date, and source environment.
 * --------------------------------------------------------------------------- */
describe("capture entry provenance", () => {
  const complete = {
    id: "decisionDeck:owner:desktop-1440",
    surface: "decisionDeck" as const,
    route: "/dashboard",
    persona: "owner" as const,
    viewport: "desktop-1440" as const,
    seedRevision: "seed:que-demo",
    captureDate: "2026-08-15T12:00:00.000Z",
    sourceEnv: "local-seeded" as const,
    reviewStatus: "needs_review" as const,
    reducedMotionEmulated: false,
  };

  it("accepts a provenance-complete entry", () => {
    expect(validateCaptureEntryProvenance(complete)).toEqual({ valid: true, missing: [] });
  });

  it("fails an entry missing the seed revision", () => {
    const { seedRevision, ...rest } = complete;
    void seedRevision;
    expect(validateCaptureEntryProvenance(rest)).toEqual({
      valid: false,
      missing: expect.arrayContaining(["seedRevision"]),
    });
  });

  it("fails an entry missing the capture date", () => {
    const { captureDate, ...rest } = complete;
    void captureDate;
    expect(validateCaptureEntryProvenance(rest)).toEqual({
      valid: false,
      missing: expect.arrayContaining(["captureDate"]),
    });
  });

  it("fails an entry with an invented viewport token", () => {
    expect(
      validateCaptureEntryProvenance({ ...complete, viewport: "invented-999" as never }),
    ).toEqual({
      valid: false,
      missing: expect.arrayContaining(["viewport:invented-token"]),
    });
  });

  it("fails a null entry entirely", () => {
    const result = validateCaptureEntryProvenance(null);
    expect(result.valid).toBe(false);
    expect(result.missing.length).toBeGreaterThan(5);
  });
});

/* ---------------------------------------------------------------------------
 * 5. Review contract — no old concept, static HTML preview, or generated
 *    mock may be called the live dashboard.
 * --------------------------------------------------------------------------- */
describe("review claims scanner", () => {
  it("is clean about legitimate capture vocabulary", () => {
    const legit = [
      "captured-from seeded-tenant against synthetic-data",
      "frame needs_review until approved",
      "reduced-motion emulation enabled",
      "release evidence preserved in the operational verification register",
    ];
    for (const claim of legit) {
      expect(scanReviewClaims(claim).clean).toBe(true);
      expect(scanReviewClaims(claim).violations).toHaveLength(0);
    }
  });

  it("refuses a concept version claimed as live", () => {
    const result = scanReviewClaims("concept-v2 presented as live-dashboard demo");
    expect(result.clean).toBe(false);
    expect(result.violations.length).toBeGreaterThan(0);
  });

  it("refuses a static HTML preview claimed as dashboard", () => {
    const result = scanReviewClaims("static-html-preview of the live dashboard");
    expect(result.clean).toBe(false);
  });

  it("refuses an AI-generated mock claimed as the live dashboard", () => {
    const result = scanReviewClaims("ai-generated-mock standing in for the live-dashboard");
    expect(result.clean).toBe(false);
  });

  it("refuses a figma concept rendered as the dashboard", () => {
    const result = scanReviewClaims("figma-mock exported as the dashboard surface");
    expect(result.clean).toBe(false);
  });

  it("refuses an old concept version", () => {
    const result = scanReviewClaims("this frame comes from the old-concept-version iteration");
    expect(result.clean).toBe(false);
  });

  it("has a non-empty forbidden pattern list", () => {
    expect(FORBIDDEN_CAPTURE_CLAIMS.length).toBeGreaterThanOrEqual(5);
    for (const { pattern } of FORBIDDEN_CAPTURE_CLAIMS) {
      expect(pattern instanceof RegExp).toBe(true);
    }
  });

  it("carries legitimate markers that describe captures honestly", () => {
    expect(LEGITIMATE_CAPTURE_CLAIM_MARKERS.length).toBeGreaterThanOrEqual(4);
  });
});

/* ---------------------------------------------------------------------------
 * 6. Visual regression policy — honest baselines, sane thresholds, closed
 *    viewport coverage.
 * --------------------------------------------------------------------------- */
describe("visual regression policy", () => {
  it("pins the contract version", () => {
    expect(VISUAL_REGRESSION_POLICY.version).toBe("9.2.0");
  });

  it("holds the threshold inside the sane band (0, 0.05)", () => {
    expect(VISUAL_REGRESSION_POLICY.maxDiffRatio).toBeGreaterThan(0);
    expect(VISUAL_REGRESSION_POLICY.maxDiffRatio).toBeLessThan(0.05);
    expect(VISUAL_REGRESSION_POLICY.maxDiffRatio).toBe(0.002);
  });

  it("never passes with a missing baseline — establish only", () => {
    expect(VISUAL_REGRESSION_POLICY.missingBaselineBehavior).toBe("establish");
    const violated = validateVisualRegressionPolicy({
      ...VISUAL_REGRESSION_POLICY,
      missingBaselineBehavior: "pass" as never,
    });
    expect(violated.valid).toBe(false);
    expect(violated.reasons.some((r) => r.includes("establish"))).toBe(true);
  });

  it("covers exactly the three §9.2 viewports", () => {
    expect([...VISUAL_REGRESSION_POLICY.coveredViewports]).toEqual([...CAPTURE_MATRIX_VIEWPORTS]);
  });

  it("rejects a policy with an unlisted covered viewport", () => {
    const bad = validateVisualRegressionPolicy({
      ...VISUAL_REGRESSION_POLICY,
      coveredViewports: ["desktop-1440", "tablet-768", "invented-900"],
    });
    expect(bad.valid).toBe(false);
    expect(bad.reasons.some((r) => r.includes("coveredViewports"))).toBe(true);
  });

  it("rejects a policy with a wrong contract version", () => {
    const bad = validateVisualRegressionPolicy({
      ...VISUAL_REGRESSION_POLICY,
      version: "9.1.0",
    });
    expect(bad.valid).toBe(false);
  });

  it("rejects a permissive (too-large) diff threshold", () => {
    const bad = validateVisualRegressionPolicy({ ...VISUAL_REGRESSION_POLICY, maxDiffRatio: 0.1 });
    expect(bad.valid).toBe(false);
  });

  it("points the register at the operational verification register path", () => {
    expect(VISUAL_REGRESSION_POLICY.registerPath).toBe(
      "tests/.artifacts/verification-register.json",
    );
  });
});

/* ---------------------------------------------------------------------------
 * 7. Operational verification register — redaction by construction.
 * --------------------------------------------------------------------------- */
describe("verification register schema", () => {
  const validEntry = {
    id: "a1b2c3d4e5f6",
    surface: "decisionDeck" as const,
    viewport: "desktop-1440" as const,
    baselineEstablishedAt: "2026-08-15T12:00:00.000Z",
    diffRatio: 0.0005,
    verdict: "unchanged" as const,
    signedBy: null,
    signedAt: null,
    redactedSummary: "no regression for decisionDeck at desktop-1440: ratio 0.000500",
  };

  it("accepts a well-formed entry", () => {
    expect(validateRegisterEntry(validEntry)).toEqual({ valid: true, reasons: [] });
  });

  it("refuses a customer-identifying email key", () => {
    expect(validateRegisterEntry({ ...validEntry, email: "someone@example.com" } as never)).toEqual(
      {
        valid: false,
        reasons: expect.arrayContaining([expect.stringContaining("email")]),
      },
    );
  });

  it("refuses a customer name key", () => {
    const check = validateRegisterEntry({ ...validEntry, name: "Real Person" } as never);
    expect(check.valid).toBe(false);
    expect(check.reasons.some((r) => r.includes("name"))).toBe(true);
  });

  it("refuses a customer identity key", () => {
    const check = validateRegisterEntry({ ...validEntry, customerIdentity: "cust-1" } as never);
    expect(check.valid).toBe(false);
  });

  it("requires matched sign-off timestamps", () => {
    const check = validateRegisterEntry({ ...validEntry, signedBy: "human" } as never);
    expect(check.valid).toBe(false);
    expect(check.reasons.some((r) => r.includes("signedAt"))).toBe(true);
  });

  it("accepts a fully signed entry", () => {
    const check = validateRegisterEntry({
      ...validEntry,
      signedBy: "marketing-lead",
      signedAt: "2026-08-15T12:30:00.000Z",
    });
    expect(check.valid).toBe(true);
  });

  it("refuses a null entry", () => {
    expect(validateRegisterEntry(null)).toEqual({ valid: false, reasons: ["entry is absent"] });
  });

  it("covers the full customer-PII set in its forbidden keys", () => {
    expect(REGISTER_FORBIDDEN_KEYS.length).toBeGreaterThanOrEqual(4);
    for (const key of ["email", "name", "phone", "address", "customerIdentity"] as const) {
      expect([...REGISTER_FORBIDDEN_KEYS]).toContain(key);
    }
  });
});

/* ---------------------------------------------------------------------------
 * 8. Reduced-motion capture policy — real emulation, Phase 8 vocabulary.
 * --------------------------------------------------------------------------- */
describe("reduced-motion capture policy", () => {
  it("requires media emulation rather than accidental absence", () => {
    expect(REDUCED_MOTION_CAPTURE_POLICY.requiresMediaEmulation).toBe(true);
    expect(isReducedMotionCapturePolicyValid()).toBe(true);
  });

  it("pins the Phase 8 decorative-motion tokens as the off-list", () => {
    const off = REDUCED_MOTION_CAPTURE_POLICY.decorativeMotionMustBeOff;
    expect(off.length).toBeGreaterThanOrEqual(8);
    for (const token of off) {
      expect(typeof token).toBe("string");
      expect(token.startsWith("workspace-") || token.startsWith("que-")).toBe(true);
    }
  });

  it("keeps the two legitimate information-bearing spins", () => {
    const kept = REDUCED_MOTION_CAPTURE_POLICY.informationBearingMotionMayStay;
    expect([...kept]).toContain("workspace-spin");
    expect([...kept]).toContain("workspace-workline-spin");
    expect(kept.length).toBe(2);
  });

  it("is versioned at 9.2.0", () => {
    expect(REDUCED_MOTION_CAPTURE_POLICY.version).toBe("9.2.0");
  });
});

/* ---------------------------------------------------------------------------
 * 9. TODO.md §9.2 attribution.
 * --------------------------------------------------------------------------- */
describe("TODO §9.2 attribution", () => {
  it("exists and marks every §9.2 item done under R9.2", () => {
    expect(existsSync(TODO_PATH)).toBe(true);
    const todo = readFileSync(TODO_PATH, "utf8");
    const section = todo.split("### 9.2 Capture matrix")[1]?.split("### 9.3")[0] ?? "";
    expect(section.length).toBeGreaterThan(0);
    const rows = section.split("\n").filter((line) => line.trim().startsWith("- ["));
    expect(rows.length).toBeGreaterThanOrEqual(3);
    for (const row of rows) {
      expect(row).toMatch(/^-\s\[x\]/);
      expect(row).toContain("(R9.2");
    }
  });

  it("carries the R9.2 delivery row above R9.1 in the phased delivery table", () => {
    const todo = readFileSync(TODO_PATH, "utf8");
    const pos92 = todo.indexOf("**R9.2");
    const pos91 = todo.indexOf("**R9.1");
    expect(pos92).toBeGreaterThan(-1);
    expect(pos91).toBeGreaterThan(-1);
    expect(pos92).toBeLessThan(pos91);
  });
});


describe("Phase 9.2 — source-of-truth release evidence", () => {
  it("keeps the visual QA artifact synchronized with the pinned contract", () => {
    const document = readFileSync(
      resolve(REPO, "docs/phase-9-2-visual-qa-source-of-truth.md"),
      "utf8",
    );
    expect(document).toContain("Phase 9.2 — Visual QA Workflow Source of Truth");
    expect(document).toContain("CAPTURE_MATRIX_CONTRACT_VERSION = 9.2.0");
    expect(document).toContain("desktop-1440");
    expect(document).toContain("tablet-768");
    expect(document).toContain("mobile-375");
    expect(document).toContain("Provenance and failure truth");
  });

  it("documents the closed capture and regression guarantees", () => {
    const document = readFileSync(
      resolve(REPO, "docs/phase-9-2-visual-qa-source-of-truth.md"),
      "utf8",
    );
    expect(document).toContain("missingBaselineBehavior: pass");
    expect(document).toContain("maxDiffRatio = 0.002");
    expect(document).toContain("prefers-reduced-motion: reduce");
    expect(document).toContain("RateLimited");
    expect(document).toContain("tests/.artifacts/verification-register.json");
  });

  it("documents the privacy and human-review boundary", () => {
    const document = readFileSync(
      resolve(REPO, "docs/phase-9-2-visual-qa-source-of-truth.md"),
      "utf8",
    );
    expect(document).toContain("customer-identifying keys");
    expect(document).toContain("signedBy");
    expect(document).toContain("signedAt");
    expect(document).toContain("generated mock");
    expect(document).toContain("source of truth is synchronized");
  });
});
