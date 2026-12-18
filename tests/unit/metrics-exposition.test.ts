/**
 * Metrics exposition honesty (Protect round, 2026-11-26).
 *
 * The Observe stage found /api/public/metrics emitting permanent zero
 * stubs (cache, RPC latency, alertmanager counters) and a
 * que_rate_limit_fail_closed_total that counted ALL platform_errors rows.
 * These tests run renderMetricsExposition against a fake data client and
 * pin:
 * - no source-less stub series are emitted;
 * - the fail-closed counter counts abuse.rate_limit_fail_closed security
 *   events — not the error total;
 * - rate-limit hits, backup age, drill age and chain-broken counts come
 *   from their real tables;
 * - age gauges are omitted when no backup/drill exists (0 would lie);
 * - the text is valid Prometheus exposition (grammar + HELP/TYPE sanity).
 */
import { describe, it, expect, vi } from "vitest";

// The tenant-domain block inside the exposition reads its own client from
// client.server; make it fail so its try/catch skips it deterministically.
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => {
      throw new Error("no domain metrics in tests");
    },
  },
}));

import { renderMetricsExposition } from "@/lib/metrics.server";

type Filters = Record<string, unknown>;
type HandlerResult = { data?: unknown; count?: number };
type Handler = (table: string, filters: Filters) => HandlerResult;

