import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Legacy compatibility route. Platform operations now live under `/root`,
 * where they are rendered by the isolated RootShell instead of the subscriber
 * dashboard shell.
 */
export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: () => {
    throw redirect({ to: "/root" });
  },
  component: () => null,
});
