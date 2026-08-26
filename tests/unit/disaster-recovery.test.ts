/**
 * Phase 18 unit tests: disaster-recovery.server.ts
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock Supabase client with a universal chainable builder
function createChainableBuilder(resolver: () => any) {
  const qb: any = {
    maybeSingle: vi.fn().mockImplementation(resolver),
    single: vi.fn().mockImplementation(resolver),
  };
  // All chain methods return the same builder (for chaining: eq().order().limit().maybeSingle())
  const chainable: any = {
    maybeSingle: vi.fn().mockImplementation(resolver),
    single: vi.fn().mockImplementation(resolver),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    then: (onfulfilled: any, onrejected: any) => Promise.resolve(resolver()).then(onfulfilled, onrejected),
  };
  qb.eq = vi.fn().mockReturnValue(chainable);
  qb.order = vi.fn().mockReturnValue(chainable);
  qb.limit = vi.fn().mockReturnValue(chainable);
  return qb;
}

const mockSupabase = {
  from: vi.fn(),
};

import {
  getLastBackupAgeSeconds,
  getWalGapSeconds,
  getBackupHealthSummary,
  startDrill,
  completeDrill,
  listDrillResults,
  isDrCompliant,
  emitDrBreachAlerts,
  assessWalArchiveEvidence,
  WORKLOAD_TIERS,
} from "../../src/lib/disaster-recovery.server";

vi.mock("../../src/lib/security-events.server", () => ({
  logSecurityEvent: vi.fn().mockResolvedValue(undefined),
  SECURITY_EVENTS: {
    DRILL_FAILURE: "dr.drill_failure",
    BACKUP_RPO_BREACH: "dr.backup_rpo_breach",
    WAL_GAP_ALERT: "dr.wal_gap_alert",
  },
  SECURITY_SEVERITY: { INFO: 1, WARNING: 2, HIGH: 3, CRITICAL: 4 },
}));

let callCount = 0;

beforeEach(() => {
  vi.clearAllMocks();
  callCount = 0;
});

function setupMock(resolver: () => any) {
  const qb = createChainableBuilder(resolver);
  const insertQb = createChainableBuilder(() => ({ data: null, error: null }));
  const updateQb = createChainableBuilder(() => ({ data: null, error: null }));
  insertQb.select = vi.fn().mockReturnValue(createChainableBuilder(() => ({ data: null, error: null })));

  mockSupabase.from.mockImplementation(() => {
    callCount++;
    return { select: vi.fn().mockReturnValue(qb) };
  });
}

function setupHealthMock({
  backup,
  wal,
  drill = null,
}: {
  backup: any;
  wal: any;
  drill?: any;
}) {
  mockSupabase.from.mockImplementation((table: string) => {
    const data = table === "backup_runs" ? backup : table === "wal_archive_state" ? wal : drill;
    return { select: vi.fn().mockReturnValue(createChainableBuilder(() => ({ data, error: null }))) };
  });
}

describe("WORKLOAD_TIERS", () => {
  it("has correct RPO/RTO targets", () => {
    expect(WORKLOAD_TIERS.tier_1.rpo_seconds).toBe(900);
    expect(WORKLOAD_TIERS.tier_1.rto_seconds).toBe(3600);
    expect(WORKLOAD_TIERS.tier_2.rpo_seconds).toBe(3600);
    expect(WORKLOAD_TIERS.tier_2.rto_seconds).toBe(14400);
    expect(WORKLOAD_TIERS.tier_3.rpo_seconds).toBe(86400);
    expect(WORKLOAD_TIERS.tier_3.rto_seconds).toBe(86400);
  });

  it("has correct table assignments", () => {
    expect(WORKLOAD_TIERS.tier_1.tables).toContain("bookings");
    expect(WORKLOAD_TIERS.tier_1.tables).toContain("companies");
    expect(WORKLOAD_TIERS.tier_2.tables).toContain("security_events");
    expect(WORKLOAD_TIERS.tier_3.tables).toContain("pages");
  });
});

describe("getLastBackupAgeSeconds", () => {
  it("returns null when no backup exists", async () => {
    setupMock(() => ({ data: null, error: null }));
    const result = await getLastBackupAgeSeconds(mockSupabase as any);
    expect(result).toBeNull();
  });

  it("returns age when backup exists (30 min ago)", async () => {
    const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    setupMock(() => ({ data: { created_at: thirtyMinAgo }, error: null }));
    const result = await getLastBackupAgeSeconds(mockSupabase as any);
    expect(result).toBeGreaterThan(1700);
    expect(result).toBeLessThan(1900);
  });

  it("returns age when backup is stale (2 hours ago)", async () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
    setupMock(() => ({ data: { created_at: twoHoursAgo }, error: null }));
    const result = await getLastBackupAgeSeconds(mockSupabase as any);
    expect(result).toBeGreaterThan(7000);
  });
});

describe("getWalGapSeconds", () => {
  it("returns null when no WAL state exists", async () => {
    setupMock(() => ({ data: null, error: null }));
    const result = await getWalGapSeconds(mockSupabase as any);
    expect(result).toBeNull();
  });

  it("returns gap when state exists", async () => {
    setupMock(() => ({ data: { gap_seconds: 45 }, error: null }));
    const result = await getWalGapSeconds(mockSupabase as any);
    expect(result).toBe(45);
  });

  it("returns large gap when behind", async () => {
    setupMock(() => ({ data: { gap_seconds: 600 }, error: null }));
    const result = await getWalGapSeconds(mockSupabase as any);
    expect(result).toBe(600);
  });
});

describe("assessWalArchiveEvidence", () => {
  it("makes absent evidence unknown, non-compliant, and alerting", () => {
    const evidence = assessWalArchiveEvidence(null, "tier_1");
    expect(evidence).toMatchObject({ state: "unknown", gap_seconds: null, compliant: false, alert: true });
  });

  it("accepts a current, fresh observation within the tier threshold", () => {
    const now = Date.now();
    const evidence = assessWalArchiveEvidence(
      { gap_seconds: 12, is_current: true, last_archived_at: new Date(now - 30_000).toISOString() },
      "tier_1",
      now,
    );
    expect(evidence).toMatchObject({ state: "current", gap_seconds: 12, compliant: true, alert: false });
  });

  it("marks a zero-gap but stale observation non-compliant", () => {
    const now = Date.now();
    const evidence = assessWalArchiveEvidence(
      { gap_seconds: 0, is_current: true, last_archived_at: new Date(now - 301_000).toISOString() },
      "tier_1",
      now,
    );
    expect(evidence).toMatchObject({ state: "stale", gap_seconds: 0, compliant: false, alert: true });
  });
});

describe("getBackupHealthSummary", () => {
  it("returns non-compliant when no backup exists", async () => {
    setupMock(() => ({ data: null, error: null }));
    const summary = await getBackupHealthSummary(mockSupabase as any, "tier_1");
    expect(summary.rpo_compliant).toBe(false);
    expect(summary.rpo_breached).toBe(true);
  });

  it("returns compliant when backup is fresh (5 min ago)", async () => {
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    setupHealthMock({
      backup: { created_at: fiveMinAgo },
      wal: { gap_seconds: 0, is_current: true, last_archived_at: new Date().toISOString() },
    });
    const summary = await getBackupHealthSummary(mockSupabase as any, "tier_1");
    expect(summary.rpo_compliant).toBe(true);
    expect(summary.rpo_breached).toBe(false);
    expect(summary.last_backup_age_seconds).toBeLessThan(600);
    expect(summary.wal_compliant).toBe(true);
    expect(summary.wal_evidence_state).toBe("current");
  });

  it("returns RPO breached when backup is stale (3 hours ago)", async () => {
    const threeHoursAgo = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
    setupMock(() => ({ data: { created_at: threeHoursAgo }, error: null }));
    const summary = await getBackupHealthSummary(mockSupabase as any, "tier_1");
    expect(summary.rpo_compliant).toBe(false);
    expect(summary.rpo_breached).toBe(true);
    expect(summary.last_backup_age_seconds).toBeGreaterThan(10000);
  });

  it("returns WAL alert when gap exceeds threshold", async () => {
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    setupHealthMock({
      backup: { created_at: fiveMinAgo },
      wal: { gap_seconds: 500, is_current: true, last_archived_at: new Date().toISOString() },
    });

    const summary = await getBackupHealthSummary(mockSupabase as any, "tier_1");
    expect(summary.wal_alert).toBe(true);
    expect(summary.wal_compliant).toBe(false);
    expect(summary.wal_gap_seconds).toBe(500);
  });

  it("returns non-compliant when WAL evidence is absent even with a fresh backup", async () => {
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    setupHealthMock({ backup: { created_at: fiveMinAgo }, wal: null });

    const summary = await getBackupHealthSummary(mockSupabase as any, "tier_1");
    expect(summary.rpo_compliant).toBe(true);
    expect(summary.wal_evidence_state).toBe("unknown");
    expect(summary.wal_compliant).toBe(false);
    expect(summary.wal_alert).toBe(true);
  });
});

describe("startDrill", () => {
  it("returns a drill ID on success", async () => {
    const drillId = "test-drill-id";
    const insertQb = createChainableBuilder(() => ({ data: { id: drillId }, error: null }));
    insertQb.select = vi.fn().mockReturnValue(createChainableBuilder(() => ({ data: { id: drillId }, error: null })));
    const defaultQb = createChainableBuilder(() => ({ data: null, error: null }));

    mockSupabase.from.mockImplementation(() => {
      return { select: vi.fn().mockReturnValue(defaultQb), insert: vi.fn().mockReturnValue(insertQb) };
    });

    const result = await startDrill(mockSupabase as any, {
      drillType: "weekly",
      tier: "tier_1",
    });
    expect(result).toBe(drillId);
  });

  it("returns null on insert failure", async () => {
    const insertQb = createChainableBuilder(() => ({ data: null, error: { message: "constraint violation" } }));
    insertQb.select = vi.fn().mockReturnValue(createChainableBuilder(() => ({ data: null, error: { message: "constraint violation" } })));
    const defaultQb = createChainableBuilder(() => ({ data: null, error: null }));

    mockSupabase.from.mockImplementation(() => {
      return { select: vi.fn().mockReturnValue(defaultQb), insert: vi.fn().mockReturnValue(insertQb) };
    });

    const result = await startDrill(mockSupabase as any, {
      drillType: "monthly",
      tier: "tier_1",
    });
    expect(result).toBeNull();
  });
});

describe("completeDrill", () => {
  it("returns true on success", async () => {
    let n = 0;
    const resolver = () => {
      n++;
      if (n === 1) return { data: { rto_target_seconds: 3600 }, error: null };
      return { data: null, error: null };
    };
    const qb = createChainableBuilder(resolver);
    const updateQb = createChainableBuilder(() => ({ data: null, error: null }));

    mockSupabase.from.mockImplementation(() => {
      return { select: vi.fn().mockReturnValue(qb), update: vi.fn().mockReturnValue(updateQb) };
    });

    const result = await completeDrill(mockSupabase as any, {
      drillId: "test",
      status: "success",
      durationSeconds: 1800,
      lastBackupAgeSeconds: 300,
      walGapSeconds: 0,
    });
    expect(result).toBe(true);
  });

  it("returns false when drill not found", async () => {
    // The code does `const { data: drill } = await ...maybeSingle()` then `if (!drill) return false`
    // So maybeSingle must return { data: null, error: null } for the not-found case
    const qb = createChainableBuilder(() => ({ data: null, error: null }));
    const updateQb = createChainableBuilder(() => ({ data: null, error: null }));
    mockSupabase.from.mockImplementation(() => {
      return { select: vi.fn().mockReturnValue(qb), update: vi.fn().mockReturnValue(updateQb) };
    });

    const result = await completeDrill(mockSupabase as any, {
      drillId: "nonexistent",
      status: "success",
      durationSeconds: 100,
      lastBackupAgeSeconds: null,
      walGapSeconds: null,
    });
    expect(result).toBe(false);
  });

  it("logs security event on drill failure", async () => {
    const { logSecurityEvent } = await import("../../src/lib/security-events.server");
    const drillId = "failed-drill";

    // The resolver must return the drill row consistently
    const qb = createChainableBuilder(() => ({ data: { rto_target_seconds: 3600 }, error: null }));
    const updateQb = createChainableBuilder(() => ({ data: null, error: null }));

    mockSupabase.from.mockImplementation(() => {
      return { select: vi.fn().mockReturnValue(qb), update: vi.fn().mockReturnValue(updateQb) };
    });

    await completeDrill(mockSupabase as any, {
      drillId,
      status: "failure",
      durationSeconds: 5000,
      lastBackupAgeSeconds: 9999,
      walGapSeconds: 500,
      notes: "WAL replay failed",
    });

    expect(logSecurityEvent).toHaveBeenCalledWith(
      mockSupabase,
      expect.objectContaining({
        event: "dr.drill_failure",
        severity: 3,
        payload: expect.objectContaining({
          drill_id: drillId,
          rto_exceeded: true,
        }),
      }),
    );
  });
});

describe("listDrillResults", () => {
  it("returns empty array when no results", async () => {
    setupMock(() => ({ data: [], error: null }));
    const results = await listDrillResults(mockSupabase as any);
    expect(results).toEqual([]);
  });

  it("maps drill results correctly", async () => {
    const mockDrills = [
      {
        id: "d1",
        drill_type: "weekly",
        tier: "tier_1",
        status: "success",
        duration_seconds: 1200,
        rto_target_seconds: 3600,
        last_backup_age_seconds: 300,
        wal_gap_seconds: 0,
        started_at: "2026-08-18T00:00:00Z",
        completed_at: "2026-08-18T00:20:00Z",
        environment: "isolated",
        operator: "cron",
      },
    ];

    const qb = createChainableBuilder(() => ({ data: mockDrills, error: null }));
    // listDrillResults calls query.limit() and awaits directly — make limit() return a promise
    qb.limit.mockReturnValue(Promise.resolve({ data: mockDrills, error: null }));

    mockSupabase.from.mockImplementation(() => {
      return { select: vi.fn().mockReturnValue(qb) };
    });

    const results = await listDrillResults(mockSupabase as any);
    expect(results).toHaveLength(1);
    expect(results[0].rto_compliant).toBe(true);
  });
});

describe("isDrCompliant", () => {
  it("returns compliant when all tiers healthy", async () => {
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    setupHealthMock({
      backup: { created_at: fiveMinAgo },
      wal: { gap_seconds: 0, is_current: true, last_archived_at: new Date().toISOString() },
    });
    const result = await isDrCompliant(mockSupabase as any);
    expect(result.compliant).toBe(true);
    expect(result.breaches).toHaveLength(0);
    expect(result.summaries).toHaveLength(3);
  });

  it("returns non-compliant with breaches when backup is stale", async () => {
    const fiveHoursAgo = new Date(Date.now() - 5 * 3600 * 1000).toISOString();
    setupMock(() => ({ data: { created_at: fiveHoursAgo }, error: null }));
    const result = await isDrCompliant(mockSupabase as any);
    expect(result.compliant).toBe(false);
    expect(result.breaches.length).toBeGreaterThan(0);
    expect(result.breaches.some((b) => b.startsWith("tier_1"))).toBe(true);
  });
});

describe("emitDrBreachAlerts", () => {
  it("emits an explicit WAL alert when archive evidence is unknown", async () => {
    const { logSecurityEvent } = await import("../../src/lib/security-events.server");

    const emitted = await emitDrBreachAlerts(mockSupabase as any, [
      {
        tier: "tier_1",
        rpo_target_seconds: 900,
        rto_target_seconds: 3600,
        last_backup_age_seconds: 60,
        rpo_compliant: true,
        rpo_breached: false,
        wal_gap_seconds: null,
        wal_evidence_state: "unknown",
        wal_last_archived_age_seconds: null,
        wal_compliant: false,
        wal_alert: true,
        last_drill_status: null,
        last_drill_duration_seconds: null,
        last_drill_rto_compliant: null,
      },
    ]);

    expect(emitted).toBe(1);
    expect(logSecurityEvent).toHaveBeenCalledWith(
      mockSupabase,
      expect.objectContaining({
        event: "dr.wal_gap_alert",
        payload: expect.objectContaining({
          wal_evidence_state: "unknown",
          wal_gap_seconds: null,
        }),
      }),
    );
  });
});
