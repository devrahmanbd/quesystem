/**
 * HTTP registry + cgroup throttling parser (2026-12-18 walkthrough
 * visibility): route classes must be bounded-cardinality and free of
 * tenant ids/slugs, monitoring traffic must not be recorded, and the
 * exposition must carry 5xx/latency series alerts can fire on.
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  routeClass,
  shouldRecordHttp,
  recordHttpRequest,
  renderHttpMetrics,
  parseCpuStatThrottledSeconds,
  resetHttpMetricsForTests,
} from "@/lib/http-metrics.server";

describe("routeClass", () => {
  it("collapses server-function RPCs and ids", () => {
    expect(routeClass("/_serverFn/abc123")).toBe("server_fn");
    expect(routeClass("/dashboard/bookings/123e4567-e89b-12d3-a456-426614174000")).toBe(
      "/dashboard/bookings/:id",
    );
    expect(routeClass("/u/some-token-value-that-is-long-123456/book")).toBe("/u/:id/book");
  });

  it("collapses tenant slugs but keeps known top-level routes", () => {
    expect(routeClass("/acme-studio/book")).toBe("/:slug/book");
    expect(routeClass("/dashboard")).toBe("/dashboard");
    expect(routeClass("/")).toBe("/");
  });
});

describe("shouldRecordHttp", () => {
  it("excludes scrape, health and static assets", () => {
    expect(shouldRecordHttp("/api/public/metrics")).toBe(false);
    expect(shouldRecordHttp("/api/public/healthz")).toBe(false);
    expect(shouldRecordHttp("/assets/index-abc.js")).toBe(false);
    expect(shouldRecordHttp("/dashboard")).toBe(true);
  });
});

describe("renderHttpMetrics", () => {
  beforeEach(() => resetHttpMetricsForTests());

  it("emits request counts by status class and a latency histogram", () => {
    recordHttpRequest({ method: "GET", pathname: "/dashboard", status: 200, durationMs: 120 });
    recordHttpRequest({ method: "GET", pathname: "/dashboard", status: 503, durationMs: 2600 });
    recordHttpRequest({ method: "POST", pathname: "/_serverFn/x", status: 500, durationMs: 40 });
    const out = renderHttpMetrics('project="que",environment="production"').join("\n");
    expect(out).toContain('route="/dashboard",status_class="2xx"} 1');
    expect(out).toContain('route="/dashboard",status_class="5xx"} 1');
    expect(out).toContain('route="server_fn",status_class="5xx"} 1');
    expect(out).toContain(
      'que_http_request_duration_seconds_count{project="que",environment="production",route="/dashboard"} 2',
    );
    expect(out).toContain('le="+Inf"} 2');
    expect(out).toContain("que_process_start_time_seconds");
  });

  it("does not record excluded paths", () => {
    recordHttpRequest({
      method: "GET",
      pathname: "/api/public/metrics",
      status: 200,
      durationMs: 5,
    });
    const out = renderHttpMetrics('project="que"').join("\n");
    expect(out).not.toContain("/api/public/metrics");
  });
});

describe("parseCpuStatThrottledSeconds", () => {
  it("parses throttled_usec into seconds", () => {
    expect(
      parseCpuStatThrottledSeconds("usage_usec 100\nnr_throttled 3\nthrottled_usec 2500000\n"),
    ).toBe(2.5);
  });
  it("returns null when absent", () => {
    expect(parseCpuStatThrottledSeconds("usage_usec 100\n")).toBeNull();
  });
});
