import { useEffect, useMemo, useState } from "react";

function labelForPath(pathname: string) {
  const exact: Record<string, string> = {
    "/dashboard": "Workspace overview",
    "/dashboard/bookings": "Bookings",
    "/dashboard/calendar": "Calendar",
    "/dashboard/inbox": "Inbox",
    "/dashboard/services": "Services",
    "/dashboard/staff": "Staff",
    "/dashboard/profile": "Business profile",
    "/staff": "My shift",
  };
  return exact[pathname] ?? "Workspace";
}

/**
 * Makes client-side dashboard navigation behave like a complete document
 * change for keyboard and screen-reader users, without exposing route data.
 */
export function WorkspaceRouteAnnouncer({ pathname }: { pathname: string }) {
  const label = useMemo(() => labelForPath(pathname), [pathname]);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const main = document.getElementById("workspace-main");
      const heading = main?.querySelector<HTMLElement>("h1");
      const target = heading ?? main;
      if (target) {
        const addedTabIndex = !target.hasAttribute("tabindex");
        if (addedTabIndex) target.setAttribute("tabindex", "-1");
        target.focus({ preventScroll: true });
        if (addedTabIndex)
          target.addEventListener("blur", () => target.removeAttribute("tabindex"), { once: true });
      }
      setAnnouncement(`${label} loaded`);
    });
    return () => cancelAnimationFrame(frame);
  }, [label]);

  return (
    <p className="sr-only" aria-live="polite" aria-atomic="true">
      {announcement}
    </p>
  );
}
