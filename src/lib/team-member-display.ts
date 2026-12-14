/**
 * Team directory display derivations.
 *
 * The persisted source is `staff_members` (display_name, title,
 * location_id, user_id) plus the active-service eligibility count the
 * Team page already computes (a service counts when it is active and
 * either unassigned — any staff can take it — or assigned to this
 * member; see eligibleServicesForStaff in today-schedule.ts).
 *
 * `staff_members` has no email column and no bookable/active flag, so
 * the Member cell's second line restates account access instead of an
 * invented address, and the Status pill restates service-assignment
 * eligibility only: "Bookable" means at least one active service can
 * be taken by this member. Working-hours availability is managed on
 * the Availability page and is not asserted here.
 */
export type TeamMemberAccess = {
  isOwnerProfile: boolean;
  linked: boolean;
};

export function teamMemberAccessLabel({ isOwnerProfile, linked }: TeamMemberAccess): string {
  if (isOwnerProfile) return "Owner profile · Portal linked";
  return linked ? "Portal linked" : "Not linked";
}

export function teamMemberRoleLabel(
  title: string | null | undefined,
  { isOwnerProfile, linked }: TeamMemberAccess,
): string {
  const trimmed = title?.trim();
  if (trimmed) return trimmed;
  if (isOwnerProfile) return "Workspace Owner";
  return linked ? "Staff" : "No account role";
}

export type TeamMemberStatus = {
  assignedLabel: string;
  statusLabel: "Bookable" | "Operations only" | "Unavailable";
  bookable: boolean | null;
};

export function teamMemberStatus(serviceCount: number | undefined): TeamMemberStatus {
  if (serviceCount === undefined) {
    return { assignedLabel: "Unavailable", statusLabel: "Unavailable", bookable: null };
  }
  if (serviceCount <= 0) {
    return { assignedLabel: "Non-bookable", statusLabel: "Operations only", bookable: false };
  }
  return {
    assignedLabel: serviceCount === 1 ? "1 service" : `${serviceCount} services`,
    statusLabel: "Bookable",
    bookable: true,
  };
}
