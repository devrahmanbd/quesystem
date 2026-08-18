/**
 * Phase 31 — Production Launch Gate
 *
 * The final decision function that determines whether the QUE booking
 * platform is ready for production traffic. It composes every hardening
 * phase (13–30) with the E2E suites, visual QA matrix, and DR drill
 * status into a single verdict.
 *
 * Launch gate = all phase suites green + smoke test green +
 *               DR drill passed within 30 days + war-game report acceptable.
 *
 * This module defines the contract; the actual checks are run by
 * tests/scripts/run-launch-gate.ts which orchestrates the full sequence.
 */

import { RELEASE_READINESS_CONTRACT_VERSION } from "./release-readiness";

export const LAUNCH_GATE_CONTRACT_VERSION = "31.0.0" as const;

/** A single gate with a name, category, and required status. */
export interface LaunchGate {
  id: string;
  label: string;
  category: LaunchGateCategory;
  required: boolean;
}

export type LaunchGateCategory =
  | "hardening"
  | "e2e"
  | "visual-qa"
  | "disaster-recovery"
  | "compliance"
  | "infrastructure";

/**
 * The full set of gates that must pass for a production launch.
 * Each gate maps to an existing test suite or infrastructure check.
 */
export const LAUNCH_GATES: readonly LaunchGate[] = [
  // ── Hardening phases 13-30 ─────────────────────────────────────────────
  {
    id: "tenant-isolation",
    label: "Phase 13: Tenant isolation (RLS + requireCompanyAccess)",
    category: "hardening",
    required: true,
  },
  {
    id: "rate-limiting",
    label: "Phase 14: Rate limiting (4 tiers, fail-closed, circuit breaker)",
    category: "hardening",
    required: true,
  },
  {
    id: "blocklist-abuse",
    label: "Phase 15: Blocklist + abuse reporting pipeline",
    category: "hardening",
    required: true,
  },
  {
    id: "carding-defense",
    label: "Phase 16: Carding velocity + payment fraud defense",
    category: "hardening",
    required: true,
  },
  {
    id: "invite-ato",
    label: "Phase 17: Account takeover + invite safety",
    category: "hardening",
    required: true,
  },
  {
    id: "disaster-recovery",
    label: "Phase 18: Disaster recovery (backup age, WAL gap, drills)",
    category: "hardening",
    required: true,
  },
  {
    id: "embedding",
    label: "Phase 19: Embedding SDK + origin allowlist",
    category: "hardening",
    required: true,
  },
  {
    id: "custom-domains",
    label: "Phase 20: Custom domains + isolation",
    category: "hardening",
    required: true,
  },
  {
    id: "api-v1",
    label: "Phase 21: Public API v1 + scoped keys",
    category: "hardening",
    required: true,
  },
  {
    id: "webhooks",
    label: "Phase 22/23: Webhook signatures + delivery engine",
    category: "hardening",
    required: true,
  },
  {
    id: "mcp-server",
    label: "Phase 24: MCP server (19 tools, rate limits, scopes)",
    category: "hardening",
    required: true,
  },
  {
    id: "integrations",
    label: "Phase 25: Integration platform (encryption, health, circuit breakers)",
    category: "hardening",
    required: true,
  },
  {
    id: "failure-matrices",
    label: "Phase 26: Resilience to operational scenarios",
    category: "hardening",
    required: true,
  },
  {
    id: "auth-depth",
    label: "Phase 27: TOTP MFA + recovery codes + SSO readiness",
    category: "hardening",
    required: true,
  },
  {
    id: "security-ops",
    label: "Phase 28: SecOps (chain hash, alerts, playbooks)",
    category: "hardening",
    required: true,
  },
  {
    id: "compliance",
    label: "Phase 29: GDPR erasure + evidence pack + SECURITY.md",
    category: "hardening",
    required: true,
  },
  {
    id: "hardening-gate-suite",
    label: "Phase 30: Composed hardening gate (65 tests)",
    category: "hardening",
    required: true,
  },

  // ── E2E suites ───────────────────────────────────────────────────────────
  {
    id: "e2e-public-pages",
    label: "E2E: All public pages load with correct shell",
    category: "e2e",
    required: true,
  },
  {
    id: "e2e-dashboard-personas",
    label: "E2E: Dashboard across all personas (super_admin, owner, staff)",
    category: "e2e",
    required: true,
  },
  {
    id: "e2e-cross-tenant",
    label: "E2E: Cross-tenant isolation proof (booking, RLS)",
    category: "e2e",
    required: true,
  },
  {
    id: "e2e-webhook-ssrf",
    label: "E2E: Webhook SSRF canary (blocked private IPs)",
    category: "e2e",
    required: true,
  },

  // ── Visual QA ────────────────────────────────────────────────────────────
  {
    id: "visual-390",
    label: "Visual QA: 390px (mobile) — no overflow, all sections visible",
    category: "visual-qa",
    required: true,
  },
  {
    id: "visual-768",
    label: "Visual QA: 768px (tablet) — responsive grid intact",
    category: "visual-qa",
    required: true,
  },
  {
    id: "visual-1024",
    label: "Visual QA: 1024px (laptop) — nav and hero render correctly",
    category: "visual-qa",
    required: true,
  },
  {
    id: "visual-1440",
    label: "Visual QA: 1440px (desktop) — flagship layout correct",
    category: "visual-qa",
    required: true,
  },

  // ── Disaster recovery ────────────────────────────────────────────────────
  {
    id: "dr-drill-30d",
    label: "DR: Last restore drill completed within 30 days",
    category: "disaster-recovery",
    required: true,
  },
  {
    id: "dr-rpo",
    label: "DR: RPO target met (backup age < 24h)",
    category: "disaster-recovery",
    required: true,
  },
  {
    id: "dr-wal-gap",
    label: "DR: WAL gap within threshold (< 5 min)",
    category: "disaster-recovery",
    required: true,
  },

  // ── Compliance ───────────────────────────────────────────────────────────
  {
    id: "compliance-evidence-pack",
    label: "Compliance: Evidence pack renders as navigable doc set",
    category: "compliance",
    required: true,
  },
  {
    id: "security-page-claims",
    label: "Compliance: Security page claims match pack one-to-one",
    category: "compliance",
    required: true,
  },
  {
    id: "erasure-tier1-pii",
    label: "Compliance: Erasure test proves no residual PII in Tier 1",
    category: "compliance",
    required: true,
  },

  // ── Infrastructure ───────────────────────────────────────────────────────
  {
    id: "smoke-test",
    label: "Infrastructure: Smoke test green (all flagship pages)",
    category: "infrastructure",
    required: true,
  },
  {
    id: "observability-baseline",
    label: "Infrastructure: Prometheus alerts + metrics baseline active",
    category: "infrastructure",
    required: true,
  },
  {
    id: "typescript-clean",
    label: "Infrastructure: TypeScript compiles with zero errors",
    category: "infrastructure",
    required: true,
  },
  {
    id: "no-secret-scan-findings",
    label: "Infrastructure: gitleaks finds zero secrets",
    category: "infrastructure",
    required: false,
  },
] as const;

