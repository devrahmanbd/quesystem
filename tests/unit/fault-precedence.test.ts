/**
 * FS-1 fault-precedence table (docs/fault-precedence.md) — the pure
 * TypeScript half of the contract.
 *
 * The SQL precedence pairs (two faults apply, one wins) are proven
 * against a disposable database in
 * tests/security/fault-precedence.local.sql. This file pins the pure
 * logic the server functions use to translate those RPC faults for
 * clients: the two failure classifiers and the operator transition
 * graph that mirrors migration 20261125052000 §7. Every test names its
 * table surface/row. Where a table message has no dedicated class,
 * the observed mapping is pinned as-is (never "fixed" here).
 */
import { describe, expect, it } from "vitest";
import {
  classifyBookingLifecycleFailure,
  isOperatorTransition,
  operatorNextStatuses,
} from "../../src/lib/booking-lifecycle";
import {
  canAuthorizedOperatorCancelBooking,
  classifyBookingCancellationFailure,
} from "../../src/lib/booking-cancellation";

describe("FS-1 Surface 3b — operator transition error contract (bookings.functions wrapper tokens)", () => {
  it("row 8: version conflict (40001) classifies as conflict", () => {
    expect(classifyBookingLifecycleFailure("BOOKING_VERSION_CONFLICT")).toBe("conflict");
  });

  it("rows 5-6: forbidden (42501) classifies as forbidden", () => {
    expect(classifyBookingLifecycleFailure("BOOKING_TRANSITION_FORBIDDEN")).toBe("forbidden");
  });

  it("rows 2/3/9: invalid requests (22023) classify as invalid", () => {
    expect(classifyBookingLifecycleFailure("BOOKING_TRANSITION_INVALID")).toBe("invalid");
  });

  it("operations unavailable classifies as unavailable", () => {
    expect(classifyBookingLifecycleFailure("BOOKING_OPERATIONS_UNAVAILABLE")).toBe(
      "unavailable",
    );
  });

  it("missing or unrecognized messages classify as unknown (never guessed)", () => {
    expect(classifyBookingLifecycleFailure(undefined)).toBe("unknown");
    expect(classifyBookingLifecycleFailure("connection reset by peer")).toBe("unknown");
  });
});

describe("FS-1 Surface 3b row 9 — the operator transition graph mirrors migration 20261125052000 §7", () => {
  it("pending may only confirm; cancellation is NOT a generic transition (row 2)", () => {
    expect(operatorNextStatuses("pending")).toEqual(["confirmed"]);
    expect(isOperatorTransition("pending", "cancelled")).toBe(false);
    expect(isOperatorTransition("pending", "completed")).toBe(false);
  });

  it("confirmed may complete or no-show, nothing else", () => {
    expect(operatorNextStatuses("confirmed")).toEqual(["completed", "no_show"]);
    expect(isOperatorTransition("confirmed", "confirmed")).toBe(false);
    expect(isOperatorTransition("confirmed", "pending")).toBe(false);
  });

  it("terminal states have no operator transitions", () => {
    expect(operatorNextStatuses("completed")).toEqual([]);
    expect(operatorNextStatuses("cancelled")).toEqual([]);
    expect(operatorNextStatuses("no_show")).toEqual([]);
  });
});

describe("FS-1 Surface 4a — operator cancel error contract (dedicated command messages)", () => {
  it("row 6: version and operation conflicts (PT409; 40001 legacy) classify as conflict", () => {
    expect(classifyBookingCancellationFailure("booking_cancellation_version_conflict")).toBe(
      "conflict",
    );
    expect(classifyBookingCancellationFailure("booking_cancellation_operation_conflict")).toBe(
      "conflict",
    );
    expect(classifyBookingCancellationFailure("40001")).toBe("conflict");
    expect(classifyBookingCancellationFailure("PT409")).toBe("conflict");
  });

  it("rows 1/4: unauthenticated (28000) and forbidden (42501) classify as forbidden", () => {
    expect(classifyBookingCancellationFailure("booking_cancellation_unauthenticated")).toBe(
      "forbidden",
    );
    expect(classifyBookingCancellationFailure("booking_cancellation_forbidden")).toBe("forbidden");
    expect(classifyBookingCancellationFailure("42501")).toBe("forbidden");
    expect(classifyBookingCancellationFailure("28000")).toBe("forbidden");
  });

  it("rows 2/7: invalid requests (22023) classify as invalid", () => {
    expect(classifyBookingCancellationFailure("booking_cancellation_invalid")).toBe("invalid");
    expect(classifyBookingCancellationFailure("22023")).toBe("invalid");
  });

  it("rows 3/8/9 observed mapping: not-found (P0002), inconsistent work, and missing delivery control have no dedicated class and classify as unavailable", () => {
    expect(classifyBookingCancellationFailure("booking_cancellation_not_found")).toBe(
      "unavailable",
    );
    expect(classifyBookingCancellationFailure("booking_cancellation_work_inconsistent")).toBe(
      "unavailable",
    );
    expect(
      classifyBookingCancellationFailure("booking_cancellation_delivery_control_missing"),
    ).toBe("unavailable");
    expect(classifyBookingCancellationFailure(undefined)).toBe("unavailable");
  });

  it("classifier-internal precedence: conflict is checked before forbidden, forbidden before invalid", () => {
    expect(
      classifyBookingCancellationFailure(
        "booking_cancellation_invalid after booking_cancellation_forbidden",
      ),
    ).toBe("forbidden");
    expect(
      classifyBookingCancellationFailure(
        "booking_cancellation_forbidden after booking_cancellation_version_conflict",
      ),
    ).toBe("conflict");
  });

  it("row 7 TS mirror: only pending and confirmed are operator-cancellable", () => {
    expect(canAuthorizedOperatorCancelBooking("pending")).toBe(true);
    expect(canAuthorizedOperatorCancelBooking("confirmed")).toBe(true);
    expect(canAuthorizedOperatorCancelBooking("completed")).toBe(false);
    expect(canAuthorizedOperatorCancelBooking("cancelled")).toBe(false);
    expect(canAuthorizedOperatorCancelBooking("no_show")).toBe(false);
  });
});
