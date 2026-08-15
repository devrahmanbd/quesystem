import { useEffect } from "react";
import { reportClientError } from "@/lib/observability.functions";

const REPORT_WINDOW_MS = 60_000;
const MAX_REPORTS_PER_WINDOW = 6;

function redactText(value: string) {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(
      /\b(?:bearer\s+)?(?:eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9._-]+|[a-zA-Z0-9_-]{32,})\b/gi,
      "[secret]",
    );
}

function safePathname() {
  if (typeof window === "undefined") return undefined;
  // Query values can contain search terms, magic-link tokens, or customer context.
  // Error telemetry only needs the route shape to make an incident actionable.
  return `${window.location.origin}${window.location.pathname}`;
}

export function ErrorTracker() {
  useEffect(() => {
    const seen = new Set<string>();
    let reportTimestamps: number[] = [];

    const send = (level: "error" | "warning", message: string, stack?: string) => {
      const safeMessage = redactText(message || "Unknown error").slice(0, 2000);
      const key = `${level}:${safeMessage}`;
      if (seen.has(key)) return;

      const now = Date.now();
      reportTimestamps = reportTimestamps.filter((timestamp) => now - timestamp < REPORT_WINDOW_MS);
      if (reportTimestamps.length >= MAX_REPORTS_PER_WINDOW) return;

      seen.add(key);
      reportTimestamps.push(now);
      reportClientError({
        data: {
          level,
          message: safeMessage,
          stack: stack ? redactText(stack).slice(0, 8000) : undefined,
          url: safePathname(),
        },
      }).catch(() => {
        // Client reporting is intentionally best-effort. A failed telemetry write
        // must never cause a second unhandled error or disrupt the active route.
      });
    };

    const onError = (event: ErrorEvent) =>
      send("error", event.message || "Unknown error", event.error?.stack);
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason: unknown = event.reason;
      if (typeof reason === "string") {
        send("error", reason);
        return;
      }
      const structuredReason = reason as { message?: unknown; stack?: unknown } | null;
      send(
        "error",
        typeof structuredReason?.message === "string"
          ? structuredReason.message
          : "Unhandled rejection",
        typeof structuredReason?.stack === "string" ? structuredReason.stack : undefined,
      );
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
