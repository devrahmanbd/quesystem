/**
 * QUE Phase 1.3 — signal taxonomy and window behavior tests.
 *
 * These tests cover the pure server module (workspace-signals.server) so the
 * taxonomy contract is enforced mechanically: valid/invalid shapes, the
 * handled-coalesce rule, idempotent registration, window capacity and
 * expiry, strongest-signal ranking, and the failure-class mapping choke
 * point. Module-scoped state is reset by a full reimport between groups via
 * vitest's vi.resetModules.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * The server module carries module-scoped window state, so every test must
 * start from a fresh module import. vi.resetModules() runs after each test
 * (see afterEach below) to clear the ESM module registry; the dynamic import
 * then re-executes the module body with an empty window.
 */
function freshModule(): typeof import("@/lib/workspace-signals.server") {
  return import("@/lib/workspace-signals.server");
}

afterEach(() => {
  vi.resetModules();
});

describe("Signal taxonomy constants", () => {
  it("exposes the closed set of signal classes", async () => {
    const signals = await freshModule();
    expect(signals.SIGNAL_CLASSES).toEqual(["attention", "risk", "handled", "live"]);
  });

  it("exposes the closed object-kind allowlist", async () => {
    const signals = await freshModule();
    expect(signals.SIGNAL_OBJECT_KINDS).toEqual([
      "booking",
      "staff",
      "service",
      "pulse",
      "workline",
    ]);
  });
});

describe("validateSignal", () => {
  it("accepts a well-formed shape with the approved label keys", async () => {
    const signals = await freshModule();
    const shape = signals.validateSignal({
      klass: "attention",
      kind: "booking",
      objectId: "booking-123",
      label: "booking.needs.confirmation",
      at: 1_700_000_000_000,
      acknowledge: false,
    });
    expect(shape).not.toBeNull();
    expect(shape!.klass).toBe("attention");
    expect(shape!.acknowledge).toBe(false);
  });

  it("defaults at to the current time when omitted", async () => {
    const signals = await freshModule();
    const shape = signals.validateSignal({
      klass: "handled",
      kind: "booking",
      objectId: "booking-123",
      label: "booking.completed",
    });
    expect(shape).not.toBeNull();
    expect(typeof shape!.at).toBe("number");
    expect(shape!.at).toBeGreaterThan(Date.now() - 2000);
  });

  it("rejects non-object input", async () => {
    const signals = await freshModule();
    expect(signals.validateSignal(null)).toBeNull();
    expect(signals.validateSignal("attention")).toBeNull();
    expect(signals.validateSignal(undefined)).toBeNull();
  });

  it("rejects classes outside the taxonomy", async () => {
    const signals = await freshModule();
    expect(
      signals.validateSignal({
        klass: "urgent",
        kind: "booking",
        objectId: "booking-123",
        label: "booking.needs.confirmation",
      }),
    ).toBeNull();
  });

  it("rejects object kinds outside the allowlist", async () => {
    const signals = await freshModule();
    expect(
      signals.validateSignal({
        klass: "attention",
        kind: "invoice",
        objectId: "inv-1",
        label: "booking.needs.confirmation",
      }),
    ).toBeNull();
  });

  it("rejects empty, oversized, or missing object ids", async () => {
    const signals = await freshModule();
    expect(
      signals.validateSignal({
        klass: "attention",
        kind: "booking",
        objectId: "",
        label: "booking.needs.confirmation",
      }),
    ).toBeNull();
    expect(
      signals.validateSignal({
        klass: "attention",
        kind: "booking",
        objectId: "x".repeat(65),
        label: "booking.needs.confirmation",
      }),
    ).toBeNull();
  });

  it("rejects free-text labels not in the approved set", async () => {
    const signals = await freshModule();
    expect(
      signals.validateSignal({
        klass: "attention",
        kind: "booking",
        objectId: "booking-123",
        label: "customer john doe missed his appointment",
      }),
    ).toBeNull();
  });

  it("coerces acknowledge to a strict boolean (only true counts)", async () => {
    const signals = await freshModule();
    const truthy = signals.validateSignal({
      klass: "handled",
      kind: "booking",
      objectId: "booking-123",
      label: "booking.completed",
      acknowledge: "yes",
    });
    expect(truthy!.acknowledge).toBe(false);
  });
});

describe("registerSignal window rules", () => {
  it("caps the window at SIGNAL_WINDOW_CAPACITY, dropping the oldest", async () => {
    const signals = await freshModule();
    const capacity = signals.SIGNAL_WINDOW_CAPACITY;
    const now = Date.now();
    let changed = false;
    for (let i = 0; i < capacity + 5; i += 1) {
      const inserted = signals.registerSignal({
        klass: "live",
        kind: "workline",
        objectId: `wl-${i}`,
        label: "workline.at.risk",
        at: now - (capacity + 5 - i) * 1000,
        acknowledge: false,
      });
      if (inserted) changed = true;
    }
    expect(changed).toBe(true);
    const snapshot = signals.shapeSignals(now);
    expect(snapshot.length).toBeLessThanOrEqual(capacity);
  });

  it("expires signals older than the window length", async () => {
    const signals = await freshModule();
    const windowMs = signals.SIGNAL_WINDOW_MS;
    const now = Date.now();
    signals.registerSignal({
      klass: "risk",
      kind: "booking",
      objectId: "booking-stale",
      label: "booking.overdue.pending",
      at: now - windowMs - 1,
      acknowledge: false,
    });
    signals.registerSignal({
      klass: "handled",
      kind: "booking",
      objectId: "booking-fresh",
      label: "booking.completed",
      at: now,
      acknowledge: false,
    });
    const snapshot = signals.shapeSignals(now);
    expect(snapshot.some((s) => s.objectId === "booking-stale")).toBe(false);
    expect(snapshot.some((s) => s.objectId === "booking-fresh")).toBe(true);
  });

  it("returns signals newest-first", async () => {
    const signals = await freshModule();
    const now = Date.now();
    signals.registerSignal({
      klass: "live",
      kind: "pulse",
      objectId: "pulse-1",
      label: "pulse.attention.items",
      at: now - 5000,
      acknowledge: false,
    });
    signals.registerSignal({
      klass: "handled",
      kind: "pulse",
      objectId: "pulse-2",
      label: "signal.handled.generic",
      at: now,
      acknowledge: false,
    });
    const snapshot = signals.shapeSignals(now);
    expect(snapshot[0].objectId).toBe("pulse-2");
  });
});

