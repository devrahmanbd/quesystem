import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/dashboard/staff-overrides")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard/availability", replace: true });
  },
});
