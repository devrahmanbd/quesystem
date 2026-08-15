import { Link, useRouter } from "@tanstack/react-router";
import { AlertTriangle, LayoutDashboard, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { reportLovableError } from "@/lib/lovable-error-reporting";

export type WorkspaceErrorStateProps = {
  error: Error;
  reset: () => void;
  title?: string;
  description?: string;
};

/**
 * Route-level recovery state for authenticated workspace failures.
 * Error details are reported to observability tooling but are not exposed to users.
 */
export function WorkspaceErrorState({
  error,
  reset,
  title = "We couldn't load this workspace",
  description = "Your information is safe. Try again, or return to your dashboard.",
}: WorkspaceErrorStateProps) {
  const router = useRouter();
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryFailed, setRetryFailed] = useState(false);

  useEffect(() => {
    console.error(error);
    try {
      reportLovableError(error, { boundary: "dashboard_route_error_component" });
    } catch {
      // Reporting must never interfere with the recovery UI.
    }
  }, [error]);

  async function retry() {
    setIsRetrying(true);
    setRetryFailed(false);
    try {
      await router.invalidate();
      reset();
    } catch {
      setRetryFailed(true);
    } finally {
      setIsRetrying(false);
    }
  }

  return (
    <div className="que-workspace workspace-shell">
      <main className="workspace-recovery" aria-labelledby="workspace-error-title">
        <section className="workspace-recovery__panel" role="alert">
          <span className="workspace-recovery__icon" aria-hidden="true">
            <AlertTriangle size={22} strokeWidth={1.8} />
          </span>
          <p className="workspace-eyebrow">Workspace unavailable</p>
          <h1 id="workspace-error-title">{title}</h1>
          <p>{description}</p>
          {retryFailed && (
            <p className="mt-4 text-sm text-[var(--ws-danger)]" role="status">
              We still can’t reach the workspace. Please try again shortly.
            </p>
          )}
          <div className="workspace-recovery__actions">
            <button
              type="button"
              onClick={() => void retry()}
              className="workspace-button workspace-button--primary"
              disabled={isRetrying}
            >
              <RefreshCw
                size={16}
                strokeWidth={2}
                aria-hidden="true"
                className={isRetrying ? "workspace-spin" : undefined}
              />
              {isRetrying ? "Retrying…" : "Try again"}
            </button>
            <Link to="/dashboard" className="workspace-button workspace-button--secondary">
              <LayoutDashboard size={16} strokeWidth={2} aria-hidden="true" />
              Back to dashboard
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
