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
  DRILL_FRESHNESS_MS,
  formatBytes,
  isDrillEvidenceFresh,
  parseDrillEvidenceFile,
  parseDrillTimestamp,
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
  // Fixed "now": 2026-11-18 12:00 UTC. A drill from the same morning is
  // fresh; a drill from October is stale.
  const NOW = Date.UTC(2026, 10, 18, 12, 0, 0);
  const FRESH = "20261118_000000Z";
  const STALE = "20261001_000000Z";

  it("is DEGRADED when counts are unavailable", () => {
    expect(
      deriveVaultHealthStatus({
        countsAvailable: false,
        lastDrillEvidence: { status: "SUCCESS", timestamp: FRESH },
        nowMs: NOW,
      }),
    ).toBe("DEGRADED");
  });

  it("is DEGRADED when no drill evidence exists", () => {
    expect(
      deriveVaultHealthStatus({
        countsAvailable: true,
        lastDrillEvidence: null,
        nowMs: NOW,
      }),
    ).toBe("DEGRADED");
  });

  it("is DEGRADED when the last drill failed", () => {
    expect(
      deriveVaultHealthStatus({
        countsAvailable: true,
        lastDrillEvidence: { status: "FAILURE", timestamp: FRESH },
        nowMs: NOW,
      }),
    ).toBe("DEGRADED");
  });

  it("is DEGRADED when the drill status is missing", () => {
    expect(
      deriveVaultHealthStatus({
        countsAvailable: true,
        lastDrillEvidence: {},
        nowMs: NOW,
      }),
    ).toBe("DEGRADED");
  });

  it("is DEGRADED when the drill evidence is stale", () => {
    expect(
      deriveVaultHealthStatus({
        countsAvailable: true,
        lastDrillEvidence: { status: "SUCCESS", timestamp: STALE },
        nowMs: NOW,
      }),
    ).toBe("DEGRADED");
  });

  it("is DEGRADED when the drill timestamp is missing", () => {
    expect(
      deriveVaultHealthStatus({
        countsAvailable: true,
        lastDrillEvidence: { status: "SUCCESS" },
        nowMs: NOW,
      }),
    ).toBe("DEGRADED");
  });

  it("is HEALTHY_OPTIMAL only with readable counts and a fresh successful drill", () => {
    expect(
      deriveVaultHealthStatus({
        countsAvailable: true,
        lastDrillEvidence: {
          status: "SUCCESS",
          timestamp: FRESH,
          durationSeconds: 41,
        },
        nowMs: NOW,
      }),
    ).toBe("HEALTHY_OPTIMAL");
  });
});

describe("parseDrillTimestamp", () => {
  it("parses a well-formed drill timestamp", () => {
    expect(parseDrillTimestamp("20261118_050551Z")).toBe(
      Date.UTC(2026, 10, 18, 5, 5, 51),
    );
  });

  it("returns null for malformed timestamps", () => {
    expect(parseDrillTimestamp("2026-11-18T05:05:51Z")).toBeNull();
    expect(parseDrillTimestamp("20261118_050551")).toBeNull();
    expect(parseDrillTimestamp("")).toBeNull();
    expect(parseDrillTimestamp("not a timestamp")).toBeNull();
  });
});

describe("isDrillEvidenceFresh", () => {
  const NOW = Date.UTC(2026, 10, 18, 12, 0, 0);

  it("is fresh within the 30-day bound", () => {
    expect(isDrillEvidenceFresh("20261118_000000Z", NOW)).toBe(true);
  });

  it("is fresh at exactly the 30-day bound", () => {
    expect(isDrillEvidenceFresh("20261019_120000Z", NOW)).toBe(true);
  });

  it("is stale one second past the bound", () => {
    expect(isDrillEvidenceFresh("20261019_115959Z", NOW)).toBe(false);
  });

  it("is stale for old evidence", () => {
    expect(isDrillEvidenceFresh("20261001_000000Z", NOW)).toBe(false);
  });

  it("is not fresh for a future timestamp, a missing timestamp, or garbage", () => {
    expect(isDrillEvidenceFresh("20261119_000000Z", NOW)).toBe(false);
    expect(isDrillEvidenceFresh(undefined, NOW)).toBe(false);
    expect(isDrillEvidenceFresh("garbage", NOW)).toBe(false);
  });

  it("uses a 30-day freshness bound", () => {
    expect(DRILL_FRESHNESS_MS).toBe(30 * 24 * 60 * 60 * 1000);
  });
});

