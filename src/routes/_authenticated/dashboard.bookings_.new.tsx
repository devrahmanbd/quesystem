import { createFileRoute } from "@tanstack/react-router";
import { NewBookingPage } from "@/components/operator-booking-form";

export const Route = createFileRoute("/_authenticated/dashboard/bookings_/new")({
  component: NewBookingPage,
  head: () => ({ meta: [{ title: "New booking | QUE" }] }),
});
