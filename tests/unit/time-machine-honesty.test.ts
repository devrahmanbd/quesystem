/**
 * Unit tests: Time-Machine honesty helpers (17.2).
 *
 * The console must never manufacture evidence: snapshot names parse
 * strictly, the newest snapshot sorts first by modification time, vault
 * health requires a recorded successful drill, and drill-evidence JSON is
 * shape-validated instead of trusted.
 */

import { describe, expect, it } from "vitest";

import {
  byNewestFirst,
  deriveVaultHealthStatus,
  formatBytes,
  parseDrillEvidenceFile,
  parseSnapshotFilename,
} from "../../src/lib/time-machine.functions";

describe("parseSnapshotFilename", () => {
  it("parses a well-formed snapshot name", () => {
    expect(
      parseSnapshotFilename("snapshot_abc1234_20261118_042244Z.tar.zst"),
    ).toEqual({ commitSha: "abc1234", timestamp: "20261118_042244Z" });
  });

  it("parses a gzip archive name", () => {
    expect(
      parseSnapshotFilename("snapshot_deadbeef_20260101_000000Z.tar.gz"),
    ).toEqual({ commitSha: "deadbeef", timestamp: "20260101_000000Z" });
  });

  it("rejects the simulated-test naming shape", () => {
    expect(
      parseSnapshotFilename(
        "snapshot_test_sim_sha_12345_20261116_060909Z.tar.zst",
      ),
    ).toBeNull();
  });

  it("rejects checksum sidecars and unrelated files", () => {
    expect(
      parseSnapshotFilename("snapshot_abc1234_20261118_042244Z.tar.zst.sha256"),
    ).toBeNull();
    expect(parseSnapshotFilename("random.txt")).toBeNull();
    expect(parseSnapshotFilename("")).toBeNull();
  });
});

describe("byNewestFirst", () => {
  it("orders newest first by modification time", () => {
    const records = [
      { mtimeMs: 100, name: "old" },
      { mtimeMs: 300, name: "new" },
      { mtimeMs: 200, name: "mid" },
    ];
    expect(records.sort(byNewestFirst).map((r) => r.name)).toEqual([
      "new",
      "mid",
      "old",
    ]);
  });

  it("does not order by size", () => {
    const records = [
      { mtimeMs: 300, sizeBytes: 10 },
      { mtimeMs: 100, sizeBytes: 99999 },
    ];
    expect(records.sort(byNewestFirst)[0]).toEqual({
      mtimeMs: 300,
      sizeBytes: 10,
    });
  });
});

describe("deriveVaultHealthStatus", () => {
  it("is DEGRADED when counts are unavailable", () => {
    expect(
      deriveVaultHealthStatus({
        countsAvailable: false,
        lastDrillEvidence: { status: "SUCCESS" },
      }),
    ).toBe("DEGRADED");
  });

  it("is DEGRADED when no drill evidence exists", () => {
    expect(
      deriveVaultHealthStatus({ countsAvailable: true, lastDrillEvidence: null }),
    ).toBe("DEGRADED");
  });

  it("is DEGRADED when the last drill failed", () => {
    expect(
      deriveVaultHealthStatus({
        countsAvailable: true,
        lastDrillEvidence: { status: "FAILURE" },
      }),
    ).toBe("DEGRADED");
  });

  it("is DEGRADED when the drill status is missing", () => {
    expect(
      deriveVaultHealthStatus({
        countsAvailable: true,
        lastDrillEvidence: {},
      }),
    ).toBe("DEGRADED");
  });

  it("is HEALTHY_OPTIMAL only with readable counts and a successful drill", () => {
    expect(
      deriveVaultHealthStatus({
        countsAvailable: true,
        lastDrillEvidence: { status: "SUCCESS", durationSeconds: 41 },
      }),
    ).toBe("HEALTHY_OPTIMAL");
  });
});

describe("parseDrillEvidenceFile", () => {
  it("parses a well-formed evidence document", () => {
    expect(
      parseDrillEvidenceFile(
        JSON.stringify({
          drill_id: "drill_20261118_000000Z",
          timestamp: "20261118_000000Z",
          duration_seconds: 41,
          rto_compliant: true,
          status: "SUCCESS",
        }),
      ),
    ).toEqual({
      drillId: "drill_20261118_000000Z",
      timestamp: "20261118_000000Z",
      durationSeconds: 41,
      rtoCompliant: true,
      status: "SUCCESS",
    });
  });

  it("returns null for malformed JSON", () => {
    expect(parseDrillEvidenceFile("{not json")).toBeNull();
    expect(parseDrillEvidenceFile("")).toBeNull();
  });

  it("returns null for non-object documents", () => {
    expect(parseDrillEvidenceFile("[1, 2]")).toBeNull();
    expect(parseDrillEvidenceFile('"hello"')).toBeNull();
    expect(parseDrillEvidenceFile("42")).toBeNull();
  });

  it("drops mistyped fields instead of trusting them", () => {
    expect(
      parseDrillEvidenceFile(
        JSON.stringify({
          drill_id: 123,
          duration_seconds: "41",
          rto_compliant: "yes",
          status: "SUCCESS",
        }),
      ),
    ).toEqual({
      drillId: undefined,
      timestamp: undefined,
      durationSeconds: undefined,
      rtoCompliant: undefined,
      status: "SUCCESS",
    });
  });
});

describe("formatBytes", () => {
  it("formats zero and byte counts", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1024)).toBe("1 KB");
    expect(formatBytes(1536)).toBe("1.5 KB");
  });
});
