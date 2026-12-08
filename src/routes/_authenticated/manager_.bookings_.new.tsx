import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { ManagerScopePage } from "@/components/manager-scope-page";
import { NewBookingPage } from "@/components/operator-booking-form";

export const Route = createFileRoute("/_authenticated/manager_/bookings_/new")({
  validateSearch: z.object({ company: z.string().uuid().optional() }),
  component: ManagerNewBooking,
  head: () => ({ meta: [{ title: "New booking | QUE" }] }),
});

function ManagerNewBooking() {
  const { company } = Route.useSearch();
  return (
    <ManagerScopePage title="New booking" companyId={company}>
      {(scope) => <NewBookingPage key={scope.company_id} managedCompanyId={scope.company_id} />}
    </ManagerScopePage>
  );
}
