/**
 * Post-admission booking state readback for the public booking flow.
 *
 * Kept out of `booking.functions.ts` on purpose: the admission-hardening
 * invariant (tests/unit/admission-hardening.test.ts, A9) requires the
 * booking-creation module to contain no direct service-role access —
 * creation goes through the admission RPC only. Reading the persisted
 * row back AFTER admission is a separate concern and lives here.
 *
 * The admission RPC returns only id + scheduled_at; its insert is
 * unconditionally `pending`, but an idempotency-replayed booking may
 * have moved on since (confirmed, or even cancelled), so the public
 * success copy must be driven by the persisted row, never assumed.
 * Service-role read: the caller's own client cannot necessarily
 * re-read the row under RLS. Returns null when the row cannot be
 * read — a fresh admission then falls back to the admission contract
 * (status `pending`, the computed deadline), and a replay returns no
 * status, which the client renders as not-yet-confirmed.
 */
export async function readAdmittedBookingState(
  bookingId: string,
): Promise<{ status: string; confirm_deadline: string | null } | null> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("bookings")
      .select("status, confirm_deadline")
      .eq("id", bookingId)
      .maybeSingle();
    if (!data) return null;
    return {
      status: (data as { status: string }).status,
      confirm_deadline: (data as { confirm_deadline: string | null }).confirm_deadline,
    };
  } catch {
    return null;
  }
}
