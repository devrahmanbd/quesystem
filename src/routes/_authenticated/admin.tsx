import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

/**
 * Legacy compatibility route. Platform operations now live under `/root`,
 * where they are rendered by the isolated RootShell instead of the subscriber
 * dashboard shell.
 *
 * Authenticated users are moved by a beforeLoad redirect (the behavior the
 * release-smoke role-boundary test pins): it resolves during route load,
 * before the workspace shell's in-place permission gate can render its 403
 * at /admin, and on a hard load the server answers with a document redirect
 * to /root, so no route switch happens mid-hydration.
 *
 * One deliberate exception: /admin/permissions is NOT a child of this
 * route. It lives in admin_.permissions.tsx (trailing underscore =
 * TanStack layout escape) because the role-permission matrix has no
 * /root equivalent and its functions are live super-admin + AAL2
 * surfaces; nested here it was unreachable for everyone.
 *
 * The anonymous case never reaches this redirect: the _authenticated
 * parent's beforeLoad throws to /auth on the server, and on the client the
 * parent context carries user: null, so this hook returns and the layout's
 * deferred AuthRedirect handles the sign-in move (the React #418 fix in
 * route.tsx). The component below is the fallback shell for that deferred
 * path only.
 */
export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: ({ context }) => {
    if ((context as { user?: { id: string } | null }).user) {
      throw redirect({ to: "/root" });
    }
  },
  component: AdminRedirect,
});

function AdminRedirect() {
  const navigate = useNavigate();
  useEffect(() => {
    void navigate({ to: "/root", replace: true });
  }, [navigate]);
  return null;
}
