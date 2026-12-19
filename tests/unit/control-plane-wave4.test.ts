import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  activityCategory,
  errorSeverityLabel,
  financeCategoriesForTest,
  freshnessState,
  incidentTransitionGuard,
  isPricingChange,
  manualLedgerEntryInput,
  mergeActivityEvents,
  planDeleteDecision,
  planInputSchema,
  pricingChangeGuard,
  promotionDiscountCents,
  promotionInputSchema,
  promotionState,
  reconciliationTransitionGuard,
  securitySeverityLabel,
  subscriptionActionGuard,
  subscriptionActionStatus,
  subscriptionSource,
  summarizeLedgerByCurrency,
  ticketPriorityLabel,
  type ActivityEvent,
} from "@/lib/control-plane/wave4-shared";
import { ROOT_NAV_GROUPS, ROOT_TABS, LEGACY_TAB_ALIASES } from "@/components/admin/root-nav";

/**
 * Wave 4: Commercial + Governance + Operations. Pure-contract tests
 * for plan versioning, promotion, finance semantics and deny/validation
 * rules, plus source pins for boundary wiring unit mocks cannot see.
 */
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("plan versioning rules", () => {
  const base = { price_cents: 2900, currency: "usd", billing_interval: "month", trial_days: 14 };
  it("detects pricing changes only on pricing terms", () => {
    expect(isPricingChange(base, { ...base })).toBe(false);
    expect(isPricingChange(base, { ...base, price_cents: 3900 })).toBe(true);
    expect(isPricingChange(base, { ...base, currency: "cad" })).toBe(true);
    expect(isPricingChange(base, { ...base, billing_interval: "year" })).toBe(true);
    expect(isPricingChange(base, { ...base, trial_days: 0 })).toBe(true);
  });
  it("requires reason + explicit confirmation for pricing changes", () => {
    expect(
      pricingChangeGuard({ isNewPlan: false, pricingChanged: true, confirmed: true }),
    ).toContain("reason");
    expect(
      pricingChangeGuard({
        isNewPlan: false,
        pricingChanged: true,
        reason: "annual repricing",
        confirmed: false,
      }),
    ).toContain("confirmation");
    expect(
      pricingChangeGuard({
        isNewPlan: false,
        pricingChanged: true,
        reason: "annual repricing",
        confirmed: true,
      }),
    ).toBeNull();
    expect(
      pricingChangeGuard({ isNewPlan: true, pricingChanged: true, confirmed: false }),
    ).toBeNull();
    expect(
      pricingChangeGuard({ isNewPlan: false, pricingChanged: false, confirmed: false }),
    ).toBeNull();
  });
  it("referenced plans archive, never hard-delete", () => {
    expect(planDeleteDecision({ subscriptionCount: 3, versionCount: 0 }).action).toBe("archive");
    expect(planDeleteDecision({ subscriptionCount: 0, versionCount: 2 }).action).toBe("archive");
    expect(planDeleteDecision({ subscriptionCount: 0, versionCount: 0 }).action).toBe("delete");
    expect(planDeleteDecision({ subscriptionCount: 0, versionCount: null }).action).toBe("delete");
  });
  it("plan input validates code/price/currency", () => {
    expect(planInputSchema.parse({ code: "pro", name: "Pro", price_cents: 100 }).currency).toBe(
      "usd",
    );
    expect(() => planInputSchema.parse({ code: "Pro Plan!", name: "x", price_cents: 1 })).toThrow();
    expect(() => planInputSchema.parse({ code: "pro", name: "x", price_cents: -1 })).toThrow();
  });
});

