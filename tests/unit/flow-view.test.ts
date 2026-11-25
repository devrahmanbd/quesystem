/**
 * Phase 5.2 static audit — the Staff Flow View contract.
 *
 * Mirrors the Phase 4.x/5.1 audit pattern: these tests are **build-failing
 * regressions**, not behaviour tests. They read the actual source files and
 * the exported contract, and any drift between the contract, the server
 * functions, the flow-view component, the stylesheet, and TODO.md §5.2 fails
 * the build here. Positive and negative probes are both used — every rule
 * is tested in both directions so a silently relaxed invariant cannot pass.
 *
 * The suite intentionally never imports the component tree: React 19 /
 * TanStack Start components are audited by source text and by the pure
 * helpers in `src/lib/flow-view.ts`, which stay deterministic.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  availabilityKindForToday,
  boundedFlowQueue,
  deriveFlowLead,
  FLOW_AVAILABILITY_KINDS,
  FLOW_LEADS,
  FLOW_LEAD_COPY,
  FLOW_PREP_KINDS,
  FLOW_QUEUE_MAX_ROWS,
  FLOW_QUEUE_STATUS_LABELS,
  FLOW_TONES,
  FLOW_VIEW_ACTION_PATHS,
  FLOW_VIEW_CONTRACT_VERSION,
  FLOW_VIEW_QUERY_KEY,
  FLOW_VIEW_REFRESH_MAX_INTERVAL_MS,
  FLOW_VIEW_REFRESH_MIN_INTERVAL_MS,
  formatAppointmentTime,
  FLOW_VIEW_WIRE_PAYLOAD_ALLOWED_FIELDS,
  FLOW_VIEW_WIRE_PAYLOAD_FORBIDDEN_FIELDS,
  FORBIDDEN_STAFF_METRICS,
  HANDOFF_WINDOW_MS,
  JS_WEEKDAY_TO_ROW,
  PREP_WINDOW_MS,
  isFlowPayloadFieldForbidden,
  isStaffMetricForbidden,
  isValidFlowViewActionPath,
  nextSafeActionFor,
  prepKindFor,
  sortFlowQueueChronologically,
  validateFlowViewRefreshConfig,
} from "@/lib/flow-view";
import { drawerActionsFor } from "@/lib/decision-deck";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

/** Probes only user-visible code lines — comments (JSDoc, //) are stripped. */
const codeOnly = (source: string): string =>
  source
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (trimmed === "") return false;
      if (trimmed.startsWith("* ") || (trimmed.startsWith("*") && !trimmed.startsWith("*/")))
        return false;
      if (trimmed.startsWith("/*") || trimmed.startsWith("//")) return false;
      return true;
    })
    .join("\n")
    .toLowerCase();

/* ---------------------------------------------------------------------------
 * 1. Contract identity.
 * --------------------------------------------------------------------------- */

describe("FLOW_VIEW_CONTRACT_VERSION", () => {
  it("declares the 5.4.0 version", () => {
    expect(FLOW_VIEW_CONTRACT_VERSION).toBe("5.4.0");
  });

  it("is pinned inside the contract source header", () => {
    const source = read("src/lib/flow-view.ts");
    expect(source).toMatch(/FLOW_VIEW_CONTRACT_VERSION\s*=\s*"5\.4\.0"/);
  });

  it("matches the release-readiness registry entry for flowView", () => {
    // The 5.1.0 -> 5.2.0 bump was missed in the registry on the first
    // pass for the owner deck; the registry must track the contract
    // constant here too.
    const registry = read("src/lib/release-readiness.ts");
    expect(registry).toContain(
      `{ id: "flowView", version: "${FLOW_VIEW_CONTRACT_VERSION}", section: "5.2" }`,
    );
  });

  it("keeps the Flow View under current RG-5 governance without backfilling a historical delivery claim", () => {
    const todo = read("TODO-PHASES-1-12.md");
    expect(todo).toContain("### RG-5 — Reopen certification regressions discovered on 2026-08-26");
    expect(todo).toContain("do not mark historical R4–R10 delivery rows complete");
  });
});

/* ---------------------------------------------------------------------------
 * 2. Flow leads — closed set of three: next appointment, queue, calm.
 * --------------------------------------------------------------------------- */

