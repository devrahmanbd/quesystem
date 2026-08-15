import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { AlertCircle, CalendarClock, CheckCircle2, ChevronRight, ListTodo } from "lucide-react";
import { getWorkspaceWorkline } from "@/lib/workspace-pulse.functions";
import { reportLovableError } from "@/lib/lovable-error-reporting";

function formatTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

function WorklineLink({
  href,
  children,
}: {
  href: "/dashboard/bookings" | "/staff";
  children: React.ReactNode;
}) {
  if (href === "/staff") return <Link to="/staff" preload="intent" className="workspace-workline__primary">{children}</Link>;
  return <Link to="/dashboard/bookings" preload="intent" className="workspace-workline__primary">{children}</Link>;
}

export function LiveWorkline() {
  const getWorkline = useServerFn(getWorkspaceWorkline);
  const { data, error, isLoading } = useQuery({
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
  }, [error]);

  if (isLoading) {
    return (
      <section className="workspace-workline workspace-workline--pending" aria-label="Loading workspace status" aria-busy="true">
        <span className="workspace-skeleton h-4 w-44" />
        <span className="workspace-skeleton h-4 w-28" />
      </section>
    );
  }

  if (error || !data) return null;

  const nextService = (data.next?.service as { name?: string | null } | null)?.name || "appointment";
  const nextLabel = data.next ? `${formatTime(data.next.scheduled_at)} · ${nextService}` : "No upcoming appointments";
  const queueLabel = data.queueCount === 1 ? `1 ${data.queueLabel}` : `${data.queueCount} ${data.queueLabel}`;

  return (
    <section className="workspace-workline" aria-label="Current workspace status">
      <WorklineLink href={data.href}>
        <span className="workspace-workline__icon" aria-hidden="true"><CalendarClock size={16} strokeWidth={1.9} /></span>
        <span className="min-w-0 flex-1">
          <span className="workspace-workline__label">Next up</span>
          <span className="workspace-workline__value">{nextLabel}</span>
        </span>
        <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
      </WorklineLink>
      <div className="workspace-workline__divider" aria-hidden="true" />
      <div className="workspace-workline__signal">
        <span className={`workspace-workline__icon ${data.queueCount ? "workspace-workline__icon--attention" : "workspace-workline__icon--clear"}`} aria-hidden="true">
          {data.queueCount ? <ListTodo size={16} strokeWidth={1.9} /> : <CheckCircle2 size={16} strokeWidth={1.9} />}
        </span>
        <span className="min-w-0">
          <span className="workspace-workline__label">{data.queueCount ? "Queue" : "Clear"}</span>
          <span className="workspace-workline__value">{data.queueCount ? queueLabel : "Nothing needs attention"}</span>
        </span>
      </div>
      {data.queueCount > 0 && (
        <span className="workspace-workline__notice"><AlertCircle size={14} strokeWidth={2} aria-hidden="true" /> Review when ready</span>
      )}
    </section>
  );
}
