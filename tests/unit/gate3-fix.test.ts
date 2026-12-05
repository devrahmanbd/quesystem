/**
 * Gate-3 fix round (2026-11-25) — regression tests for the two live
 * defects the release gate found in the merged customer code, plus the
 * phone ""-vs-NULL idempotency-fingerprint edge.
 *
 * Defect 1: `listMyCustomerBookings` selected a non-existent top-level
 * `bookings.duration_minutes` column (duration lives on `services`), so
 * the call errored live. The select now takes the duration from the
 * service join and flattens it onto the returned row.
 * Defect 2: the verified-email gating read a claim from the GoTrue JWT
 * that the token never carries, so G3 auto-link, the bind backfill, the
 * email-branch lookups, and reviewable bookings were all dead live.
 * Verification is now resolved from the user record (`email_confirmed_at`).
 * Latent: the TS idempotency fingerprint compared phone strictly, but the
 * DB stores "" as NULL (NULLIF), so a retry sending `customerPhone: ""`
 * failed the fingerprint.
 *
 * Pure-function tests where possible; source probes where the
 * createServerFn handler is not unit-runnable (same convention as
 * customers-module-gaps.test.ts). They never touch a live database.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { flattenMyCustomerBookingRow, MY_CUSTOMER_BOOKINGS_SELECT } from "@/lib/customer.functions";
import { isSameBookingFingerprint, normalizeFingerprintPhone } from "@/lib/booking.functions";
import { resolveVerifiedEmail } from "@/lib/verified-email";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

describe("Defect 1 — listMyCustomerBookings select", () => {
  it("has no top-level duration_minutes column; the only one is the service join's", () => {
    const matches = [...MY_CUSTOMER_BOOKINGS_SELECT.matchAll(/duration_minutes/g)];
    expect(matches).toHaveLength(1);
    expect(MY_CUSTOMER_BOOKINGS_SELECT).toContain("service:services(name, duration_minutes)");
  });

  it("the handler uses the pinned select const, not the old broken literal", () => {
    const source = read("src/lib/customer.functions.ts");
    expect(source).toContain(".select(MY_CUSTOMER_BOOKINGS_SELECT)");
    expect(source).not.toContain('"id, scheduled_at, duration_minutes, status');
  });

  it("flattenMyCustomerBookingRow takes the duration from the service join", () => {
    const base = {
      id: "b1",
      scheduled_at: "2026-11-28T14:00:00.000Z",
      status: "confirmed",
      notes: null,
      customer_name: "Mara Haddad",
      customer_email: "mara@example.com",
      company: { name: "Acme", slug: "acme-studio" },
      staff: { display_name: "Rachel Kim" },
    };
    expect(
      flattenMyCustomerBookingRow({
        ...base,
        service: { name: "Consultation", duration_minutes: 30 },
      }).duration_minutes,
    ).toBe(30);
    expect(
      flattenMyCustomerBookingRow({
        ...base,
        service: { name: "Consultation", duration_minutes: null },
      }).duration_minutes,
    ).toBeNull();
    expect(flattenMyCustomerBookingRow({ ...base, service: null }).duration_minutes).toBeNull();
    const row = flattenMyCustomerBookingRow({
      ...base,
      service: { name: "Consultation", duration_minutes: 45 },
    });
    expect(row.id).toBe("b1");
    expect(row.service?.name).toBe("Consultation");
  });
});

describe("Defect 2 — verified email comes from the user record", () => {
  function mockSupabase(
    user: { email?: string | null; email_confirmed_at?: string | null } | null,
    opts?: { error?: unknown; throws?: boolean },
  ) {
    return {
      auth: {
        getUser: async () => {
          if (opts?.throws) throw new Error("network down");
          if (opts?.error) return { data: { user: null }, error: opts.error };
          return { data: { user }, error: null };
        },
      },
    };
  }

  it("confirmed user → verified, with the user record's email", async () => {
    const result = await resolveVerifiedEmail(
      mockSupabase({ email: "mara@example.com", email_confirmed_at: "2026-11-16T20:37:59Z" }),
      "mara@example.com",
    );
    expect(result).toEqual({ email: "mara@example.com", emailVerified: true });
  });

  it("unconfirmed user → not verified", async () => {
    const result = await resolveVerifiedEmail(
      mockSupabase({ email: "mara@example.com", email_confirmed_at: null }),
      "mara@example.com",
    );
    expect(result).toEqual({ email: "mara@example.com", emailVerified: false });
  });

  it("getUser error → fail closed (not verified), claims email kept as fallback", async () => {
    const result = await resolveVerifiedEmail(
      mockSupabase(null, { error: new Error("bad token") }),
      "mara@example.com",
    );
    expect(result).toEqual({ email: "mara@example.com", emailVerified: false });
  });

  it("getUser throws → fail closed, no throw to the caller", async () => {
    const result = await resolveVerifiedEmail(
      mockSupabase(null, { throws: true }),
      "mara@example.com",
    );
    expect(result).toEqual({ email: "mara@example.com", emailVerified: false });
  });

  it("no user and no claims email → null email, not verified", async () => {
    const result = await resolveVerifiedEmail(mockSupabase(null), null);
    expect(result).toEqual({ email: null, emailVerified: false });
  });

  it("the user record's email wins over a stale claims email", async () => {
    const result = await resolveVerifiedEmail(
      mockSupabase({ email: "new@example.com", email_confirmed_at: "2026-11-16T20:37:59Z" }),
      "old@example.com",
    );
    expect(result).toEqual({ email: "new@example.com", emailVerified: true });
  });

  it("no customer/booking/persona/review function reads a verified-email JWT claim", () => {
    for (const rel of [
      "src/lib/customer.functions.ts",
      "src/lib/booking.functions.ts",
      "src/lib/persona-context.functions.ts",
      "src/lib/reviews.functions.ts",
    ]) {
      expect(read(rel)).not.toContain("email_verified");
    }
  });

  it("all four call sites resolve verification from the user record", () => {
    for (const rel of [
      "src/lib/customer.functions.ts",
      "src/lib/booking.functions.ts",
      "src/lib/persona-context.functions.ts",
      "src/lib/reviews.functions.ts",
    ]) {
      expect(read(rel)).toContain("resolveVerifiedEmail");
    }
  });
});

describe('Latent — phone "" vs NULL in the idempotency fingerprint', () => {
  it('normalizeFingerprintPhone treats "" and NULL as the same (no phone)', () => {
    expect(normalizeFingerprintPhone("")).toBeNull();
    expect(normalizeFingerprintPhone(null)).toBeNull();
    expect(normalizeFingerprintPhone(undefined)).toBeNull();
    expect(normalizeFingerprintPhone("+15550100")).toBe("+15550100");
  });

  const baseReplay = {
    service_id: "svc-1",
    scheduled_at: "2026-12-18T10:00:00.000Z",
    party_size: 1,
    customer_name: "Mara Haddad",
    customer_email: "mara@example.com",
    customer_phone: "+15550100",
  };
  const baseRequest = {
    serviceId: "svc-1",
    scheduledAt: "2026-12-18T10:00:00.000Z",
    partySize: 1,
    customerName: "Mara Haddad",
    customerEmail: "mara@example.com",
    customerPhone: "+15550100",
  };

  it("identical fingerprint matches", () => {
    expect(isSameBookingFingerprint(baseReplay, baseRequest)).toBe(true);
  });

  it('stored NULL phone matches a retry sending ""', () => {
    expect(
      isSameBookingFingerprint(
        { ...baseReplay, customer_phone: null },
        { ...baseRequest, customerPhone: "" },
      ),
    ).toBe(true);
    expect(
      isSameBookingFingerprint(
        { ...baseReplay, customer_phone: "" },
        { ...baseRequest, customerPhone: null },
      ),
    ).toBe(true);
    expect(
      isSameBookingFingerprint(
        { ...baseReplay, customer_phone: null },
        { ...baseRequest, customerPhone: null },
      ),
    ).toBe(true);
  });

  it("a real phone does not match no phone", () => {
    expect(
      isSameBookingFingerprint(
        { ...baseReplay, customer_phone: "+15550100" },
        { ...baseRequest, customerPhone: "" },
      ),
    ).toBe(false);
    expect(
      isSameBookingFingerprint(
        { ...baseReplay, customer_phone: null },
        { ...baseRequest, customerPhone: "+15550100" },
      ),
    ).toBe(false);
    expect(
      isSameBookingFingerprint(
        { ...baseReplay, customer_phone: "+15550100" },
        { ...baseRequest, customerPhone: "+15550200" },
      ),
    ).toBe(false);
  });

  it("any other fingerprint field differing does not match", () => {
    expect(isSameBookingFingerprint({ ...baseReplay, service_id: "svc-2" }, baseRequest)).toBe(
      false,
    );
    expect(
      isSameBookingFingerprint(
        { ...baseReplay, scheduled_at: "2026-12-18T11:00:00.000Z" },
        baseRequest,
      ),
    ).toBe(false);
    expect(isSameBookingFingerprint({ ...baseReplay, party_size: 2 }, baseRequest)).toBe(false);
    expect(
      isSameBookingFingerprint({ ...baseReplay, customer_name: "Ruth Alvarez" }, baseRequest),
    ).toBe(false);
    expect(
      isSameBookingFingerprint({ ...baseReplay, customer_email: "ruth@example.com" }, baseRequest),
    ).toBe(false);
  });

  it("email matches case-insensitively; party size defaults to 1 on both sides", () => {
    expect(
      isSameBookingFingerprint(
        { ...baseReplay, customer_email: "MARA@EXAMPLE.COM" },
        { ...baseRequest, customerEmail: "mara@example.com" },
      ),
    ).toBe(true);
    expect(
      isSameBookingFingerprint(
        { ...baseReplay, party_size: null },
        { ...baseRequest, partySize: undefined },
      ),
    ).toBe(true);
  });
});
