import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import {
  chainNext,
  securityEventFingerprint,
  SECURITY_EVENTS_RETENTION_DAYS,
  SECURITY_SEVERITY,
} from "@/lib/security-events.server";
import { ALERTMANAGER_RULES, OBSERVABILITY_METRIC_NAMES } from "@/lib/observability-stack";
import * as fs from "node:fs";
import * as path from "node:path";

// ── 1. Chain hash computation ──────────────────────────────────────────────

describe("chainNext", () => {
  it("computes a deterministic SHA-256 chain hash", () => {
    const prev = "abc123";
    const fingerprint = "def456";
    const result = chainNext(prev, fingerprint);
    const expected = createHash("sha256").update(`${prev}:${fingerprint}`).digest("hex");
    expect(result).toBe(expected);
    expect(result).toHaveLength(64);
  });

  it("treats null/undefined previous as empty string (genesis link)", () => {
    const fingerprint = "test-fingerprint";
    const a = chainNext(null, fingerprint);
    const b = chainNext(undefined, fingerprint);
    const c = chainNext("", fingerprint);
    expect(a).toBe(b);
    expect(a).toBe(c);
  });

  it("produces different hashes for different fingerprints", () => {
    const prev = "same-previous";
    const a = chainNext(prev, "fp-1");
    const b = chainNext(prev, "fp-2");
    expect(a).not.toBe(b);
  });

  it("chains deterministically across multiple events", () => {
    // Simulate a chain of 3 events
    const fp1 = securityEventFingerprint({
      tenant_id: "tenant-1",
      event: "auth.signin",
      payload: { ip: "1.2.3.4" },
      created_at: "2026-01-01T00:00:00Z",
    });
    const fp2 = securityEventFingerprint({
      tenant_id: "tenant-1",
      event: "booking.created",
      payload: { booking_id: "b-1" },
      created_at: "2026-01-01T00:01:00Z",
    });
    const fp3 = securityEventFingerprint({
      tenant_id: "tenant-1",
      event: "payment.disputed",
      payload: { dispute_id: "d-1" },
      created_at: "2026-01-01T00:02:00Z",
    });

    const h1 = chainNext(null, fp1);
    const h2 = chainNext(h1, fp2);
    const h3 = chainNext(h2, fp3);

    expect(h1).not.toBe(h2);
    expect(h2).not.toBe(h3);
    expect(h3).not.toBe(h1);
    // Re-verify h3 from the chain
    const h3Again = chainNext(chainNext(chainNext(null, fp1), fp2), fp3);
    expect(h3).toBe(h3Again);
  });
});

// ── 2. Security event fingerprint ───────────────────────────────────────────

describe("securityEventFingerprint", () => {
  it("produces a deterministic SHA-256 hash from event fields", () => {
    const row = {
      tenant_id: "t-1",
      event: "auth.signin",
      payload: { ip: "1.2.3.4" },
      created_at: "2026-01-01T00:00:00Z",
    };
    const a = securityEventFingerprint(row);
    const b = securityEventFingerprint(row);
    expect(a).toBe(b);
    expect(a).toHaveLength(64);
  });

  it("produces different hashes for different events", () => {
    const a = securityEventFingerprint({
      tenant_id: "t-1",
      event: "auth.signin",
      payload: null,
      created_at: "2026-01-01T00:00:00Z",
    });
    const b = securityEventFingerprint({
      tenant_id: "t-1",
      event: "booking.created",
      payload: null,
      created_at: "2026-01-01T00:00:00Z",
    });
    expect(a).not.toBe(b);
  });
});

// ── 3. Retention policy ─────────────────────────────────────────────────────

describe("SECURITY_EVENTS_RETENTION_DAYS", () => {
  it("defines retention for all four severity levels", () => {
    expect(SECURITY_EVENTS_RETENTION_DAYS[SECURITY_SEVERITY.INFO]).toBe(30);
    expect(SECURITY_EVENTS_RETENTION_DAYS[SECURITY_SEVERITY.WARNING]).toBe(90);
    expect(SECURITY_EVENTS_RETENTION_DAYS[SECURITY_SEVERITY.HIGH]).toBe(365);
    expect(SECURITY_EVENTS_RETENTION_DAYS[SECURITY_SEVERITY.CRITICAL]).toBe(365 * 5);
  });

  it("is frozen (immutable)", () => {
    expect(Object.isFrozen(SECURITY_EVENTS_RETENTION_DAYS)).toBe(true);
  });
});

// ── 4. Prometheus alert rules ───────────────────────────────────────────────

