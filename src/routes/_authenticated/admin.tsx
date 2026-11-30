import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

/**
 * Legacy compatibility route. Platform operations now live under `/root`,
 * where they are rendered by the isolated RootShell instead of the subscriber
 * dashboard shell.
 *
 * The move to /root happens in an effect, not a beforeLoad redirect: on an
 * initial document load a beforeLoad redirect resolves before hydration
 * commits and changes the matched route mid-hydration (React #418 — the
 * same failure the _authenticated guard's deferred /auth redirect fixes).
 * Rendering the same empty shell the server rendered, then navigating
 * after mount, keeps hard loads, refreshes and client navigations clean.
 */
export const Route = createFileRoute("/_authenticated/admin")({
  component: AdminRedirect,
});

function AdminRedirect() {
  const navigate = useNavigate();
  useEffect(() => {
    void navigate({ to: "/root", replace: true });
  }, [navigate]);
  return null;
}
