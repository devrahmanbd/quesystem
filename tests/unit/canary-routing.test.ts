/**
 * Ingress & Canary Rollback Contract Tests (Track 3: Phase 12.3)
 *
 * Verifies the deterministic cohort routing engine and rollback
 * circuit breaker (src/lib/canary-routing.server.ts). The former
 * Phase 12.1 nginx canary ingress config (ops/nginx/canary-upstream.conf)
 * was deleted 2026-12-19: it was never included by any nginx/compose
 * config, its weight split was unwired, and cohort selection was
 * client-controlled via header/cookie. The routing engine itself is
 * not wired into the request path; do not present it as a live canary.
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  decideCanaryRouting,
  hashClientIdentity,
  CanaryRollbackMonitor,
} from "../../src/lib/canary-routing.server";

describe("Phase 12.2 — Deterministic Canary Routing & Decision Engine", () => {
  it("prioritizes custom header X-Que-Canary-Cohort override", () => {
    const monitor = new CanaryRollbackMonitor();

    const resGreen = decideCanaryRouting({ headerCohort: "green" }, monitor);
    expect(resGreen.targetPool).toBe("app_green");
    expect(resGreen.reason).toBe("header_override");
    expect(resGreen.cohort).toBe("green");

    const resBlue = decideCanaryRouting({ headerCohort: "blue" }, monitor);
    expect(resBlue.targetPool).toBe("app_blue");
    expect(resBlue.reason).toBe("header_override");
  });

  it("respects que_canary cookie override when header is absent", () => {
    const monitor = new CanaryRollbackMonitor();

    const res = decideCanaryRouting({ cookieCohort: "green" }, monitor);
    expect(res.targetPool).toBe("app_green");
    expect(res.reason).toBe("cookie_override");
  });

  it("deterministically routes weighted split using IP and User-Agent hashing", () => {
    const monitor = new CanaryRollbackMonitor();

    // With 0% canary, all traffic hits blue
    const res0 = decideCanaryRouting(
      {
        clientIp: "192.168.1.50",
        userAgent: "Mozilla/5.0",
        canaryWeightPercent: 0,
      },
      monitor,
    );
    expect(res0.targetPool).toBe("app_blue");

    // With 100% canary, all traffic hits green
    const res100 = decideCanaryRouting(
      {
        clientIp: "192.168.1.50",
        userAgent: "Mozilla/5.0",
        canaryWeightPercent: 100,
      },
      monitor,
    );
    expect(res100.targetPool).toBe("app_green");
    expect(res100.reason).toBe("weighted_split");
  });

  it("produces consistent hash bucket for the same client identity", () => {
    const b1 = hashClientIdentity("203.0.113.195", "Chrome/128.0");
    const b2 = hashClientIdentity("203.0.113.195", "Chrome/128.0");
    expect(b1).toBe(b2);
    expect(b1).toBeGreaterThanOrEqual(0);
    expect(b1).toBeLessThan(100);
  });
});

describe("Phase 12.2 — Automated Rollback Circuit Breaker & Health Monitor", () => {
  let monitor: CanaryRollbackMonitor;

  beforeEach(() => {
    monitor = new CanaryRollbackMonitor(60_000, 80); // 60s window, 80ms baseline
  });

  it("maintains closed state under healthy traffic", () => {
    for (let i = 0; i < 50; i++) {
      monitor.recordSample({ statusCode: 200, latencyMs: 45 });
    }

    const metrics = monitor.evaluateCircuitState();
    expect(metrics.totalRequests).toBe(50);
    expect(metrics.error5xxCount).toBe(0);
    expect(metrics.error5xxRatePercent).toBe(0);
    expect(metrics.isDegraded).toBe(false);
    expect(monitor.isCircuitTripped()).toBe(false);
  });

  it("trips circuit breaker when 5xx rate exceeds 0.5% over rolling window", () => {
    // Record 98 successful responses
    for (let i = 0; i < 98; i++) {
      monitor.recordSample({ statusCode: 200, latencyMs: 50 });
    }

    // Record 2 HTTP 500 errors (2 / 100 = 2.0% > 0.5%)
    monitor.recordSample({ statusCode: 500, latencyMs: 65 });
    monitor.recordSample({ statusCode: 502, latencyMs: 70 });

    const metrics = monitor.evaluateCircuitState();
    expect(metrics.totalRequests).toBe(100);
    expect(metrics.error5xxCount).toBe(2);
    expect(metrics.error5xxRatePercent).toBe(2.0);
    expect(metrics.isDegraded).toBe(true);
    expect(monitor.isCircuitTripped()).toBe(true);

    // Decision engine must immediately cut traffic back to Blue in <200ms
    const start = performance.now();
    const decision = decideCanaryRouting({ headerCohort: "green" }, monitor);
    const durationMs = performance.now() - start;

    expect(durationMs).toBeLessThan(200);
    expect(decision.targetPool).toBe("app_blue");
    expect(decision.reason).toBe("circuit_breaker_tripped");
    expect(decision.circuitBreakerActive).toBe(true);
  });

  it("trips circuit breaker when p95 latency exceeds 2.0x baseline", () => {
    // Baseline is 80ms. 2x baseline = 160ms.
    // Record 90 normal requests
    for (let i = 0; i < 90; i++) {
      monitor.recordSample({ statusCode: 200, latencyMs: 60 });
    }

    // Record 10 high-latency requests (e.g. 240ms)
    for (let i = 0; i < 10; i++) {
      monitor.recordSample({ statusCode: 200, latencyMs: 240 });
    }

    const metrics = monitor.evaluateCircuitState();
    expect(metrics.p95LatencyMs).toBe(240);
    expect(metrics.isDegraded).toBe(true);
    expect(metrics.tripReason).toContain("p95 latency 240ms exceeded 2x baseline");
    expect(monitor.isCircuitTripped()).toBe(true);

    // Fallback decision
    const decision = decideCanaryRouting({ cookieCohort: "green" }, monitor);
    expect(decision.targetPool).toBe("app_blue");
    expect(decision.reason).toBe("circuit_breaker_tripped");
  });

  it("resets circuit back to normal when explicitly cleared by operator", () => {
    monitor.tripManually("Test emergency cutover");
    expect(monitor.isCircuitTripped()).toBe(true);

    monitor.resetCircuit();
    expect(monitor.isCircuitTripped()).toBe(false);

    const decision = decideCanaryRouting({ headerCohort: "green" }, monitor);
    expect(decision.targetPool).toBe("app_green");
  });
});
