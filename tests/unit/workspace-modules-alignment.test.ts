import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Module alignment pins — Step 4 (2026-11-22 workspace redesign).
 *
 * - Payments: the commission claim contradicted the product definition
 *   (flat subscription, no take-rate); Stripe is parked, so connect actions
 *   are disabled until it is re-enabled.
 * - Locations: honest empty state, now under the shared module header.
 * - Bookings: the Recovery queue left the rail but stays reachable from the
 *   work it belongs to.
 * - Profile (Settings): the setup section links the live-but-unlisted
 *   routes, so none of them is orphaned behind a direct URL.
 */

function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), "utf8");
}

describe("payments honesty", () => {
  const page = read("src/routes/_authenticated/dashboard.payments.tsx");

  it("never claims a per-transaction commission", () => {
    expect(page).not.toContain("small commission");
    expect(page).not.toContain("Commission invoiced separately");
    expect(page).not.toContain("Automatic commission split");
    expect(page).toContain("no per-booking fee");
    expect(page).toContain("no commission on your own customers");
  });

  it("parks connect actions while Stripe is parked, keeps disconnect working", () => {
    expect(page).toContain("PAYMENTS_PARKED");
    expect(page).toContain("Payments are paused");
    expect(page).toContain("disabled={PAYMENTS_PARKED");
    expect(page).toContain("Disconnect");
  });

  it("never claims payments work through the booking flow while parked", () => {
    expect(page).not.toContain("Customers can pay you through the booking flow");
    expect(page).toContain("disabled and no\n      customer payment can be collected");
  });
});

describe("locations honesty", () => {
  const page = read("src/routes/_authenticated/dashboard.locations.tsx");

  it("uses the shared module header and keeps the honest empty state", () => {
    expect(page).toContain("BusinessModuleHeader");
    expect(page).toContain("No locations yet");
    expect(page).toContain("No matching locations");
    expect(page).toContain("canManage = isOwner");
    expect(page).toContain("isActive: input.isActive");
  });
});

describe("bookings keeps recovery reachable", () => {
  const page = read("src/routes/_authenticated/dashboard.bookings.tsx");

  it("links the recovery queue contextually from the bookings header", () => {
    expect(page).toContain('to="/dashboard/recovery"');
    expect(page).toContain("Recovery queue");
  });
});

describe("customers booking-page link", () => {
  const page = read("src/routes/_authenticated/dashboard.customers.tsx");

  it("passes the book route's required search params (TS2741 regression)", () => {
    expect(page).toContain('to="/u/$slug/book"');
    expect(page).toContain("search={{ embed: undefined, publication: undefined }}");
  });
});

describe("settings setup links", () => {
  const page = read("src/routes/_authenticated/dashboard.profile.tsx");

  it("links the live-but-unlisted routes from workspace setup", () => {
    expect(page).toContain("Workspace setup");
    for (const path of [
      "/dashboard/services",
      "/dashboard/staff",
      "/dashboard/locations",
      "/dashboard/content",
      "/dashboard/payments",
      "/dashboard/integrations",
      "/dashboard/analytics",
    ]) {
      expect(page).toContain(`to: "${path}"`);
    }
  });

  it("does not link gated or broken routes directly from workspace setup", () => {
    // The Content hub owns the sub-routes and states each one's release
    // posture; most are registry-gated and /dashboard/pages fails to load
    // on staging, so setup links the hub instead of the dead ends.
    // /dashboard/developers is likewise registry-gated (developer_keys
    // is source-visible-unreleased), so it is not linked here either.
    for (const path of [
      "/dashboard/cms",
      "/dashboard/pages",
      "/dashboard/forms",
      "/dashboard/newsletter",
      "/dashboard/embed",
      "/dashboard/developers",
    ]) {
      expect(page).not.toContain(`to: "${path}"`);
    }
  });
});
