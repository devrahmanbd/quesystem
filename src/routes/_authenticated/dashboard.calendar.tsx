import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";

/*
 * Phase 7.1 code-splitting: the calendar-integrations panel carries the
 * Google OAuth flow, CalDAV credential fields, and sync error handling — a
 * genuinely heavy module nobody's first task needs. It resolves through
 * `lazyRouteComponent`; the route shell mounts instantly.
 */

export const Route = createFileRoute("/_authenticated/dashboard/calendar")({
  validateSearch: (s: Record<string, unknown>) => ({ connected: s.connected ? "1" : undefined }),
  component: lazyRouteComponent(
    () => import("./-dashboard.calendar-integrations"),
    "CalendarIntegrations",
  ),
});
