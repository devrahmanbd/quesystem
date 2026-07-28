import { useEffect } from "react";
import { reportClientError } from "@/lib/observability.functions";

export function ErrorTracker() {
  useEffect(() => {
    const seen = new Set<string>();
    const send = (level: "error" | "warning", message: string, stack?: string) => {
      const key = `${level}:${message}`;
      if (seen.has(key)) return;
      seen.add(key);
      reportClientError({
        data: {
          level,
          message: message.slice(0, 2000),
          stack: stack?.slice(0, 8000),
          url: window.location.href,
        },
      }).catch(() => {});
    };
    const onError = (e: ErrorEvent) => send("error", e.message || "Unknown error", e.error?.stack);
    const onRejection = (e: PromiseRejectionEvent) => {
      const reason: any = e.reason;
      send(
        "error",
        typeof reason === "string" ? reason : (reason?.message ?? "Unhandled rejection"),
        reason?.stack,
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
