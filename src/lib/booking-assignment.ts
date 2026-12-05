/**
 * The complete booking assignment model (D7 decision, WS33 parity rule).
 *
 * A staff member's own appointments are the bookings whose primary
 * `staff_id` is that staff member OR whose `assigned_staff_ids` set
 * contains them. Staff self-service reads and mutations must use this
 * model everywhere: filtering on the primary `staff_id` alone silently
 * drops secondary assignments (the staff member cannot see, confirm or
 * cancel work the business assigned to them), while the D7 "bookings
 * staff read" RLS policy and the WS33 display mask already recognise
 * the full set. Pure helpers, unit-tested without a server.
 */

/** PostgREST `or` filter matching the complete assignment model. */
export function staffAssignmentOrFilter(staffId: string): string {
  return `staff_id.eq.${staffId},assigned_staff_ids.cs.{${staffId}}`;
}

/** True when the booking row is assigned to the staff member under the
 * complete model (primary or secondary). Fail closed on missing data. */
export function isBookingAssignedToStaff(
  row:
    | {
        staff_id?: string | null;
        assigned_staff_ids?: string[] | null;
      }
    | null
    | undefined,
  staffId: string | null | undefined,
): boolean {
  if (!row || staffId == null) return false;
  if (row.staff_id != null && row.staff_id === staffId) return true;
  return Array.isArray(row.assigned_staff_ids) && row.assigned_staff_ids.includes(staffId);
}
