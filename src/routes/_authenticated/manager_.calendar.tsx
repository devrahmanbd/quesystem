import { createFileRoute } from "@tanstack/react-router";
import { ManagerSchedule } from "@/components/manager-schedule";

export const Route = createFileRoute("/_authenticated/manager_/calendar")({
  component: () => <ManagerSchedule calendar={true} />,
});
