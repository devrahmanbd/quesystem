import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Bell } from "@/components/icons";
import {
  getWorkspaceNotifications,
  markWorkspaceNotificationsRead,
} from "@/lib/workspace-notifications.functions";

/**
 * Owner notifications bell backed by the real workspace_notifications feed
 * (trigger-produced rows only). Unread badge is the server count; opening
 * the panel marks the listed notifications read through the authorized
 * mutation. Errors render honestly, never as a synthetic empty feed.
 */
export function OwnerNotificationsBell() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const readFeed = useServerFn(getWorkspaceNotifications);
  const markRead = useServerFn(markWorkspaceNotificationsRead);
  const feed = useQuery({
    queryKey: ["workspace-notifications"],
    queryFn: () => readFeed(),
    staleTime: 30_000,
    retry: false,
  });
  const mark = useMutation({
    mutationFn: (ids?: string[]) => markRead({ data: { ids } }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["workspace-notifications"] }),
  });
  const unread = feed.data?.unreadCount ?? 0;

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="owner-notifications">
      <button
        type="button"
        className="owner-shell-utility owner-shell-notifications"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        aria-controls="owner-notifications-panel"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next && unread > 0) mark.mutate(undefined);
        }}
      >
        <Bell size={15} strokeWidth={1.5} aria-hidden="true" />
        {unread > 0 && (
          <span className="owner-notifications__badge" aria-hidden="true">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div
          id="owner-notifications-panel"
          className="owner-notifications__panel"
          role="group"
          aria-label="Notifications"
        >
          {feed.isError ? (
            <p role="status">
              Notifications could not be loaded.{" "}
              <button type="button" onClick={() => void feed.refetch()}>
                Retry
              </button>
            </p>
          ) : feed.isLoading ? (
            <p role="status">Loading notifications…</p>
          ) : feed.data && feed.data.notifications.length ? (
            <ul>
              {feed.data.notifications.map((notification) => (
                <li key={notification.id} data-unread={notification.readAt ? undefined : "true"}>
                  <Link
                    to={notification.href as "/dashboard/recovery"}
                    onClick={() => setOpen(false)}
                  >
                    <strong>{notification.title}</strong>
                    {notification.body && <span>{notification.body}</span>}
                    <time dateTime={notification.createdAt}>
                      {new Date(notification.createdAt).toLocaleString()}
                    </time>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p>
              No notifications yet. New bookings, released slots, waitlist joins and recovery tasks
              will appear here.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
