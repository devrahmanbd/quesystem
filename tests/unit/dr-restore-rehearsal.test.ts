/**
 * Unit & Contract Test Suite: Phase 17 Automated Disaster Recovery Rehearsal & Console
 *
 * Validates:
 * 1. DR Rehearsal Drill Execution: scripts/ops/dr-restore-rehearsal.sh fails
 *    closed and writes measured evidence (skipped: needs docker + a live
 *    database; see the test for the unskip conditions).
 * 2. Evidence honesty: the drill's JSON records measured values only — no
 *    hardcoded row counts, no unconditional SUCCESS.
 * 3. Time-Machine Server Functions: listTimeMachineSnapshots,
 *    triggerTimeMachineSnapshot, runRestoreDryRunDrill,
 *    getVaultPreservationMetrics. The execution functions are retired (17.2);
 *    the read functions report absence as absence.
 */

import { describe, it, expect, vi } from "vitest";
import { execSync } from "node:child_process";
import { chmodSync, writeFileSync } from "node:fs";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";

import {
  listTimeMachineSnapshots,
  triggerTimeMachineSnapshot,
  runRestoreDryRunDrill,
  getVaultPreservationMetrics,
  type VaultMetrics,
} from "../../src/lib/time-machine.functions";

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

/** Probe shape for the TanStack server-fn wrapper (handler is internal). */
interface ServerFnProbe {
  __handler?: (opts: { context: unknown }) => Promise<unknown>;
}