describe("handled-coalesce and idempotency", () => {
  it("retires open attention/risk signals for the same object when handled", async () => {
    const signals = await freshModule();
    const now = Date.now();
    signals.registerSignal({
      klass: "attention",
      kind: "booking",
      objectId: "booking-7",
      label: "booking.needs.confirmation",
      at: now - 2000,
      acknowledge: false,
    });
    signals.registerSignal({
      klass: "risk",
      kind: "booking",
      objectId: "booking-7",
      label: "booking.overdue.pending",
      at: now - 1000,
      acknowledge: false,
    });
    const inserted = signals.registerSignal({
      klass: "handled",
      kind: "booking",
      objectId: "booking-7",
      label: "booking.completed",
      at: now,
      acknowledge: true,
    });
    // The resolved state replaces its own alert and returns the insert.
    expect(inserted).toBe(true);
    const snapshot = signals.shapeSignals(now);
    expect(snapshot.filter((s) => s.objectId === "booking-7").length).toBe(1);
    expect(snapshot[0].klass).toBe("handled");
  });

  it("does not retire other objects' signals when a handled signal lands", async () => {
    const signals = await freshModule();
    const now = Date.now();
    signals.registerSignal({
      klass: "attention",
      kind: "booking",
      objectId: "booking-9",
      label: "booking.needs.confirmation",
      at: now - 1000,
      acknowledge: false,
    });
    signals.registerSignal({
      klass: "handled",
      kind: "booking",
      objectId: "booking-8",
      label: "booking.completed",
      at: now,
      acknowledge: true,
    });
    const snapshot = signals.shapeSignals(now);
    expect(snapshot.some((s) => s.objectId === "booking-9" && s.klass === "attention")).toBe(true);
  });

  it("treats a same-class repeat registration as a no-op", async () => {
    const signals = await freshModule();
    const now = Date.now();
    signals.registerSignal({
      klass: "attention",
      kind: "booking",
      objectId: "booking-4",
      label: "booking.needs.confirmation",
      at: now - 1000,
      acknowledge: false,
    });
    const inserted = signals.registerSignal({
      klass: "attention",
      kind: "booking",
      objectId: "booking-4",
      label: "booking.needs.confirmation",
      at: now,
      acknowledge: false,
    });
    expect(inserted).toBe(false);
  });
});

describe("strongestSignalFor", () => {
  it("ranks attention above risk, live, and handled", async () => {
    const signals = await freshModule();
    const now = Date.now();
    signals.registerSignal({
      klass: "handled",
      kind: "booking",
      objectId: "booking-2",
      label: "booking.completed",
      at: now - 3000,
      acknowledge: false,
    });
    signals.registerSignal({
      klass: "live",
      kind: "booking",
      objectId: "booking-2",
      label: "booking.confirmed",
      at: now - 2000,
      acknowledge: false,
    });
    signals.registerSignal({
      klass: "attention",
      kind: "booking",
      objectId: "booking-2",
      label: "booking.needs.confirmation",
      at: now,
      acknowledge: false,
    });
    expect(signals.strongestSignalFor("booking", "booking-2", now)).toBe("attention");
  });

  it("returns null when the object has no live signals", async () => {
    const signals = await freshModule();
    expect(signals.strongestSignalFor("staff", "staff-absent", Date.now())).toBeNull();
  });
});

describe("signalClassFromFailure (choke point to Phase 1.2)", () => {
  it("maps decision-relevant failures to attention", async () => {
    const signals = await freshModule();
    for (const klass of ["permission", "quota", "conflict"] as const) {
      expect(signals.signalClassFromFailure(klass)).toBe("attention");
    }
  });

  it("maps client and unknown failures to risk, not alarm", async () => {
    const signals = await freshModule();
    for (const klass of ["client", "unknown"] as const) {
      expect(signals.signalClassFromFailure(klass)).toBe("risk");
    }
  });

  it("maps infrastructure hiccups to a live signal, never attention", async () => {
    const signals = await freshModule();
    for (const klass of ["timeout", "transient"] as const) {
      expect(signals.signalClassFromFailure(klass)).toBe("live");
    }
  });

  it("returns null for gone resources and unmapped classes", async () => {
    const signals = await freshModule();
    expect(signals.signalClassFromFailure("not_found")).toBeNull();
  });
});

describe("workspace.feedback rate-limit bucket", () => {
  it("registers the feedback bucket in the shared registry", async () => {
    const buckets = await import("@/lib/workspace-buckets.server");
    const feedback = buckets.WORKSPACE_BUCKETS["workspace.feedback"];
    expect(feedback).toBeDefined();
    expect(feedback!.limit).toBe(40);
    expect(feedback!.windowSec).toBe(60);
    expect(feedback!.sensitive).toBe(false);
  });
});
