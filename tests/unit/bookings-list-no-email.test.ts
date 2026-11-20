/**
 * Phase C follow-up-4 (Worker B, display): no customer email in any bookings
 * list row.
 *
 * Follow-up-3 replaced the seed test address with maya.chen@example.com,
 * but Maya Chen's row still rendered it — the only row showing an email —
 * so it still read as a leak. List rows now show the customer name (and
 * the phone, when one exists) only; the email stays in the data and in
 * search, and the business can see it on the booking detail.
 *
 * Surfaces in src/routes/_authenticated/dashboard.bookings.tsx:
 * desktop table, mobile card, by-day list (the by-day list never rendered
 * an email; the pin below covers all three by construction).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

describe("bookings list rows never render a customer email", () => {
  const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");

  it("renders no customer_email from any row (table, mobile card, by-day)", () => {
    // The only remaining customer_email reference is the search index:
    // searching by email still works, but nothing renders it.
    const occurrences = bookings.match(/customer_email/g) ?? [];
    expect(occurrences).toHaveLength(1);
    expect(bookings).toContain("booking.customer_email,");
    expect(bookings).not.toContain("r.customer_email");
  });

  it("mobile card contact line is phone-only", () => {
    expect(bookings).toContain('{r.customer_phone || "Contact unavailable"}');
    expect(bookings).not.toContain('r.customer_email || r.customer_phone || "Contact unavailable"');
  });

  it("desktop table customer cell is phone-only", () => {
    expect(bookings).toContain("{r.customer_phone || \"\"}");
    expect(bookings).not.toContain("{r.customer_email || r.customer_phone || \"\"}");
  });

  it("still shows the customer name and the booking reference in every row", () => {
    expect(bookings).toContain("workspace-booking-customer");
    expect(bookings).toContain("bookingReference(r.id)");
  });
});
