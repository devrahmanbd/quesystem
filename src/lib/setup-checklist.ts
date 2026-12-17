/**
 * Guided setup checklist for a new/empty workspace (dashboard home).
 *
 * Derived only from the real onboarding-readiness read
 * (getOnboardingReadiness): company, service, staff, availability and
 * published state. The checklist renders while any step is incomplete and
 * disappears entirely once the business can actually take a public
 * booking — it is not a permanent widget and carries no invented counts.
 *
 * Owner-as-staff is deliberately manual (onboarding "First staff" step,
 * skippable): many owners never take appointments and a staff profile is
 * publicly listed, so QUE does not auto-create one. The staff step copy
 * says so plainly instead of leaving a solo owner guessing.
 */

export type SetupReadiness = {
  hasCompany: boolean;
  hasService: boolean;
  hasStaff: boolean;
  hasAvailability: boolean;
  isPublished: boolean;
};

export type SetupStep = {
  id: "service" | "staff" | "hours" | "publish";
  title: string;
  detail: string;
  path:
    "/dashboard/services" | "/dashboard/staff" | "/dashboard/availability" | "/dashboard/profile";
  action: string;
  done: boolean;
};

export function setupSteps(readiness: SetupReadiness): SetupStep[] {
  return [
    {
      id: "service",
      title: "Add a service",
      detail: "What customers can book, with its duration and price.",
      path: "/dashboard/services",
      action: "Add service",
      done: readiness.hasService,
    },
    {
      id: "staff",
      title: "Add your team",
      detail:
        "Everyone who takes appointments — including yourself if you do. Owners are not added automatically.",
      path: "/dashboard/staff",
      action: "Add team",
      done: readiness.hasStaff,
    },
    {
      id: "hours",
      title: "Set working hours",
      detail: "Weekly hours decide which times customers can book.",
      path: "/dashboard/availability",
      action: "Set hours",
      done: readiness.hasAvailability,
    },
    {
      id: "publish",
      title: "Publish your booking page",
      detail: "Share your booking link once the page is published.",
      path: "/dashboard/profile",
      action: "Publish page",
      done: readiness.isPublished,
    },
  ];
}

/** Show the checklist only for a real workspace that cannot yet take bookings. */
export function shouldShowSetupChecklist(
  readiness: SetupReadiness | null | undefined,
): readiness is SetupReadiness {
  return Boolean(readiness?.hasCompany && setupSteps(readiness).some((step) => !step.done));
}
