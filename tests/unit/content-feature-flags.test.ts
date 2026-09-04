import { describe, it, expect } from "vitest";
import {
  CONTENT_FLAGS_VERSION,
  CONTENT_SURFACE_FLAGS,
  defaultPlanIncludes,
  evaluateSurfaceState,
  evaluateContentSurface,
  enabledContentSurfaces,
} from "../../src/lib/content-feature-flags";

describe("content-surface feature flags (TODO.md step 11)", () => {
  it("is a versioned, closed registry covering the seven content surfaces", () => {
    expect(CONTENT_FLAGS_VERSION).toBe("1.0.0");
    expect(CONTENT_SURFACE_FLAGS).toHaveLength(7);
    const surfaces = CONTENT_SURFACE_FLAGS.map((f) => f.surface);
    expect(new Set(surfaces).size).toBe(7);
  });

  it("every surface carries its delivering phase, capability, and entry route", () => {
    for (const flag of CONTENT_SURFACE_FLAGS) {
      expect(flag.deliveringPhase).toMatch(/Phase [A-L]/);
      expect(flag.capability).toMatch(/^[a-z_]+\.[a-z]+$/);
      expect(typeof flag.entryRoute).toBe("string");
    }
  });

  it("no surface is marked released before its release-gate evidence exists", () => {
    // The release flip is a deliberate same-commit change with TODO.md step 200
    // evidence; this pin makes an accidental flip visible in review.
    const released = CONTENT_SURFACE_FLAGS.filter((f) => f.phase === "released");
    expect(released).toEqual([]);
  });

  it("phase gate dominates the plan gate — no plan tier surfaces unreleased work", () => {
    const result = evaluateSurfaceState("pageBuilder", "in-build", true, false);
    expect(result).toEqual({
      surface: "pageBuilder",
      enabled: false,
      reason: "phase-not-released",
    });
  });

  it("plan gate fires only after the phase gate passes", () => {
    expect(evaluateSurfaceState("mediaLibrary", "released", false, false)).toEqual({
      surface: "mediaLibrary",
      enabled: false,
      reason: "plan-does-not-include",
    });
    expect(evaluateSurfaceState("mediaLibrary", "released", true, false)).toEqual({
      surface: "mediaLibrary",
      enabled: true,
    });
  });

  it("tenant override wins over everything", () => {
    expect(evaluateSurfaceState("menuManager", "released", true, true)).toEqual({
      surface: "menuManager",
      enabled: false,
      reason: "tenant-override-off",
    });
    expect(evaluateSurfaceState("menuManager", "in-build", true, true).reason).toBe(
      "tenant-override-off",
    );
  });

  it("default plan hook treats positive numbers and true as entitlement", () => {
    expect(defaultPlanIncludes("builder_pages_max", { builder_pages_max: 0 })).toBe(false);
    expect(defaultPlanIncludes("builder_pages_max", { builder_pages_max: 3 })).toBe(true);
    expect(defaultPlanIncludes("builder_pages_max", { builder_pages_max: true })).toBe(true);
    expect(defaultPlanIncludes("builder_pages_max", {})).toBe(false);
    expect(defaultPlanIncludes("", undefined)).toBe(true);
  });

  it("registry evaluation reports every live surface as absent with the phase reason", () => {
    for (const flag of CONTENT_SURFACE_FLAGS) {
      const result = evaluateContentSurface(flag.surface, {
        planFeatures: Object.fromEntries(
          CONTENT_SURFACE_FLAGS.filter((f) => f.planFeature).map((f) => [f.planFeature!, 999]),
        ),
      });
      expect(result.enabled).toBe(false);
      if (!result.enabled) expect(result.reason).toBe("phase-not-released");
    }
    expect(enabledContentSurfaces()).toEqual([]);
  });

  it("unknown surfaces throw instead of defaulting", () => {
    expect(() => evaluateContentSurface("nonexistent" as never)).toThrow(/Unknown content surface/);
  });
});
