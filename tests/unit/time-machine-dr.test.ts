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
 * - Restore safety (17.3 section 5): target confirmation gate, missing
 *   sidecar refusal, no-checksum-tool refusal, unknown-vs-zero table
 *   counts, 0-table failure, partial-archive invisibility, commit-SHA
 *   validation, and absolute sidecar paths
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
if [ -n "\${PG_RESTORE_MARKER:-}" ]; then touch "$PG_RESTORE_MARKER"; fi
exit 0
`;

  const PSQL_STUB = `#!/usr/bin/env bash
if [ -n "\${PSQL_MARKER:-}" ]; then touch "$PSQL_MARKER"; fi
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
      // The restore script's target-confirmation gate requires the
      // operator to name the target database; the stub URL names "stub".
      RESTORE_CONFIRM_TARGET: "stub",
      ...extra,
    };
  }

  // A fresh stub dir with a caller-supplied psql body, for tests that need
  // a failing or zero-returning count query.
  function makeAltStubDir(psqlBody: string): string {
    const altDir = fs.mkdtempSync(path.join(os.tmpdir(), "que_test_tm_alt_"));
    for (const [name, content] of [
      ["pg_dump", PG_DUMP_STUB],
      ["pg_restore", PG_RESTORE_STUB],
      ["psql", psqlBody],
    ] as const) {
      const stubPath = path.join(altDir, name);
      writeFileSync(stubPath, content);
      chmodSync(stubPath, 0o755);
    }
    return altDir;
  }

  function findArchive(): string {
    const files = fs.readdirSync(tmpDir);
    const snapshotFile = files.find(
      (f) => f.startsWith("snapshot_commitabc123_") && !f.endsWith(".sha256"),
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
    const commitSha = "commitabc123";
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
          `bash "${path.join(projectRoot, "scripts/ops/time-machine-snapshot.sh")}" "commitnodb"`,
          {
            cwd: projectRoot,
            env: { ...env, BACKUP_TARGET_DIR: emptyDir },
            encoding: "utf8",
            stdio: "pipe",
          },
        );
      } catch (err: any) {
        failed = true;
        expect(err.status).toBe(1);
        expect(String(err.stdout ?? "") + String(err.stderr ?? "")).toContain(
          "DATABASE_URL is not set",
        );
      }
      expect(failed).toBe(true);
      expect(
        fs.readdirSync(emptyDir).filter((f) => f.startsWith("snapshot_")),
      ).toEqual([]);
    } finally {
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }
  });

  it("restores from a valid snapshot and reports measured verification", () => {
    const archivePath = findArchive();
    const markerPath = path.join(tmpDir, `pg_restore_marker_${Date.now()}`);
    const env = {
      ...stubEnv(),
      BACKUP_TARGET_DIR: tmpDir,
      HEALTHZ_URL: "http://127.0.0.1:1/healthz",
      PG_RESTORE_MARKER: markerPath,
    };

    const cmd = `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}"`;
    const output = execSync(cmd, { cwd: projectRoot, env, encoding: "utf8" });

    expect(output).toContain("Starting Snapshot Restore");
    expect(output).toContain("Checksum verified!");
    expect(output).toContain("Public tables after restore: 42");
    expect(output).toContain("Health probe failed");
    expect(output).toContain("Restore finished: restore_exit=0");
    // The restore actually invoked pg_restore (the marker proves it).
    expect(fs.existsSync(markerPath)).toBe(true);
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
    } catch (err: any) {
      failed = true;
      expect(err.status).toBe(1);
      expect(String(err.stdout ?? "") + String(err.stderr ?? "")).toContain(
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
        execSync(
          `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}"`,
          {
            cwd: projectRoot,
            env: { ...stubEnv(), BACKUP_TARGET_DIR: emptyDir },
            encoding: "utf8",
            stdio: "pipe",
          },
        );
      } catch (err: any) {
        failed = true;
        expect(err.status).toBe(1);
        expect(String(err.stdout ?? "") + String(err.stderr ?? "")).toContain(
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
    } catch (err: any) {
      failed = true;
      expect(err.status).toBe(1);
      expect(String(err.stdout ?? "") + String(err.stderr ?? "")).toContain(
        "DATABASE_URL is not set",
      );
    }
    expect(failed).toBe(true);
  });

  it("refuses restore without target confirmation, before touching the database", () => {
    const archivePath = findArchive();
    const markerPath = path.join(tmpDir, `pg_restore_marker_noconfirm_${Date.now()}`);
    const psqlMarkerPath = path.join(tmpDir, `psql_marker_noconfirm_${Date.now()}`);
    const { RESTORE_CONFIRM_TARGET: _dropped, ...envBase } = stubEnv();
    const env = {
      ...envBase,
      BACKUP_TARGET_DIR: tmpDir,
      PG_RESTORE_MARKER: markerPath,
      PSQL_MARKER: psqlMarkerPath,
    };
    let failed = false;
    try {
      execSync(
        `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}"`,
        { cwd: projectRoot, env, encoding: "utf8", stdio: "pipe" },
      );
    } catch (err: any) {
      failed = true;
      expect(err.status).toBe(1);
      expect(String(err.stdout ?? "") + String(err.stderr ?? "")).toContain(
        "refusing destructive restore",
      );
      expect(String(err.stdout ?? "") + String(err.stderr ?? "")).toContain(
        "RESTORE_CONFIRM_TARGET=stub",
      );
    }
    expect(failed).toBe(true);
    // Neither destructive command ran: no pg_restore, no psql invocation.
    expect(fs.existsSync(markerPath)).toBe(false);
    expect(fs.existsSync(psqlMarkerPath)).toBe(false);
  });

  it("refuses restore with a mismatched target confirmation", () => {
    const archivePath = findArchive();
    const env = {
      ...stubEnv(),
      BACKUP_TARGET_DIR: tmpDir,
      RESTORE_CONFIRM_TARGET: "production",
    };
    let failed = false;
    try {
      execSync(
        `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}"`,
        { cwd: projectRoot, env, encoding: "utf8", stdio: "pipe" },
      );
    } catch (err: any) {
      failed = true;
      expect(err.status).toBe(1);
      expect(String(err.stdout ?? "") + String(err.stderr ?? "")).toContain(
        "refusing destructive restore",
      );
    }
    expect(failed).toBe(true);
  });

  it("refuses restore when the checksum sidecar is missing", () => {
    const archivePath = findArchive();
    const checksumPath = `${archivePath}.sha256`;
    const asidePath = `${checksumPath}.aside`;
    fs.renameSync(checksumPath, asidePath);
    try {
      let failed = false;
      try {
        execSync(
          `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}"`,
          {
            cwd: projectRoot,
            env: { ...stubEnv(), BACKUP_TARGET_DIR: tmpDir },
            encoding: "utf8",
            stdio: "pipe",
          },
        );
      } catch (err: any) {
        failed = true;
        expect(err.status).toBe(1);
        expect(String(err.stdout ?? "") + String(err.stderr ?? "")).toContain(
          "no checksum sidecar found",
        );
      }
      expect(failed).toBe(true);
    } finally {
      fs.renameSync(asidePath, checksumPath);
    }
  });

  it("refuses to claim a verified checksum with no checksum tool on PATH", () => {
    const archivePath = findArchive();
    const binDir = fs.mkdtempSync(path.join(os.tmpdir(), "que_test_tm_nosum_"));
    try {
      // Symlink every tool the restore script needs except the checksum
      // tools, so `command -v sha256sum` and `command -v shasum` fail.
      for (const tool of [
        "bash", "ls", "head", "sed", "tr", "tar", "zstd", "gzip",
        "curl", "mktemp", "rm", "cat", "grep",
      ]) {
        const resolved = execSync(`command -v ${tool}`, {
          encoding: "utf8",
        }).trim();
        expect(resolved.length).toBeGreaterThan(0);
        fs.symlinkSync(resolved, path.join(binDir, tool));
      }
      for (const name of ["pg_dump", "pg_restore", "psql"]) {
        fs.symlinkSync(path.join(stubDir, name), path.join(binDir, name));
      }
      const env = { ...stubEnv(), PATH: binDir, BACKUP_TARGET_DIR: tmpDir };
      let failed = false;
      try {
        execSync(
          `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}"`,
          { cwd: projectRoot, env, encoding: "utf8", stdio: "pipe" },
        );
      } catch (err: any) {
        failed = true;
        expect(err.status).toBe(1);
        const combined = String(err.stdout ?? "") + String(err.stderr ?? "");
        expect(combined).toContain("no SHA-256 tool");
        expect(combined).not.toContain("Checksum verified!");
      }
      expect(failed).toBe(true);
    } finally {
      fs.rmSync(binDir, { recursive: true, force: true });
    }
  });

  it("reports an unknown table count when the count query fails, not zero", () => {
    const archivePath = findArchive();
    const altDir = makeAltStubDir("#!/usr/bin/env bash\nexit 1\n");
    try {
      const env = {
        ...stubEnv(),
        PATH: `${altDir}:${process.env.PATH ?? ""}`,
        BACKUP_TARGET_DIR: tmpDir,
      };
      const output = execSync(
        `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}"`,
        { cwd: projectRoot, env, encoding: "utf8" },
      );
      expect(output).toContain("Public tables after restore: unknown");
      expect(output).toContain("Restore finished: restore_exit=0");
    } finally {
      fs.rmSync(altDir, { recursive: true, force: true });
    }
  });

  it("fails the restore when 0 tables are measured", () => {
    const archivePath = findArchive();
    const altDir = makeAltStubDir(
      '#!/usr/bin/env bash\nfor arg in "$@"; do if [ "$arg" = "-c" ]; then echo "0"; exit 0; fi; done\nexit 0\n',
    );
    try {
      const env = {
        ...stubEnv(),
        PATH: `${altDir}:${process.env.PATH ?? ""}`,
        BACKUP_TARGET_DIR: tmpDir,
      };
      let failed = false;
      try {
        execSync(
          `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}"`,
          { cwd: projectRoot, env, encoding: "utf8", stdio: "pipe" },
        );
      } catch (err: any) {
        failed = true;
        expect(err.status).toBe(1);
        expect(String(err.stdout ?? "") + String(err.stderr ?? "")).toContain(
          "0 public tables",
        );
      }
      expect(failed).toBe(true);
    } finally {
      fs.rmSync(altDir, { recursive: true, force: true });
    }
  });

  it("never auto-selects a partial staging archive", () => {
    const archivePath = findArchive();
    const partPath = path.join(
      tmpDir,
      ".snapshot_newest_20990101_000000Z.tar.zst.part",
    );
    fs.writeFileSync(partPath, "partial archive bytes");
    try {
      const output = execSync(
        `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}"`,
        {
          cwd: projectRoot,
          env: { ...stubEnv(), BACKUP_TARGET_DIR: tmpDir },
          encoding: "utf8",
        },
      );
      // The newest file in the directory is the dot-prefixed staging file;
      // auto-select must ignore it and restore the real archive.
      expect(output).toContain(`Auto-selected latest snapshot: ${archivePath}`);
      expect(output).toContain("Checksum verified!");
    } finally {
      fs.rmSync(partPath, { force: true });
    }
  });

  it("refuses an unsafe commit SHA and writes no snapshot", () => {
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "que_test_tm_badsha_"));
    try {
      let failed = false;
      try {
        execSync(
          `bash "${path.join(projectRoot, "scripts/ops/time-machine-snapshot.sh")}" "../../evil"`,
          {
            cwd: projectRoot,
            env: { ...stubEnv(), BACKUP_TARGET_DIR: emptyDir },
            encoding: "utf8",
            stdio: "pipe",
          },
        );
      } catch (err: any) {
        failed = true;
        expect(err.status).toBe(1);
        expect(String(err.stdout ?? "") + String(err.stderr ?? "")).toContain(
          "invalid commit SHA",
        );
      }
      expect(failed).toBe(true);
      expect(fs.readdirSync(emptyDir)).toEqual([]);
    } finally {
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }
  });

  it("records an absolute path in the checksum sidecar for a relative backup dir", () => {
    const relName = `que_test_tm_rel_${Date.now()}`;
    try {
      const output = execSync(
        `bash "${path.join(projectRoot, "scripts/ops/time-machine-snapshot.sh")}" "commitrelpath"`,
        {
          cwd: projectRoot,
          env: { ...stubEnv(), BACKUP_TARGET_DIR: relName },
          encoding: "utf8",
        },
      );
      expect(output).toContain("Snapshot created successfully");
      const files = fs.readdirSync(path.join(projectRoot, relName));
      const sidecar = files.find((f) => f.endsWith(".sha256"));
      expect(sidecar).toBeDefined();
      const content = fs.readFileSync(
        path.join(projectRoot, relName, sidecar!),
        "utf8",
      );
      const recordedPath = content.trim().split(/\s+/).slice(1).join(" ");
      expect(recordedPath.startsWith("/")).toBe(true);
    } finally {
      fs.rmSync(path.join(projectRoot, relName), {
        recursive: true,
        force: true,
      });
    }
  });

  it("fails closed with exit code 1 if snapshot checksum is tampered", () => {
    const archivePath = findArchive();
    const checksumPath = `${archivePath}.sha256`;
    const originalSidecar = fs.readFileSync(checksumPath, "utf8");
    const markerPath = path.join(tmpDir, `pg_restore_marker_tamper_${Date.now()}`);
    const psqlMarkerPath = path.join(tmpDir, `psql_marker_tamper_${Date.now()}`);

    // Tamper with checksum file (mismatched 64-character hash)
    fs.writeFileSync(
      checksumPath,
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef  " + archivePath + "\n",
    );

    const env = {
      ...stubEnv(),
      BACKUP_TARGET_DIR: tmpDir,
      PG_RESTORE_MARKER: markerPath,
      PSQL_MARKER: psqlMarkerPath,
    };

    let failed = false;
    try {
      const cmd = `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}"`;
      execSync(cmd, { cwd: projectRoot, env, stdio: "pipe" });
    } catch (err: any) {
      failed = true;
      expect(err.status).toBe(1);
    } finally {
      // Restore the genuine sidecar: later tests share this archive.
      fs.writeFileSync(checksumPath, originalSidecar);
    }

    expect(failed).toBe(true);
    // The tamper abort happens before any database command runs.
    expect(fs.existsSync(markerPath)).toBe(false);
    expect(fs.existsSync(psqlMarkerPath)).toBe(false);
  });

  it("refuses restore when the checksum sidecar is malformed", () => {
    const archivePath = findArchive();
    const checksumPath = `${archivePath}.sha256`;
    const originalSidecar = fs.readFileSync(checksumPath, "utf8");
    const markerPath = path.join(tmpDir, `pg_restore_marker_malformed_${Date.now()}`);
    fs.writeFileSync(checksumPath, "this is not a checksum entry\n");
    try {
      let failed = false;
      try {
        execSync(
          `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}"`,
          {
            cwd: projectRoot,
            env: {
              ...stubEnv(),
              BACKUP_TARGET_DIR: tmpDir,
              PG_RESTORE_MARKER: markerPath,
            },
            encoding: "utf8",
            stdio: "pipe",
          },
        );
      } catch (err: any) {
        failed = true;
        expect(err.status).toBe(1);
        expect(String(err.stdout ?? "") + String(err.stderr ?? "")).toContain(
          "malformed checksum sidecar",
        );
      }
      expect(failed).toBe(true);
      expect(fs.existsSync(markerPath)).toBe(false);
    } finally {
      fs.writeFileSync(checksumPath, originalSidecar);
    }
  });

  it("refuses restore when the sidecar has multiple entries", () => {
    const archivePath = findArchive();
    const checksumPath = `${archivePath}.sha256`;
    const originalSidecar = fs.readFileSync(checksumPath, "utf8");
    fs.writeFileSync(checksumPath, originalSidecar + originalSidecar);
    try {
      let failed = false;
      try {
        execSync(
          `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}"`,
          {
            cwd: projectRoot,
            env: { ...stubEnv(), BACKUP_TARGET_DIR: tmpDir },
            encoding: "utf8",
            stdio: "pipe",
          },
        );
      } catch (err: any) {
        failed = true;
        expect(err.status).toBe(1);
        expect(String(err.stdout ?? "") + String(err.stderr ?? "")).toContain(
          "exactly one entry",
        );
      }
      expect(failed).toBe(true);
    } finally {
      fs.writeFileSync(checksumPath, originalSidecar);
    }
  });

  it("refuses restore when the sidecar names a different archive", () => {
    const archivePath = findArchive();
    const checksumPath = `${archivePath}.sha256`;
    const originalSidecar = fs.readFileSync(checksumPath, "utf8");
    // A second archive with its own genuine sidecar line. Attaching the
    // second archive's line to the first archive's sidecar is well-formed
    // (valid hash, existing file) but identifies the wrong bytes:
    // sha256sum -c alone would pass it. The identity check must reject it.
    const otherPath = path.join(tmpDir, `snapshot_other_${Date.now()}.tar.zst`);
    fs.copyFileSync(archivePath, otherPath);
    const otherLine = execSync(`sha256sum "${otherPath}"`, { encoding: "utf8" });
    const markerPath = path.join(tmpDir, `pg_restore_marker_wrongfile_${Date.now()}`);
    fs.writeFileSync(checksumPath, otherLine);
    try {
      let failed = false;
      try {
        execSync(
          `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}"`,
          {
            cwd: projectRoot,
            env: {
              ...stubEnv(),
              BACKUP_TARGET_DIR: tmpDir,
              PG_RESTORE_MARKER: markerPath,
            },
            encoding: "utf8",
            stdio: "pipe",
          },
        );
      } catch (err: any) {
        failed = true;
        expect(err.status).toBe(1);
        expect(String(err.stdout ?? "") + String(err.stderr ?? "")).toContain(
          "not the archive being restored",
        );
      }
      expect(failed).toBe(true);
      expect(fs.existsSync(markerPath)).toBe(false);
    } finally {
      fs.writeFileSync(checksumPath, originalSidecar);
      fs.rmSync(otherPath, { force: true });
    }
  });

  // Craft an archive with hostile members via python tarfile (tar itself
  // refuses to create some of these shapes). Returns the archive path.
  function craftHostileArchive(kind: "escape" | "symlink"): {
    archivePath: string;
    escapeTarget: string;
  } {
    const hostileDir = fs.mkdtempSync(path.join(os.tmpdir(), "que_test_tm_hostile_"));
    const scriptPath = path.join(hostileDir, "craft.py");
    const escapeName = `que_test_escape_probe_${Date.now()}.txt`;
    const escapeTarget = path.join(os.tmpdir(), escapeName);
    const archivePath = path.join(
      hostileDir,
      `snapshot_hostile_${Date.now()}.tar.gz`,
    );
    const program = [
      "import io, json, tarfile, sys",
      "kind, out, escape = sys.argv[1], sys.argv[2], sys.argv[3]",
      "manifest = json.dumps({'commit_sha': 'hostile1', 'dump_file': 'db_fallback.sql'}).encode()",
      "dump = b'-- hostile dump --'",
      "with tarfile.open(out, 'w:gz') as tf:",
      "    for name, data in [('./manifest.json', manifest), ('./db_fallback.sql', dump)]:",
      "        info = tarfile.TarInfo(name); info.size = len(data)",
      "        tf.addfile(info, io.BytesIO(data))",
      "    if kind == 'escape':",
      "        info = tarfile.TarInfo('../' + escape); info.size = 4",
      "        tf.addfile(info, io.BytesIO(b'evil'))",
      "    else:",
      "        info = tarfile.TarInfo('./evil-link'); info.type = tarfile.SYMTYPE; info.linkname = '/etc/passwd'",
      "        tf.addfile(info)",
      "",
    ].join("\n");
    writeFileSync(scriptPath, program);
    execSync(`python3 "${scriptPath}" "${kind}" "${archivePath}" "${escapeName}"`, {
      encoding: "utf8",
    });
    const sidecar = execSync(`sha256sum "${archivePath}"`, { encoding: "utf8" });
    fs.writeFileSync(`${archivePath}.sha256`, sidecar);
    return { archivePath, escapeTarget };
  }

  it("refuses to extract an archive with a parent-directory member", () => {
    const { archivePath, escapeTarget } = craftHostileArchive("escape");
    const markerPath = path.join(tmpDir, `pg_restore_marker_escape_${Date.now()}`);
    expect(fs.existsSync(escapeTarget)).toBe(false);
    try {
      let failed = false;
      try {
        execSync(
          `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}"`,
          {
            cwd: projectRoot,
            env: {
              ...stubEnv(),
              BACKUP_TARGET_DIR: tmpDir,
              PG_RESTORE_MARKER: markerPath,
            },
            encoding: "utf8",
            stdio: "pipe",
          },
        );
      } catch (err: any) {
        failed = true;
        expect(err.status).toBe(1);
        expect(String(err.stdout ?? "") + String(err.stderr ?? "")).toContain(
          "escaping member",
        );
      }
      expect(failed).toBe(true);
      expect(fs.existsSync(markerPath)).toBe(false);
      // Nothing escaped: the member was rejected before extraction.
      expect(fs.existsSync(escapeTarget)).toBe(false);
    } finally {
      fs.rmSync(escapeTarget, { force: true });
      fs.rmSync(path.dirname(archivePath), { recursive: true, force: true });
    }
  });

  it("refuses to extract an archive with a symlink member", () => {
    const { archivePath, escapeTarget } = craftHostileArchive("symlink");
    const markerPath = path.join(tmpDir, `pg_restore_marker_symlink_${Date.now()}`);
    try {
      let failed = false;
      try {
        execSync(
          `bash "${path.join(projectRoot, "scripts/ops/time-machine-restore.sh")}" "${archivePath}"`,
          {
            cwd: projectRoot,
            env: {
              ...stubEnv(),
              BACKUP_TARGET_DIR: tmpDir,
              PG_RESTORE_MARKER: markerPath,
            },
            encoding: "utf8",
            stdio: "pipe",
          },
        );
      } catch (err: any) {
        failed = true;
        expect(err.status).toBe(1);
        expect(String(err.stdout ?? "") + String(err.stderr ?? "")).toContain(
          "link member",
        );
      }
      expect(failed).toBe(true);
      expect(fs.existsSync(markerPath)).toBe(false);
    } finally {
      fs.rmSync(escapeTarget, { force: true });
      fs.rmSync(path.dirname(archivePath), { recursive: true, force: true });
    }
  });
});