describe("subscription manual ops", () => {
  it("maps actions to statuses", () => {
    expect(subscriptionActionStatus("pause")).toBe("paused");
    expect(subscriptionActionStatus("complimentary")).toBe("active");
    expect(subscriptionActionStatus("grant_trial")).toBe("trialing");
    expect(subscriptionActionStatus("plan_override")).toBeNull();
  });
  it("guards expiry/plan requirements", () => {
    const base = { subscriptionId: "00000000-0000-0000-0000-000000000001", reason: "beta grant" };
    expect(subscriptionActionGuard({ ...base, action: "complimentary" })).toContain("expiry");
    expect(
      subscriptionActionGuard({
        ...base,
        action: "complimentary",
        currentPeriodEnd: "2027-01-01T00:00:00.000Z",
      }),
    ).toBeNull();
    expect(subscriptionActionGuard({ ...base, action: "plan_override" })).toContain("plan");
    expect(subscriptionActionGuard({ ...base, action: "pause" })).toBeNull();
  });
  it("distinguishes manual from provider-confirmed", () => {
    expect(subscriptionSource({ stripe_subscription_id: "sub_123" }).kind).toBe("provider");
    expect(subscriptionSource({ stripe_subscription_id: null }).kind).toBe("manual");
    expect(subscriptionSource({}).label).toContain("Manual");
  });
});

describe("promotions", () => {
  it("validates kind/value pairing and window", () => {
    const base = { code: "beta10", name: "Beta", reason: "launch offer" };
    expect(
      promotionInputSchema.parse({ ...base, kind: "percent_discount", discount_percent: 10 }).code,
    ).toBe("BETA10");
    expect(() =>
      promotionInputSchema.parse({ ...base, kind: "percent_discount", discount_cents: 500 }),
    ).toThrow();
    expect(() =>
      promotionInputSchema.parse({
        ...base,
        kind: "trial_extension",
        trial_days: 30,
        starts_at: "2027-02-01T00:00:00.000Z",
        ends_at: "2027-01-01T00:00:00.000Z",
      }),
    ).toThrow();
  });
  it("computes discounts only from a known snapshot", () => {
    expect(
      promotionDiscountCents({
        kind: "percent_discount",
        discount_percent: 10,
        priceCentsSnapshot: 2900,
      }),
    ).toBe(290);
    expect(
      promotionDiscountCents({
        kind: "percent_discount",
        discount_percent: 10,
        priceCentsSnapshot: null,
      }),
    ).toBeNull();
    expect(
      promotionDiscountCents({
        kind: "fixed_discount",
        discount_cents: 500,
        priceCentsSnapshot: null,
      }),
    ).toBe(500);
  });
  it("derives promotion state honestly", () => {
    const now = new Date("2026-12-19T00:00:00Z");
    const base = {
      is_active: true,
      starts_at: null,
      ends_at: null,
      max_redemptions: null,
      redemption_count: 0,
    };
    expect(promotionState(base, now)).toBe("active");
    expect(promotionState({ ...base, is_active: false }, now)).toBe("inactive");
    expect(promotionState({ ...base, starts_at: "2027-01-01T00:00:00Z" }, now)).toBe("scheduled");
    expect(promotionState({ ...base, ends_at: "2026-01-01T00:00:00Z" }, now)).toBe("expired");
    expect(promotionState({ ...base, max_redemptions: 5, redemption_count: 5 }, now)).toBe(
      "exhausted",
    );
  });
});