describe("Phase 28 alert rules", () => {
  const alertsYml = fs.readFileSync(
    path.join(__dirname, "../../ops/prometheus/alerts.yml"),
    "utf-8",
  );

  it("contains the que-secops alert group", () => {
    expect(alertsYml).toContain("que-secops");
  });

  it("contains all Phase 28 alert names", () => {
    const expectedAlerts = [
      "QueRateLimitFailClosed",
      "QueDisputeRateHigh",
      "QueCrossTenantAttemptCluster",
      "QueInviteATOCluster",
      "QueBackupAgeVsRPO",
      "QueRestoreDrillOverdue",
      "QueWebhookDeliveryFailureCluster",
      "QueAuditChainBroken",
      "QueAuditChainBackfillStale",
    ];
    for (const alert of expectedAlerts) {
      expect(alertsYml).toContain(`alert: ${alert}`);
    }
  });

  it("references the correct Phase 28 metric names", () => {
    const expectedMetrics = [
      "que_rate_limit_fail_closed_total",
      "que_dispute_rate_ratio",
      "que_cross_tenant_attempts_total",
      "que_invite_ato_attempts_total",
      "que_backup_age_seconds",
      "que_last_drill_age_seconds",
      "que_webhook_delivery_failures_total",
      "que_chain_hash_broken_total",
      "que_prechain_events_total",
    ];
    for (const metric of expectedMetrics) {
      expect(alertsYml).toContain(metric);
    }
  });

  it("all Phase 28 alerts are registered in the observability stack", () => {
    const phase28Alerts = [
      "QueRateLimitFailClosed",
      "QueDisputeRateHigh",
      "QueCrossTenantAttemptCluster",
      "QueInviteATOCluster",
      "QueBackupAgeVsRPO",
      "QueRestoreDrillOverdue",
      "QueWebhookDeliveryFailureCluster",
      "QueAuditChainBroken",
      "QueAuditChainBackfillStale",
    ];
    for (const alert of phase28Alerts) {
      const found = ALERTMANAGER_RULES.find((r) => r.name === alert);
      expect(found, `Alert ${alert} not in ALERTMANAGER_RULES`).toBeDefined();
      expect(found!.severity).toMatch(/^(critical|warning|info)$/);
    }
  });

  it("all Phase 28 metrics are registered in the metric names list", () => {
    const phase28Metrics = [
      "que_rate_limit_fail_closed_total",
      "que_dispute_rate_ratio",
      "que_cross_tenant_attempts_total",
      "que_invite_ato_attempts_total",
      "que_backup_age_seconds",
      "que_last_drill_age_seconds",
      "que_webhook_delivery_failures_total",
      "que_chain_hash_broken_total",
      "que_prechain_events_total",
    ];
    for (const metric of phase28Metrics) {
      expect(OBSERVABILITY_METRIC_NAMES).toContain(metric);
    }
  });
});

// ── 5. Metrics exposition ───────────────────────────────────────────────────

describe("metrics exposition Phase 28 series", () => {
  // The exposition moved from the route into src/lib/metrics.server.ts
  // (Protect round, 2026-11-26) so it is unit-testable; the route only
  // authenticates and delegates. The probe follows the code's home; the
  // assertions are unchanged.
  const metricsTs = fs.readFileSync(
    path.join(__dirname, "../../src/lib/metrics.server.ts"),
    "utf-8",
  );

  it("emits all Phase 28 secops metrics", () => {
    const expectedMetrics = [
      "que_rate_limit_fail_closed_total",
      "que_dispute_rate_ratio",
      "que_cross_tenant_attempts_total",
      "que_invite_ato_attempts_total",
      "que_backup_age_seconds",
      "que_last_drill_age_seconds",
      "que_webhook_delivery_failures_total",
      "que_chain_hash_broken_total",
      "que_prechain_events_total",
    ];
    for (const metric of expectedMetrics) {
      expect(metricsTs).toContain(metric);
    }
  });
});

// ── 6. Incident playbooks document ──────────────────────────────────────────

describe("docs/incident-playbooks.md", () => {
  const playbooksMd = fs.readFileSync(
    path.join(__dirname, "../../docs/incident-playbooks.md"),
    "utf-8",
  );

  it("defines all four severity levels", () => {
    expect(playbooksMd).toContain("SEV1");
    expect(playbooksMd).toContain("SEV2");
    expect(playbooksMd).toContain("SEV3");
    expect(playbooksMd).toContain("SEV4");
  });

  it("contains first-response checklists", () => {
    expect(playbooksMd).toContain("First-Response Checklists");
    expect(playbooksMd).toContain("[ ]");
  });

  it("contains communication templates", () => {
    expect(playbooksMd).toContain("Communication Templates");
    expect(playbooksMd).toContain("Customer-Facing");
  });

  it("contains escalation path", () => {
    expect(playbooksMd).toContain("Escalation Path");
    expect(playbooksMd).toContain("L1");
    expect(playbooksMd).toContain("L2");
    expect(playbooksMd).toContain("L3");
    expect(playbooksMd).toContain("L4");
  });

  it("contains post-incident review template", () => {
    expect(playbooksMd).toContain("Post-Incident Review");
    expect(playbooksMd).toContain("MTTA");
    expect(playbooksMd).toContain("MTTR");
  });

  it("maps alerts to playbooks", () => {
    expect(playbooksMd).toContain("Alert-to-Playbook Mapping");
    expect(playbooksMd).toContain("QueRateLimitFailClosed");
    expect(playbooksMd).toContain("QueAuditChainBroken");
  });
});

// ── 7. Admin security overview page ─────────────────────────────────────────

describe("admin.security-overview.tsx", () => {
  const pageTs = fs.readFileSync(
    path.join(__dirname, "../../src/routes/_authenticated/admin.security-overview.tsx"),
    "utf-8",
  );

  it("imports getAdminSecurityOverview", () => {
    expect(pageTs).toContain("getAdminSecurityOverview");
  });

  it("uses DashboardShell", () => {
    expect(pageTs).toContain("DashboardShell");
  });

  it("checks admin access", () => {
    expect(pageTs).toContain("checkIsAdmin");
    expect(pageTs).toContain("isAdmin");
  });

  it("renders all major sections", () => {
    expect(pageTs).toContain("Open abuse reports");
    expect(pageTs).toContain("Blocklist");
    expect(pageTs).toContain("Audit chain integrity");
    expect(pageTs).toContain("Recent security events");
  });
});
