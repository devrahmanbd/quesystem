/**
 * FS-7 property round 1 — idempotency fingerprint semantics.
 *
 * Pins the IMPLEMENTED semantics of normalizeFingerprintPhone /
 * isSameBookingFingerprint (src/lib/booking.functions.ts), which the
 * FS-1 table (docs/fault-precedence.md, Surface 1 R11) depends on:
 * "" ≡ NULL phones, case-insensitive email, instant-equality for the
 * scheduled time, party_size NULL ≡ 1. The function does NOT strip
 * punctuation or country codes from phones — that proposal idea was
 * not implemented and is deliberately not pinned here.
 *
 * Known edge (defect D-1 in the table): the SQL replay comparison in
 * migration 20261125050000 uses raw IS DISTINCT FROM and does not
 * share the "" ≡ NULL equivalence proven here for the TS layer.
 */
import { describe, expect, it } from "vitest";
import {
  isSameBookingFingerprint,
  normalizeFingerprintPhone,
  type IdempotencyReplayRow,
  type IdempotencyRequestIdentity,
} from "@/lib/booking.functions";
import { checkProperty, genInt, genOneOf, genOptional } from "./property-harness";

const PHONES: readonly (string | null | undefined)[] = [
  null,
  undefined,
  "",
  "+12125550134",
  "5550134",
  "  ",
  "+1 (212) 555-0134",
];

const phoneGen = genOneOf(PHONES);

const rowGen = (rand: () => number): IdempotencyReplayRow => ({
  service_id: "svc-fp",
  scheduled_at: new Date(1_800_000_000_000 + genInt(0, 10_000)(rand) * 60_000).toISOString(),
  party_size: genOptional(genInt(1, 8))(rand) ?? null,
  customer_name: genOneOf(["Ann Example", "Bob Example", null])(rand),
  customer_email: genOneOf(["ann@example.invalid", "BOB@EXAMPLE.INVALID", null])(rand),
  customer_phone: phoneGen(rand) ?? null,
});

const toRequest = (row: IdempotencyReplayRow): IdempotencyRequestIdentity => ({
  serviceId: row.service_id,
  scheduledAt: row.scheduled_at,
  partySize: row.party_size,
  customerName: row.customer_name,
  customerEmail: row.customer_email,
  customerPhone: row.customer_phone,
});

describe("normalizeFingerprintPhone properties", () => {
  it("is idempotent", () => {
    checkProperty("phone-normalize-idempotent", phoneGen, 300, 11, (phone) => {
      const once = normalizeFingerprintPhone(phone);
      expect(normalizeFingerprintPhone(once)).toBe(once);
    });
  });

  it("returns null exactly for null, undefined, and the empty string", () => {
    checkProperty("phone-normalize-null-iff-empty", phoneGen, 300, 12, (phone) => {
      expect(normalizeFingerprintPhone(phone) === null).toBe(
        phone === null || phone === undefined || phone === "",
      );
    });
  });

  it("is the identity for every non-empty string (no stripping is implemented)", () => {
    checkProperty("phone-normalize-identity", phoneGen, 300, 13, (phone) => {
      if (phone) expect(normalizeFingerprintPhone(phone)).toBe(phone);
    });
  });
});

describe("isSameBookingFingerprint properties", () => {
  it("is reflexive: a row matches the request built from itself", () => {
    checkProperty("fingerprint-reflexive", rowGen, 300, 21, (row) => {
      expect(isSameBookingFingerprint(row, toRequest(row))).toBe(true);
    });
  });

  it("treats '', null, and undefined phones as equivalent", () => {
    checkProperty("fingerprint-phone-empty-equivalence", rowGen, 300, 22, (row) => {
      for (const phone of ["", null, undefined] as const) {
        const request = { ...toRequest(row), customerPhone: phone };
        const stored = { ...row, customer_phone: phone ?? null };
        expect(isSameBookingFingerprint(stored, request)).toBe(true);
      }
    });
  });

  it("compares email case-insensitively", () => {
    checkProperty("fingerprint-email-case", rowGen, 300, 23, (row) => {
      if (!row.customer_email) return;
      const request = { ...toRequest(row), customerEmail: row.customer_email.toUpperCase() };
      expect(isSameBookingFingerprint(row, request)).toBe(true);
    });
  });

  it("compares the scheduled time as an instant, not a string", () => {
    checkProperty("fingerprint-instant-equality", rowGen, 300, 24, (row) => {
      const instant = new Date(row.scheduled_at);
      const request = { ...toRequest(row), scheduledAt: instant.toISOString() };
      expect(isSameBookingFingerprint(row, request)).toBe(true);
      // The same instant written with a +00:00 offset instead of Z.
      const offsetForm = instant.toISOString().replace("Z", "+00:00");
      expect(isSameBookingFingerprint(row, { ...request, scheduledAt: offsetForm })).toBe(true);
      // One minute later is a different booking.
      const later = new Date(instant.getTime() + 60_000).toISOString();
      expect(isSameBookingFingerprint(row, { ...request, scheduledAt: later })).toBe(false);
    });
  });

  it("treats party_size null as 1, and only as 1", () => {
    checkProperty("fingerprint-party-null-is-one", rowGen, 300, 25, (row) => {
      const stored = { ...row, party_size: null };
      expect(isSameBookingFingerprint(stored, { ...toRequest(row), partySize: 1 })).toBe(true);
      expect(isSameBookingFingerprint(stored, { ...toRequest(row), partySize: undefined })).toBe(
        true,
      );
      expect(isSameBookingFingerprint(stored, { ...toRequest(row), partySize: 2 })).toBe(false);
    });
  });

  it("compares customer name exactly (case-sensitive, unlike email)", () => {
    checkProperty("fingerprint-name-exact", rowGen, 300, 26, (row) => {
      if (!row.customer_name) return;
      const request = { ...toRequest(row), customerName: row.customer_name.toLowerCase() };
      expect(isSameBookingFingerprint(row, request)).toBe(
        row.customer_name === row.customer_name.toLowerCase(),
      );
    });
  });

  it("rejects a different service", () => {
    checkProperty("fingerprint-service-mismatch", rowGen, 300, 27, (row) => {
      const request = { ...toRequest(row), serviceId: "svc-other" };
      expect(isSameBookingFingerprint(row, request)).toBe(false);
    });
  });
});
