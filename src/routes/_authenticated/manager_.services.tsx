import { createFileRoute } from "@tanstack/react-router";
import { ManagerDirectory } from "@/components/manager-directory";

export const Route = createFileRoute("/_authenticated/manager_/services")({
  component: () => <ManagerDirectory services={true} />,
});
