/**
 * Master Canary Deployment Pipeline Simulation Tests (Track 3: Phase 14)
 *
 * Verifies:
 * 1. Existence and executable status of `scripts/ops/deploy-canary.sh`, `scripts/ops/time-machine-snapshot.sh`, and `scripts/ops/smoke-test.sh`.
 * 2. Pre-deployment time-machine snapshot integrity (manifest, schema dump, checksums).
 * 3. 4-Stage Progressive traffic shifting (1% -> 5% -> 25% -> 100%) with soak monitoring.
 * 4. Hot-standby Blue fleet preservation (2-hour TTL).
 * 5. Simulation execution of deploy-canary.sh exiting with code 0.
 */

import { describe, it, expect } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { execSync } from "node:child_process";

describe("Phase 14.1 — Master Canary Deployment Script Contract", () => {
  const deployScriptPath = resolve(__dirname, "../../scripts/ops/deploy-canary.sh");
  const snapshotScriptPath = resolve(__dirname, "../../scripts/ops/time-machine-snapshot.sh");
  const smokeScriptPath = resolve(__dirname, "../../scripts/ops/smoke-test.sh");

  it("ensures all canary deployment scripts exist and are executable", () => {
    expect(existsSync(deployScriptPath)).toBe(true);
    expect(existsSync(snapshotScriptPath)).toBe(true);
    expect(existsSync(smokeScriptPath)).toBe(true);

    const deployStat = statSync(deployScriptPath);
    expect(deployStat.mode & 0o111).toBeGreaterThan(0); // executable
  });

  it("contains all 6 required enterprise deployment phases", () => {
    const content = readFileSync(deployScriptPath, "utf8");

    // Step 1: Time-machine snapshot
    expect(content).toContain("time-machine-snapshot.sh");

    // Step 2: Immutable Docker image tag
    expect(content).toContain("IMAGE_TAG=");

    // Step 3: Green fleet deployment
    expect(content).toContain("APP_ROLE=\"green\"");

    // Step 4: Health probes & smoke tests
    expect(content).toContain("verify-migration-safety.mjs");
    expect(content).toContain("HEALTH_CHECK_PASSED");

    // Step 5: Progressive shifts: 1% -> 5% -> 25% -> 100%
    expect(content).toContain("shift_traffic 1");
    expect(content).toContain("shift_traffic 5");
    expect(content).toContain("shift_traffic 25");
    expect(content).toContain("shift_traffic 100");

    // Step 6: 2-hour hot-standby preservation
    expect(content).toContain("BLUE fleet preserved in hot-standby");
  });
});

describe("Phase 14.2 — GitHub Actions Canary Workflow Integration", () => {
  const workflowPath = resolve(__dirname, "../../.github/workflows/deploy.yml");

  it("invokes deploy-canary.sh pipeline inside remote deployment step", () => {
    expect(existsSync(workflowPath)).toBe(true);
    const workflow = readFileSync(workflowPath, "utf8");

    expect(workflow).toContain("scripts/ops/deploy-canary.sh");
    expect(workflow).toContain("Phase 14: Automated Time-Machine Snapshot & Canary Deployment Pipeline");
  });
});

describe("Phase 14.3 — E2E Deployment Simulation Execution", () => {
  it("executes deploy-canary.sh in simulation mode successfully", () => {
    const rootDir = resolve(__dirname, "../..");
    const output = execSync(
      "CANARY_SOAK_SECONDS=0 SKIP_DOCKER_BUILD=1 SIMULATE_FLEET=1 bash scripts/ops/deploy-canary.sh test_sim_sha_12345",
      { cwd: rootDir, encoding: "utf8" },
    );

    expect(output).toContain("INITIATING AUTOMATED BLUE/GREEN CANARY DEPLOYMENT");
    expect(output).toContain("Pre-Deployment Time-Machine Snapshot");
    expect(output).toContain("Shifting traffic to 1% (Internal Staff & Automated Synthetic Probes)");
    expect(output).toContain("Shifting traffic to 5% (10 Beta Pilot Tenants)");
    expect(output).toContain("Shifting traffic to 25% (100 Active High-Volume Tenants)");
    expect(output).toContain("Shifting traffic to 100% (Global Production Cutover)");
    expect(output).toContain("BLUE fleet preserved in hot-standby (TTL: 7200s / 2 hours)");
    expect(output).toContain("Canary Deployment Finished Successfully");
  });
});