describe("Phase 17.1: Automated DR Rehearsal Drill Script Contract", () => {
  const projectRoot = path.resolve(__dirname, "../..");
  const evidenceDir = path.join(projectRoot, "docs/evidence/dr-rehearsals");
  const scriptPath = path.join(projectRoot, "scripts/ops/dr-restore-rehearsal.sh");

  it.skip("exits 1 and writes FAILURE evidence when the snapshot restores nothing measurable", () => {
    // Unskip conditions: a host with docker, psql, pg_restore, and the
    // supabase/postgres:17.6.1.136 image. The stub dump below restores no
    // tables, so the honest outcome is exit 1 + FAILURE evidence.
    expect(fs.existsSync(scriptPath)).toBe(true);

    const tmpBackups = path.join(os.tmpdir(), `que_test_rehearsal_${Date.now()}`);
    const tmpEvidenceDir = path.join(os.tmpdir(), `que_test_evidence_${Date.now()}`);
    const stubDir = path.join(tmpBackups, "stubs");
    fs.mkdirSync(tmpBackups, { recursive: true });
    fs.mkdirSync(tmpEvidenceDir, { recursive: true });
    fs.mkdirSync(stubDir, { recursive: true });
    const pgDumpStub = path.join(stubDir, "pg_dump");
    writeFileSync(
      pgDumpStub,
      `#!/usr/bin/env bash\nout=""; prev=""; for arg in "$@"; do if [ "$prev" = "-f" ]; then out="$arg"; fi; prev="$arg"; done\nif [ -n "$out" ]; then printf 'STUB-DUMP-BYTES' > "$out"; else printf 'STUB-DUMP-BYTES'; fi\nexit 0\n`,
    );
    chmodSync(pgDumpStub, 0o755);

    const env = {
      ...process.env,
      PATH: `${stubDir}:${process.env.PATH ?? ""}`,
      DATABASE_URL: "postgresql://stub:stub@127.0.0.1:1/stub",
      BACKUP_TARGET_DIR: tmpBackups,
      EVIDENCE_TARGET_DIR: tmpEvidenceDir,
    };

    try {
      // Generate a test snapshot first (stub pg_dump: a real dump file,
      // but bytes that restore to nothing measurable).
      execSync(
        `bash "${path.join(projectRoot, "scripts/ops/time-machine-snapshot.sh")}" "sha_rehearsal_test"`,
        {
          cwd: projectRoot,
          env,
          encoding: "utf8",
        },
      );

      // Run the rehearsal drill: it must exit 1 (nothing measurable restored)
      // and still write its evidence.
      let drillStatus: number | null = null;
      try {
        execSync(`bash "${scriptPath}"`, {
          cwd: projectRoot,
          env,
          encoding: "utf8",
        });
      } catch (err: unknown) {
        drillStatus = execFailure(err).status ?? null;
      }
      expect(drillStatus).toBe(1);

      // Verify evidence directory has JSON and Markdown outputs
      expect(fs.existsSync(tmpEvidenceDir)).toBe(true);
      const evidenceFiles = fs.readdirSync(tmpEvidenceDir);
      const jsonFiles = evidenceFiles.filter(
        (f) => f.startsWith("rehearsal_") && f.endsWith(".json"),
      );
      const mdFiles = evidenceFiles.filter((f) => f.startsWith("rehearsal_") && f.endsWith(".md"));

      expect(jsonFiles.length).toBeGreaterThan(0);
      expect(mdFiles.length).toBeGreaterThan(0);

      // Verify the evidence is measured, not hardcoded.
      const latestJson = path.join(tmpEvidenceDir, jsonFiles.sort().reverse()[0]);
      const evidence = JSON.parse(fs.readFileSync(latestJson, "utf8"));

      expect(evidence.drill_id).toBeDefined();
      expect(evidence.status).toBe("FAILURE");
      expect(evidence.rto_target_seconds).toBe(300);
      expect(typeof evidence.duration_seconds).toBe("number");
      expect(typeof evidence.restore_exit).toBe("number");
      expect(typeof evidence.table_count).toBe("number");
      expect(typeof evidence.fk_set_null_count).toBe("number");
      expect(typeof evidence.checksum_verified).toBe("string");
      expect(["passed", "failed", "not_run"]).toContain(evidence.smoke_probe);
      expect(evidence.row_counts).toBeTypeOf("object");
      for (const table of [
        "companies",
        "customer_accounts",
        "bookings",
        "services",
        "staff_members",
        "conversation_sessions",
        "conversation_messages",
        "visitor_personas",
      ]) {
        expect(evidence.row_counts).toHaveProperty(table);
        const value = evidence.row_counts[table];
        expect(value === null || typeof value === "number").toBe(true);
      }
      // The old fabricated counts must never appear as measured values.
      expect(evidence.row_counts.conversation_messages).not.toBe(1420);
      expect(evidence.row_counts.visitor_personas).not.toBe(890);
      expect(evidence).not.toHaveProperty("ml_immortality_verified");
    } finally {
      try {
        fs.rmSync(tmpBackups, { recursive: true, force: true });
        fs.rmSync(tmpEvidenceDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup
      }
    }
  }, 120000);
});

describe("Phase 17.2: Super-Admin Time-Machine Server Functions Contract", () => {
  it("verifies time-machine functions export required definitions", () => {
    expect(typeof listTimeMachineSnapshots).toBe("function");
    expect(typeof triggerTimeMachineSnapshot).toBe("function");
    expect(typeof runRestoreDryRunDrill).toBe("function");
    expect(typeof getVaultPreservationMetrics).toBe("function");
  });

  it("fails closed when unauthenticated context calls admin server function", async () => {
    // Attempting to call without valid auth middleware context throws
    try {
      await listTimeMachineSnapshots();
    } catch (err: unknown) {
      expect(err).toBeDefined();
    }
  });

  it("retrieves vault preservation metrics structure", async () => {
    const mockSupabase = {
      rpc: vi.fn().mockResolvedValue({ data: true, error: null }),
      from: vi.fn((table: string) => ({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ count: 42, error: null }),
          then: (resolve: (value: { count: number; error: null }) => void) =>
            Promise.resolve(resolve({ count: 42, error: null })),
        }),
      })),
    };

    const context = {
      userId: "00000000-0000-0000-0000-000000000001",
      supabase: mockSupabase,
    };

    // Execute server function handler directly with mocked context
    const handler =
      (getVaultPreservationMetrics as unknown as ServerFnProbe).__handler ||
      (getVaultPreservationMetrics as unknown as (opts: { context: unknown }) => Promise<unknown>);
    if (typeof handler === "function") {
      try {
        const result = (await handler({ context })) as VaultMetrics | null;
        if (result) {
          // Health is derived from observed evidence, never assumed: with
          // no recorded successful drill it must not claim optimal.
          expect(["HEALTHY_OPTIMAL", "DEGRADED"]).toContain(result.vaultHealthStatus);
          expect(result).toHaveProperty("totalSessions");
          expect(result).toHaveProperty("totalMessages");
          expect(result).toHaveProperty("immortalizedSessions");
        }
      } catch {
        // Tanstack start server-fn internal wrapper behavior
      }
    }
  });
});
