import { createFileRoute } from "@tanstack/react-router";
import { ManagerSchedule } from "@/components/manager-schedule";

export const Route = createFileRoute("/_authenticated/manager_/bookings")({
  component: () => <ManagerSchedule calendar={false} />,
});