class FakeQuery {
  private filters: Filters = {};
  constructor(
    private table: string,
    private handler: Handler,
  ) {}
  select() {
    return this;
  }
  eq(col: string, val: unknown) {
    this.filters[col] = val;
    return this;
  }
  gte(col: string) {
    this.filters[`${col}__gte`] = true;
    return this;
  }
  in(col: string, val: unknown) {
    this.filters[col] = val;
    return this;
  }
  is(col: string, val: unknown) {
    this.filters[col] = val;
    return this;
  }
  order() {
    return this;
  }
  limit() {
    return this;
  }
  async maybeSingle() {
    const r = this.handler(this.table, this.filters);
    return { data: r.data ?? null, error: null };
  }
  then<TResult1 = { data: unknown[]; count: number; error: null }, TResult2 = never>(
    onfulfilled?:
      | ((value: {
          data: unknown[];
          count: number;
          error: null;
        }) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    const r = this.handler(this.table, this.filters);
    const value = {
      data: (r.data as unknown[] | undefined) ?? [],
      count: r.count ?? 0,
      error: null,
    };
    return Promise.resolve(value).then(onfulfilled, onrejected);
  }
}

function fakeSupabase(handler: Handler) {
  return { from: (table: string) => new FakeQuery(table, handler) };
}

const HOUR_AGO_ISO = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();

function baseHandler(overrides: Partial<Record<string, Handler>> = {}): Handler {
  return (table, filters) => {
    if (overrides[table]) return overrides[table]!(table, filters);
    switch (table) {
      case "platform_errors":
        // 3 errors in the last hour — deliberately different from the
        // fail-closed count (7) so a regression to the old unfiltered
        // count is caught.
        return {
          data: [
            {
              level: "error",
              source: "client",
              context: { kind: "other" },
              message: "Workspace access could not be verified",
            },
            { level: "error", source: "server", context: null, message: "boom" },
            { level: "warning", source: "client", context: { kind: "hydration" }, message: "hyd" },
          ],
        };
      case "bookings":
        if (filters.status === "confirmed") return { count: 10 };
        return { data: [{ status: "confirmed" }, { status: "cancelled" }] };
      case "companies":
        return { count: 4 };
      case "analytics_events":
        return { count: 42 };
      case "observability_prune_log":
        return { data: { ran_at: HOUR_AGO_ISO(60_000) } };
      case "payment_disputes":
        return { count: 1 };
      case "notification_log":
        return {
          data: [
            { channel: "email", status: "sent" },
            { channel: "email", status: "failed" },
            { channel: "email", status: "failed" },
          ],
        };
      case "webhook_delivery_attempts":
        return { count: 3 };
      case "security_events": {
        if ("chain_hash" in filters) return { count: 9 }; // prechain (IS NULL)
        const ev = filters.event;
        if (ev === "abuse.rate_limit_triggered") return { count: 4 };
        if (ev === "abuse.rate_limit_fail_closed") return { count: 7 };
        if (ev === "audit.chain_hash_broken") return { count: 2 };
        if (Array.isArray(ev) && ev.includes("cross_tenant.read_attempt")) return { count: 2 };
        if (Array.isArray(ev) && ev.includes("auth.signin_failed_burst")) return { count: 5 };
        return { count: 0 };
      }
      case "backup_runs":
        return { data: { created_at: HOUR_AGO_ISO(3_600_000) } };
      case "drill_results":
        return { data: { completed_at: HOUR_AGO_ISO(7_200_000) } };
      default:
        return { data: [], count: 0 };
    }
  };
}

function sampleValue(exposition: string, name: string): number | null {
  const m = exposition.match(new RegExp(`^${name}\\{[^}]*\\} (-?[\\d.]+)$`, "m"));
  return m ? Number(m[1]) : null;
}

const SAMPLE_LINE =
  /^[a-zA-Z_:][a-zA-Z0-9_:]*(\{[a-zA-Z0-9_=",\s.:+/-]*\})?\s+-?\d+(\.\d+)?([eE][+-]?\d+)?$/;

function expectValidExposition(exposition: string) {
  const types = new Map<string, string>();
  const sampled = new Set<string>();
  for (const line of exposition.split("\n")) {
    if (line === "") continue;
    if (line.startsWith("#")) {
      const typeMatch = line.match(
        /^# TYPE ([a-zA-Z_:][a-zA-Z0-9_:]*) (counter|gauge|summary|histogram|untyped)$/,
      );
      if (typeMatch) {
        expect(types.has(typeMatch[1]), `duplicate TYPE for ${typeMatch[1]}`).toBe(false);
        types.set(typeMatch[1], typeMatch[2]);
      }
      continue;
    }
    expect(line, `sample line must match exposition grammar: ${line}`).toMatch(SAMPLE_LINE);
    const name = line.match(/^([a-zA-Z_:][a-zA-Z0-9_:]*)/)![1];
    sampled.add(name);
  }
  for (const name of sampled) {
    // Histogram samples carry _bucket/_sum/_count suffixes; their TYPE is
    // declared on the base name (Prometheus exposition convention).
    const base = name.replace(/_(bucket|sum|count)$/, "");
    expect(
      types.has(name) || types.get(base) === "histogram",
      `sampled series ${name} has no TYPE`,
    ).toBe(true);
  }
}

describe("renderMetricsExposition", () => {
  it("emits no source-less stub series", async () => {
    const out = await renderMetricsExposition(fakeSupabase(baseHandler()), {
      trackingEnabled: true,
    });
    for (const stub of [
      "que_cache_operations_total",
      "que_supabase_rpc_duration_seconds",
      "que_alertmanager_webhooks_total",
      "que_alertmanager_webhook_rejections_total",
    ]) {
      expect(out).not.toContain(stub);
    }
  });

  it("fail-closed counter counts fail-closed events, not all errors", async () => {
    const out = await renderMetricsExposition(fakeSupabase(baseHandler()), {});
    expect(sampleValue(out, "que_rate_limit_fail_closed_total")).toBe(7);
    // The old behavior would have printed 3 (the platform_errors total).
    expect(sampleValue(out, "que_errors_total")).toBe(2); // level="error" rows
  });

  it("wires rate-limit hits, chain-broken and prechain to security_events", async () => {
    const out = await renderMetricsExposition(fakeSupabase(baseHandler()), {});
    expect(sampleValue(out, "que_rate_limit_hits_total")).toBe(4);
    expect(sampleValue(out, "que_chain_hash_broken_total")).toBe(2);
    expect(sampleValue(out, "que_prechain_events_total")).toBe(9);
    expect(sampleValue(out, "que_cross_tenant_attempts_total")).toBe(2);
    expect(sampleValue(out, "que_invite_ato_attempts_total")).toBe(5);
  });

  it("reports real backup and drill ages", async () => {
    const out = await renderMetricsExposition(fakeSupabase(baseHandler()), {});
    const backupAge = sampleValue(out, "que_backup_age_seconds");
    expect(backupAge).not.toBeNull();
    expect(backupAge!).toBeGreaterThan(3_500);
    expect(backupAge!).toBeLessThan(3_700);
    const drillAge = sampleValue(out, "que_last_drill_age_seconds");
    expect(drillAge).not.toBeNull();
    expect(drillAge!).toBeGreaterThan(7_100);
    expect(drillAge!).toBeLessThan(7_300);
  });

  it("omits age gauges when no backup or drill exists", async () => {
    const handler = baseHandler({
      backup_runs: () => ({ data: null }),
      drill_results: () => ({ data: null }),
    });
    const out = await renderMetricsExposition(fakeSupabase(handler), {});
    expect(out).not.toContain("que_backup_age_seconds");
    expect(out).not.toContain("que_last_drill_age_seconds");
    expect(out).toContain("que_errors_total");
  });

  it("splits platform errors by source/kind and counts workspace + email failures", async () => {
    const out = await renderMetricsExposition(fakeSupabase(baseHandler()), {});
    expect(out).toContain('source="client",level="error",kind="other"} 1');
    expect(out).toContain('source="client",level="warning",kind="hydration"} 1');
    expect(sampleValue(out, "que_workspace_verification_failures_total")).toBe(1);
    expect(out).toContain('channel="email",status="failed"} 2');
    expect(out).toContain('channel="email",status="sent"} 1');
    expect(out).toContain("que_http_requests_total");
  });

  it("produces valid Prometheus text exposition", async () => {
    const out = await renderMetricsExposition(fakeSupabase(baseHandler()), {
      trackingEnabled: false,
    });
    expectValidExposition(out);
    expect(out.endsWith("\n")).toBe(true);
  });
});
