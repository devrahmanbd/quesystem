import { describe, expect, it } from "vitest";
import { bookingSuccessCopy } from "@/lib/booking-success-copy";

/**
 * The public booking success screen must follow the booking's
 * persisted status: in the two-step Core model a public booking is
 * admitted as `pending` and confirmed only when the customer completes
 * the confirmation step. Before this contract the screen rendered a
 * fixed "Confirmed / You're booked." for a `pending` booking.
 */
describe("booking success copy follows the persisted status", () => {
  it("renders the awaiting-confirmation copy for a pending booking", () => {
    const copy = bookingSuccessCopy("pending");
    expect(copy.eyebrow).toBe("Awaiting confirmation");
    expect(copy.heading).toBe("Request received.");
    expect(copy.body).toContain("not confirmed yet");
    expect(copy.eyebrow).not.toBe("Confirmed");
    expect(copy.heading).not.toBe("You're booked.");
  });

  it("includes the formatted confirm deadline when one is supplied", () => {
    const copy = bookingSuccessCopy("pending", "Dec 5, 2026, 9:00 AM");
    expect(copy.body).toContain("before Dec 5, 2026, 9:00 AM");
  });

  it("renders the confirmed copy only for a persisted confirmed status", () => {
    const copy = bookingSuccessCopy("confirmed");
    expect(copy.eyebrow).toBe("Confirmed");
    expect(copy.heading).toBe("You're booked.");
    expect(copy.body).toBeNull();
  });

  it("never claims confirmation without positive evidence", () => {
    for (const status of [null, undefined, "", "cancelled", "no_show"]) {
      const copy = bookingSuccessCopy(status);
      expect(copy.eyebrow).toBe("Awaiting confirmation");
      expect(copy.heading).toBe("Request received.");
    }
  });
});