describe("parseDrillEvidenceFile", () => {
  const TABLES = [
    "companies",
    "customer_accounts",
    "bookings",
    "services",
    "staff_members",
    "conversation_sessions",
    "conversation_messages",
    "visitor_personas",
  ] as const;

  // A complete, consistent SUCCESS document: every field the drill writes.
  function validSuccess(overrides: Record<string, unknown> = {}) {
    return {
      schema_version: 2,
      drill_id: "drill_20261118_000000Z_a1b2c3d4",
      timestamp: "20261118_000000Z",
      commit_sha: "abc1234",
      snapshot_archive: "/tmp/que_backups/snapshot_abc1234_20261118_000000Z.tar.zst",
      status: "SUCCESS",
      environment: "docker_ephemeral",
      duration_seconds: 41,
      rto_target_seconds: 300,
      rto_compliant: true,
      restore_exit: 0,
      checksum_verified: "true",
      table_count: 150,
      tables_verified_count: 8,
      tables_missing: [],
      tables_unverified: [],
      row_counts: Object.fromEntries(TABLES.map((t) => [t, 3])),
      fk_set_null_count: 8,
      smoke_probe: "passed",
      app_recovery: "passed",
      app_check_detail: { postgrest: "passed", kong: "passed", app_server: "passed" },
      service_recovery_seconds: 42,
      service_rto_target_seconds: 300,
      service_rto_compliant: true,
      ...overrides,
    };
  }

  function stripAppFields(doc: Record<string, unknown>) {
    const {
      app_recovery: _a,
      app_check_detail: _b,
      service_recovery_seconds: _c,
      service_rto_target_seconds: _d,
      service_rto_compliant: _e,
      ...rest
    } = doc;
    return rest;
  }

  it("parses a well-formed evidence document", () => {
    expect(parseDrillEvidenceFile(JSON.stringify(validSuccess()))).toEqual({
      drillId: "drill_20261118_000000Z_a1b2c3d4",
      timestamp: "20261118_000000Z",
      durationSeconds: 41,
      rtoCompliant: true,
      status: "SUCCESS",
      appRecovery: "passed",
      appCheckDetail: { postgrest: "passed", kong: "passed", appServer: "passed" },
      serviceRecoverySeconds: 42,
      serviceRtoTargetSeconds: 300,
      serviceRtoCompliant: true,
    });
  });

  it("parses a legacy document without schema_version", () => {
    const { schema_version: _dropped, ...legacy } = validSuccess();
    expect(parseDrillEvidenceFile(JSON.stringify(legacy))).not.toBeNull();
  });

  it("parses a well-formed FAILURE document", () => {
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(validSuccess({ status: "FAILURE", restore_exit: 1 })),
      ),
    ).toMatchObject({ status: "FAILURE" });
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

  it("rejects documents with mistyped fields instead of salvaging a status", () => {
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(
          validSuccess({
            drill_id: 123,
            duration_seconds: "41",
            rto_compliant: "yes",
          }),
        ),
      ),
    ).toBeNull();
  });

  it("rejects a bare SUCCESS status with no other fields", () => {
    expect(parseDrillEvidenceFile(JSON.stringify({ status: "SUCCESS" }))).toBeNull();
  });

  it("rejects a status outside the known vocabulary", () => {
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess({ status: "BOGUS" }))),
    ).toBeNull();
  });

  it("rejects a negative or non-integer duration", () => {
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess({ duration_seconds: -1 }))),
    ).toBeNull();
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess({ duration_seconds: 1.5 }))),
    ).toBeNull();
    const { duration_seconds: _dropped, ...missing } = validSuccess();
    expect(parseDrillEvidenceFile(JSON.stringify(missing))).toBeNull();
  });

  it("rejects a malformed timestamp", () => {
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(validSuccess({ timestamp: "2026-11-18T00:00:00Z" })),
      ),
    ).toBeNull();
  });

  it("rejects out-of-range and non-calendar timestamps", () => {
    for (const ts of [
      "20261318_000000Z",
      "20260230_000000Z",
      "20261132_000000Z",
      "20261118_240000Z",
      "20261118_006000Z",
      "20261118_000060Z",
    ]) {
      expect(
        parseDrillEvidenceFile(JSON.stringify(validSuccess({ timestamp: ts }))),
      ).toBeNull();
      expect(parseDrillTimestamp(ts)).toBeNull();
    }
  });

  it("rejects invalid commit identifiers", () => {
    for (const sha of ["", "unknown", "../../evil", "has space", "a/b", "x".repeat(129)]) {
      expect(
        parseDrillEvidenceFile(JSON.stringify(validSuccess({ commit_sha: sha }))),
      ).toBeNull();
    }
  });

  it("rejects unsupported schema versions", () => {
    for (const v of [3, 0, "1", "2", 1.5, null, "v1"]) {
      expect(
        parseDrillEvidenceFile(JSON.stringify(validSuccess({ schema_version: v }))),
      ).toBeNull();
    }
  });

  it("accepts schema version 1 with or without application fields", () => {
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess({ schema_version: 1 }))),
    ).not.toBeNull();
    const v1 = stripAppFields(validSuccess({ schema_version: 1 }));
    const parsed = parseDrillEvidenceFile(JSON.stringify(v1));
    expect(parsed).not.toBeNull();
    expect(parsed).toMatchObject({
      appRecovery: null,
      appCheckDetail: null,
      serviceRecoverySeconds: null,
      serviceRtoTargetSeconds: null,
      serviceRtoCompliant: null,
    });
  });

  it("rejects a missing required table count", () => {
    const rowCounts = { ...validSuccess().row_counts } as Record<string, unknown>;
    delete rowCounts["bookings"];
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess({ row_counts: rowCounts }))),
    ).toBeNull();
  });

  it("rejects malformed counts", () => {
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess({ table_count: -1 }))),
    ).toBeNull();
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess({ table_count: 1.5 }))),
    ).toBeNull();
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(
          validSuccess({
            row_counts: { ...validSuccess().row_counts, bookings: "3" },
          }),
        ),
      ),
    ).toBeNull();
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess({ fk_set_null_count: -1 }))),
    ).toBeNull();
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess({ restore_exit: -1 }))),
    ).toBeNull();
  });

  it("rejects an unknown smoke_probe value", () => {
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess({ smoke_probe: "passed-ish" }))),
    ).toBeNull();
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess({ smoke_probe: "not_probed" }))),
    ).toBeNull();
  });

  it("accepts the legacy not_applicable smoke_probe value", () => {
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(validSuccess({ smoke_probe: "not_applicable" })),
      ),
    ).not.toBeNull();
  });

  it("rejects SUCCESS with a failed restore exit", () => {
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess({ restore_exit: 1 }))),
    ).toBeNull();
  });

  it("rejects SUCCESS with an unverified checksum", () => {
    for (const c of [false, "false", "no_sidecar"]) {
      expect(
        parseDrillEvidenceFile(JSON.stringify(validSuccess({ checksum_verified: c }))),
      ).toBeNull();
    }
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess({ checksum_verified: true }))),
    ).not.toBeNull();
  });

  it("rejects SUCCESS with missing or unverified tables", () => {
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(validSuccess({ tables_missing: ["bookings"] })),
      ),
    ).toBeNull();
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(validSuccess({ tables_unverified: ["bookings"] })),
      ),
    ).toBeNull();
  });

  it("rejects SUCCESS with a zero or unknown table count", () => {
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess({ table_count: 0 }))),
    ).toBeNull();
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess({ table_count: null }))),
    ).toBeNull();
  });

  it("rejects SUCCESS with a failed (null) row count", () => {
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(
          validSuccess({
            row_counts: { ...validSuccess().row_counts, bookings: null },
          }),
        ),
      ),
    ).toBeNull();
  });

  it("rejects FAILURE whose measured fields are all green", () => {
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess({ status: "FAILURE" }))),
    ).toBeNull();
  });

  it("never lets an inconsistent document derive healthy status", () => {
    const parsed = parseDrillEvidenceFile(
      JSON.stringify(validSuccess({ restore_exit: 1 })),
    );
    expect(parsed).toBeNull();
    expect(
      deriveVaultHealthStatus({
        countsAvailable: true,
        lastDrillEvidence: parsed,
        nowMs: Date.UTC(2026, 10, 18, 12, 0, 0),
      }),
    ).toBe("DEGRADED");
  });

  it("rejects a version 2 document without application fields", () => {
    expect(
      parseDrillEvidenceFile(JSON.stringify(stripAppFields(validSuccess()))),
    ).toBeNull();
  });

  it("rejects partially present application fields", () => {
    const partial = stripAppFields(validSuccess());
    partial.app_recovery = "passed";
    expect(parseDrillEvidenceFile(JSON.stringify(partial))).toBeNull();
    const partialDetail = validSuccess();
    delete (partialDetail as Record<string, unknown>).service_rto_compliant;
    expect(parseDrillEvidenceFile(JSON.stringify(partialDetail))).toBeNull();
  });

  it("rejects application outcomes outside the known vocabulary", () => {
    for (const v of ["passed-ish", "ok", "", "PASSED"]) {
      expect(
        parseDrillEvidenceFile(JSON.stringify(validSuccess({ app_recovery: v }))),
      ).toBeNull();
    }
  });

  it("rejects per-tier detail outside the known vocabulary", () => {
    const base = validSuccess().app_check_detail as Record<string, unknown>;
    for (const [key, bad] of [
      ["postgrest", "ok"],
      ["postgrest", "not_configured"],
      ["kong", "maybe"],
      ["app_server", "done"],
    ] as const) {
      expect(
        parseDrillEvidenceFile(
          JSON.stringify(validSuccess({ app_check_detail: { ...base, [key]: bad } })),
        ),
      ).toBeNull();
    }
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(validSuccess({ app_check_detail: "passed" })),
      ),
    ).toBeNull();
    const missingKey = { ...base };
    delete missingKey["kong"];
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(validSuccess({ app_check_detail: missingKey })),
      ),
    ).toBeNull();
  });

  it("rejects a passed application check without a measurement or with a failed tier", () => {
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(validSuccess({ service_recovery_seconds: null })),
      ),
    ).toBeNull();
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(
          validSuccess({
            app_check_detail: { postgrest: "passed", kong: "failed", app_server: "not_run" },
          }),
        ),
      ),
    ).toBeNull();
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(
          validSuccess({
            app_check_detail: { postgrest: "not_run", kong: "passed", app_server: "passed" },
          }),
        ),
      ),
    ).toBeNull();
  });

  it("rejects a failed application check that names no failed tier or carries a measurement", () => {
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(
          validSuccess({
            app_recovery: "failed",
            service_recovery_seconds: null,
            service_rto_compliant: null,
            app_check_detail: { postgrest: "passed", kong: "passed", app_server: "passed" },
          }),
        ),
      ),
    ).toBeNull();
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(
          validSuccess({
            app_recovery: "failed",
            app_check_detail: { postgrest: "failed", kong: "not_run", app_server: "not_run" },
          }),
        ),
      ),
    ).toBeNull();
  });

  it("accepts a failed application check that names its failed tier", () => {
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(
          validSuccess({
            app_recovery: "failed",
            service_recovery_seconds: null,
            service_rto_compliant: null,
            app_check_detail: { postgrest: "failed", kong: "not_run", app_server: "not_run" },
          }),
        ),
      ),
    ).toMatchObject({ status: "SUCCESS", appRecovery: "failed" });
  });

  it("rejects a skipped application check that ran or measured anything", () => {
    const skipped = {
      app_recovery: "not_run",
      service_recovery_seconds: null,
      service_rto_compliant: null,
      app_check_detail: { postgrest: "not_run", kong: "not_configured", app_server: "not_configured" },
    };
    expect(
      parseDrillEvidenceFile(JSON.stringify(validSuccess(skipped))),
    ).toMatchObject({ appRecovery: "not_run" });
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(validSuccess({ ...skipped, service_recovery_seconds: 5 })),
      ),
    ).toBeNull();
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(
          validSuccess({
            ...skipped,
            app_check_detail: { postgrest: "passed", kong: "not_configured", app_server: "not_configured" },
          }),
        ),
      ),
    ).toBeNull();
  });

  it("rejects malformed service-recovery measurements and targets", () => {
    for (const v of [-1, 1.5, "42"]) {
      expect(
        parseDrillEvidenceFile(
          JSON.stringify(validSuccess({ service_recovery_seconds: v })),
        ),
      ).toBeNull();
    }
    for (const v of [0, -5, "300", 1.5]) {
      expect(
        parseDrillEvidenceFile(
          JSON.stringify(validSuccess({ service_rto_target_seconds: v })),
        ),
      ).toBeNull();
    }
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(validSuccess({ service_rto_compliant: "yes" })),
      ),
    ).toBeNull();
  });

  it("rejects a service-RTO compliance claim that contradicts its measurement", () => {
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(
          validSuccess({ service_recovery_seconds: 42, service_rto_compliant: false }),
        ),
      ),
    ).toBeNull();
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(
          validSuccess({ service_recovery_seconds: 400, service_rto_compliant: true }),
        ),
      ),
    ).toBeNull();
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(
          validSuccess({ service_rto_target_seconds: null, service_rto_compliant: true }),
        ),
      ),
    ).toBeNull();
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(
          validSuccess({
            app_recovery: "failed",
            service_recovery_seconds: null,
            service_rto_compliant: true,
            app_check_detail: { postgrest: "failed", kong: "not_run", app_server: "not_run" },
          }),
        ),
      ),
    ).toBeNull();
  });

  it("accepts an honestly recorded service-RTO breach and a missing target", () => {
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(
          validSuccess({ service_recovery_seconds: 400, service_rto_compliant: false }),
        ),
      ),
    ).toMatchObject({ serviceRtoCompliant: false });
    expect(
      parseDrillEvidenceFile(
        JSON.stringify(
          validSuccess({ service_rto_target_seconds: null, service_rto_compliant: null }),
        ),
      ),
    ).toMatchObject({ serviceRtoTargetSeconds: null, serviceRtoCompliant: null });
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