describe("finance semantics", () => {
  it("never sums across currencies", () => {
    const summary = summarizeLedgerByCurrency([
      {
        entry_type: "subscription_charge",
        amount_cents: 2900,
        currency: "usd",
        reconciliation_state: "reconciled",
      },
      {
        entry_type: "subscription_charge",
        amount_cents: 3900,
        currency: "cad",
        reconciliation_state: "unreconciled",
      },
      {
        entry_type: "subscription_refund",
        amount_cents: -900,
        currency: "USD",
        reconciliation_state: "unreconciled",
      },
    ]);
    expect(summary.map((s) => s.currency)).toEqual(["CAD", "USD"]);
    expect(summary.find((s) => s.currency === "USD")?.netCents).toBe(2000);
    expect(summary.find((s) => s.currency === "USD")?.unreconciledNetCents).toBe(-900);
    expect(summary.find((s) => s.currency === "CAD")?.netCents).toBe(3900);
  });
  it("unavailable categories are explicit, never zero-filled", () => {
    const unavailable = financeCategoriesForTest.filter((c) => c.source === "unavailable");
    expect(unavailable.map((c) => c.key)).toContain("verified_cash");
    expect(unavailable.map((c) => c.key)).toContain("disputes");
    expect(financeCategoriesForTest.find((c) => c.key === "gross_booking_volume")?.source).toBe(
      "tenant_wallet",
    );
  });
  it("reconciliation transitions are forward-only from unreconciled", () => {
    expect(reconciliationTransitionGuard("unreconciled", "reconciled")).toBeNull();
    expect(reconciliationTransitionGuard("reconciled", "disputed")).toContain("final");
    expect(reconciliationTransitionGuard("unreconciled", "unreconciled")).toContain("already");
    expect(reconciliationTransitionGuard("unreconciled", "bogus")).toContain("Unknown");
  });
  it("manual entries require non-zero signed amount and reason", () => {
    expect(() =>
      manualLedgerEntryInput.parse({
        entryType: "adjustment",
        amountCents: 0,
        currency: "USD",
        reason: "fix",
      }),
    ).toThrow();
    expect(
      manualLedgerEntryInput.parse({
        entryType: "adjustment",
        amountCents: -500,
        currency: "USD",
        reason: "correction",
      }).amountCents,
    ).toBe(-500);
  });
});

describe("activity, support, operations contracts", () => {
  it("maps severities and categories", () => {
    expect(securitySeverityLabel(4)).toBe("critical");
    expect(securitySeverityLabel(0)).toBe("info");
    expect(errorSeverityLabel("fatal")).toBe("critical");
    expect(errorSeverityLabel("warning")).toBe("medium");
    expect(activityCategory("tenant.suspend")).toBe("tenant");
    expect(ticketPriorityLabel(1)).toBe("urgent");
  });
  it("merges, filters and paginates events", () => {
    const mk = (id: string, at: string, severity: ActivityEvent["severity"]): ActivityEvent => ({
      id,
      source: "audit",
      occurredAt: at,
      category: "tenant",
      title: "tenant.suspend",
      severity,
      actorId: null,
      companyId: null,
      correlation: null,
      targetType: null,
      targetId: null,
      metadata: {},
    });
    const events = [
      mk("1", "2026-12-01T00:00:00Z", "info"),
      mk("2", "2026-12-02T00:00:00Z", "critical"),
    ];
    const page = mergeActivityEvents(events, { page: 1, pageSize: 1, severity: "all" });
    expect(page.total).toBe(2);
    expect(page.rows[0].id).toBe("2");
    expect(mergeActivityEvents(events, { page: 1, pageSize: 10, severity: "critical" }).total).toBe(
      1,
    );
  });
  it("incident transitions guard closed state", () => {
    expect(incidentTransitionGuard("open", "investigating")).toBeNull();
    expect(incidentTransitionGuard("closed", "resolved")).toContain("reopened");
    expect(incidentTransitionGuard("closed", "open")).toBeNull();
  });
  it("freshness never reads missing evidence as healthy", () => {
    expect(freshnessState(null, 36).state).toBe("unavailable");
    const now = new Date("2026-12-19T12:00:00Z");
    expect(freshnessState("2026-12-19T00:00:00Z", 36, now).state).toBe("healthy");
    expect(freshnessState("2026-12-10T00:00:00Z", 36, now).state).toBe("stale");
  });
});

describe("nav registry final", () => {
  it("groups exactly as the owner brief, every item unique and real", () => {
    expect(ROOT_NAV_GROUPS).toEqual(["Control", "Commercial", "Governance", "Operations"]);
    const ids = ROOT_TABS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const group of ROOT_NAV_GROUPS) {
      expect(ROOT_TABS.some((t) => t.group === group)).toBe(true);
    }
    for (const required of [
      "overview",
      "tenants",
      "users",
      "plans",
      "subscriptions",
      "promotions",
      "finance",
      "activity",
      "security",
      "support",
      "observability",
      "infrastructure",
      "backups",
      "settings",
    ]) {
      expect(ids).toContain(required);
    }
    expect(LEGACY_TAB_ALIASES.matrix).toBe("plans");
    expect(LEGACY_TAB_ALIASES.audit).toBe("activity");
  });
});