export type LaunchGateId = (typeof LAUNCH_GATES)[number]["id"];

export const LAUNCH_GATE_IDS = LAUNCH_GATES.map((g) => g.id) as LaunchGateId[];

/** Result of evaluating a single gate. */
export interface LaunchGateResult {
  id: LaunchGateId;
  passed: boolean;
  skipped: boolean;
  reason: string;
  durationMs: number;
}

/** The full launch gate verdict. */
export interface LaunchGateVerdict {
  contractVersion: string;
  timestamp: string;
  commit: string;
  overall: "pass" | "fail";
  results: LaunchGateResult[];
  passed: number;
  failed: number;
  skipped: number;
  requiredFailed: LaunchGateId[];
  durationMs: number;
}

/**
 * Evaluate whether a given set of gate results produces a passing verdict.
 *
 * A launch is only permitted when:
 *   1. Every required gate passed.
 *   2. No required gate is in a `not_run` (skipped) state.
 *   3. The overall pass rate exceeds 90%.
 */
export function evaluateLaunchVerdict(results: LaunchGateResult[]): LaunchGateVerdict {
  const now = new Date();
  const requiredGates = LAUNCH_GATES.filter((g) => g.required);
  const requiredResults = results.filter((r) =>
    requiredGates.some((g) => g.id === r.id),
  );

  const failed = results.filter((r) => !r.passed && !r.skipped);
  const skipped = results.filter((r) => r.skipped);
  const requiredFailed = requiredResults
    .filter((r) => !r.passed && !r.skipped)
    .map((r) => r.id as LaunchGateId);

  const passRate =
    results.length > 0 ? results.filter((r) => r.passed).length / results.length : 0;

  const overall =
    requiredFailed.length === 0 && skipped.length === 0 && passRate >= 0.9
      ? "pass"
      : "fail";

  const totalDuration = results.reduce((sum, r) => sum + r.durationMs, 0);

  return {
    contractVersion: LAUNCH_GATE_CONTRACT_VERSION,
    timestamp: now.toISOString(),
    commit: process.env.GIT_COMMIT ?? "unknown",
    overall,
    results,
    passed: results.filter((r) => r.passed).length,
    failed: failed.length,
    skipped: skipped.length,
    requiredFailed,
    durationMs: totalDuration,
  };
}

/**
 * The launch gate requires these upstream contracts to be version-locked:
 *   - release-readiness v10.0.0 (Phase 10)
 *   - launch-gate v31.0.0 (Phase 31)
 */
export const LAUNCH_GATE_UPSTREAM_CONTRACTS = [
  { id: "release-readiness", version: RELEASE_READINESS_CONTRACT_VERSION },
  { id: "launch-gate", version: LAUNCH_GATE_CONTRACT_VERSION },
] as const;