describe("flow leads", () => {
  it("declares exactly the three source-backed leads", () => {
    expect([...FLOW_LEADS]).toEqual(["next-appointment", "queue-wait", "calm"]);
  });

  it("deriveFlowLead: an upcoming confirmed appointment always leads", () => {
    expect(deriveFlowLead({ upcomingConfirmedCount: 1, pendingCount: 3, isEmpty: false })).toBe(
      "next-appointment",
    );
  });

  it("deriveFlowLead: pending work leads when nothing is confirmed", () => {
    expect(deriveFlowLead({ upcomingConfirmedCount: 0, pendingCount: 2, isEmpty: false })).toBe(
      "queue-wait",
    );
  });

  it("deriveFlowLead: calm is the residual when nothing waits", () => {
    // The queue holds no pending rows either (pendingQueueCount 0): a
    // non-empty queue of confirmed in-progress rows alone does not wait.
    expect(
      deriveFlowLead({
        upcomingConfirmedCount: 0,
        pendingCount: 0,
        pendingQueueCount: 0,
        isEmpty: false,
      }),
    ).toBe("calm");
  });

  it("deriveFlowLead: pending rows in the queue wait even when the pending count reads 0", () => {
    // Regression (2026-11-23 fix-up, kept under P6): Mara/Felix can read
    // pendingCount 0 while still sitting in the staff member's own queue
    // — e.g. a degraded count read — and the old fall-through called that
    // "calm" while the staff Today claimed the schedule was clear. The
    // queue rows are the proof the work is still waiting. (P6, 2026-11-25:
    // pendingCount itself is now day-scoped like the deck, so the
    // recency-windowed 0 in the original regression no longer arises
    // from the count definition; the queue fallback stays as
    // defence-in-depth for a failed count.)
    expect(
      deriveFlowLead({
        upcomingConfirmedCount: 0,
        pendingCount: 0,
        pendingQueueCount: 2,
        isEmpty: false,
      }),
    ).toBe("queue-wait");
  });

  it("deriveFlowLead: an empty schedule cannot wait", () => {
    expect(deriveFlowLead({ upcomingConfirmedCount: 0, pendingCount: 4, isEmpty: true })).toBe(
      "calm",
    );
  });

  it("deriveFlowLead: non-finite counts degrade to calm rather than asserting", () => {
    // Both signals non-finite: the honest read is calm — a degraded read
    // must never claim confirmed work the server could not prove.
    expect(deriveFlowLead({ upcomingConfirmedCount: NaN, pendingCount: NaN, isEmpty: false })).toBe(
      "calm",
    );
    expect(deriveFlowLead(null as unknown as never)).toBe("calm");
  });

  it("deriveFlowLead: only a degenerate signal degrades — a real pending count still waits", () => {
    // The upcoming read failed (NaN) but the pending count is real and
    // verifiable: pretending the day is calm would hide provable work.
    expect(deriveFlowLead({ upcomingConfirmedCount: NaN, pendingCount: 2, isEmpty: false })).toBe(
      "queue-wait",
    );
  });

  it("negative probe: the audit must not pass with a fourth invented lead", () => {
    expect(() => {
      expect([...FLOW_LEADS]).toContain("shift-earnings");
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 3. Preparation posture — time-math against the governed windows.
 * --------------------------------------------------------------------------- */

describe("preparation posture", () => {
  it("declares the governed window constants", () => {
    expect(PREP_WINDOW_MS).toBe(30 * 60 * 1000);
    expect(HANDOFF_WINDOW_MS).toBe(30 * 60 * 1000);
  });

  it("prepKindFor: inside the appointment is in-progress", () => {
    expect(
      prepKindFor({
        startIso: "2026-08-15T09:00:00Z",
        durationMinutes: 60,
        nowMs: Date.parse("2026-08-15T09:15:00Z"),
      }),
    ).toBe("in-progress");
  });

  it("prepKindFor: just finished is handoff-due, then ahead", () => {
    expect(
      prepKindFor({
        startIso: "2026-08-15T09:00:00Z",
        durationMinutes: 60,
        nowMs: Date.parse("2026-08-15T10:15:00Z"),
      }),
    ).toBe("handoff-due");
    expect(
      prepKindFor({
        startIso: "2026-08-15T09:00:00Z",
        durationMinutes: 60,
        nowMs: Date.parse("2026-08-15T11:00:00Z"),
      }),
    ).toBe("ahead");
  });

  it("prepKindFor: inside the preparation band is preparing, then ahead", () => {
    expect(
      prepKindFor({
        startIso: "2026-08-15T10:00:00Z",
        durationMinutes: 30,
        nowMs: Date.parse("2026-08-15T09:45:00Z"),
      }),
    ).toBe("preparing");
    expect(
      prepKindFor({
        startIso: "2026-08-16T10:00:00Z",
        durationMinutes: 30,
        nowMs: Date.parse("2026-08-15T09:00:00Z"),
      }),
    ).toBe("ahead");
  });

  it("prepKindFor: invalid timestamps degrade to the conservative ahead posture", () => {
    expect(prepKindFor({ startIso: "not-a-timestamp", durationMinutes: 60 })).toBe("ahead");
  });
});

/* ---------------------------------------------------------------------------
 * 4. Availability — closed kinds, strict weekday mapping.
 * --------------------------------------------------------------------------- */

describe("availability", () => {
  it("declares exactly the three governed availability kinds", () => {
    expect([...FLOW_AVAILABILITY_KINDS]).toEqual(["on-duty", "off-duty", "not-scheduled"]);
  });

  it("maps the JavaScript weekday index to the row weekday one-to-one", () => {
    for (let day = 0; day <= 6; day += 1) {
      expect(JS_WEEKDAY_TO_ROW[day]).toBe(day);
    }
    expect(Object.keys(JS_WEEKDAY_TO_ROW).length).toBe(7);
  });

  it("availabilityKindForToday: a row covering now is on-duty", () => {
    const rows = [{ weekday: new Date().getDay(), start_time: "00:00", end_time: "23:59" }];
    expect(availabilityKindForToday(rows)).toBe("on-duty");
  });

  it("availabilityKindForToday: empty rows or only future rows is not-scheduled", () => {
    expect(availabilityKindForToday([])).toBe("not-scheduled");
    expect(
      availabilityKindForToday([
        { weekday: (new Date().getDay() + 1) % 7, start_time: "09:00", end_time: "17:00" },
      ]),
    ).toBe("not-scheduled");
  });
});

/* ---------------------------------------------------------------------------
 * 5. Lead kinds + copy — closed set with pinned next actions and tones.
 * --------------------------------------------------------------------------- */

describe("flow lead copy", () => {
  it("declares the four prep kinds (postures of one next appointment)", () => {
    expect([...FLOW_PREP_KINDS]).toEqual(["ahead", "preparing", "in-progress", "handoff-due"]);
  });

  it("every lead carries exactly one sanctioned next action", () => {
    for (const lead of FLOW_LEADS) {
      const entry = FLOW_LEAD_COPY[lead];
      expect(entry.title.trim().length).toBeGreaterThan(0);
      expect(entry.why.trim().length).toBeGreaterThan(0);
      expect(entry.nextActionLabel.trim().length).toBeGreaterThan(0);
      expect(isValidFlowViewActionPath(entry.nextActionPath)).toBe(true);
    }
  });

  it("tones are the closed Workline palette minus coral — faults keep coral", () => {
    expect([...FLOW_TONES]).toEqual(["aqua", "amber", "blue"]);
    expect(FLOW_TONES).not.toContain("coral");
  });

  it("every rendered lead path resolves to a route file", () => {
    const routeFor = (path: string): string =>
      path === "/dashboard/calendar"
        ? "src/routes/_authenticated/dashboard.calendar.tsx"
        : path === "/dashboard/bookings"
          ? "src/routes/_authenticated/dashboard.bookings.tsx"
          : path === "/dashboard/services"
            ? "src/routes/_authenticated/dashboard.services.tsx"
            : "src/routes/_authenticated/dashboard.inbox.tsx";
    for (const lead of FLOW_LEADS) {
      expect(() => read(routeFor(FLOW_LEAD_COPY[lead].nextActionPath))).not.toThrow();
    }
  });

  it("negative probe: the calm tone must never render as the queue tone", () => {
    expect(FLOW_LEAD_COPY["calm"].tone).not.toBe(FLOW_LEAD_COPY["queue-wait"].tone);
  });
});

/* ---------------------------------------------------------------------------
 * 6. Vanity-metric exclusion — the flow view is staff work, never finance.
 * --------------------------------------------------------------------------- */

describe("owner-residue and vanity-metric exclusion", () => {
  it("pins the forbidden metric classes", () => {
    expect(FORBIDDEN_STAFF_METRICS).toContain("revenue");
    expect(FORBIDDEN_STAFF_METRICS).toContain("financial");
    expect(FORBIDDEN_STAFF_METRICS).toContain("earnings");
    expect(FORBIDDEN_STAFF_METRICS).toContain("income");
    expect(FORBIDDEN_STAFF_METRICS).toContain("profit");
    expect(FORBIDDEN_STAFF_METRICS).toContain("rating");
    expect(FORBIDDEN_STAFF_METRICS).toContain("performance");
  });

  it("every forbidden token trips the guard", () => {
    for (const metric of FORBIDDEN_STAFF_METRICS) {
      expect(isStaffMetricForbidden(metric)).toBe(true);
      expect(isStaffMetricForbidden(metric.toUpperCase())).toBe(true);
    }
    expect(isStaffMetricForbidden("Queue")).toBe(false);
    expect(isStaffMetricForbidden("Appointments")).toBe(false);
  });

  it("the flow-view component source contains no forbidden metric on code lines", () => {
    const component = codeOnly(read("src/components/staff-flow-view.tsx"));
    for (const metric of FORBIDDEN_STAFF_METRICS) {
      expect(component).not.toContain(metric);
    }
  });

  it("the server source contains no forbidden metric on code lines", () => {
    const server = codeOnly(read("src/lib/flow-view.functions.ts"));
    for (const metric of FORBIDDEN_STAFF_METRICS) {
      expect(server).not.toContain(metric);
    }
  });

  it("negative probe: an earnings surface must fail the guard", () => {
    expect(() => {
      expect(isStaffMetricForbidden("shift earnings")).toBe(false);
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 7. Personal queue — chronological, own-customers-only (D7), bounded.
 * --------------------------------------------------------------------------- */

describe("appointment times — company-local 24-hour (D2)", () => {
  // The NEXT card and queue rows sit beside a company-local schedule axis,
  // so their times must be the same clock: 24-hour, in the company zone.
  // 14:00Z is 14:00 in UTC and 09:00 in Toronto (EST, November).
  it("renders the company time in 24-hour form", () => {
    expect(formatAppointmentTime("2026-11-28T14:00:00.000Z", "UTC")).toBe("14:00");
    expect(formatAppointmentTime("2026-11-28T14:00:00.000Z", "America/Toronto")).toBe("09:00");
  });

  it("never renders 12-hour times, even without a zone", () => {
    const time = formatAppointmentTime("2026-11-28T14:00:00.000Z", null);
    expect(time).toMatch(/^\d{2}:\d{2}$/);
    expect(time).not.toMatch(/AM|PM/i);
  });

  it("falls back safely for bad input", () => {
    expect(formatAppointmentTime("not-a-date", "UTC")).toBe("");
    // Invalid zone falls back to the viewer-local 24-hour form, never a throw.
    expect(formatAppointmentTime("2026-11-28T14:00:00.000Z", "Not/AZone")).toMatch(
      /^\d{2}:\d{2}$/,
    );
  });
});

describe("personal queue", () => {
  it("caps the queue at the governed maximum", () => {
    expect(FLOW_QUEUE_MAX_ROWS).toBe(10);
  });

  it("boundedFlowQueue sorts chronologically and caps", () => {
    const earlier = {
      id: "a",
      customerLabel: "Customer booking",
      scheduledAt: "2026-08-15T09:00:00Z",
      status: "pending",
      operationVersion: 1,
      serviceName: null,
      durationMinutes: null,
    } as const;
    const later = {
      id: "b",
      customerLabel: "Customer booking",
      scheduledAt: "2026-08-16T12:00:00Z",
      status: "confirmed",
      operationVersion: 2,
      serviceName: null,
      durationMinutes: null,
    } as const;
    // Sort check: earlier timestamp first, tie-broken by id.
    const sorted = sortFlowQueueChronologically([later, earlier]);
    expect(sorted.length).toBe(2);
    expect(sorted[0].id).toBe("a");
    expect(sorted[1].id).toBe("b");
    // Cap check: with more than ten rows the result is exactly ten.
    const overflow = Array.from({ length: 14 }, (_, i) => ({
      id: `r${String(i).padStart(2, "0")}`,
      customerLabel: "Customer booking",
      scheduledAt: `2026-08-1${i % 9}T09:00:00Z`,
      status: "confirmed",
      operationVersion: 1,
      serviceName: null,
      durationMinutes: null,
    }));
    expect(boundedFlowQueue(overflow).length).toBe(FLOW_QUEUE_MAX_ROWS);
  });

  it("every status has a pinned, judgment-free label", () => {
    expect(FLOW_QUEUE_STATUS_LABELS.pending).toBe("Pending");
    expect(FLOW_QUEUE_STATUS_LABELS.confirmed).toBe("Confirmed");
  });

  it("nextSafeActionFor routes pending to bookings and confirmed to the calendar", () => {
    expect(
      nextSafeActionFor({
        id: "x",
        customerLabel: "Customer booking",
        scheduledAt: "2026-08-15T09:00:00Z",
        status: "pending",
        operationVersion: 1,
        serviceName: null,
        durationMinutes: null,
      }),
    ).toBe("/dashboard/bookings");
    expect(
      nextSafeActionFor({
        id: "x",
        customerLabel: "Customer booking",
        scheduledAt: "2026-08-15T09:00:00Z",
        status: "confirmed",
        operationVersion: 1,
        serviceName: null,
        durationMinutes: null,
      }),
    ).toBe("/dashboard/calendar");
  });

  it("D7: the server queue query selects the own customer's name, and no other customer contact field", () => {
    const server = read("src/lib/flow-view.functions.ts");
    // The queue is own-only by construction (staff_id = the viewer), so
    // the customer's name travels with the row; email, phone, and form
    // answers never do.
    expect(server).toContain("customer_name");
    expect(server).not.toContain("customer_email");
    expect(server).not.toContain("customer_phone");
    expect(server).not.toContain("question_answers");
  });

  it("privacy: the staff flow bookings reads go through the service-role client, not the user client", () => {
    const server = read("src/lib/flow-view.functions.ts");
    // Decision A (2026-11-24): raw bookings SELECT survives for owners,
    // super admins, AND assigned staff for their own appointments via
    // the "bookings staff read" policy — but the flow view still reads
    // nothing through the user client. Every bookings read here must use
    // the service-role client, still scoped to the verified viewer
    // staff_id.
    expect(server).not.toMatch(/context\.supabase\s*\n\s*\.from\("bookings"\)/);
    expect(server).toMatch(/supabaseAdmin\s*\n\s*\.from\("bookings"\)/);
    // The flow view never needs the bearer token for a booking.
    expect(server).not.toContain("management_token");
  });

  it("D7: the contract pins the own-customers-only customer label", () => {
    const contract = codeOnly(read("src/lib/flow-view.ts"));
    // codeOnly lowercases the source, so the probe runs in lowercase too.
    // The label is the customer's real name for the viewer's own
    // appointments, falling back to "Customer booking" when absent.
    expect(contract).toContain("customerlabel: string");
    // The contract legitimately declares the forbidden vocabulary list once
    // (FLOW_VIEW_WIRE_PAYLOAD_FORBIDDEN_FIELDS) — the audit target is the
    // wire shape itself: nothing before that declaration may name a
    // forbidden field. customer_name is no longer forbidden: the queue is
    // own-only, so the name is the label.
    const forbiddenDeclaration = contract.indexOf(
      "const flow_view_wire_payload_forbidden_fields =",
    );
    const wireShape = contract.slice(0, forbiddenDeclaration);
    expect(wireShape).not.toContain("customer_email");
    expect(wireShape).not.toContain("customer_phone");
  });

  it("the flow-view component never renders a forbidden field on code lines", () => {
    const component = codeOnly(read("src/components/staff-flow-view.tsx"));
    for (const field of FLOW_VIEW_WIRE_PAYLOAD_FORBIDDEN_FIELDS) {
      expect(component).not.toContain(field);
    }
  });
});

/* ---------------------------------------------------------------------------
 * 8. Sanctioned routes — closed set, no invented destinations.
 * --------------------------------------------------------------------------- */

describe("sanctioned routes", () => {
  it("declares exactly the four governed destinations", () => {
    expect([...FLOW_VIEW_ACTION_PATHS]).toEqual([
      "/dashboard/calendar",
      "/dashboard/bookings",
      "/dashboard/services",
      "/dashboard/inbox",
    ]);
  });

  it("rejects anything outside the closed set", () => {
    expect(isValidFlowViewActionPath("/dashboard/calendar")).toBe(true);
    expect(isValidFlowViewActionPath("/admin/ledger")).toBe(false);
    expect(isValidFlowViewActionPath("https://phishing.example")).toBe(false);
  });

  it("the flow-view component renders its actions through the contract map", () => {
    const component = read("src/components/staff-flow-view.tsx");
    expect(component).toContain("FLOW_LEAD_COPY");
    expect(component).toContain("nextActionPath");
  });
});

/* ---------------------------------------------------------------------------
 * 9. Refresh policy — bounded band, validated at module load.
 * --------------------------------------------------------------------------- */

describe("refresh policy", () => {
  it("pins the 30/90-second band", () => {
    expect(FLOW_VIEW_REFRESH_MIN_INTERVAL_MS).toBe(30_000);
    expect(FLOW_VIEW_REFRESH_MAX_INTERVAL_MS).toBe(90_000);
  });

  it("validateFlowViewRefreshConfig: the flow view's runtime config is inside the band", () => {
    const config = { staleTimeMs: 30_000, refetchIntervalMs: 60_000 };
    expect(validateFlowViewRefreshConfig(config)).toBe(true);
    // The default-empty config (what the component guards with) is valid.
    expect(validateFlowViewRefreshConfig({})).toBe(true);
  });

  it("validateFlowViewRefreshConfig rejects configs under the floor or over the ceiling", () => {
    expect(validateFlowViewRefreshConfig({ refetchIntervalMs: 20_000 })).toBe(false);
    expect(validateFlowViewRefreshConfig({ refetchIntervalMs: 120_000 })).toBe(false);
    expect(validateFlowViewRefreshConfig({ staleTimeMs: 15_000 })).toBe(false);
    expect(validateFlowViewRefreshConfig({ refetchIntervalMs: Infinity })).toBe(false);
    expect(validateFlowViewRefreshConfig(null as never)).toBe(false);
  });

  it("the component pins the refresh band through the contract constants", () => {
    const source = read("src/components/staff-flow-view.tsx");
    expect(source).toContain("FLOW_VIEW_REFRESH_MIN_INTERVAL_MS");
    expect(source).toContain("validateFlowViewRefreshConfig");
  });

  it("the module-load guard refuses to run under a violated policy", () => {
    // The module imports its validator at load time; a guard expression in
    // the contract module's own source guards the runtime configuration.
    const contract = read("src/lib/flow-view.ts");
    expect(contract).toContain("validateFlowViewRefreshConfig");
  });

  it("negative probe: a 20-second refetch must fail the validator", () => {
    expect(() => {
      expect(validateFlowViewRefreshConfig({ refetchIntervalMs: 20_000 })).toBe(true);
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 10. Content-free wire — counts, labels, stamps. Only the viewer's
 *     own customer's name (D7), never other customer content.
 * --------------------------------------------------------------------------- */

describe("content-free wire", () => {
  it("pins the allowed and forbidden wire payload fields", () => {
    expect(FLOW_VIEW_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("lead");
    expect(FLOW_VIEW_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("queue");
    expect(FLOW_VIEW_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("availabilityKind");
    expect(FLOW_VIEW_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("handoffDue");
    // D7: customer_name is no longer forbidden — the queue is own-only,
    // so the name is the viewer's own customer's label. Email, phone,
    // notes, and form answers stay forbidden.
    expect(FLOW_VIEW_WIRE_PAYLOAD_FORBIDDEN_FIELDS).not.toContain("customer_name");
    expect(FLOW_VIEW_WIRE_PAYLOAD_FORBIDDEN_FIELDS).toContain("customer_email");
    expect(FLOW_VIEW_WIRE_PAYLOAD_FORBIDDEN_FIELDS).toContain("customer_phone");
    expect(FLOW_VIEW_WIRE_PAYLOAD_FORBIDDEN_FIELDS).toContain("notes");
    expect(FLOW_VIEW_WIRE_PAYLOAD_FORBIDDEN_FIELDS).toContain("question_answers");
  });

  it("the server source never mentions a forbidden field outside comments", () => {
    const server = codeOnly(read("src/lib/flow-view.functions.ts"));
    for (const field of FLOW_VIEW_WIRE_PAYLOAD_FORBIDDEN_FIELDS) {
      expect(server).not.toContain(field);
    }
  });

  it("the flow-view component never mentions a forbidden field on code lines", () => {
    const component = codeOnly(read("src/components/staff-flow-view.tsx"));
    for (const field of FLOW_VIEW_WIRE_PAYLOAD_FORBIDDEN_FIELDS) {
      expect(component).not.toContain(field);
    }
  });
});

/* ---------------------------------------------------------------------------
 * 11. Server functions — rate limiting, resilience, logs.
 * --------------------------------------------------------------------------- */

describe("server functions", () => {
  const serverSource = () => read("src/lib/flow-view.functions.ts");

  it("declares the governed endpoint", () => {
    const source = serverSource();
    expect(source).toContain("getStaffFlowView");
  });

  it("rate-limits the flow view through the flow bucket", () => {
    const source = serverSource();
    expect(source).toContain("workspace.flow");
    expect(source).toContain("checkWorkspaceBucket");
  });

  it("wraps the proof queries in the resilience layer", () => {
    const source = serverSource();
    const occurrences = (source.match(/resilientWorkspaceCall\(/g) ?? []).length;
    expect(occurrences).toBeGreaterThanOrEqual(3);
    expect(source).toContain("logWorkspaceFailure");
    expect(source).toContain("recordWorkspaceDiagnostic");
  });

  it("classifies failures instead of swallowing them", () => {
    const source = serverSource();
    expect(source).toContain("classifySupabaseError");
    expect(source).toContain("maxAttempts");
  });

  it("the flow view shares the day-scoped pending definition with the decision deck (P6)", () => {
    // Deliberate definition change (2026-11-25, audit §6 P6): pending is
    // day-scoped everywhere, as the deck. The old 4-hour updated_at
    // recency window made the owner see "2 awaiting" while the staff
    // member saw "0 pending" for the same two untouched bookings — so
    // the window is gone from the pending count, and this test pins its
    // absence rather than its presence.
    const source = serverSource();
    // Merge (muse-on-backend): the decision-deck round added the day input,
    // so the bounds variable is the viewed day — today when no day is
    // requested — not a today-only constant. Behaviour pinned unchanged.
    expect(source).toContain('.gte("scheduled_at", day.startIso)');
    expect(source).toContain('.lt("scheduled_at", day.endIso)');
    expect(source).not.toContain("PENDING_AT_RISK_MS");
    expect(source).not.toContain("FLOW_PENDING_AT_RISK_MS");
  });

  it("the upcoming proof joins against confirmed bookings only", () => {
    const source = serverSource();
    expect(source).toContain(`eq("status", "confirmed")`);
  });

  it("the unlinked staff surface is a governed state, not an error", () => {
    const source = serverSource();
    expect(source).toContain("unlinkedEnvelope");
  });
});

/* ---------------------------------------------------------------------------
 * 12. Registry wiring — bucket, diagnostics, telemetry.
 * --------------------------------------------------------------------------- */

describe("registry wiring", () => {
  it("registers the flow bucket", () => {
    const buckets = read("src/lib/workspace-buckets.server.ts");
    expect(buckets).toContain("workspace.flow");
    const match = buckets.match(/"workspace\.flow"[^}]*?limit:\s*(\d+)[\s\S]*?windowSec:\s*(\d+)/);
    expect(match).not.toBeNull();
    expect(Number(match![1])).toBeGreaterThan(0);
    expect(Number.isFinite(Number(match![2]))).toBe(true);
  });

  it("exposes the flow view to the diagnostic window", () => {
    const diagnostics = read("src/lib/workspace-diagnostics.server.ts");
    expect(diagnostics).toContain("staff-flow-view");
    expect(diagnostics).toContain("getStaffFlowView");
  });

  it("exposes the flow view to the bounded health telemetry", () => {
    const health = read("src/lib/workspace-health.functions.ts");
    expect(health).toContain("getStaffFlowView");
  });
});

/* ---------------------------------------------------------------------------
 * 13. Cross-file wiring — dashboard, component, CSS, TODO.
 * --------------------------------------------------------------------------- */

describe("cross-file wiring", () => {
  it("the dashboard leads with the Flow View for staff", () => {
    const route = read("src/routes/_authenticated/dashboard.index.tsx");
    expect(route).toContain("StaffFlowView");
    const component = read("src/components/staff-flow-view.tsx");
    expect(component).toContain("FLOW_VIEW_QUERY_KEY");
    // The flow view owns one query, registered under the governed key.
    expect(component).toContain("queryKey: [FLOW_VIEW_QUERY_KEY]");
  });

  it("the flow view component observes its own failures through the health contract", () => {
    const component = read("src/components/staff-flow-view.tsx");
    expect(component).toContain("observeFailure");
    expect(component).toContain("getStaffFlowView");
  });

  it("the flow view renders the Workline as operational context, not a fourth widget", () => {
    const component = read("src/components/staff-flow-view.tsx");
    expect(component).toContain("LiveWorkline");
    // The flow view never demotes itself into the legacy pulse-card grid.
    expect(component).not.toContain("StaffWorkspaceHome");
    expect(component).not.toContain("PulseMetric");
  });

  it("the stylesheet carries the flow-view surface classes", () => {
    const css = read("src/styles.css");
    expect(css).toContain(".flow-view-root {");
    expect(css).toContain(".workspace-flow-appointment {");
    expect(css).toContain(".workspace-flow-queue {");
    expect(css).toContain(".workspace-flow-availability {");
    expect(css).toContain(".workspace-flow-unlinked {");
  });

  it("the flow-view CSS block contains no hex literals", () => {
    const css = read("src/styles.css");
    // Scope the probe to the Phase 5.2 block — from the flow-view-root rule
    // to the Phase 4.3 persona switcher that follows it.
    const cssSnippet = css.slice(
      css.indexOf(".flow-view-root {"),
      css.indexOf("/* Phase 4.3 persona switcher"),
    );
    expect(cssSnippet).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(cssSnippet).toMatch(/var\(--que-/);
  });

  it("the dashboard no longer carries a staff pulse query for the staff home", () => {
    const route = read("src/routes/_authenticated/dashboard.index.tsx");
    expect(route).not.toContain("getStaffWorkspacePulse");
    expect(route).not.toContain("StaffWorkspaceHome");
  });

  it("uses the current RG-5 ledger instead of asserting historical §5.2 completion", () => {
    const todo = read("TODO-PHASES-1-12.md");
    expect(todo).toContain("Classify and reconcile the full-suite static-contract drift");
    expect(todo).toContain("do not mark historical R4–R10 delivery rows complete");
  });
});


/* ---------------------------------------------------------------------------
 * 14. Staff appointment detail drawer (5.4.0) — the same drawer as the
 *     owner run sheet, with only the actions the staff role permits.
 * --------------------------------------------------------------------------- */

describe("staff appointment detail drawer (5.4.0)", () => {
  // The staff drawer reuses the owner's governed derivation: the same
  // drawerActionsFor, fed with a staff-mapped row and the staff cancel
  // gate. Staff hold bookings.edit (the operator transitions) but not
  // bookings.cancel by default — the RPC evidence is in
  // supabase/migrations/20260827110000_authorized_operator_booking_cancellation.sql,
  // which grants the transition RPC on bookings.edit and deletes
  // bookings.cancel from the staff role.
  const staffDrawerRow = {
    id: "b1",
    customerName: null,
    scheduledAt: "2026-11-28T09:00:00.000Z",
    status: "pending" as const,
    serviceName: "Consultation",
    durationMinutes: 30,
    staffDisplayName: "Staff A",
    operationVersion: 1,
  };

  it("a pending staff row offers confirm only — no cancel without the grant", () => {
    expect(drawerActionsFor(staffDrawerRow, false)).toEqual([
      { kind: "transition", to: "confirmed", label: "Confirm booking" },
    ]);
  });

  it("a confirmed staff row offers complete and no-show only — no cancel without the grant", () => {
    expect(drawerActionsFor({ ...staffDrawerRow, status: "confirmed" }, false)).toEqual([
      { kind: "transition", to: "completed", label: "Mark completed" },
      { kind: "transition", to: "no_show", label: "Mark no show" },
    ]);
  });

  it("a company-scoped cancel grant adds the reason-required cancel for staff too", () => {
    expect(drawerActionsFor(staffDrawerRow, true)).toEqual([
      { kind: "transition", to: "confirmed", label: "Confirm booking" },
      { kind: "cancel", label: "Cancel booking" },
    ]);
  });

  it("a staff row without an operation version offers nothing — fail closed", () => {
    expect(drawerActionsFor({ ...staffDrawerRow, operationVersion: null }, false)).toEqual([]);
    expect(
      drawerActionsFor(
        { ...staffDrawerRow, status: "confirmed", operationVersion: null },
        false,
      ),
    ).toEqual([]);
  });

  it("the server selects the operation version for every queue row", () => {
    const server = read("src/lib/flow-view.functions.ts");
    expect(server).toContain("operation_version, service:services");
    expect(server).toContain("operationVersion:");
  });

  it("selecting a schedule block opens the shared detail drawer over the schedule", () => {
    const component = read("src/components/staff-flow-view.tsx");
    expect(component).toContain("AppointmentDetailDrawer");
    expect(component).toContain('from "@/components/decision-deck"');
    // The team calendar opens each selected booking in the shared drawer.
    expect(component).toContain("<TodaySchedule");
    expect(component).toContain("onSelectBlock={openScheduleBlock}");
    expect(component).toContain(
      "row={selectedRow}",
    );
    // One drawer, shared with the owner deck — not a second divergent one.
    expect(component).not.toContain("function StaffAppointmentDrawer");
    expect(component).not.toContain("function AppointmentDetailDrawer");
  });

  it("Review / Prepare is a real button opening the same drawer, not decorative text", () => {
    const component = read("src/components/staff-flow-view.tsx");
    expect(component).not.toContain('<span className="workspace-run-sheet-row__action">');
    expect(component).toContain('className="workspace-run-sheet-row__action"');
    expect(component).toContain("event.stopPropagation();");
  });

  it("the drawer cancel gate is bookings.cancel, decided once permissions load", () => {
    const component = read("src/components/staff-flow-view.tsx");
    expect(component).toContain('hasPermission("bookings.cancel")');
    expect(component).toContain("canCancel={canCancelDrawerBooking}");
    expect(component).toContain("permissionsLoaded={!permissionsLoading}");
    // A drawer action refreshes the flow view AND the staff schedule.
    expect(component).toContain("onMutated={() => {");
    expect(component).toContain("void refetch();");
    expect(component).toContain(
      "void queryClient.invalidateQueries({ queryKey: [STAFF_SCHEDULE_QUERY_KEY] });",
    );
  });

  it("the next-appointment card opens the drawer instead of navigating away", () => {
    const component = read("src/components/staff-flow-view.tsx");
    expect(component).toContain("onSelect={openNextAppointment}");
    expect(component).not.toContain('aria-label="Open the calendar for this appointment"');
  });

  it("D7: the staff row maps onto the shared drawer row with the own customer's name", () => {
    const component = read("src/components/staff-flow-view.tsx");
    expect(component).toContain("flowRowToDeckRow");
    // The drawer receives the queue row's label — the real name for the
    // viewer's own appointment, null when the label is the neutral
    // fallback — never a hardcoded null.
    expect(component).toContain('row.customerLabel === "Customer booking"');
    expect(component).not.toContain("customerName: null,");
  });
});

describe("Phase 5.2 release evidence", () => {
  it("keeps the Staff Flow View source of truth aligned with the shipped contract", () => {
    const document = read("docs/staff-flow-view-source-of-truth.md");
    expect(document).toContain("Recovery Plan Phase 5.2");
    expect(document).toContain("FLOW_VIEW_CONTRACT_VERSION = 5.4.0");
    expect(document).toContain("What do I do next?");
    expect(document).toContain("FLOW_QUEUE_MAX_ROWS");
    expect(document).toContain("FLOW_VIEW_ACTION_PATHS");
    expect(document).toContain("never contain email addresses, phone numbers, notes, or question answers");
    expect(document).toContain("TODO.md`, section `5.2 Staff home: Flow View");
  });
});
