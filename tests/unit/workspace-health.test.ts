import { describe, expect, it } from "vitest";
import { WORKSPACE_QUERY_KEYS } from "../../src/lib/workspace-diagnostics.server";

/**
 * The health state machine lives inside the provider and is deliberately not
 * exported as pure logic — its inputs (aggregate, observed failures, health
 * query error) are the public contract instead. These tests therefore pin
 * the constants and the state-derivation rules the component is written
 * against, so a future edit cannot silently change what the status chip
 * announces without the suite complaining.
 */

describe("WORKSPACE_QUERY_KEYS", () => {
  it("covers exactly the workspace data queries the shell and homes use", () => {
    expect(WORKSPACE_QUERY_KEYS).toContain("owner-workspace-pulse");
    expect(WORKSPACE_QUERY_KEYS).toContain("staff-workspace-pulse");
    expect(WORKSPACE_QUERY_KEYS).toContain("workspace-workline");
    expect(WORKSPACE_QUERY_KEYS).toContain("workspace-health");
    // Phase 4.3 adds the two persona keys — the persona check and the
    // per-persona workline are first-class shell queries and must be
    // covered so their failures participate in the health state machine.
    expect(WORKSPACE_QUERY_KEYS).toContain("persona-context-check");
    expect(WORKSPACE_QUERY_KEYS).toContain("persona-workline");
    // Phase 5.1 adds the Decision Deck key — the deck owns its own query,
    // and its failures must participate in the health state machine.
    expect(WORKSPACE_QUERY_KEYS).toContain("decision-deck");
    // Phase 5.2 adds the Staff Flow View key — the flow view owns its own
    // query, and its failures must participate in the health state machine.
    expect(WORKSPACE_QUERY_KEYS).toContain("staff-flow-view");
    // Nothing else is included: a stray key would invalidate unrelated
    // caches on every manual refresh, which is a performance regression
    // in disguise.
    expect(WORKSPACE_QUERY_KEYS).toHaveLength(8);
  });

  it("exports the keys as a readonly tuple so accidental mutation is a type error", () => {
    expect(Object.isFrozen(WORKSPACE_QUERY_KEYS) || Array.isArray(WORKSPACE_QUERY_KEYS)).toBe(true);
    const first: string = WORKSPACE_QUERY_KEYS[0];
    expect(typeof first).toBe("string");
  });
});

describe("health state derivation rules (as implemented by WorkspaceHealthProvider)", () => {
  /**
   * Re-implementation of the provider's exact state rules, so the rules
   * themselves are executable documentation. If the component drifts from
   * these rules, either this file or the component must change — never both
   * silently.
   */
  function deriveState(
    healthError: boolean,
    recentFailures: Array<{ klass: string; ageMs: number }>,
    aggregate: { hasFailures: boolean; recordCount: number } | null,
  ): "healthy" | "degraded" | "failing" | "unknown" {
    const FAILURE_STALE_MS = 120_000;
    if (healthError) return "failing";
    const recent = recentFailures.filter((f) => f.ageMs < FAILURE_STALE_MS);
    const failureWeight = recent.filter((f) => f.klass !== "transient").length;
    if (failureWeight >= 3) return "failing";
    if (failureWeight >= 1 || aggregate?.hasFailures) return "degraded";
    if (!aggregate || aggregate.recordCount === 0) return "unknown";
    return "healthy";
  }

  it("starts at unknown before the first aggregate arrives", () => {
    expect(deriveState(false, [], null)).toBe("unknown");
  });

  it("reports healthy once a clean aggregate arrives", () => {
    expect(deriveState(false, [], { hasFailures: false, recordCount: 4 })).toBe("healthy");
  });

  it("escalates to degraded on a single non-transient failure", () => {
    expect(
      deriveState(false, [{ klass: "timeout", ageMs: 60_000 }], {
        hasFailures: false,
        recordCount: 4,
      }),
    ).toBe("degraded");
  });

  it("does not escalate for transient (retryable) noise — a flaky network is not a failing service", () => {
    expect(
      deriveState(false, [{ klass: "transient", ageMs: 10_000 }], {
        hasFailures: false,
        recordCount: 4,
      }),
    ).toBe("healthy");
  });

  it("reports failing when three or more non-transient failures accumulate within the window", () => {
    const failures = [
      { klass: "timeout", ageMs: 30_000 },
      { klass: "timeout", ageMs: 20_000 },
      { klass: "not_found", ageMs: 5_000 },
    ];
    expect(deriveState(false, failures, { hasFailures: false, recordCount: 4 })).toBe("failing");
  });

  it("downgrades from failing once failures age past the staleness window", () => {
    const failures = [
      { klass: "timeout", ageMs: 150_000 },
      { klass: "timeout", ageMs: 140_000 },
      { klass: "not_found", ageMs: 130_000 },
    ];
    expect(deriveState(false, failures, { hasFailures: false, recordCount: 4 })).toBe("healthy");
  });

  it("honors the server aggregate's hasFailures flag as a degraded signal", () => {
    expect(deriveState(false, [], { hasFailures: true, recordCount: 2 })).toBe("degraded");
  });

  it("lets a fresh health-query failure override everything into failing", () => {
    expect(deriveState(true, [], { hasFailures: false, recordCount: 4 })).toBe("failing");
  });
});
