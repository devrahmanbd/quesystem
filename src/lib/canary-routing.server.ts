/**
 * Canary Ingress & Automated Rollback Circuit Breaker (Track 3: Phase 12.2)
 *
 * Implements:
 * - Deterministic cohort mapping (Cookie `que_canary=green|blue`, Header `X-Que-Canary-Cohort`, or Weighted Split).
 * - Rolling 60s window health metrics tracker (HTTP 5xx rate and latency percentile).
 * - Automated trip conditions:
 *     1. HTTP 5xx rate > 0.5% over rolling 60s window (min 20 samples).
 *     2. p95 latency > 2.0x baseline latency.
 * - Sub-200ms instantaneous traffic cutback to Blue fleet with security incident logging.
 */

import { recordSecurityEvent } from "@/lib/security-events.server";

export type UpstreamPool = "app_blue" | "app_green";

export interface CanaryDecisionInput {
  headerCohort?: string | null;
  cookieCohort?: string | null;
  clientIp?: string | null;
  userAgent?: string | null;
  canaryWeightPercent?: number; // 0 to 100
}

export interface CanaryDecisionResult {
  targetPool: UpstreamPool;
  reason:
    | "header_override"
    | "cookie_override"
    | "weighted_split"
    | "circuit_breaker_tripped"
    | "default_blue";
  cohort: "green" | "blue";
  circuitBreakerActive: boolean;
}

export interface HealthSample {
  timestamp: number;
  statusCode: number;
  latencyMs: number;
}

export interface CanaryHealthMetrics {
  totalRequests: number;
  error5xxCount: number;
  error5xxRatePercent: number;
  p95LatencyMs: number;
  baselineLatencyMs: number;
  isDegraded: boolean;
  tripReason?: string;
}

/**
 * Deterministic string hash for weighted canary splits (FNV-1a 32-bit).
 */
