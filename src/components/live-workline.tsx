import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ListTodo,
  RefreshCw,
} from "lucide-react";
import { getWorkspaceWorkline } from "@/lib/workspace-pulse.functions";
import { reportLovableError } from "@/lib/lovable-error-reporting";
import { useWorkspaceHealth } from "@/components/workspace-health";
import {
  WorkspaceError,
  classifySupabaseError,
  messageForClient,
} from "@/lib/workspace-error.server";

function formatTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(
    new Date(value),
  );
}

function WorklineLink({
  href,
  children,
}: {
  href: "/dashboard/bookings" | "/staff";
  children: React.ReactNode;
}) {
  if (href === "/staff")
    return (
      <Link to="/staff" preload="intent" className="workspace-workline__primary">
        {children}
      </Link>
    );
  return (
    <Link to="/dashboard/bookings" preload="intent" className="workspace-workline__primary">
      {children}
    </Link>
  );
}

type WorklineData = NonNullable<Awaited<ReturnType<typeof getWorkspaceWorkline>>>;
function isErrorLike(value: unknown): value is Error {
  return value instanceof Error || (typeof value === "object" && value !== null);
}

/**
 * Phase 1.2 behavior: the workline no longer fails silently. Every observed
 * failure is classified through the shared taxonomy and reported to the
 * health context (so the shell status chip reflects what users actually
 * experienced), partial resolutions still render their available slice with
 * an explicit approximation frame, and full failures render a quiet,
 * retryable degraded strip instead of nothing at all — a missing status
 * line is itself a status signal an operator must not be left to infer.
 */
export function LiveWorkline() {
  const getWorkline = useServerFn(getWorkspaceWorkline);
  const { observeFailure, refreshWorkspace, refreshing } = useWorkspaceHealth();
  const { data, error, isFetching, isLoading, refetch } = useQuery({
    queryKey: ["workspace-workline"],
    queryFn: () => getWorkline(),
    staleTime: 20_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    retry: 1,
  });

  useEffect(() => {
    if (!error) return;
    try {
      reportLovableError(error, { boundary: "workspace_live_workline" });
    } catch {
      // The workline is optional; reporting must never affect dashboard work.
    }
    // Surface the failure through the shared taxonomy for the health layer.
    observeFailure("getWorkspaceWorkline", error);
  }, [error, observeFailure]);

  const failureMessage = error
    ? messageForClient(error instanceof WorkspaceError ? error.klass : classifySupabaseError(error))
    : null;

  if (isLoading) {
    return (
      <section
        className="workspace-workline workspace-workline--pending"
        aria-label="Loading workspace status"
        aria-busy="true"
      >
        <span className="workspace-skeleton h-4 w-44" />
        <span className="workspace-skeleton h-4 w-28" />
      </section>
    );
  }

  // Full failure: a quiet degraded strip with an explicit retry affordance.
  // It deliberately does not rethrow — the error boundary for the whole
  // dashboard is the right place for catastrophic failures, and a workline
  // outage is never catastrophic.
  if (error || !data) {
    return (
      <section
        className="workspace-workline workspace-workline--degraded"
        aria-label="Workspace status unavailable"
      >
        <span
          className="workspace-workline__icon workspace-workline__icon--attention"
          aria-hidden="true"
        >
          <AlertCircle size={16} strokeWidth={1.9} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="workspace-workline__label">Status unavailable</span>
          <span className="workspace-workline__value">
            {failureMessage ?? "Workspace status is temporarily unavailable."}
          </span>
        </span>
        <button
          type="button"
          className="workspace-workline__retry"
          onClick={() => {
            observeFailure("getWorkspaceWorkline", error ?? new Error("manual retry"));
            void refreshWorkspace();
            void refetch();
          }}
          disabled={isFetching || refreshing}
          aria-label="Retry loading workspace status"
        >
          <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
          {isFetching || refreshing ? "Retrying…" : "Retry"}
        </button>
      </section>
    );
  }

  // Partial resolution: the available slice renders inside the dashed
  // approximation frame so the operator knows something is approximated.
  if (data.partial) {
    return (
      <div
        className="workspace-surface--partial"
        role="group"
        aria-label="Workspace status, partially available"
      >
        <WorklineContent data={data} />
        <span className="workspace-workline__partial-notice">
          <AlertCircle size={12} strokeWidth={2} aria-hidden="true" /> Partially available
        </span>
      </div>
    );
  }

  return <WorklineContent data={data} />;
}

function WorklineContent({
  data,
}: {
  data: NonNullable<Awaited<ReturnType<typeof getWorkspaceWorkline>>>;
}) {
  const nextService =
    (data.next?.service as { name?: string | null } | null)?.name || "appointment";
  const nextLabel = data.next
    ? `${formatTime(data.next.scheduled_at)} · ${nextService}`
    : "No upcoming appointments";
  const queueLabel =
    data.queueCount === 1 ? `1 ${data.queueLabel}` : `${data.queueCount} ${data.queueLabel}`;

  return (
    <section className="workspace-workline" aria-label="Current workspace status">
      <WorklineLink href={data.href}>
        <span className="workspace-workline__icon" aria-hidden="true">
          <CalendarClock size={16} strokeWidth={1.9} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="workspace-workline__label">Next up</span>
          <span className="workspace-workline__value">{nextLabel}</span>
        </span>
        <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
      </WorklineLink>
      <div className="workspace-workline__divider" aria-hidden="true" />
      <div className="workspace-workline__signal">
        <span
          className={`workspace-workline__icon ${data.queueCount ? "workspace-workline__icon--attention" : "workspace-workline__icon--clear"}`}
          aria-hidden="true"
        >
          {data.queueCount ? (
            <ListTodo size={16} strokeWidth={1.9} />
          ) : (
            <CheckCircle2 size={16} strokeWidth={1.9} />
          )}
        </span>
        <span className="min-w-0">
          <span className="workspace-workline__label">{data.queueCount ? "Queue" : "Clear"}</span>
          <span className="workspace-workline__value">
            {data.queueCount ? queueLabel : "Nothing needs attention"}
          </span>
        </span>
      </div>
      {data.queueCount > 0 && (
        <span className="workspace-workline__notice">
          <AlertCircle size={14} strokeWidth={2} aria-hidden="true" /> Review when ready
        </span>
      )}
    </section>
  );
}
