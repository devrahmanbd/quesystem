/**
 * Unit & Contract Test Suite: Phase 15 Time-Machine Disaster Recovery & PITR Engine
 *
 * Validates:
 * - WORKLOAD_TIERS.tier_0 registration and WAL archive evidence assessment
 * - Atomic snapshot engine (scripts/ops/time-machine-snapshot.sh): real-dump
 *   path via a stub pg_dump, and fail-closed behavior without DATABASE_URL
 * - SHA-256 checksum manifest generation and offsite replication
 * - Snapshot restore engine (scripts/ops/time-machine-restore.sh): stub
 *   restore path, checksum tamper detection, PITR refusal (no WAL
 *   archiving), and fail-closed behavior without an archive or DATABASE_URL
 *
 * The scripts never simulate: every no-database / no-archive / PITR case
 * must exit non-zero with a clear message and write no snapshot.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execSync } from "node:child_process";
import { chmodSync, writeFileSync } from "node:fs";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";

import { WORKLOAD_TIERS, assessWalArchiveEvidence } from "../../src/lib/disaster-recovery.server";

/** Narrow an execSync failure to the child-process fields the tests assert. */
function execFailure(err: unknown): { status?: number; stdout?: unknown; stderr?: unknown } {
  if (typeof err === "object" && err !== null) {
    const e = err as { status?: unknown; stdout?: unknown; stderr?: unknown };
    return {
      status: typeof e.status === "number" ? e.status : undefined,
      stdout: e.stdout,
      stderr: e.stderr,
    };
  }
  return {};
}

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
  const stubDir = path.join(tmpDir, "stubs");
  const projectRoot = path.resolve(__dirname, "../..");

  const PG_DUMP_STUB = `#!/usr/bin/env bash
out=""
prev=""
for arg in "$@"; do
  if [ "$prev" = "-f" ]; then out="$arg"; fi
  prev="$arg"
done
if [ -n "$out" ]; then printf 'STUB-DUMP-BYTES' > "$out"; else printf 'STUB-DUMP-BYTES'; fi
exit 0
`;

  const PG_RESTORE_STUB = `#!/usr/bin/env bash
exit 0
`;

  const PSQL_STUB = `#!/usr/bin/env bash
for arg in "$@"; do
  if [ "$arg" = "-c" ]; then echo "42"; exit 0; fi
done
exit 0
`;

  beforeAll(() => {
    fs.mkdirSync(tmpDir, { recursive: true });
    fs.mkdirSync(offsiteDir, { recursive: true });
    fs.mkdirSync(stubDir, { recursive: true });
    for (const [name, content] of [
      ["pg_dump", PG_DUMP_STUB],
      ["pg_restore", PG_RESTORE_STUB],
      ["psql", PSQL_STUB],
    ] as const) {
      const stubPath = path.join(stubDir, name);
      writeFileSync(stubPath, content);
      chmodSync(stubPath, 0o755);
    }
  });

  afterAll(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup error
    }
  });

  function stubEnv(extra: Record<string, string | undefined> = {}) {
    const { DATABASE_URL: _dropped, ...rest } = process.env;
    return {
      ...rest,
      PATH: `${stubDir}:${process.env.PATH ?? ""}`,
      DATABASE_URL: "postgresql://stub:stub@127.0.0.1:1/stub",
      ...extra,
    };
  }

  function findArchive(): string {
    const files = fs.readdirSync(tmpDir);
    const snapshotFile = files.find(
      (f) => f.startsWith("snapshot_commit_abc123_") && !f.endsWith(".sha256"),
    );
    expect(snapshotFile).toBeDefined();
    return path.join(tmpDir, snapshotFile!);
  }

  function listArchive(archivePath: string): string {
    const listCmd = archivePath.endsWith(".zst")
      ? `tar -I zstd -tf "${archivePath}"`
      : `tar -tzf "${archivePath}"`;
    return execSync(listCmd, { encoding: "utf8" });
  }

  function readManifest(archivePath: string): string {
    const extractCmd = archivePath.endsWith(".zst")
      ? `tar -I zstd -xO -f "${archivePath}" ./manifest.json`
      : `tar -xzO -f "${archivePath}" ./manifest.json`;
    return execSync(extractCmd, { encoding: "utf8" });
  }

  it("creates a snapshot with a real dump file, manifest, checksum, and offsite copy", () => {
    const commitSha = "commit_abc123";
    const env = {
      ...stubEnv(),
      BACKUP_TARGET_DIR: tmpDir,
      OFFSITE_BACKUP_DIR: offsiteDir,
    };

    const cmd = `bash "${path.join(projectRoot, "scripts/ops/time-machine-snapshot.sh")}" "${commitSha}"`;
    const output = execSync(cmd, { cwd: projectRoot, env, encoding: "utf8" });

    expect(output).toContain("Starting Time-Machine Snapshot");
    expect(output).toContain("Snapshot created successfully");

    const archivePath = findArchive();
    const checksumFile = `${path.basename(archivePath)}.sha256`;
    expect(fs.readdirSync(tmpDir)).toContain(checksumFile);

    const checksumContent = fs.readFileSync(path.join(tmpDir, checksumFile), "utf8");
    expect(checksumContent.length).toBeGreaterThan(64);

    // The archive must contain a real database dump, never a simulated file.
    const listing = listArchive(archivePath);
    expect(listing).toContain("db_cluster.dump");
    expect(listing).not.toContain("db_simulated.sql");

    const manifest = readManifest(archivePath);
    expect(manifest).toContain('"dump_file": "db_cluster.dump"');

    // Verify offsite replication
    const offsiteFiles = fs.readdirSync(offsiteDir);
    expect(offsiteFiles).toContain(path.basename(archivePath));
    expect(offsiteFiles).toContain(checksumFile);
  });

  it("fails closed without DATABASE_URL and writes no snapshot", () => {
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "que_test_tm_nodb_"));
    try {
      const { DATABASE_URL: _dropped, ...env } = process.env;
      let failed = false;
      try {
        execSync(
          `bash "${path.join(projectRoot, "scripts/ops/time-machine-snapshot.sh")}" "commit_nodb"`,
          {
            cwd: projectRoot,
            env: { ...env, BACKUP_TARGET_DIR: emptyDir },
            encoding: "utf8",
            stdio: "pipe",
          },
        );
      } catch (err: unknown) {
        failed = true;
        const failure = execFailure(err);
        expect(failure.status).toBe(1);
        expect(String(failure.stdout ?? "") + String(failure.stderr ?? "")).toContain(
          "DATABASE_URL is not set",
        );
      }
      expect(failed).toBe(true);
      expect(fs.readdirSync(emptyDir).filter((f) => f.startsWith("snapshot_"))).toEqual([]);
    } finally {
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }
  });

  it("restores from a valid snapshot and reports measured verification", () => {
    const archivePath = findArchive();
    const env = {
      ...stubEnv(),
      BACKUP_TARGET_DIR: tmpDir,
      HEALTHZ_URL: "http://127.0.0.1:1/healthz",
    };

    const cmd = `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}"`;
    const output = execSync(cmd, { cwd: projectRoot, env, encoding: "utf8" });

    expect(output).toContain("Starting Snapshot Restore");
    expect(output).toContain("Checksum verified!");
    expect(output).toContain("Public tables after restore: 42");
    expect(output).toContain("Health probe failed");
    expect(output).toContain("Restore finished: restore_exit=0");
  });

  it("refuses point-in-time targets: WAL archiving is not configured", () => {
    const archivePath = findArchive();
    let failed = false;
    try {
      execSync(
        `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}" "2026-09-10T12:00:00Z"`,
        {
          cwd: projectRoot,
          env: { ...stubEnv(), BACKUP_TARGET_DIR: tmpDir },
          encoding: "utf8",
          stdio: "pipe",
        },
      );
    } catch (err: unknown) {
      failed = true;
      const failure = execFailure(err);
      expect(failure.status).toBe(1);
      expect(String(failure.stdout ?? "") + String(failure.stderr ?? "")).toContain(
        "WAL archiving is not configured",
      );
    }
    expect(failed).toBe(true);
  });

  it("fails closed when no snapshot archive exists", () => {
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "que_test_tm_noarch_"));
    try {
      let failed = false;
      try {
        execSync(`bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}"`, {
          cwd: projectRoot,
          env: { ...stubEnv(), BACKUP_TARGET_DIR: emptyDir },
          encoding: "utf8",
          stdio: "pipe",
        });
      } catch (err: unknown) {
        failed = true;
        const failure = execFailure(err);
        expect(failure.status).toBe(1);
        expect(String(failure.stdout ?? "") + String(failure.stderr ?? "")).toContain(
          "no snapshot archive found",
        );
      }
      expect(failed).toBe(true);
      // No mock archive may be created.
      expect(fs.readdirSync(emptyDir)).toEqual([]);
    } finally {
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }
  });

  it("fails closed on restore without DATABASE_URL", () => {
    const archivePath = findArchive();
    const { DATABASE_URL: _dropped, ...env } = process.env;
    let failed = false;
    try {
      execSync(
        `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}"`,
        {
          cwd: projectRoot,
          env: { ...env, BACKUP_TARGET_DIR: tmpDir },
          encoding: "utf8",
          stdio: "pipe",
        },
      );
    } catch (err: unknown) {
      failed = true;
      const failure = execFailure(err);
      expect(failure.status).toBe(1);
      expect(String(failure.stdout ?? "") + String(failure.stderr ?? "")).toContain(
        "DATABASE_URL is not set",
      );
    }
    expect(failed).toBe(true);
  });

  it("fails closed with exit code 1 if snapshot checksum is tampered", () => {
    const archivePath = findArchive();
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
    } catch (err: unknown) {
      failed = true;
      const failure = execFailure(err);
      expect(failure.status).toBe(1);
    }

    expect(failed).toBe(true);
  });
});
