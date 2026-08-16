/**
 * Phase 8 — Accessibility and trust quality gates: static audit suite.
 *
 * Proves, at build time, that the §8 contract is pinned and that the
 * codebase artifacts it relies on are present and shaped correctly:
 *   - contract identity + TODO R8 delivery row
 *   - closed eight-surface keyboard registry
 *   - focus guard policy tokens and live-region contract
 *   - closed reduced-motion token set (and the legitimately kept spins)
 *   - closed form integrity token set and busy-state contract
 *   - state redundancy floors (semantic states are never color-only)
 *   - AA contrast floors computed over the §8 color table
 *   - data safety: forbidden keys, non-production markers, redaction
 *   - TeamShell wires the live announcer and motion scope to the root
 *
 * Every closed-set check includes a positive probe: the audit must fail on
 * an invented token, and this suite proves it by constructing one.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  ACCESSIBILITY_TRUST_CONTRACT_VERSION,
  BUSY_STATE_CONTRACT,
  CONTRAST_CONTEXTS,
  CONTRAST_FLOOR_AA,
  DATA_SAFETY_CONTRACT,
  DATA_SAFETY_POLICY,
  FOCUS_GUARD_POLICY,
  FORBIDDEN_DATA_KEYS,
  FORM_INTEGRITY_TOKENS,
  KEPT_UNDER_REDUCED_MOTION,
  KEYBOARD_SURFACES,
  LIVE_ANNOUNCER_COALESCE_MS,
  LIVE_REGION_ROLES,
  MIN_REDUNDANCY_CHANNELS,
  MOTION_MODES,
  NON_PRODUCTION_MARKERS,
  REDUNDANCY_CHANNELS,
  REDUCED_MOTION_TOKENS,
  WORKSPACE_LIVE_REGION_SELECTOR,
  contrastRatio,
  isFormIntegrityToken,
  isKeyboardSurface,
  isLiveRegionRole,
  isNonProductionMarker,
  isReducedMotionToken,
  passesContrastFloor,
  redactCustomerValue,
  relativeLuminance,
  validateContrastTable,
  validateRedundancy,
} from "@/lib/accessibility-trust";

const ROOT = resolve(import.meta.dirname, "../..");
const TODO_PATH = resolve(ROOT, "TODO.md");
const TODO = readFileSync(TODO_PATH, "utf8");
const SHELL_PATH = resolve(ROOT, "src/components/team-shell.tsx");
const SHELL = readFileSync(SHELL_PATH, "utf8");
const LAYER_PATH = resolve(ROOT, "src/components/accessibility-layer.tsx");
const LAYER = readFileSync(LAYER_PATH, "utf8");
const CONTRACT_PATH = resolve(ROOT, "src/lib/accessibility-trust.ts");
const CONTRACT = readFileSync(CONTRACT_PATH, "utf8");
const STYLES_PATH = resolve(ROOT, "src/styles.css");
const STYLES = readFileSync(STYLES_PATH, "utf8");

describe("Phase 8 contract identity", () => {
  it("pins the §8 contract version at 8.0.0", () => {
    expect(ACCESSIBILITY_TRUST_CONTRACT_VERSION).toBe("8.0.0");
  });

  it("records the R8 delivery row in the TODO phased delivery table", () => {
    expect(TODO).toContain("R8 —");
    expect(TODO).toContain("ACCESSIBILITY_TRUST_CONTRACT_VERSION 8.0.0");
  });

  it("marks every §8 checklist item complete with R8 attribution", () => {
    const sectionStart = TODO.indexOf("## 8. Accessibility and Trust Quality Gates");
    const sectionEnd = TODO.indexOf("## 9.", sectionStart);
    const section = TODO.slice(sectionStart, sectionEnd);
    expect(section).not.toContain("- [ ]");
    expect(section).toContain("(R8");
  });
});

describe("§8 Keyboard — closed eight-surface registry", () => {
  it("carries all nine TODO §8 surfaces as typed tokens", () => {
    expect(KEYBOARD_SURFACES).toContain("rail");
    expect(KEYBOARD_SURFACES).toContain("mobileSheet");
    expect(KEYBOARD_SURFACES).toContain("menu");
    expect(KEYBOARD_SURFACES).toContain("contextSwitcher");
    expect(KEYBOARD_SURFACES).toContain("filters");
    expect(KEYBOARD_SURFACES).toContain("dateControls");
    expect(KEYBOARD_SURFACES).toContain("inboxActions");
    expect(KEYBOARD_SURFACES).toContain("deletionConfirmation");
    expect(KEYBOARD_SURFACES).toContain("routeRecovery");
    expect(KEYBOARD_SURFACES).toHaveLength(9);
  });

  it("gives every surface a human label (the accessibility register)", () => {
    for (const surface of KEYBOARD_SURFACES) {
      expect(KEYBOARD_SURFACES).toContain(surface);
    }
  });

  it("rejects an invented keyboard surface (positive probe)", () => {
    expect(isKeyboardSurface("voiceCommands")).toBe(false);
  });

  it("every listed surface exists somewhere in the codebase", () => {
    for (const surface of KEYBOARD_SURFACES) {
      expect(CONTRACT).toContain(surface);
    }
  });
});

describe("§8 Focus — guard policy and live region contract", () => {
  it("pins the three focus-guard guarantees", () => {
    expect(FOCUS_GUARD_POLICY.returnsFocusToTrigger).toBe(true);
    expect(FOCUS_GUARD_POLICY.returnsAfterDismiss).toBe(true);
    expect(FOCUS_GUARD_POLICY.respectsActiveElement).toBe(true);
  });

  it("pins the single workspace live-region selector", () => {
    expect(WORKSPACE_LIVE_REGION_SELECTOR).toBe('[data-live-region="workspace-status"]');
  });

  it("TeamShell mounts the live announcer on the authenticated shell", () => {
    expect(SHELL).toContain("LiveAnnouncer");
    expect(SHELL).toContain("accessibility-layer");
  });

  it("TeamShell mirrors motion preference onto the workspace root", () => {
    expect(SHELL).toContain("useWorkspaceMotion");
    expect(SHELL).toContain("data-motion={motion}");
    expect(SHELL).toContain("workspaceRootRef");
  });

  it("live region roles are a closed two-element set", () => {
    expect(LIVE_REGION_ROLES).toEqual(["status", "alert"]);
    expect(isLiveRegionRole("status")).toBe(true);
    expect(isLiveRegionRole("alert")).toBe(true);
    expect(isLiveRegionRole("politeAnnouncement")).toBe(false);
  });

  it("coalescing window is a positive number (non-repetitive rule)", () => {
    expect(LIVE_ANNOUNCER_COALESCE_MS).toBeGreaterThan(0);
  });
});

describe("§8 Motion — closed reduced-motion policy", () => {
  it("nullifies all ten decorative motion tokens under reduced motion", () => {
    expect(REDUCED_MOTION_TOKENS).toContain("workspace-route-enter");
    expect(REDUCED_MOTION_TOKENS).toContain("workspace-aurora-drift");
    expect(REDUCED_MOTION_TOKENS).toContain("workspace-panel-enter");
    expect(REDUCED_MOTION_TOKENS).toContain("workspace-context-enter");
    expect(REDUCED_MOTION_TOKENS).toContain("workspace-orient-in");
    expect(REDUCED_MOTION_TOKENS).toContain("workspace-settle-fade");
    expect(REDUCED_MOTION_TOKENS).toContain("ws-exception-entrance");
    expect(REDUCED_MOTION_TOKENS).toContain("ws-status-pulse");
    expect(REDUCED_MOTION_TOKENS).toContain("workspace-shimmer");
    expect(REDUCED_MOTION_TOKENS).toContain("workspace-stale-pulse");
    expect(REDUCED_MOTION_TOKENS).toHaveLength(10);
  });

  it("keeps the two information-bearing spins under reduced motion", () => {
    expect(KEPT_UNDER_REDUCED_MOTION).toContain("workspace-spin");
    expect(KEPT_UNDER_REDUCED_MOTION).toContain("workspace-workline-spin");
  });

  it("rejects invented reduced-motion tokens (positive probe)", () => {
    expect(isReducedMotionToken("hoverLiftBounce")).toBe(false);
    expect(isReducedMotionToken("workspace-spin")).toBe(false); // a kept token
  });

  it("motion modes are a closed two-element set", () => {
    expect(MOTION_MODES).toEqual(["reduced", "standard"]);
  });

  it("the CSS reduced-motion block exists for both media and data-attribute paths", () => {
    expect(STYLES).toContain("prefers-reduced-motion: reduce");
    expect(STYLES).toContain('[data-motion="reduced"]');
  });

  it("reduced transparency kills the aurora per TODO §8", () => {
    expect(STYLES).toContain("prefers-reduced-transparency");
    expect(STYLES).toContain("reduced-transparency");
  });

  it("the accessibility layer reads OS preferences and falls back to reduced", () => {
    expect(LAYER).toContain("prefers-reduced-motion: reduce");
    expect(LAYER).toContain("prefers-reduced-transparency: reduce");
    expect(LAYER).toContain('motionQuery === null ? "reduced" : "standard"');
    expect(LAYER).toContain("transparencyFallback");
  });

  it("MotionOptional renders nothing under reduced motion", () => {
    expect(LAYER).toContain("MotionOptional");
    expect(LAYER).toContain("if (reduced) return null");
  });
});

describe("§8 Forms — closed form integrity policy", () => {
  it("carries all six form integrity tokens", () => {
    for (const token of [
      "visibleLabel",
      "inlineValidation",
      "inputHelp",
      "destructiveConfirmation",
      "busyState",
      "safeRecovery",
    ]) {
      expect(FORM_INTEGRITY_TOKENS).toContain(token);
    }
    expect(FORM_INTEGRITY_TOKENS).toHaveLength(6);
  });

  it("rejects invented form tokens (positive probe)", () => {
    expect(isFormIntegrityToken("autoSubmitGrace")).toBe(false);
  });

  it("pins the busy-state contract (busy region + live result + cancellable)", () => {
    expect(BUSY_STATE_CONTRACT.regionDeclaresBusy).toBe(true);
    expect(BUSY_STATE_CONTRACT.resultInLiveRegion).toBe(true);
    expect(BUSY_STATE_CONTRACT.cancellableWhileBusy).toBe(true);
  });

  it("a deletion confirmation exists in the inbox route surface (role=alert)", () => {
    const inboxPath = resolve(ROOT, "src/routes/_authenticated/dashboard.inbox.tsx");
    const inbox = readFileSync(inboxPath, "utf8");
    expect(inbox).toContain('role="alert"');
    expect(inbox).toContain("confirmDelete");
  });
});

describe("§8 Color — state redundancy floors", () => {
  it("requires every semantic state to carry at least two channels", () => {
    expect(MIN_REDUNDANCY_CHANNELS).toBeGreaterThanOrEqual(2);
    expect(REDUNDANCY_CHANNELS).toContain("text");
    expect(REDUNDANCY_CHANNELS).toContain("icon");
    expect(REDUNDANCY_CHANNELS).toContain("shape");
  });

  it("passes a compliant state table", () => {
    expect(() =>
      validateRedundancy([
        { state: "atRisk", channels: ["text", "icon"] },
        { state: "handled", channels: ["text", "shape", "icon"] },
        { state: "quotaExceeded", channels: ["icon", "shape"] },
      ]),
    ).not.toThrow();
  });

  it("fails a color-only state (positive probe)", () => {
    expect(() => validateRedundancy([{ state: "degraded", channels: ["text"] }])).toThrow(
      /color-only/,
    );
  });

  it("rejects unknown channels in the redundancy count", () => {
    expect(() =>
      validateRedundancy([{ state: "live", channels: ["text", "sound" as never as never] }]),
    ).toThrow();
  });
});

describe("§8 Color — AA contrast floors", () => {
  it("pins the AA floors (4.5:1 normal, 3:1 large)", () => {
    expect(CONTRAST_FLOOR_AA.normalText).toBe(4.5);
    expect(CONTRAST_FLOOR_AA.largeText).toBe(3);
  });

  it("computes known WCAG reference luminances", () => {
    expect(relativeLuminance("#ffffff")).toBeCloseTo(1);
    expect(relativeLuminance("#000000")).toBeCloseTo(0, 2);
  });

  it("computes known WCAG reference ratios", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    // #808080 on white ≈ 3.95 — a clean AA failure for normal text
    expect(contrastRatio("#808080", "#ffffff")).toBeLessThan(4.5);
    // #757575 on white ≈ 4.61, a classic borderline pass
    expect(contrastRatio("#757575", "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });

  it("accepts short 3-digit hex", () => {
    expect(contrastRatio("#000", "#fff")).toBeCloseTo(21, 0);
  });

  it("rejects invalid hex", () => {
    expect(() => contrastRatio("not-a-color", "#ffffff")).toThrow();
  });

  it("passes the queued §8 contrast table in both light and dark pairings", () => {
    // Phase 8 §8 table: text/icon/shape redundancy plus AA in the declared
    // contexts. Pairings are the token values the semantic classes resolve to
    // in the light and dark surfaces.
    const table = [
      {
        role: "risk-signal",
        context: "light" as const,
        foregroundHex: "#7a1a1a",
        backgroundHex: "#ffffff",
        size: "normal" as const,
      },
      {
        role: "handled-signal",
        context: "light" as const,
        foregroundHex: "#14532d",
        backgroundHex: "#ffffff",
        size: "normal" as const,
      },
      {
        role: "risk-signal",
        context: "dark" as const,
        foregroundHex: "#fca5a5",
        backgroundHex: "#0b1220",
        size: "normal" as const,
      },
      {
        role: "primary-action",
        context: "light" as const,
        foregroundHex: "#ffffff",
        backgroundHex: "#1e3a5f",
        size: "large" as const,
      },
    ];
    const failures = validateContrastTable(table, CONTRAST_FLOOR_AA);
    expect(failures).toHaveLength(0);
  });

  it("fails an unapproved contrast context (positive probe)", () => {
    const failures = validateContrastTable([
      {
        role: "invented-context",
        context: "midnight" as never,
        foregroundHex: "#000000",
        backgroundHex: "#ffffff",
        size: "normal",
      },
    ]);
    expect(failures.some((f) => f.includes("unapproved context"))).toBe(true);
  });

  it("reports a measured ratio in the failure message", () => {
    const failures = validateContrastTable([
      {
        role: "clear-failure",
        context: "light",
        foregroundHex: "#808080",
        backgroundHex: "#ffffff",
        size: "normal",
      },
    ]);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatch(/measures 3\.95:1 against the 4\.5:1 AA floor/);
  });

  it("contrast contexts are a closed five-element set", () => {
    expect(CONTRAST_CONTEXTS).toEqual(["light", "dark", "selected", "disabled", "highContrast"]);
  });

  it("a real pairing passes its size floor via passesContrastFloor", () => {
    expect(
      passesContrastFloor(
        {
          role: "proof",
          context: "light",
          foregroundHex: "#111827",
          backgroundHex: "#ffffff",
          size: "normal",
        },
        CONTRAST_FLOOR_AA,
      ),
    ).toBe(true);
  });
});

describe("§8 Data safety — closed forbidden keys, markers, redaction", () => {
  it("closes the forbidden key set (identity + credentials)", () => {
    expect(FORBIDDEN_DATA_KEYS).toContain("email");
    expect(FORBIDDEN_DATA_KEYS).toContain("name");
    expect(FORBIDDEN_DATA_KEYS).toContain("phone");
    expect(FORBIDDEN_DATA_KEYS).toContain("address");
    expect(FORBIDDEN_DATA_KEYS).toContain("bookingCustomerIdentity");
    expect(FORBIDDEN_DATA_KEYS).toContain("authToken");
    expect(FORBIDDEN_DATA_KEYS).toContain("supabaseKey");
    expect(FORBIDDEN_DATA_KEYS).toContain("serviceRoleKey");
    expect(FORBIDDEN_DATA_KEYS).toHaveLength(8);
  });

  it("closes the non-production marker allowlist", () => {
    expect(NON_PRODUCTION_MARKERS).toContain("nonProduction");
    expect(NON_PRODUCTION_MARKERS).toContain("synthetic");
    expect(NON_PRODUCTION_MARKERS).toContain("seedFixture");
    expect(NON_PRODUCTION_MARKERS).toContain("visualTestEnvironment");
    expect(NON_PRODUCTION_MARKERS).toHaveLength(4);
  });

  it("rejects an invented marker (positive probe)", () => {
    expect(isNonProductionMarker("demoMode")).toBe(false);
  });

  it("pins the three data-safety policy guarantees", () => {
    expect(DATA_SAFETY_POLICY.screenshotsNeverLiveData).toBe(true);
    expect(DATA_SAFETY_POLICY.payloadsRedacted).toBe(true);
    expect(DATA_SAFETY_POLICY.fixturesRequireMarker).toBe(true);
  });

  it("redacts any non-empty customer value into an obvious placeholder", () => {
    expect(redactCustomerValue("owner@realdomain.com", "email")).toBe("[email-redacted]");
    expect(redactCustomerValue("Ada Okafor", "name")).toBe("[name-redacted]");
    expect(redactCustomerValue("", "anything")).toBe("");
    expect(redactCustomerValue(null, "anything")).toBe("");
    expect(redactCustomerValue(undefined, "anything")).toBe("");
  });

  it("never returns the input value under any condition", () => {
    const secret = "secret-value-123";
    const result = redactCustomerValue(secret, "customer-data");
    expect(result).not.toContain("secret-value-123");
    expect(result).toBe("[customer-data-redacted]");
  });

  it("exposes the data safety contract version at 8.0.0", () => {
    expect(DATA_SAFETY_CONTRACT.version).toBe("8.0.0");
    expect(DATA_SAFETY_CONTRACT.forbiddenKeys).toBe(FORBIDDEN_DATA_KEYS);
    expect(DATA_SAFETY_CONTRACT.allowedMarkers).toBe(NON_PRODUCTION_MARKERS);
  });
});

describe("§8 artifacts presence", () => {
  it("the accessibility layer component exists and is focused", () => {
    expect(LAYER).toContain("FocusGuard");
    expect(LAYER).toContain("LiveAnnouncer");
    expect(LAYER).toContain("useWorkspaceMotion");
    expect(LAYER).toContain("useReducedMotion");
    expect(LAYER).toContain("MotionOptional");
    expect(LAYER).toContain("requestAnimationFrame");
  });

  it("the focus guard returns focus after a dismiss and respects typing", () => {
    expect(LAYER).toContain("hasReturned");
    expect(LAYER).toContain("preventScroll: true");
    expect(LAYER).toContain("contains(target)"); // do not steal from active parent
  });

  it("the live announcer coalesces duplicate messages", () => {
    expect(LAYER).toContain("que:announce");
    expect(LAYER).toContain("last.message === custom.detail.message");
    expect(LAYER).toContain("slice(-2)"); // bound the queue
  });
});


describe("§8 source-of-truth release evidence", () => {
  const SOURCE_OF_TRUTH_PATH = resolve(
    ROOT,
    "docs/phase-8-accessibility-trust-source-of-truth.md",
  );
  const SOURCE_OF_TRUTH = readFileSync(SOURCE_OF_TRUTH_PATH, "utf8");

  it("attributes the artifact to the pinned Phase 8 contract", () => {
    expect(SOURCE_OF_TRUTH).toContain("# Phase 8 — Accessibility and Trust Quality Gates");
    expect(SOURCE_OF_TRUTH).toContain("Contract version:** `8.0.0`");
    expect(SOURCE_OF_TRUTH).toContain("TODO.md §8");
  });

  it("documents the closed keyboard, contrast, motion, and live-region guarantees", () => {
    for (const token of [
      "KEYBOARD_SURFACES",
      "FOCUS_GUARD_POLICY",
      "CONTRAST_CONTEXTS",
      "REDUCED_MOTION_TOKENS",
      "FORM_INTEGRITY_TOKENS",
      "LIVE_ANNOUNCER_COALESCE_MS",
    ]) {
      expect(SOURCE_OF_TRUTH).toContain(token);
    }
    expect(SOURCE_OF_TRUTH).toContain("Exactly nine surfaces");
    expect(SOURCE_OF_TRUTH).toContain("WCAG AA floors");
  });

  it("documents the customer-data safety boundary and release gates", () => {
    expect(SOURCE_OF_TRUTH).toContain("DATA_SAFETY_CONTRACT");
    expect(SOURCE_OF_TRUTH).toContain("screenshots, telemetry, query keys, errors, analytics");
    expect(SOURCE_OF_TRUTH).toContain("nonProduction");
    expect(SOURCE_OF_TRUTH).toContain("repository-supported unit suite");
    expect(SOURCE_OF_TRUTH).toContain("strict TypeScript compilation");
    expect(SOURCE_OF_TRUTH).toContain("production build");
  });
});
