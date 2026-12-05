import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { runHealthCheck } from "@/lib/health-check";
import type { SupabaseDatabaseClient } from "@/integrations/supabase/shared-client";

function fakeClient(result: { error: unknown } | Error) {
  return {
    from: () => ({
      select: () => ({
        limit: async () => {
          if (result instanceof Error) throw result;
          return result;
        },
      }),
    }),
  } as unknown as SupabaseDatabaseClient;
}

function sequencedNow(values: number[]) {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
}

describe("runHealthCheck", () => {
  it("reports ok when the plans read succeeds", async () => {
    const result = await runHealthCheck({
      createClient: () => fakeClient({ error: null }),
      now: sequencedNow([1000, 1010, 1030, 1040]),
      timestamp: () => "2026-11-17T00:00:00.000Z",
    });
    expect(result).toEqual({
      status: "ok",
      db: "ok",
      db_ms: 20,
      uptime_ms: 40,
      ts: "2026-11-17T00:00:00.000Z",
    });
  });

  it("reports degraded when the query returns an error", async () => {
    const result = await runHealthCheck({
      createClient: () => fakeClient({ error: { message: "denied" } }),
      now: sequencedNow([1000, 1010, 1030, 1040]),
      timestamp: () => "2026-11-17T00:00:00.000Z",
    });
    expect(result.status).toBe("degraded");
    expect(result.db).toBe("fail");
    expect(result.db_ms).toBe(20);
  });

  it("reports degraded with db_ms 0 when the query throws", async () => {
    const result = await runHealthCheck({
      createClient: () => fakeClient(new Error("fetch failed")),
      now: sequencedNow([1000, 1010, 1040]),
      timestamp: () => "2026-11-17T00:00:00.000Z",
    });
    expect(result.status).toBe("degraded");
    expect(result.db).toBe("fail");
    expect(result.db_ms).toBe(0);
    expect(result.uptime_ms).toBe(40);
  });

  it("reports degraded when client construction throws", async () => {
    const result = await runHealthCheck({
      createClient: () => {
        throw new Error("missing config");
      },
      now: sequencedNow([1000, 1040]),
      timestamp: () => "2026-11-17T00:00:00.000Z",
    });
    expect(result.status).toBe("degraded");
    expect(result.db).toBe("fail");
    expect(result.db_ms).toBe(0);
  });
});

describe("health check wiring (source contract)", () => {
  const healthz = fs.readFileSync(
    path.join(process.cwd(), "src/routes/api/public/healthz.ts"),
    "utf-8",
  );
  const status = fs.readFileSync(path.join(process.cwd(), "src/routes/status.tsx"), "utf-8");

  it("healthz delegates to the shared core and holds no query of its own", () => {
    expect(healthz).toContain("runHealthCheck");
    expect(healthz).not.toContain('from("plans")');
    expect(healthz).not.toContain("createPublicClient");
  });

  it("the /status loader runs the shared core and the component reads it", () => {
    expect(status).toContain("runHealthCheck");
    expect(status).toContain("loader:");
    expect(status).toContain("useLoaderData");
  });

  it("the /status page carries no hardcoded all-green claims", () => {
    expect(status).not.toContain("All Systems Operational");
    expect(status).not.toContain("Past 90 days");
    expect(status).not.toContain("Zero unplanned outages");
    expect(status).not.toContain("Subscribe to incident updates");
    expect(status).not.toContain("status@que.app");
    expect(status).not.toContain("every QUE subsystem");
    expect(status).not.toContain("incident history");
  });

  it("the /status page states what is actually checked", () => {
    expect(status).toContain("/api/public/healthz");
    expect(status).toContain("is not\n          monitored yet");
    expect(status).toContain("Platform database");
  });
});
