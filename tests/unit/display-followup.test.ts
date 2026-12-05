/**
 * Phase C follow-up (display worker): bookings rows distinguishable,
 * colour-coded status badge, descriptive billing copy, hero illustration
 * unclipped, book summary spaced with provider.
 *
 * The old status presentation was a plain native select: every select
 * computed to the same cream background (#fffdf8, !important, from the
 * base `.que-workspace .workspace-status-select` rule), so no per-status
 * tint could ever show. The status display is now a badge (soft tint +
 * shape/icon + capitalised label); the select beside it is only the
 * "Change status" action. Two distinct bookings can share customer,
 * service, staff, and time (cancel -> re-book the same slot is
 * legitimate), so each row carries its short reference and created time,
 * and cancelled rows are muted/struck, never hidden.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  planBookingsLine,
  planFeatureDescription,
  PLAN_FEATURE_DESCRIPTIONS,
  PLAN_FEATURE_LABELS,
  planStaffLine,
} from "@/lib/plan-features";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

describe("bookings status is a colour-coded badge, not a plain select", () => {
  const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");
  const css = read("src/styles/dashboard-fixes.css");

  it("renders a status badge with a shape/icon and capitalised label per status", () => {
    // The class is built by template literal; the per-status entries live
    // in the STATUS_BADGE map.
    expect(bookings).toContain("workspace-status-badge workspace-status-badge--${booking.status}");
    for (const status of ["pending", "confirmed", "completed", "cancelled", "no_show"]) {
      expect(bookings).toContain(`${status}: { label:`);
    }
    expect(bookings).toContain("workspace-status-badge__icon");
    for (const label of ["Pending", "Confirmed", "Completed", "Cancelled", "No show"]) {
      expect(bookings).toContain(`label: "${label}"`);
    }
  });

  it("keeps a status-change action listing only the next statuses", () => {
    expect(bookings).toContain("Change status");
    expect(bookings).toContain("operatorNextStatuses(booking.status as Status)");
    expect(bookings).toContain("workspace-status-change");
  });

  it("no longer renders the status as a native select showing the current status", () => {
    expect(bookings).not.toContain("workspace-status-select--");
    expect(bookings).not.toContain("value={booking.status}");
  });

  it("gives each badge a design-token soft tint (never flat grey, never colour alone)", () => {
    for (const status of ["pending", "confirmed", "completed", "cancelled", "no-show"]) {
      expect(css).toContain(`.workspace-status-badge--${status}`);
    }
    expect(css).toContain("var(--que-action)");
    expect(css).toContain("var(--que-risk)");
    expect(css).toContain("var(--que-completion)");
    expect(css).toContain("var(--que-failure)");
    // The badge carries a shape/icon element as well as colour.
    expect(css).toContain(".workspace-status-badge__icon");
  });
});

describe("bookings rows are distinguishable, cancelled rows retired not hidden", () => {
  const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");
  const css = read("src/styles/dashboard-fixes.css");

  it("shows a short booking reference and created time on every row", () => {
    expect(bookings).toContain("bookingReference(r.id)");
    // Phase F D2: the created stamp renders in the company timezone,
    // labelled on the page — the reference + created time still render
    // on every row. The label is the one shared human-readable sentence
    // (businessTimezoneSentence), not the raw "Times in {zone}" form.
    expect(bookings).toContain(
      'Booked{" "}\n                    {formatBookedAt(r.created_at, companyTimezone)}',
    );
    // Updated (muse-frontend, 2026-12-02): the inline options object became
    // the formatBookedAt helper - same contract, explicit timezone with a
    // UTC fallback, never the viewer's local zone.
    expect(bookings).toContain('timeZone: timezone ?? "UTC"');
    expect(bookings).toContain("businessTimezoneSentence(companyTimezone)");
    expect(bookings).toContain("workspace-booking-ref");
    // The reference is the first 6 of the id, the form the public
    // confirmation page already shows ("Reference: f3dedd"). Search
    // still indexes the first 8, so an older 8-char reference still
    // matches what the owner types.
    expect(bookings).toContain("slice(0, 6)");
    expect(bookings).toContain("slice(0, 8)");
  });

  it("marks cancelled rows muted/struck in the table, mobile cards, and by-day list", () => {
    expect(bookings).toContain("workspace-booking-row--cancelled");
    expect(bookings).toContain("workspace-booking-mobile-card--cancelled");
    expect(bookings).toContain("workspace-day-booking--cancelled");
    expect(bookings).toContain("workspace-booking-customer");
    expect(css).toContain(".workspace-booking-row--cancelled");
    expect(css).toContain("text-decoration: line-through");
    // Cancelled history stays visible: no hiding, no filtering out.
    expect(bookings).not.toMatch(/status !== "cancelled" &&/);
  });

  it("lets the operator search by booking reference", () => {
    expect(bookings).toContain("booking.id.slice(0, 8)");
  });
});

describe("billing copy is descriptive, never Key: value", () => {
  const billing = read("src/routes/_authenticated/dashboard.billing.tsx");

  it("renders allowances as descriptive lines", () => {
    expect(planBookingsLine(50)).toBe("Up to 50 bookings a month");
    expect(planBookingsLine(5000)).toBe("Up to 5000 bookings a month");
    expect(planBookingsLine(null)).toBe("Unlimited bookings a month");
    expect(planBookingsLine(undefined)).toBe("Unlimited bookings a month");
    expect(planStaffLine(2)).toBe("Up to 2 staff members");
    expect(planStaffLine(null)).toBe("Unlimited staff members");
    expect(billing).toContain("planBookingsLine(p.max_bookings_per_month)");
    expect(billing).toContain("planStaffLine(p.max_staff)");
    expect(billing).not.toContain("Bookings: {");
    expect(billing).not.toContain("Staff: {");
  });

  it("describes every known plan feature in words", () => {
    for (const key of Object.keys(PLAN_FEATURE_LABELS)) {
      const desc = PLAN_FEATURE_DESCRIPTIONS[key];
      expect(desc, `missing description for ${key}`).toBeTruthy();
      expect(desc).not.toContain("_");
      expect(desc!.length).toBeGreaterThan(10);
    }
    expect(planFeatureDescription("ai", true)).toMatch(/booking questions/i);
    expect(planFeatureDescription("page_builder", true)).toMatch(/without (writing )?code/i);
    expect(planFeatureDescription("custom_domain", true)).toMatch(/own web address/i);
    expect(planFeatureDescription("white_label", true)).toMatch(/no QUE branding/i);
  });

  it("falls back to a plain included / not-included line for unknown keys", () => {
    expect(planFeatureDescription("future_feature", true)).toBe("Included in this plan");
    expect(planFeatureDescription("future_feature", false)).toBe("Not included in this plan");
  });

  it("renders feature lines as label plus description, not label colon mark", () => {
    expect(billing).toContain("planFeatureDescription(k, v)");
    expect(billing).toContain("workspace-billing-feature");
    expect(billing).not.toContain("{planFeatureLabel(k)}:");
  });
});

describe("book summary is spaced and names the provider", () => {
  const book = read("src/routes/u.$slug.book.tsx");

  it("shows service, provider, and time with explicit spacing", () => {
    expect(book).toContain('Service:</span>{" "}');
    expect(book).toContain('Provider:</span>{" "}');
    expect(book).toContain("{staffName}");
    expect(book).toContain('When:</span>{" "}');
  });

  it("names the provider on the confirmation line too", () => {
    expect(book).toContain('{staffName ? ` · ${staffName}` : ""}');
  });
});

describe("home hero illustration fits its slot at narrow two-column widths", () => {
  const css = read("src/styles/marketing-v3.css");

  it("lets the demo wrap/stack in the 1025-1200px band where the figure is narrowest", () => {
    expect(css).toContain("@media (min-width: 1025px) and (max-width: 1200px)");
    expect(css).toContain(".mkt-demo .workspace-workline");
    expect(css).toContain("flex-wrap: wrap");
    expect(css).toContain(".mkt-demo .workspace-deck__atlas");
    expect(css).toContain("grid-template-columns: 1fr");
  });
});
