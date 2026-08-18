import { test, expect } from "@playwright/test";
import { PASSWORD, TENANT_A, TENANT_B } from "./fixtures/tenants";

/**
 * Phase 13 (TODO-HARDENING.md §13): Tenant Isolation Proof.
 *
 * Verifies that the isolation boundaries (RLS + requireCompanyAccess middleware)
 * hold against authenticated cross-tenant probing.
 */

async function signIn(page: import("@playwright/test").Page, email: string) {
  await page.goto("/auth");
  await page.locator('input[type="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(PASSWORD);
  await page.getByRole("button", { name: /^sign in$/i }).first().click();
  await page.waitForURL((u) => !/\/auth(\?|$)/.test(u.pathname), { timeout: 15_000 }).catch(() => {});
}

test.describe("Cross-Tenant Isolation Proof", () => {
  test("Owner A cannot read Owner B's dashboard data via cross-companyId probing", async ({
    page,
  }) => {
    // 1. Sign in as Owner A
    await signIn(page, TENANT_A.ownerEmail);
    await expect(page).toHaveURL(/\/dashboard/);

    // 2. Resolve Owner B's companyId from seed.
    const BEAM_CO_ID = "00000000-0000-0000-0000-000000000002";

    // 3. Attempt to view Beam Co's settings while logged in as Owner A.
    // requireCompanyAccess throws ForbiddenError (403).
    await page.goto(`/dashboard/settings?companyId=${BEAM_CO_ID}`);
    
    // Expect the page to show "Forbidden" or redirect to a safe state.
    const body = await page.textContent("body");
    expect(body?.toLowerCase()).not.toContain("beam co");
    expect(body?.toLowerCase()).toContain("forbidden");
  });

  test("Public cancel-booking endpoint rejects foreign UUID + email mismatch", async ({
    request,
  }) => {
    // Acme Studio booking UUID (seeded)
    const ACME_BOOKING_ID = "00000000-0000-0000-0000-000000000001";
    
    // Attempt to cancel Acme's booking using a different email (Owner B's email).
    // The RPC cancel_booking_by_customer raises an exception on email mismatch.
    const response = await request.post("/_tanstack", {
      data: {
        action: "cancelPublicBooking", 
        data: {
          bookingId: ACME_BOOKING_ID,
          customerEmail: TENANT_B.ownerEmail,
          reason: "Security Probe"
        }
      }
    });

    expect(response.status()).toBeGreaterThanOrEqual(400);
  });

  test("Management token endpoints are unguessable and isolated", async ({ request }) => {
    const randomToken = "00000000-0000-0000-0000-ffffffffffff";
    const response = await request.get(`/_tanstack?action=getBookingByToken&data={"token":"${randomToken}"}`);
    
    expect(response.status()).toBe(200);
    const json = await response.json();
    expect(json).toBeNull();
  });
});
