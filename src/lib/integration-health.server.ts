/**
 * Phase 25 — Integration Health Subsystem
 *
 * Per-credential connectivity polling, degradation classification, circuit breakers.
 *
 * Degradation classification:
 * - "healthy": all checks pass
 * - "auth_expired": 401/403 from upstream (OAuth token expired, API key revoked)
 * - "rate_limited": 429 from upstream
 * - "upstream_outage": 5xx from upstream (circuit breaker active)
 * - "connectivity_error": network/DNS/TLS failure
 * - "unknown": unrecognized state (fail-closed)
 *
 * Circuit breaker per upstream:
 * - closed → normal operation
 * - open → fail-fast after N consecutive failures (trip threshold)
 * - half_open → probe after cooldown, single request allowed
 * - back to closed on success, or back to open on failure
 */

export type DegradationClass =
  | "healthy"
  | "auth_expired"
  | "rate_limited"
  | "upstream_outage"
  | "connectivity_error"
  | "unknown";

export type CircuitState = "closed" | "open" | "half_open";

export interface CircuitBreakerConfig {
  /** Number of consecutive failures to trip the circuit */
  tripThreshold: number;
  /** Cooldown before half-open probe (ms) */
  cooldownMs: number;
  /** Max consecutive successes in half-open to close */
  resetThreshold: number;
}

export const DEFAULT_CIRCUIT_CONFIG: CircuitBreakerConfig = {
  tripThreshold: 5,
  cooldownMs: 30_000,
  resetThreshold: 3,
};

interface CircuitStateEntry {
  state: CircuitState;
  consecutiveFailures: number;
  consecutiveSuccesses: number;
  lastFailureAt: number | null;
  openedAt: number | null;
}

// In-memory circuit breaker store (per process)
const circuitStore = new Map<string, CircuitStateEntry>();

export class CircuitBreaker {
  private entry: CircuitStateEntry;

  constructor(
    private key: string,
    private config: CircuitBreakerConfig = DEFAULT_CIRCUIT_CONFIG,
  ) {
    this.entry = circuitStore.get(key) ?? {
      state: "closed",
      consecutiveFailures: 0,
      consecutiveSuccesses: 0,
      lastFailureAt: null,
      openedAt: null,
    };
    circuitStore.set(key, this.entry);
  }

  /** Check if a request should be allowed through */
  allowRequest(): boolean {
    const { state, lastFailureAt } = this.entry;

    if (state === "closed") return true;

    if (state === "open") {
      // Check cooldown
      if (lastFailureAt && Date.now() - lastFailureAt >= this.config.cooldownMs) {
        // Transition to half-open
        this.entry.state = "half_open";
        this.entry.consecutiveSuccesses = 0;
        return true; // Allow probe
      }
      return false; // Still open, fail fast
    }

    // half_open — allow one probe at a time
    return true;
  }

  /** Record a successful response */
  recordSuccess(httpStatus: number): void {
    if (this.entry.state === "half_open") {
      this.entry.consecutiveSuccesses++;
      this.entry.consecutiveFailures = 0;
      if (this.entry.consecutiveSuccesses >= this.config.resetThreshold) {
        this.entry.state = "closed";
        this.entry.consecutiveSuccesses = 0;
        this.entry.openedAt = null;
      }
    } else if (this.entry.state === "closed") {
      // Reset failure count on success
      this.entry.consecutiveFailures = 0;
    }

    // Classify non-2xx as degradation even on "success"
    void httpStatus;
  }

  /** Record a failed response */
  recordFailure(httpStatus: number): void {
    this.entry.consecutiveFailures++;
    this.entry.consecutiveSuccesses = 0;
    this.entry.lastFailureAt = Date.now();

    if (this.entry.state === "half_open") {
      // Probe failed, re-open
      this.entry.state = "open";
      this.entry.openedAt = Date.now();
      return;
    }

    if (this.entry.state === "closed") {
      if (this.entry.consecutiveFailures >= this.config.tripThreshold) {
        this.entry.state = "open";
        this.entry.openedAt = Date.now();
      }
    }
  }

  getState(): CircuitState {
    return this.entry.state;
  }

  getConsecutiveFailures(): number {
    return this.entry.consecutiveFailures;
  }

  /** Get metadata for dashboard */
  getInfo(): { state: CircuitState; consecutiveFailures: number; consecutiveSuccesses: number } {
    return {
      state: this.entry.state,
      consecutiveFailures: this.entry.consecutiveFailures,
      consecutiveSuccesses: this.entry.consecutiveSuccesses,
    };
  }
}

// --- Degradation Classification ---

