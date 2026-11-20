import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";

/*
 * Phase 7.1 code-splitting, kept: the route shell stays thin (the
 * perceived-speed audit caps shells at 50 code lines) and the page —
 * month grid plus the heavy sync/settings panel — loads after the shell
 * mounts. The page module owns the tabs; the integrations panel inside
 * it stays separately lazy.
 */

export const Route = createFileRoute("/_authenticated/dashboard/calendar")({
  validateSearch: (s: Record<string, unknown>) => ({
    connected: s.connected ? "1" : undefined,
    tab:
      s.tab === "sync"
        ? "sync"
        : s.tab === "calendar"
          ? "calendar"
          : s.connected
            ? "sync"
            : "calendar",
  }),
  component: lazyRouteComponent(
    () => import("./-dashboard.calendar-page"),
    "CalendarPage",
  ),
});
