/**
 * Phase 31 — Production Launch Gate unit tests
 *
 * Verifies the launch gate contract, gate definitions, and verdict evaluation.
 */

import { describe, it, expect } from "vitest";
import {
  LAUNCH_GATES,
  LAUNCH_GATE_IDS,
  LAUNCH_GATE_CONTRACT_VERSION,
  LAUNCH_GATE_UPSTREAM_CONTRACTS,
  evaluateLaunchVerdict,
  type LaunchGateResult,
} from "../../src/lib/production-launch-gate";
import { RELEASE_READINESS_CONTRACT_VERSION } from "../../src/lib/release-readiness";

describe("Production Launch Gate (Phase 31)", () => {
  it("has a versioned contract", () => {
    expect(LAUNCH_GATE_CONTRACT_VERSION).toBe("31.0.0");
  });

  it("defines all required gates across categories", () => {
    const categories = new Set(LAUNCH_GATES.map((g) => g.category));
    expect(categories.has("hardening")).toBe(true);
    expect(categories.has("e2e")).toBe(true);
    expect(categories.has("visual-qa")).toBe(true);
    expect(categories.has("disaster-recovery")).toBe(true);
    expect(categories.has("compliance")).toBe(true);
    expect(categories.has("infrastructure")).toBe(true);
  });

  it("has no duplicate gate IDs", () => {
    const ids = LAUNCH_GATE_IDS;
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });

  it("has at least 30 gates covering all hardening phases", () => {
    expect(LAUNCH_GATES.length).toBeGreaterThanOrEqual(30);
  });

  it("all hardening phase gates (13-30) are required", () => {
    const hardeningIds = [
      "tenant-isolation",
      "rate-limiting",
      "blocklist-abuse",
      "carding-defense",
      "invite-ato",
      "disaster-recovery",
      "embedding",
      "custom-domains",
      "api-v1",
      "webhooks",
      "mcp-server",
      "integrations",
      "failure-matrices",
      "auth-depth",
      "security-ops",
      "compliance",
      "hardening-gate-suite",
    ];
    for (const id of hardeningIds) {
      const gate = LAUNCH_GATES.find((g) => g.id === id);
      expect(gate, `Gate ${id} must exist`).toBeTruthy();
      expect(gate!.required, `Gate ${id} must be required`).toBe(true);
    }
  });

  it("only the optional gate (secret scan) is not required", () => {
    const optional = LAUNCH_GATES.filter((g) => !g.required);
    expect(optional.length).toBe(1);
    expect(optional[0].id).toBe("no-secret-scan-findings");
  });

  it("has visual QA gates at all required breakpoints", () => {
    const visualIds = ["visual-390", "visual-768", "visual-1024", "visual-1440"];
    for (const id of visualIds) {
      expect(LAUNCH_GATES.some((g) => g.id === id)).toBe(true);
    }
  });

  it("has DR gates for drill age, RPO, and WAL gap", () => {
    const drIds = ["dr-drill-30d", "dr-rpo", "dr-wal-gap"];
    for (const id of drIds) {
      const gate = LAUNCH_GATES.find((g) => g.id === id);
      expect(gate, `Gate ${id} must exist`).toBeTruthy();
      expect(gate!.category).toBe("disaster-recovery");
    }
  });

  it("references upstream contracts with correct versions", () => {
    const releaseReadiness = LAUNCH_GATE_UPSTREAM_CONTRACTS.find(
      (c) => c.id === "release-readiness",
    );
    expect(releaseReadiness).toBeTruthy();
    expect(releaseReadiness!.version).toBe(RELEASE_READINESS_CONTRACT_VERSION);

    const launchGate = LAUNCH_GATE_UPSTREAM_CONTRACTS.find((c) => c.id === "launch-gate");
    expect(launchGate).toBeTruthy();
    expect(launchGate!.version).toBe("31.0.0");
  });

  it("evaluates pass when all required gates pass", () => {
    const results: LaunchGateResult[] = LAUNCH_GATES.map((g) => ({
      id: g.id,
      passed: true,
      skipped: false,
      reason: "verified",
      durationMs: 100,
    }));

    const verdict = evaluateLaunchVerdict(results);
    expect(verdict.overall).toBe("pass");
    expect(verdict.requiredFailed.length).toBe(0);
    expect(verdict.passed).toBe(LAUNCH_GATES.length);
    expect(verdict.failed).toBe(0);
  });

  it("evaluates fail when a required gate fails", () => {
    const results: LaunchGateResult[] = LAUNCH_GATES.map((g) => ({
      id: g.id,
      passed: g.id !== "tenant-isolation",
      skipped: false,
      reason: g.id === "tenant-isolation" ? "RLS policy missing" : "verified",
      durationMs: 100,
    }));

    const verdict = evaluateLaunchVerdict(results);
    expect(verdict.overall).toBe("fail");
    expect(verdict.requiredFailed).toContain("tenant-isolation");
    expect(verdict.failed).toBe(1);
  });

  it("evaluates fail when any gate is skipped (not_run)", () => {
    const results: LaunchGateResult[] = LAUNCH_GATES.map((g) => ({
      id: g.id,
      passed: g.id !== "visual-390",
      skipped: g.id === "visual-390",
      reason: g.id === "visual-390" ? "not_run — no capture matrix" : "verified",
      durationMs: 100,
    }));

    const verdict = evaluateLaunchVerdict(results);
    expect(verdict.overall).toBe("fail");
    expect(verdict.skipped).toBe(1);
  });

  it("allows optional gate to fail without blocking launch", () => {
    const results: LaunchGateResult[] = LAUNCH_GATES.map((g) => ({
      id: g.id,
      passed: g.id !== "no-secret-scan-findings",
      skipped: false,
      reason: g.id === "no-secret-scan-findings" ? "gitleaks not available locally" : "verified",
      durationMs: 100,
    }));

    const verdict = evaluateLaunchVerdict(results);
    expect(verdict.overall).toBe("pass");
    expect(verdict.failed).toBe(1);
    expect(verdict.requiredFailed.length).toBe(0);
  });

  it("requires 90% pass rate", () => {
    // Make 11% of gates fail (not enough to pass 90% threshold)
    const results: LaunchGateResult[] = LAUNCH_GATES.map((g, i) => ({
      id: g.id,
      passed: i >= 4, // First 4 gates fail
      skipped: false,
      reason: i < 4 ? "failed" : "verified",
      durationMs: 100,
    }));

    const passRate = results.filter((r) => r.passed).length / results.length;
    expect(passRate).toBeLessThan(0.9);

    const verdict = evaluateLaunchVerdict(results);
    expect(verdict.overall).toBe("fail");
  });

  it("produces a valid verdict structure", () => {
    const results: LaunchGateResult[] = LAUNCH_GATES.map((g) => ({
      id: g.id,
      passed: true,
      skipped: false,
      reason: "verified",
      durationMs: 100,
    }));

    const verdict = evaluateLaunchVerdict(results);
    expect(verdict.contractVersion).toBe("31.0.0");
    expect(verdict.timestamp).toBeTruthy();
    expect(typeof verdict.durationMs).toBe("number");
    expect(Array.isArray(verdict.results)).toBe(true);
    expect(verdict.results.length).toBe(LAUNCH_GATES.length);
  });
});
