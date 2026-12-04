/**
 * Success-screen copy for the public booking flow.
 *
 * The copy follows the booking's PERSISTED status, never a fixed
 * string: in the Core two-step model (Book -> Confirm -> Remind ->
 * Attend) a public booking is admitted as `pending` and is only
 * confirmed once the customer completes the confirmation step. The
 * screen may say "Confirmed" solely on positive evidence — a
 * persisted status of `confirmed`. Every other state (pending, or an
 * unknown status the client could not read back) renders the
 * awaiting-confirmation copy: the request was received, the time is
 * held while the customer confirms, and the appointment is not
 * confirmed yet.
 */
export interface BookingSuccessCopy {
  eyebrow: string;
  heading: string;
  body: string | null;
}

export function bookingSuccessCopy(
  status: string | null | undefined,
  formattedConfirmDeadline?: string | null,
): BookingSuccessCopy {
  if (status === "confirmed") {
    return { eyebrow: "Confirmed", heading: "You're booked.", body: null };
  }
  const deadline = formattedConfirmDeadline
    ? ` before ${formattedConfirmDeadline}`
    : "";
  return {
    eyebrow: "Awaiting confirmation",
    heading: "Request received.",
    body:
      "This appointment is not confirmed yet. The time is held for you while " +
      "you confirm — the business will send you a confirmation link; please " +
      `complete that step${deadline} so your spot is secured.`,
  };
}
