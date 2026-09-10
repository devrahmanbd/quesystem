/**
 * Unit & Contract Test Suite: Phase 15 Time-Machine Disaster Recovery & PITR Engine
 *
 * Validates:
 * - WORKLOAD_TIERS.tier_0 registration and WAL archive evidence assessment
 * - Atomic snapshot engine (scripts/ops/time-machine-snapshot.sh)
 * - SHA-256 checksum manifest generation and offsite replication
 * - Point-in-Time Recovery (PITR) engine (scripts/ops/time-machine-restore.sh)
 * - Checksum tamper detection and simulated WAL replay
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";

import {
  WORKLOAD_TIERS,
  assessWalArchiveEvidence,
} from "../../src/lib/disaster-recovery.server";

describe("Phase 15: WORKLOAD_TIERS.tier_0 Time-Machine Engine", () => {
  it("registers tier_0 with continuous RPO and 300s RTO", () => {
    expect(WORKLOAD_TIERS.tier_0).toBeDefined();
    expect(WORKLOAD_TIERS.tier_0.rpo_seconds).toBe(0);
    expect(WORKLOAD_TIERS.tier_0.rto_seconds).toBe(300);
    expect(WORKLOAD_TIERS.tier_0.label).toContain("Time-Machine");
  });

  it("assigns ML data preservation and core transaction tables to tier_0", () => {
    const tables = WORKLOAD_TIERS.tier_0.tables;
    expect(tables).toContain("conversation_sessions");
    expect(tables).toContain("conversation_messages");
    expect(tables).toContain("visitor_personas");
    expect(tables).toContain("support_tickets");
    expect(tables).toContain("time_machine_snapshots");
    expect(tables).toContain("bookings");
  });

  it("evaluates WAL archive evidence for tier_0 correctly", () => {
    const now = Date.now();
    const evidence = assessWalArchiveEvidence(
      {
        gap_seconds: 0,
        is_current: true,
        last_archived_at: new Date(now - 2000).toISOString(),
      },
      "tier_0",
      now,
    );

    expect(evidence.compliant).toBe(true);
    expect(evidence.alert).toBe(false);
    expect(evidence.threshold_seconds).toBe(10);
  });

  it("raises alert for tier_0 if WAL gap exceeds threshold", () => {
    const now = Date.now();
    const evidence = assessWalArchiveEvidence(
      {
        gap_seconds: 15,
        is_current: false,
        last_archived_at: new Date(now - 15000).toISOString(),
      },
      "tier_0",
      now,
    );

    expect(evidence.alert).toBe(true);
    expect(evidence.compliant).toBe(false);
  });
});

describe("Phase 15: Time-Machine Snapshot & Restore Shell Contracts", () => {
  const tmpDir = path.join(os.tmpdir(), `que_test_tm_${Date.now()}`);
  const offsiteDir = path.join(tmpDir, "offsite");
  const projectRoot = path.resolve(__dirname, "../..");

  beforeAll(() => {
    fs.mkdirSync(tmpDir, { recursive: true });
    fs.mkdirSync(offsiteDir, { recursive: true });
  });

  afterAll(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup error
    }
  });

  it("creates an atomic snapshot with manifest, checksum, and config capture", () => {
    const commitSha = "commit_abc123";
    const env = {
      ...process.env,
      BACKUP_TARGET_DIR: tmpDir,
      OFFSITE_BACKUP_DIR: offsiteDir,
    };

    const cmd = `bash "${path.join(projectRoot, "scripts/ops/time-machine-snapshot.sh")}" "${commitSha}"`;
    const output = execSync(cmd, { cwd: projectRoot, env, encoding: "utf8" });

    expect(output).toContain("Starting Atomic Time-Machine Snapshot");
    expect(output).toContain("Snapshot created successfully");

    const files = fs.readdirSync(tmpDir);
    const snapshotFile = files.find((f) => f.startsWith(`snapshot_${commitSha}_`) && !f.endsWith(".sha256"));
    expect(snapshotFile).toBeDefined();

    const checksumFile = `${snapshotFile}.sha256`;
    expect(files).toContain(checksumFile);

    const checksumContent = fs.readFileSync(path.join(tmpDir, checksumFile), "utf8");
    expect(checksumContent.length).toBeGreaterThan(64);

    // Verify offsite replication
    const offsiteFiles = fs.readdirSync(offsiteDir);
    expect(offsiteFiles).toContain(snapshotFile);
    expect(offsiteFiles).toContain(checksumFile);
  });

  it("restores successfully from valid snapshot and verifies consistency", () => {
    const files = fs.readdirSync(tmpDir);
    const snapshotFile = files.find((f) => f.startsWith("snapshot_commit_abc123_") && !f.endsWith(".sha256"));
    const archivePath = path.join(tmpDir, snapshotFile!);

    const env = {
      ...process.env,
      BACKUP_TARGET_DIR: tmpDir,
    };

    const cmd = `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}" "2026-09-10T12:00:00Z"`;
    const output = execSync(cmd, { cwd: projectRoot, env, encoding: "utf8" });

    expect(output).toContain("Starting Point-in-Time Recovery (PITR)");
    expect(output).toContain("Checksum verified!");
    expect(output).toContain("Simulated WAL Replay configured to point-in-time");
    expect(output).toContain("Point-in-Time Recovery Completed Successfully!");
  });

  it("fails closed with exit code 1 if snapshot checksum is tampered", () => {
    const files = fs.readdirSync(tmpDir);
    const snapshotFile = files.find((f) => f.startsWith("snapshot_commit_abc123_") && !f.endsWith(".sha256"));
    const archivePath = path.join(tmpDir, snapshotFile!);
    const checksumPath = `${archivePath}.sha256`;

    // Tamper with checksum file (mismatched 64-character hash)
    fs.writeFileSync(
      checksumPath,
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef  " + archivePath + "\n",
    );

    const env = {
      ...process.env,
      BACKUP_TARGET_DIR: tmpDir,
    };

    let failed = false;
    try {
      const cmd = `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}"`;
      execSync(cmd, { cwd: projectRoot, env, stdio: "pipe" });
    } catch (err: any) {
      failed = true;
      expect(err.status).toBe(1);
    }

    expect(failed).toBe(true);
  });
});