describe("boundary wiring pins", () => {
  const modules = [
    "src/lib/control-plans.functions.ts",
    "src/lib/control-subscriptions.functions.ts",
    "src/lib/control-promotions.functions.ts",
    "src/lib/control-finance.functions.ts",
    "src/lib/control-activity.functions.ts",
    "src/lib/control-security.functions.ts",
    "src/lib/control-support.functions.ts",
    "src/lib/control-operations.functions.ts",
  ];
  it("every wave 4 module uses the common super-admin boundary", () => {
    for (const m of modules) {
      const src = read(m);
      expect(src, m).toContain("requireAal2");
      expect(src, m).toContain("assertSuperAdmin(context)");
      const fns = src.match(/export const \w+ = createServerFn/g) ?? [];
      const guards = src.match(/await assertSuperAdmin\(context\)/g) ?? [];
      expect(guards.length, m).toBe(fns.length);
    }
  });
  it("mutations audit; finance/promotion use atomic RPCs", () => {
    expect(read("src/lib/control-plans.functions.ts")).toContain("recordAdminAudit");
    expect(read("src/lib/control-finance.functions.ts")).toContain("record_platform_ledger_entry");
    expect(read("src/lib/control-promotions.functions.ts")).toContain("redeem_platform_promotion");
    expect(read("src/lib/control-subscriptions.functions.ts")).toContain(
      "admin_set_subscription_status",
    );
  });
  it("merchant conversation wrappers are authenticated and operator-scoped", () => {
    const src = read("src/lib/ai/conversation.functions.ts");
    for (const name of ["sendHumanAgentMessage", "toggleHumanTakeover", "updateSessionTriage"]) {
      const start = src.indexOf(`export const ${name} = createServerFn`);
      const slice = src.slice(start, start + 600);
      expect(slice, name).toContain("requireSupabaseAuth");
      expect(slice, name).toContain("requireActiveSession");
      expect(slice, name).toContain("authorizeConversationOperator");
    }
    // Audit fix 2026-12-19: operator scope is the support.view capability
    // (owner/granted role), not mere company membership incl. staff.
    expect(src).toContain("requireSupportView");
    expect(read("src/lib/support-access.server.ts")).toContain('"support.view"');
  });
  it("public pricing shares canonical plan data, no hardcoded rates", () => {
    const src = read("src/routes/pricing.tsx");
    expect(src).toContain("listPlans");
    expect(src).not.toContain("$29");
    expect(src).not.toContain("$79");
    expect(src).not.toContain("$199");
  });
  it("dead /admin children redirect to replacement modules; permissions escapes", () => {
    const src = read("src/routes/_authenticated/admin.tsx");
    expect(src).toContain("LEGACY_ADMIN_TAB");
    expect(src).toContain('dr: "backups"');
    expect(read("src/routes/_authenticated/admin_.permissions.tsx")).toContain("permissions");
  });
  it("secrets are presence-only in observability/settings reads", () => {
    const obs = read("src/lib/observability.functions.ts");
    expect(obs).toContain("has_sentry_dsn");
    expect(obs).toContain("has_scrape_token");
    const ops = read("src/lib/control-operations.functions.ts");
    expect(ops).toContain("hasScrapeToken");
    expect(ops).not.toContain("prometheus_scrape_token:");
  });
  it("incidents migration is additive and append-only for notes", () => {
    const sql = read("supabase/migrations/20261219080000_control_plane_platform_incidents.sql");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.platform_incidents");
    expect(sql).toContain("platform_incident_notes_append_only");
    expect(sql).not.toMatch(/DROP TABLE|DELETE FROM|TRUNCATE/);
  });
});
