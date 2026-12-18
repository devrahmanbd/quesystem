/**
 * QUE Platform Control Plane — measured shell health.
 *
 * The shell header used to hardcode "Healthy" / "Production boundary
 * active". Health is now derived only from a real measurement
 * (getErrorMetrics: platform_errors counts over the trailing 24h) and
 * reads Unknown whenever that measurement is missing, failed, or
 * stale — never Healthy by default.
 */
export interface ErrorMetrics {
  total: number;
  byLevel: Record<string, number>;
  since: string;
}

export type ShellHealth =
  | { state: "unknown"; label: "Health unknown"; detail: string }
  | { state: "healthy"; label: "Healthy"; detail: string }
  | { state: "degraded"; label: "Degraded"; detail: string };

/** A measurement older than this is stale and must not read Healthy. */
export const SHELL_HEALTH_STALE_MS = 5 * 60_000;

export function deriveShellHealth(input: {
  metrics: ErrorMetrics | null | undefined;
  /** Epoch ms of the last successful fetch (react-query dataUpdatedAt). */
  dataUpdatedAt: number;
  now: number;
  isError: boolean;
}): ShellHealth {
  const { metrics, dataUpdatedAt, now, isError } = input;
  if (isError) {
    return { state: "unknown", label: "Health unknown", detail: "Error metrics unavailable" };
  }
  if (!metrics || !dataUpdatedAt) {
    return { state: "unknown", label: "Health unknown", detail: "Measuring platform errors…" };
  }
  if (now - dataUpdatedAt > SHELL_HEALTH_STALE_MS) {
    return {
      state: "unknown",
      label: "Health unknown",
      detail: "Error metrics are stale; last measured over 5 minutes ago",
    };
  }
  const errors = metrics.byLevel.error ?? 0;
  const warnings = metrics.byLevel.warning ?? 0;
  const detail = `${errors} error${errors === 1 ? "" : "s"}, ${warnings} warning${warnings === 1 ? "" : "s"} in the last 24h`;
  if (errors > 0) return { state: "degraded", label: "Degraded", detail };
  return { state: "healthy", label: "Healthy", detail };
}