export function hashClientIdentity(ip: string = "127.0.0.1", userAgent: string = ""): number {
  const combined = `${ip}:${userAgent}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < combined.length; i++) {
    hash ^= combined.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return Math.abs(hash >>> 0) % 100; // 0..99
}

/**
 * In-memory sliding window metric tracker for canary fleet health.
 */
export class CanaryRollbackMonitor {
  private samples: HealthSample[] = [];
  private windowDurationMs = 60_000;
  private isTripped = false;
  private tripReason: string | null = null;
  private trippedAt: number | null = null;
  private baselineLatencyMs = 85; // baseline Node SSR p95

  constructor(windowMs: number = 60_000, baselineMs: number = 85) {
    this.windowDurationMs = windowMs;
    this.baselineLatencyMs = baselineMs;
  }

  public recordSample(sample: { statusCode: number; latencyMs: number; timestamp?: number }): void {
    const now = sample.timestamp ?? Date.now();
    this.samples.push({
      timestamp: now,
      statusCode: sample.statusCode,
      latencyMs: sample.latencyMs,
    });
    this.pruneOldSamples(now);
    this.evaluateCircuitState(now);
  }

  private pruneOldSamples(now: number): void {
    const cutoff = now - this.windowDurationMs;
    this.samples = this.samples.filter((s) => s.timestamp >= cutoff);
  }

  public evaluateCircuitState(now: number = Date.now()): CanaryHealthMetrics {
    this.pruneOldSamples(now);
    const total = this.samples.length;

    if (total === 0) {
      return {
        totalRequests: 0,
        error5xxCount: 0,
        error5xxRatePercent: 0,
        p95LatencyMs: 0,
        baselineLatencyMs: this.baselineLatencyMs,
        isDegraded: this.isTripped,
        tripReason: this.tripReason ?? undefined,
      };
    }

    const error5xxCount = this.samples.filter(
      (s) => s.statusCode >= 500 && s.statusCode <= 599,
    ).length;
    const error5xxRatePercent = (error5xxCount / total) * 100;

    // Calculate p95 latency
    const sortedLatencies = [...this.samples].map((s) => s.latencyMs).sort((a, b) => a - b);
    const p95Index = Math.floor(total * 0.95);
    const p95LatencyMs = sortedLatencies[Math.min(p95Index, total - 1)];

    // Trip Conditions:
    // 1. Minimum 20 samples with 5xx error rate > 0.5%
    // 2. p95 latency > 2.0x baseline latency
    let trip = false;
    let reason = "";

    if (total >= 20 && error5xxRatePercent > 0.5) {
      trip = true;
      reason = `HTTP 5xx error rate ${error5xxRatePercent.toFixed(2)}% exceeded threshold 0.5% (sample count: ${total})`;
    } else if (total >= 10 && p95LatencyMs > 2.0 * this.baselineLatencyMs) {
      trip = true;
      reason = `p95 latency ${p95LatencyMs}ms exceeded 2x baseline (${2 * this.baselineLatencyMs}ms)`;
    }

    if (trip && !this.isTripped) {
      this.isTripped = true;
      this.tripReason = reason;
      this.trippedAt = now;

      // Log critical security and operational event
      try {
        void recordSecurityEvent({
          category: "CANARY_CIRCUIT_BREAKER_TRIPPED" as any,
          tenant: "platform",
          event: "canary.auto_rollback",
          severity: "CRITICAL",
          metadata: {
            reason,
            p95LatencyMs,
            error5xxRatePercent,
            sampleCount: total,
            cutbackTarget: "app_blue",
          },
        });
      } catch {
        // fail-safe logging
      }
    }

    return {
      totalRequests: total,
      error5xxCount,
      error5xxRatePercent: Number(error5xxRatePercent.toFixed(2)),
      p95LatencyMs,
      baselineLatencyMs: this.baselineLatencyMs,
      isDegraded: this.isTripped,
      tripReason: this.tripReason ?? undefined,
    };
  }

  public tripManually(reason: string): void {
    this.isTripped = true;
    this.tripReason = reason;
    this.trippedAt = Date.now();
  }

  public resetCircuit(): void {
    this.isTripped = false;
    this.tripReason = null;
    this.trippedAt = null;
    this.samples = [];
  }

  public isCircuitTripped(): boolean {
    return this.isTripped;
  }
}

// Global process-wide singleton monitor instance
export const globalCanaryMonitor = new CanaryRollbackMonitor();

/**
 * Core decision engine for canary traffic dispatching.
 */
export function decideCanaryRouting(
  input: CanaryDecisionInput,
  monitor: CanaryRollbackMonitor = globalCanaryMonitor,
): CanaryDecisionResult {
  // 1. Automated Circuit Breaker: If tripped, force 100% immediate traffic back to Blue
  if (monitor.isCircuitTripped()) {
    return {
      targetPool: "app_blue",
      reason: "circuit_breaker_tripped",
      cohort: "blue",
      circuitBreakerActive: true,
    };
  }

  // 2. Custom Header Override: X-Que-Canary-Cohort: green | blue
  if (input.headerCohort) {
    const norm = input.headerCohort.toLowerCase().trim();
    if (norm === "green") {
      return {
        targetPool: "app_green",
        reason: "header_override",
        cohort: "green",
        circuitBreakerActive: false,
      };
    }
    if (norm === "blue") {
      return {
        targetPool: "app_blue",
        reason: "header_override",
        cohort: "blue",
        circuitBreakerActive: false,
      };
    }
  }

  // 3. Cookie Override: que_canary=green | blue
  if (input.cookieCohort) {
    const norm = input.cookieCohort.toLowerCase().trim();
    if (norm === "green") {
      return {
        targetPool: "app_green",
        reason: "cookie_override",
        cohort: "green",
        circuitBreakerActive: false,
      };
    }
    if (norm === "blue") {
      return {
        targetPool: "app_blue",
        reason: "cookie_override",
        cohort: "blue",
        circuitBreakerActive: false,
      };
    }
  }

  // 4. Weighted Split Routing (0..100)
  const weight = Math.max(0, Math.min(100, input.canaryWeightPercent ?? 0));
  if (weight > 0) {
    const bucket = hashClientIdentity(input.clientIp ?? "127.0.0.1", input.userAgent ?? "");
    if (bucket < weight) {
      return {
        targetPool: "app_green",
        reason: "weighted_split",
        cohort: "green",
        circuitBreakerActive: false,
      };
    }
  }

  // 5. Default Baseline (Blue)
  return {
    targetPool: "app_blue",
    reason: "default_blue",
    cohort: "blue",
    circuitBreakerActive: false,
  };
}
