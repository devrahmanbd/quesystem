/**
 * Phase 18 unit tests: disaster-recovery.server.ts
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Mock } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

// Mock Supabase client with a universal chainable builder
type QueryResult = { data: unknown; error: unknown };
type QueryResolver = () => QueryResult;

interface ChainableBuilder {
  maybeSingle: Mock;
  single: Mock;
  eq: Mock;
  order: Mock;
  limit: Mock;
  select?: Mock;
  then?: (
    onfulfilled: (value: unknown) => unknown,
    onrejected?: (reason: unknown) => unknown,
  ) => Promise<unknown>;
}

function createChainableBuilder(resolver: QueryResolver): ChainableBuilder {
  // All chain methods return the same builder (for chaining: eq().order().limit().maybeSingle())
  const chainable: ChainableBuilder = {
    maybeSingle: vi.fn().mockImplementation(resolver),
    single: vi.fn().mockImplementation(resolver),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    then: (onfulfilled, onrejected) => Promise.resolve(resolver()).then(onfulfilled, onrejected),
  };
  const qb: ChainableBuilder = {
    maybeSingle: vi.fn().mockImplementation(resolver),
    single: vi.fn().mockImplementation(resolver),
    eq: vi.fn().mockReturnValue(chainable),
    order: vi.fn().mockReturnValue(chainable),
    limit: vi.fn().mockReturnValue(chainable),
  };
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

function setupMock(resolver: QueryResolver) {
  const qb = createChainableBuilder(resolver);
  const insertQb = createChainableBuilder(() => ({ data: null, error: null }));
  const updateQb = createChainableBuilder(() => ({ data: null, error: null }));
  insertQb.select = vi
    .fn()
    .mockReturnValue(createChainableBuilder(() => ({ data: null, error: null })));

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
  backup: Record<string, unknown> | null;
  wal: Record<string, unknown> | null;
  drill?: Record<string, unknown> | null;
}) {
  mockSupabase.from.mockImplementation((table: string) => {
    const data = table === "backup_runs" ? backup : table === "wal_archive_state" ? wal : drill;
    return {
      select: vi.fn().mockReturnValue(createChainableBuilder(() => ({ data, error: null }))),
    };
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
    const result = await getLastBackupAgeSeconds(mockSupabase as unknown as SupabaseClient);
    expect(result).toBeNull();
  });

  it("returns age when backup exists (30 min ago)", async () => {
    const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    setupMock(() => ({ data: { created_at: thirtyMinAgo }, error: null }));
    const result = await getLastBackupAgeSeconds(mockSupabase as unknown as SupabaseClient);
    expect(result).toBeGreaterThan(1700);
    expect(result).toBeLessThan(1900);
  });

  it("returns age when backup is stale (2 hours ago)", async () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
    setupMock(() => ({ data: { created_at: twoHoursAgo }, error: null }));
    const result = await getLastBackupAgeSeconds(mockSupabase as unknown as SupabaseClient);
    expect(result).toBeGreaterThan(7000);
  });
});

describe("getWalGapSeconds", () => {
  it("returns null when no WAL state exists", async () => {
    setupMock(() => ({ data: null, error: null }));
    const result = await getWalGapSeconds(mockSupabase as unknown as SupabaseClient);
    expect(result).toBeNull();
  });

  it("returns gap when state exists", async () => {
    setupMock(() => ({ data: { gap_seconds: 45 }, error: null }));
    const result = await getWalGapSeconds(mockSupabase as unknown as SupabaseClient);
    expect(result).toBe(45);
  });

  it("returns large gap when behind", async () => {
    setupMock(() => ({ data: { gap_seconds: 600 }, error: null }));
    const result = await getWalGapSeconds(mockSupabase as unknown as SupabaseClient);
    expect(result).toBe(600);
  });
});

describe("assessWalArchiveEvidence", () => {
  it("makes absent evidence unknown, non-compliant, and alerting", () => {
    const evidence = assessWalArchiveEvidence(null, "tier_1");
    expect(evidence).toMatchObject({
      state: "unknown",
      gap_seconds: null,
      compliant: false,
      alert: true,
    });
  });

  it("accepts a current, fresh observation within the tier threshold", () => {
    const now = Date.now();
    const evidence = assessWalArchiveEvidence(
      { gap_seconds: 12, is_current: true, last_archived_at: new Date(now - 30_000).toISOString() },
      "tier_1",
      now,
    );
    expect(evidence).toMatchObject({
      state: "current",
      gap_seconds: 12,
      compliant: true,
      alert: false,
    });
  });

  it("marks a zero-gap but stale observation non-compliant", () => {
    const now = Date.now();
    const evidence = assessWalArchiveEvidence(
      { gap_seconds: 0, is_current: true, last_archived_at: new Date(now - 301_000).toISOString() },
      "tier_1",
      now,
    );
    expect(evidence).toMatchObject({
      state: "stale",
      gap_seconds: 0,
      compliant: false,
      alert: true,
    });
  });
});

describe("getBackupHealthSummary", () => {
  it("returns non-compliant when no backup exists", async () => {
    setupMock(() => ({ data: null, error: null }));
    const summary = await getBackupHealthSummary(
      mockSupabase as unknown as SupabaseClient,
      "tier_1",
    );
    expect(summary.rpo_compliant).toBe(false);
    expect(summary.rpo_breached).toBe(true);
  });

  it("returns compliant when backup is fresh (5 min ago)", async () => {
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    setupHealthMock({
      backup: { created_at: fiveMinAgo },
      wal: { gap_seconds: 0, is_current: true, last_archived_at: new Date().toISOString() },
    });
    const summary = await getBackupHealthSummary(
      mockSupabase as unknown as SupabaseClient,
      "tier_1",
    );
    expect(summary.rpo_compliant).toBe(true);
    expect(summary.rpo_breached).toBe(false);
    expect(summary.last_backup_age_seconds).toBeLessThan(600);
    expect(summary.wal_compliant).toBe(true);
    expect(summary.wal_evidence_state).toBe("current");
  });

  it("returns RPO breached when backup is stale (3 hours ago)", async () => {
    const threeHoursAgo = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
    setupMock(() => ({ data: { created_at: threeHoursAgo }, error: null }));
    const summary = await getBackupHealthSummary(
      mockSupabase as unknown as SupabaseClient,
      "tier_1",
    );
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

    const summary = await getBackupHealthSummary(
      mockSupabase as unknown as SupabaseClient,
      "tier_1",
    );
    expect(summary.wal_alert).toBe(true);
    expect(summary.wal_compliant).toBe(false);
    expect(summary.wal_gap_seconds).toBe(500);
  });

  it("returns non-compliant when WAL evidence is absent even with a fresh backup", async () => {
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    setupHealthMock({ backup: { created_at: fiveMinAgo }, wal: null });

    const summary = await getBackupHealthSummary(
      mockSupabase as unknown as SupabaseClient,
      "tier_1",
    );
    expect(summary.rpo_compliant).toBe(true);
    expect(summary.wal_evidence_state).toBe("unknown");
    expect(summary.wal_compliant).toBe(false);
    expect(summary.wal_alert).toBe(true);
  });
});

describe("startDrill", () => {
  it("fails closed rather than inserting a drill", async () => {
    await expect(
      startDrill(mockSupabase as unknown as SupabaseClient, {
        drillType: "weekly",
        tier: "tier_1",
      }),
    ).rejects.toMatchObject({ status: 410 });
    expect(mockSupabase.from).not.toHaveBeenCalled();
  });
});

describe("completeDrill", () => {
  it("fails closed rather than reading or updating a drill", async () => {
    await expect(
      completeDrill(mockSupabase as unknown as SupabaseClient, {
        drillId: "test",
        status: "success",
        durationSeconds: 1800,
        lastBackupAgeSeconds: 300,
        walGapSeconds: 0,
      }),
    ).rejects.toMatchObject({ status: 410 });
    expect(mockSupabase.from).not.toHaveBeenCalled();
  });
});

describe("listDrillResults", () => {
  it("returns empty array when no results", async () => {
    setupMock(() => ({ data: [], error: null }));
    const results = await listDrillResults(mockSupabase as unknown as SupabaseClient);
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

    const results = await listDrillResults(mockSupabase as unknown as SupabaseClient);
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
    const result = await isDrCompliant(mockSupabase as unknown as SupabaseClient);
    expect(result.compliant).toBe(true);
    expect(result.breaches).toHaveLength(0);
    expect(result.summaries).toHaveLength(3);
  });

  it("returns non-compliant with breaches when backup is stale", async () => {
    const fiveHoursAgo = new Date(Date.now() - 5 * 3600 * 1000).toISOString();
    setupMock(() => ({ data: { created_at: fiveHoursAgo }, error: null }));
    const result = await isDrCompliant(mockSupabase as unknown as SupabaseClient);
    expect(result.compliant).toBe(false);
    expect(result.breaches.length).toBeGreaterThan(0);
    expect(result.breaches.some((b) => b.startsWith("tier_1"))).toBe(true);
  });
});

describe("emitDrBreachAlerts", () => {
  it("fails closed rather than emitting an alert from recovery evidence", async () => {
    await expect(
      emitDrBreachAlerts(mockSupabase as unknown as SupabaseClient, [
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
      ]),
    ).rejects.toMatchObject({ status: 410 });
    expect(mockSupabase.from).not.toHaveBeenCalled();
  });
});