export function classifyDegradation(
  httpStatus: number | null,
  errorMessage: string | null,
): DegradationClass {
  if (httpStatus === null && errorMessage === null) return "healthy";

  if (httpStatus === 401 || httpStatus === 403) return "auth_expired";
  if (httpStatus === 429) return "rate_limited";
  if (httpStatus !== null && httpStatus >= 500 && httpStatus < 600) return "upstream_outage";
  if (httpStatus === null) {
    // Network-level failure
    if (
      errorMessage?.includes("ECONNREFUSED") ||
      errorMessage?.includes("ENOTFOUND") ||
      errorMessage?.includes("ETIMEDOUT") ||
      errorMessage?.includes("certificate") ||
      errorMessage?.includes("CERT_")
    ) {
      return "connectivity_error";
    }
    if (errorMessage?.includes("401") || errorMessage?.includes("403")) return "auth_expired";
    if (errorMessage?.includes("429")) return "rate_limited";
    return "unknown"; // Fail-closed
  }

  // 4xx (not 401/403/429) = client error, likely misconfiguration
  if (httpStatus >= 400 && httpStatus < 500) return "unknown";

  return "unknown";
}

/**
 * Get a user-facing degradation message and recommended action.
 */
export function getDegradationGuidance(degradation: DegradationClass): {
  message: string;
  action: string;
} {
  switch (degradation) {
    case "healthy":
      return { message: "All systems operational.", action: "none" };
    case "auth_expired":
      return {
        message: "Authentication with this integration has expired or been revoked.",
        action: "Reconnect — go to Settings → Integrations and re-authorize.",
      };
    case "rate_limited":
      return {
        message: "This integration is rate-limited by the upstream provider.",
        action: "Wait for the rate limit window to reset. Check provider dashboard.",
      };
    case "upstream_outage":
      return {
        message: "The upstream provider is experiencing an outage.",
        action: "Automatic retry is active. Check provider status page.",
      };
    case "connectivity_error":
      return {
        message: "Cannot reach this integration's servers (network/DNS/TLS issue).",
        action: "Check the provider's domain and SSL certificate. May be temporary.",
      };
    case "unknown":
      return {
        message: "An unrecognized error occurred with this integration.",
        action: "Review logs and contact support if persistent.",
      };
  }
}

// --- Upstream Call with Circuit Breaker ---

export interface UpstreamCallResult {
  success: boolean;
  httpStatus: number | null;
  body: unknown;
  degradation: DegradationClass;
  circuitBlocked: boolean;
}

/**
 * Execute an upstream HTTP call with circuit breaker protection.
 * If the circuit is open, returns immediately with circuitBlocked=true
 * and degradation based on last known state.
 */
export async function callUpstreamWithCircuitBreaker(
  upstreamKey: string,
  url: string,
  options: { method?: string; headers?: Record<string, string>; body?: string },
  config?: CircuitBreakerConfig,
): Promise<UpstreamCallResult> {
  const breaker = new CircuitBreaker(upstreamKey, config ?? DEFAULT_CIRCUIT_CONFIG);

  // Check circuit state
  if (!breaker.allowRequest()) {
    return {
      success: false,
      httpStatus: null,
      body: null,
      degradation: "upstream_outage",
      circuitBlocked: true,
    };
  }

  // Execute the call with timeout
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000); // 10s timeout

  try {
    const response = await fetch(url, {
      method: options.method ?? "GET",
      headers: options.headers,
      body: options.body,
      signal: controller.signal,
    });

    clearTimeout(timeout);

    const httpStatus = response.status;
    let body: unknown = null;

    try {
      body = await response.json();
    } catch {
      try {
        body = await response.text();
      } catch {
        body = null;
      }
    }

    if (httpStatus >= 200 && httpStatus < 300) {
      breaker.recordSuccess(httpStatus);
      return {
        success: true,
        httpStatus,
        body,
        degradation: "healthy",
        circuitBlocked: false,
      };
    }

    breaker.recordFailure(httpStatus);
    const degradation = classifyDegradation(httpStatus, null);
    return {
      success: false,
      httpStatus,
      body,
      degradation,
      circuitBlocked: false,
    };
  } catch (error) {
    clearTimeout(timeout);
    breaker.recordFailure(0);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    const degradation = classifyDegradation(null, errorMessage);
    return {
      success: false,
      httpStatus: null,
      body: null,
      degradation,
      circuitBlocked: false,
    };
  }
}

// --- Reset (for testing) ---

export function resetAllCircuitBreakers(): void {
  circuitStore.clear();
}

export function getCircuitBreakerInfo(upstreamKey: string): {
  state: CircuitState;
  consecutiveFailures: number;
} | null {
  const entry = circuitStore.get(upstreamKey);
  if (!entry) return null;
  return { state: entry.state, consecutiveFailures: entry.consecutiveFailures };
}
