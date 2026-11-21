/**
 * Phase 5.1 static audit — the Decision Deck contract.
 *
 * Mirrors the Phase 4.1/4.2/4.3 audit pattern: these tests are **build-failing
 * regressions**, not behaviour tests. They read the actual source files and
 * the exported contract, and any drift between the contract, the server
 * functions, the deck component, the stylesheet, and TODO.md §5.1 fails the
 * build here. Positive and negative probes are both used — every rule is
 * tested in both directions so a silently relaxed invariant cannot pass.
 *
 * The suite intentionally never imports the component tree: React 19 /
 * TanStack Start components are audited by source text and by the pure
 * helpers in `src/lib/decision-deck.ts`, which stay deterministic.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DECISION_COPY,
  DECISION_DECK_ACTION_PATHS,
  DECISION_DECK_CONTRACT_VERSION,
  DECISION_KINDS,
  DECISION_PRIORITIES,
  DECISION_PRIORITY_ORDER,
  DECISION_QUERY_KEY,
  DECISION_REFRESH_MAX_INTERVAL_MS,
  DECISION_REFRESH_MIN_INTERVAL_MS,
  DECISION_TONES,
  DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS,
  DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS,
  FORBIDDEN_DECISION_METRICS,
  MOMENTUM_SIGNAL_KINDS,
  RUN_SHEET_MAX_ROWS,
  RUN_SHEET_STATUS_LABELS,
  WORKLINE_TONES,
  decisionKindFor,
  deriveTopDecision,
  isMetricNameForbidden,
  isValidDecisionActionPath,
  momentumFrom,
  nextSafeActionFor,
  sortRunSheetChronologically,
  shortBookingReference,
  validateDecisionInput,
  validateDecisionRefreshConfig,
} from "@/lib/decision-deck";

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

describe("DECISION_DECK_CONTRACT_VERSION", () => {
  it("declares the 5.5.0 version", () => {
    expect(DECISION_DECK_CONTRACT_VERSION).toBe("5.5.0");
  });

  it("is pinned inside the contract source header", () => {
    const source = read("src/lib/decision-deck.ts");
    expect(source).toMatch(/DECISION_DECK_CONTRACT_VERSION\s*=\s*"5\.5\.0"/);
  });

  it("matches the release-readiness registry entry for decisionDeck", () => {
    // Follow-up-2: the 5.1.0 -> 5.2.0 bump was missed in the registry on the
    // first pass; the registry must track the contract constant.
    const registry = read("src/lib/release-readiness.ts");
    expect(registry).toContain(
      `{ id: "decisionDeck", version: "${DECISION_DECK_CONTRACT_VERSION}", section: "5.1" }`,
    );
  });

  it("keeps the Decision Deck under current RG-5 governance without backfilling a historical delivery claim", () => {
    const todo = read("TODO-PHASES-1-12.md");
    expect(todo).toContain("### RG-5 — Reopen certification regressions discovered on 2026-08-26");
    expect(todo).toContain("do not mark historical R4–R10 delivery rows complete");
  });
});

/* ---------------------------------------------------------------------------
 * 2. Priorities — closed set of three, conflict outranks awaiting, calm last.
 * --------------------------------------------------------------------------- */

describe("decision priorities", () => {
  it("declares exactly the three source-backed priorities", () => {
    expect([...DECISION_PRIORITIES]).toEqual([
      "awaiting-confirmation",
      "capacity-conflict",
      "calm",
    ]);
  });

  it("evaluates conflict before awaiting, and calm only as the residual", () => {
    expect([...DECISION_PRIORITY_ORDER]).toEqual([
      "capacity-conflict",
      "awaiting-confirmation",
      "calm",
    ]);
  });

  it("deriveTopDecision: conflict outranks pending, calm is the residual", () => {
    expect(deriveTopDecision({ awaitingCount: 4, hasConflict: false, isEmpty: false })).toBe(
      "awaiting-confirmation",
    );
    // Conflict wins even when there are also pending bookings.
    expect(deriveTopDecision({ awaitingCount: 4, hasConflict: true, isEmpty: false })).toBe(
      "capacity-conflict",
    );
    expect(deriveTopDecision({ awaitingCount: 0, hasConflict: false, isEmpty: false })).toBe(
      "calm",
    );
  });

  it("deriveTopDecision: an empty schedule cannot await anything", () => {
    expect(deriveTopDecision({ awaitingCount: 3, hasConflict: false, isEmpty: true })).toBe("calm");
    // A conflict flag combined with an empty schedule is a wire contradiction
    // (no confirmed overlap can exist with no confirmed bookings); the
    // contract resolves it conservatively — surface data still says conflict.
    expect(deriveTopDecision({ awaitingCount: 3, hasConflict: true, isEmpty: true })).toBe(
      "capacity-conflict",
    );
  });

  it("deriveTopDecision: non-finite counts degrade to calm rather than asserting", () => {
    expect(deriveTopDecision({ awaitingCount: NaN, hasConflict: false, isEmpty: false })).toBe(
      "calm",
    );
    expect(deriveTopDecision(null as unknown as never)).toBe("calm");
  });

  it("validateDecisionInput rejects wrong shapes", () => {
    expect(validateDecisionInput(null)).toBe(false);
    expect(validateDecisionInput({})).toBe(false);
    expect(validateDecisionInput({ awaitingCount: -1, hasConflict: false, isEmpty: false })).toBe(
      false,
    );
    expect(
      validateDecisionInput({ awaitingCount: Infinity, hasConflict: false, isEmpty: false }),
    ).toBe(false);
    expect(validateDecisionInput({ awaitingCount: 0, hasConflict: "yes", isEmpty: false })).toBe(
      false,
    );
  });

  it("negative probe: the audit must not pass with a fourth invented priority", () => {
    expect(() => {
      expect([...DECISION_PRIORITIES]).toContain("revenue-anomaly");
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 3. Decision kinds — closed set with pinned copy and Workline-governed tones.
 * --------------------------------------------------------------------------- */

describe("decision kinds and copy", () => {
  it("declares the four kinds (one kind per priority + the empty surface)", () => {
    expect([...DECISION_KINDS]).toEqual([
      "confirm-bookings",
      "resolve-conflict",
      "calm-with-work",
      "calm-empty",
    ]);
  });

  it("decisionKindFor maps priorities to governed kinds", () => {
    expect(decisionKindFor("awaiting-confirmation", { isEmpty: false, hasUpcoming: false })).toBe(
      "confirm-bookings",
    );
    expect(decisionKindFor("capacity-conflict", { isEmpty: false, hasUpcoming: false })).toBe(
      "resolve-conflict",
    );
    expect(decisionKindFor("calm", { isEmpty: false, hasUpcoming: true })).toBe("calm-with-work");
    expect(decisionKindFor("calm", { isEmpty: true, hasUpcoming: false })).toBe("calm-empty");
  });

  it("every kind carries exactly one sanctioned next action", () => {
    for (const kind of DECISION_KINDS) {
      const entry = DECISION_COPY[kind];
      expect(entry.title.trim().length).toBeGreaterThan(0);
      expect(entry.why.trim().length).toBeGreaterThan(0);
      expect(entry.nextActionLabel.trim().length).toBeGreaterThan(0);
      expect(isValidDecisionActionPath(entry.nextActionPath)).toBe(true);
    }
  });

  it("tones are the closed Workline palette — never a raw hex", () => {
    // Decision tones carry the same four tones as the Workline signature;
    // each set is ordered for its own use, so only the members are pinned.
    expect([...DECISION_TONES].sort()).toEqual([...WORKLINE_TONES].sort());
    const css = read("src/styles.css");
    // Scope the probe to the decision block only — everything up to the
    // momentum line. Later blocks (counters, pulse metrics) legitimately
    // carry legacy hex and must not leak into this phase's audit.
    const cssSnippet = css.slice(
      css.indexOf(".workspace-decision {"),
      css.indexOf(".workspace-deck__momentum {"),
    );
    expect(cssSnippet).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(cssSnippet).toMatch(/var\(--ws-/);
  });

  it("negative probe: the conflict tone must never render as the calm tone", () => {
    expect(DECISION_COPY["resolve-conflict"].tone).not.toBe(DECISION_COPY["calm-with-work"].tone);
  });
});

/* ---------------------------------------------------------------------------
 * 4. Sanctioned routes — closed set, no invented destinations.
 * --------------------------------------------------------------------------- */

describe("sanctioned routes", () => {
  it("declares exactly the three governed destinations", () => {
    expect([...DECISION_DECK_ACTION_PATHS]).toEqual([
      "/dashboard/bookings",
      "/dashboard/calendar",
      "/dashboard/services",
    ]);
  });

  it("rejects anything outside the closed set", () => {
    expect(isValidDecisionActionPath("/dashboard/bookings")).toBe(true);
    expect(isValidDecisionActionPath("/admin/ledger")).toBe(false);
    expect(isValidDecisionActionPath("https://phishing.example")).toBe(false);
  });

  it("the deck component renders its actions through the contract map", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("DECISION_COPY");
    expect(component).toContain("nextActionPath");
  });

  it("every rendered action link lands on a route file", () => {
    const routeFor = (path: string): string =>
      path === "/dashboard/bookings"
        ? "src/routes/_authenticated/dashboard.bookings.tsx"
        : path === "/dashboard/calendar"
          ? "src/routes/_authenticated/dashboard.calendar.tsx"
          : "src/routes/_authenticated/dashboard.services.tsx";
    for (const path of DECISION_DECK_ACTION_PATHS) {
      expect(() => read(routeFor(path))).not.toThrow();
    }
  });
});

/* ---------------------------------------------------------------------------
 * 5. Vanity-metric exclusion — the deck never claims revenue or growth.
 * --------------------------------------------------------------------------- */

describe("vanity-metric exclusion", () => {
  it("pins the forbidden metric classes", () => {
    expect(FORBIDDEN_DECISION_METRICS).toContain("revenue");
    expect(FORBIDDEN_DECISION_METRICS).toContain("growth");
    expect(FORBIDDEN_DECISION_METRICS).toContain("rating");
    expect(FORBIDDEN_DECISION_METRICS).toContain("income");
    expect(FORBIDDEN_DECISION_METRICS).toContain("profit");
  });

  it("every forbidden token trips the guard", () => {
    for (const metric of FORBIDDEN_DECISION_METRICS) {
      expect(isMetricNameForbidden(metric)).toBe(true);
      expect(isMetricNameForbidden(metric.toUpperCase())).toBe(true);
    }
    expect(isMetricNameForbidden("Bookings")).toBe(false);
  });

  it("the deck component source contains no forbidden metric on code lines", () => {
    const component = codeOnly(read("src/components/decision-deck.tsx"));
    for (const metric of FORBIDDEN_DECISION_METRICS) {
      expect(component).not.toContain(metric);
    }
  });

  it("negative probe: a stat tile claiming revenue must fail the guard", () => {
    expect(() => {
      expect(isMetricNameForbidden("revenue")).toBe(false);
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 6. Run sheet — chronological, identity-free, bounded.
 * --------------------------------------------------------------------------- */

describe("run sheet", () => {
  it("caps the sheet at the governed maximum", () => {
    expect(RUN_SHEET_MAX_ROWS).toBe(10);
  });

  it("sorts chronologically and handles unparseable timestamps", () => {
    const rows = [
      {
        id: "b",
        customerName: "Priya Nair",
        scheduledAt: "2026-08-16T12:00:00Z",
        status: "confirmed",
        serviceName: null,
        durationMinutes: null,
        staffDisplayName: null,
      },
      {
        id: "a",
        customerName: null,
        scheduledAt: "2026-08-15T09:00:00Z",
        status: "pending",
        serviceName: null,
        durationMinutes: null,
        staffDisplayName: null,
      },
    ] as const;
    const sorted = sortRunSheetChronologically([...rows]);
    expect(sorted[0].id).toBe("a");
    expect(sorted[1].id).toBe("b");
  });

  it("every status has a pinned, judgment-free label", () => {
    expect(RUN_SHEET_STATUS_LABELS.pending).toBe("Needs confirmation");
    expect(RUN_SHEET_STATUS_LABELS.confirmed).toBe("Confirmed");
    expect(RUN_SHEET_STATUS_LABELS.completed).toBe("Completed");
  });

  it("the server run-sheet query is day-scoped to the company day, not from now−1h", () => {
    // Regression: the run sheet selected from now−1h onward, so this
    // morning's bookings vanished once the hour passed while tomorrow's
    // bookings showed under today's heading. Today is one calendar day in
    // the company timezone (companyDayBounds); past rows render as done.
    const server = read("src/lib/decision-deck.functions.ts");
    expect(server).toContain("companyDayBounds");
    expect(server).toContain("day.startIso");
    expect(server).toContain("day.endIso");
    expect(server).not.toContain("Date.now() - 60 * 60 * 1000");
  });

  it("the server run-sheet query selects the customer name only — no other customer contact field", () => {
    // Follow-up-2: the run sheet names its real customer (owner surface;
    // the bookings page and the calendar day panel already show the name),
    // but email, phone, notes, and question answers stay off the wire.
    const server = read("src/lib/decision-deck.functions.ts");
    expect(server).toContain("customer_name");
    expect(server).not.toContain("customer_email");
    expect(server).not.toContain("customer_phone");
    expect(server).not.toContain("question_answers");
  });

  it("the server run-sheet query embeds staff from the real staff_members table", () => {
    // Regression: the query embedded `staff:staff(...)` but no `staff`
    // table exists — bookings.staff_id references staff_members, so
    // PostgREST rejected the whole run-sheet query (PGRST200), the deck
    // rendered "0 schedule rows" with the partial banner, while the
    // join-free counts still showed the upcoming bookings. The sibling
    // workline and bookings queries already use staff_members.
    const server = read("src/lib/decision-deck.functions.ts");
    expect(server).toContain("staff:staff_members(display_name)");
    expect(server).not.toContain("staff:staff(display_name)");
  });

  it("the run sheet renders the booking's real customer name plus its short reference", () => {
    // Follow-up-2: rows are name-carrying — the title is the real customer
    // name (never fabricated; "Customer booking" only when the booking has
    // no name). Follow-up-5 iteration 2: the muted line leads with service
    // . duration . staff and the short reference trails in its own muted
    // span — the same first-6 form the bookings page shows, never leading.
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain('{row.customerName || "Customer booking"}');
    expect(component).toContain("shortBookingReference(row.id)");
    expect(component).toContain("workspace-run-sheet-row__ref");
    // shortBookingReference already carries the "#" — the span must not
    // add a second one (v1 of this iteration rendered "##f3dedd").
    expect(component).not.toContain("#{shortBookingReference(row.id)}");
    const partsStart = component.indexOf("const metaParts = [");
    expect(partsStart).toBeGreaterThan(-1);
    const refIdx = component.indexOf("shortBookingReference(row.id)", partsStart);
    expect(component.indexOf("row.serviceName", partsStart)).toBeLessThan(refIdx);
    const wire = read("src/lib/decision-deck.functions.ts");
    expect(wire.slice(wire.indexOf("runSheet"))).toContain("customer_name");
  });
});

/* ---------------------------------------------------------------------------
 * 6b. Follow-up-2 — name-carrying rows, done as a state, no freshness pill.
 * --------------------------------------------------------------------------- */

describe("follow-up-2 today rows", () => {
  it("shortBookingReference is the first 6 of the booking id, the bookings-page form", () => {
    expect(shortBookingReference("f3dedd7a-1234-5678-9abc-def012345678")).toBe("#f3dedd");
    expect(shortBookingReference("80b1fd56")).toBe("#80b1fd");
  });

  it("a past done row carries no action control — done is a state, not a button", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).not.toContain('{isDone ? "Done"');
    // The action slot renders only for rows that are not done AND have a
    // real action (follow-up-6: confirmed rows carry no "On track" label).
    expect(component).toContain("{!isDone && safeAction !== null && (");
  });

  it("the Today header carries no 'Updated' freshness pill", () => {
    // Follow-up-2: the pill showed the server generation stamp as "Data
    // refreshed at …" — a fetch stamp, not a data-freshness claim. Removed
    // rather than relabelled; the header is title + date only.
    const component = read("src/components/decision-deck.tsx");
    expect(component).not.toContain("ws-updated-pill");
    expect(component).not.toContain("Data refreshed at");
    expect(component).not.toContain("updatedTimeFormatter");
  });
});

/* ---------------------------------------------------------------------------
 * 7. Momentum signals — source-backed, count-based, after the decision.
 * --------------------------------------------------------------------------- */

describe("momentum signals", () => {
  it("declares exactly the two sanctioned signal kinds", () => {
    expect([...MOMENTUM_SIGNAL_KINDS]).toEqual(["confirmed-next", "queue-momentum"]);
  });

  it("momentumFrom derives signals from the verified counts only", () => {
    const signals = momentumFrom({
      upcomingCount: 3,
      nextConfirmedAt: "2026-08-15T09:00:00Z",
    });
    const kinds = signals.map((s) => s.kind);
    expect(kinds).toContain("confirmed-next");
    expect(kinds).toContain("queue-momentum");
    // No signal carries anything but a caption and a governed tone.
    for (const signal of signals) {
      expect(Object.keys(signal)).toEqual(["kind", "caption", "tone"]);
      expect(signal.tone).not.toBe("coral");
    }
  });

  it("momentumFrom: an absent next confirmation renders only the queue signal", () => {
    const signals = momentumFrom({ upcomingCount: 2, nextConfirmedAt: null });
    expect(signals.map((s) => s.kind)).toEqual(["queue-momentum"]);
  });

  it("negative probe: a revenue signal must never enter the momentum line", () => {
    expect(() => {
      expect([...MOMENTUM_SIGNAL_KINDS]).toContain("revenue-growth");
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 8. Refresh policy — bounded, reusing the workspace floor.
 * --------------------------------------------------------------------------- */

describe("refresh policy", () => {
  it("pins the 30/90-second band", () => {
    expect(DECISION_REFRESH_MIN_INTERVAL_MS).toBe(30_000);
    expect(DECISION_REFRESH_MAX_INTERVAL_MS).toBe(90_000);
  });

  it("validateDecisionRefreshConfig: the deck's runtime config is inside the band", () => {
    const config = { staleTimeMs: 30_000, refetchIntervalMs: 60_000 };
    expect(validateDecisionRefreshConfig(config)).toBe(true);
  });

  it("validateDecisionRefreshConfig rejects configs under the floor or over the ceiling", () => {
    expect(validateDecisionRefreshConfig({ refetchIntervalMs: 20_000 })).toBe(false);
    expect(validateDecisionRefreshConfig({ refetchIntervalMs: 120_000 })).toBe(false);
    expect(validateDecisionRefreshConfig({ staleTimeMs: 15_000 })).toBe(false);
    expect(validateDecisionRefreshConfig({ refetchIntervalMs: Infinity })).toBe(false);
    expect(validateDecisionRefreshConfig(null as never)).toBe(false);
  });

  it("the deck component pins the refresh band through the validator", () => {
    const source = read("src/components/decision-deck.tsx");
    // Stale time resolves through the contract floor (30s literal on the
    // constant, not a local number), and the refetch interval resolves
    // through the validator — the component never carries local literals.
    expect(source).toContain("DECISION_REFRESH_MIN_INTERVAL_MS");
    expect(source).toContain("validateDecisionRefreshConfig");
  });

  it("negative probe: a 20-second refetch must fail the validator", () => {
    expect(() => {
      expect(validateDecisionRefreshConfig({ refetchIntervalMs: 20_000 })).toBe(true);
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 9. Content-free wire — counts, labels, stamps. Never customer content.
 * --------------------------------------------------------------------------- */

describe("content-free wire", () => {
  it("pins the allowed and forbidden wire payload fields", () => {
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("priority");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("awaitingCount");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("runSheet");
    // Follow-up: the heading date renders in the company timezone and the
    // conflict banner names the bookings it flags, so both ride the wire.
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("companyTimezone");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("conflictRows");
    // Follow-up-3: the Tomorrow KPI counts tomorrow's company day, so
    // the count rides the wire beside the upcoming count.
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("tomorrowCount");
    // Follow-up-2: the customer NAME rides the run-sheet rows (owner
    // surface), so it is no longer forbidden; email, phone, notes, and
    // question answers stay forbidden.
    expect(DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS).not.toContain("customer_name");
    expect(DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS).toContain("customer_email");
    expect(DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS).toContain("customer_phone");
    expect(DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS).toContain("notes");
    expect(DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS).toContain("question_answers");
  });

  it("the server payload never mentions a forbidden field", () => {
    const server = read("src/lib/decision-deck.functions.ts");
    for (const field of DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS) {
      expect(server).not.toContain(field);
    }
  });
});

/* ---------------------------------------------------------------------------
 * 10. Server functions — rate limiting, resilience, logs.
 * --------------------------------------------------------------------------- */

describe("server functions", () => {
  const serverSource = () => read("src/lib/decision-deck.functions.ts");

  it("declares the governed endpoint", () => {
    const source = serverSource();
    expect(source).toContain("getOwnerDecisionDeck");
  });

  it("rate-limits the deck through the decision bucket", () => {
    const source = serverSource();
    expect(source).toContain("workspace.decision");
    expect(source).toContain("checkWorkspaceBucket");
  });

  it("wraps every proof query in the resilience layer", () => {
    const source = serverSource();
    const occurrences = (source.match(/resilientWorkspaceCall\(/g) ?? []).length;
    expect(occurrences).toBeGreaterThanOrEqual(2);
    expect(source).toContain("logWorkspaceFailure");
    expect(source).toContain("recordWorkspaceDiagnostic");
  });

  it("classifies failures instead of swallowing them", () => {
    const source = serverSource();
    expect(source).toContain("classifySupabaseError");
    expect(source).toContain("maxAttempts");
  });

  it("the capacity-conflict probe checks genuine same-staff window overlap, not a count in a rolling window", () => {
    const source = serverSource();
    // The conflict proof joins against confirmed bookings only — a confirmed
    // overlap is a real scheduling problem; a pending one is not evidence
    // yet, and a cancelled booking never reaches the check.
    expect(source).toContain(`eq("status", "confirmed")`);
    // Regression: the old probe counted any two confirmed bookings inside
    // a rolling OVERLAP_WINDOW_MS — two adjacent 30-minute slots, or
    // tomorrow's bookings, counted as a conflict. The probe is now
    // day-scoped to the company day and reasons about real windows through
    // the pure helper (same staff, intersecting [start, start+duration)).
    expect(source).toContain("findOverlappingCandidates");
    expect(source).toContain("day.startIso");
    expect(source).not.toContain("OVERLAP_WINDOW_MS");
  });

  it("the conflict proof treats a single booking as 'no conflict'", () => {
    const source = serverSource();
    // The probe reads > 1 involved rows: one confirmed row in the window is
    // not a conflict — capacity-conflict requires at least two overlapping
    // confirmed rows (a single row can never overlap itself).
    expect(source).toMatch(/> ?1/);
  });
});

/* ---------------------------------------------------------------------------
 * 11. Registry wiring — bucket, diagnostics, telemetry.
 * --------------------------------------------------------------------------- */

describe("registry wiring", () => {
  it("registers the decision bucket", () => {
    const buckets = read("src/lib/workspace-buckets.server.ts");
    expect(buckets).toContain("workspace.decision");
    const match = buckets.match(
      /"workspace\.decision"[^}]*?limit:\s*(\d+)[\s\S]*?windowSec:\s*(\d+)/,
    );
    expect(match).not.toBeNull();
    expect(Number(match![1])).toBeGreaterThan(0);
    expect(Number.isFinite(Number(match![2]))).toBe(true);
  });

  it("exposes the decision deck to the diagnostic window", () => {
    const diagnostics = read("src/lib/workspace-diagnostics.server.ts");
    expect(diagnostics).toContain("decision-deck");
    expect(diagnostics).toContain("getOwnerDecisionDeck");
  });

  it("exposes the decision deck to the bounded health telemetry", () => {
    const health = read("src/lib/workspace-health.functions.ts");
    expect(health).toContain("getOwnerDecisionDeck");
  });
});

/* ---------------------------------------------------------------------------
 * 12. Cross-file wiring — dashboard, component, CSS, TODO.
 * --------------------------------------------------------------------------- */

describe("cross-file wiring", () => {
  it("the dashboard leads with the Decision Deck for owners", () => {
    const route = read("src/routes/_authenticated/dashboard.index.tsx");
    expect(route).toContain("DecisionDeck");
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("DECISION_QUERY_KEY");
    // The deck owns one query, registered under the governed key.
    expect(component).toContain("queryKey: [DECISION_QUERY_KEY]");
  });

  it("the deck component observes its own failures through the health contract", () => {
    const component = read("src/components/decision-deck.tsx");
    // The deck query lives inside the component, so its failures are observed
    // there via the governed endpoint name — never a guessed label.
    expect(component).toContain("observeFailure");
    expect(component).toContain("getOwnerDecisionDeck");
  });

  it("keeps the Workline out of the header and the decision widget (Phase C)", () => {
    // The strip left the header entirely: status lives in a status card
    // inside the page content, and the Workline itself still renders only
    // inside the staff flow view's content. Neither the shell nor the deck
    // mounts it — the deck must not duplicate it either.
    const component = read("src/components/decision-deck.tsx");
    const shell = read("src/components/team-shell.tsx");
    const flowView = read("src/components/staff-flow-view.tsx");
    expect(component).not.toContain("LiveWorkline");
    expect(shell).not.toContain("LiveWorkline");
    expect(flowView).toContain("LiveWorkline");
    // The deck never demotes the deck into the legacy pulse-card grid.
    expect(component).not.toContain("OwnerWorkspaceHome");
  });

  it("the stylesheet carries the deck surface classes", () => {
    const css = read("src/styles.css");
    expect(css).toContain(".workspace-deck-root {");
    expect(css).toContain(".workspace-decision {");
    expect(css).toContain(".workspace-decision__icon {");
    expect(css).toContain(".workspace-run-sheet-row {");
    expect(css).toContain(".workspace-deck__momentum {");
  });

  it("uses the current RG-5 ledger instead of asserting historical §5.1 completion", () => {
    const todo = read("TODO-PHASES-1-12.md");
    expect(todo).toContain("Classify and reconcile the full-suite static-contract drift");
    expect(todo).toContain("do not mark historical R4–R10 delivery rows complete");
  });

  it("negative probe: the deck must never render a legacy pulse-card widget", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(() => {
      expect(component).toContain("PulseMetric");
    }).toThrow();
  });

  it("the old owner home is no longer the dashboard lead", () => {
    const route = read("src/routes/_authenticated/dashboard.index.tsx");
    expect(route).not.toContain("<OwnerWorkspaceHome");
  });
});


describe("source-of-truth release evidence", () => {
  it("ships the Phase 5.1 source-of-truth document with the current contract version", () => {
    const document = read("docs/decision-deck-source-of-truth.md");
    expect(document).toContain("Recovery Plan Phase 5.1");
    expect(document).toContain(`DECISION_DECK_CONTRACT_VERSION = \"${DECISION_DECK_CONTRACT_VERSION}\"`);
    expect(document).toContain("one operational decision");
    expect(document).toContain("name-carrying run sheet");
  });

  it("documents every closed priority and sanctioned destination", () => {
    const document = read("docs/decision-deck-source-of-truth.md");
    for (const priority of DECISION_PRIORITIES) expect(document).toContain(`\`${priority}\``);
    for (const path of DECISION_DECK_ACTION_PATHS) expect(document).toContain(`\`${path}\``);
    expect(document).toContain("unanswered customer inquiries");
    expect(document).toContain("payment exceptions");
  });

  it("documents operational safeguards rather than presenting the deck as a visual-only mock", () => {
    const document = read("docs/decision-deck-source-of-truth.md");
    expect(document).toContain("workspace.decision");
    expect(document).toContain("resilientWorkspaceCall");
    expect(document).toContain("logWorkspaceFailure");
    expect(document).toContain("thirty-to-ninety-second refresh band");
    // Follow-up-2: customer names now ride the run-sheet rows, so the
    // prohibition names the fields that stay off the wire.
    expect(document).toContain("Email addresses, phone numbers, notes, question answers");
  });
});

/* ---------------------------------------------------------------------------
 * 13. Tomorrow KPI — the company day after today, counted like Upcoming.
 * --------------------------------------------------------------------------- */

describe("tomorrow KPI (follow-up-3)", () => {
  it("rides the wire as a governed count", () => {
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("tomorrowCount");
  });

  it("is computed server-side from the next company day, not a rolling window", () => {
    const server = codeOnly(read("src/lib/decision-deck.functions.ts"));
    expect(server).toContain("companytomorrowbounds");
    expect(server).toContain("tomorrowcount");
    expect(server).toContain("tomorrow.startiso");
    expect(server).toContain("tomorrow.endiso");
  });

  it("renders as a Tomorrow tile in the Today KPI strip", () => {
    const component = codeOnly(read("src/components/decision-deck.tsx"));
    expect(component).toContain("tomorrowcount");
    expect(component).toContain('ws-kpi-tile__label">tomorrow');
    expect(component).toContain("ws-kpi-strip--four");
  });

  it("groups the calendar by the company day, never the viewer's local day", () => {
    const calendar = codeOnly(read("src/components/workspace-calendar.tsx"));
    expect(calendar).toContain("companydaykey");
    expect(calendar).toContain("groupbookingsbydayintimezone");
    expect(calendar).toContain("getmycompanytimezone");
    const lib = codeOnly(read("src/lib/workspace-calendar.ts"));
    expect(lib).toContain("groupbookingsbydayintimezone");
  });
});

/* ---------------------------------------------------------------------------
 * 14. Follow-up-5 — Today hierarchy: one primary surface (the schedule).
 * --------------------------------------------------------------------------- */

describe("follow-up-5 today hierarchy", () => {
  it("the KPI strip is an unboxed at-a-glance line that still renders all four numbers", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("ws-kpi-strip--plain");
    expect(component).toContain("ws-kpi-strip--four");
    for (const label of ["Upcoming", "Tomorrow", "Awaiting confirmation", "Next confirmed"]) {
      expect(component).toContain(`ws-kpi-tile__label">${label}`);
    }
    const css = read("src/styles/dashboard-fixes.css");
    const start = css.indexOf(".ws-kpi-strip--plain {");
    expect(start).toBeGreaterThan(-1);
    const rule = css.slice(start, css.indexOf("}", start));
    expect(rule).toContain("background: transparent");
    expect(rule).toContain("border: 0");
  });

  it("the calm lead is a slim inline row with no button; its action moves to the schedule header", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("workspace-decision--calm");
    expect(component).toContain("workspace-decision__title");
    expect(component).toContain("headerAction={");
    expect(component).toContain("leadCopy.nextActionLabel");
    // The sanctioned destination still comes from the contract map, never
    // an invented route.
    expect(component).toContain("isValidDecisionActionPath(leadCopy.nextActionPath)");
  });

  it("attention leads keep an alert row with a quiet secondary action", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("workspace-decision--alert");
    expect(component).toContain("workspace-button--secondary");
  });

  it("breakdown panels render only with more than one distinct entry", () => {
    // A single category at 100% communicates nothing: with seed data both
    // panels disappear, and they return when real data has variety.
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("panel.entries.length > 1");
    expect(component).toContain("if (panels.length === 0) return null;");
  });

  it("run-sheet rows lead with time and name in ink, meta in ink-2", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("workspace-run-sheet-row__name");
    expect(component).toContain("workspace-run-sheet-row__meta");
    // The pinned name + short-reference rendering is untouched.
    expect(component).toContain('{row.customerName || "Customer booking"}');
    const css = read("src/styles/dashboard-fixes.css");
    const timeStart = css.lastIndexOf(".que-workspace .workspace-run-sheet-row__time {");
    expect(timeStart).toBeGreaterThan(-1);
    const timeRule = css.slice(timeStart, css.indexOf("}", timeStart));
    expect(timeRule).toContain("font-size: 1.125rem");
    expect(timeRule).toContain("color: var(--ds-ink)");
    // The schedule title never breaks mid-word on narrow screens: the
    // header-actions span wraps internally instead.
    expect(css).toContain(
      ".que-workspace .workspace-panel--schedule .workspace-panel__header h2 {",
    );
    const headStart = css.indexOf(
      ".que-workspace .workspace-panel--schedule .workspace-panel__header h2 {",
    );
    const headRule = css.slice(headStart, css.indexOf("}", headStart));
    expect(headRule).toContain("white-space: nowrap");
  });

  it("content operations are one footer sentence with no section and no invented counts", () => {
    const component = read("src/components/decision-deck.tsx");
    // Follow-up-6: the two-column flex row read as a mini-section, so the
    // sentence and the link now flow as one footer sentence. No heading,
    // no section wrapper, no eyebrow.
    expect(component).toContain("workspace-content-entry__text");
    expect(component).not.toContain("workspace-content-entry__eyebrow");
    expect(component).not.toContain("content-operations-title");
    expect(component).not.toContain('aria-label="Content operations"');
    expect(component).not.toContain('<section className="workspace-content-entry"');
    expect(component).toContain('<p className="workspace-content-entry">');
    // The link is inline in the same sentence, not a separate column.
    expect(component).toContain('{" — "}');
    expect(component).toContain("Open content");
    // The deck payload carries no content data to render: no post/page/form
    // counts, no latest item — adding one would be a new data contract, so
    // the entry stays navigation-only and nothing is invented.
    for (const field of DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS) {
      expect(field).not.toMatch(/content|post|page|form/i);
    }
    // The footer sentence is anchored by a hairline, not a flex row.
    const css = read("src/styles/dashboard-fixes.css");
    const entryStart = css.lastIndexOf(".que-workspace .workspace-content-entry {");
    expect(entryStart).toBeGreaterThan(-1);
    const entryRule = css.slice(entryStart, css.indexOf("}", entryStart));
    expect(entryRule).toContain("border-top: 1px solid var(--ds-line)");
    expect(entryRule).not.toContain("display: flex");
  });
});

/* ---------------------------------------------------------------------------
 * 15. Follow-up-5 iteration 2 — meta order, Tomorrow preview, header wrap,
 *     KPI presence, calm relabel.
 * --------------------------------------------------------------------------- */

describe("follow-up-5 iteration 2", () => {
  it("the calm action reads 'Open the calendar' on the same calendar route", () => {
    expect(DECISION_COPY["calm-with-work"].nextActionLabel).toBe("Open the calendar");
    expect(DECISION_COPY["calm-with-work"].nextActionPath).toBe("/dashboard/calendar");
    // The label changed; the destination did not — the governed copy path
    // still lands on the calendar route.
    expect(DECISION_DECK_ACTION_PATHS).toContain("/dashboard/calendar");
  });

  it("tomorrow rows ride the wire in the run-sheet shape, governed like the count", () => {
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("tomorrowRows");
    expect(DECISION_WIRE_PAYLOAD_ALLOWED_FIELDS).toContain("tomorrowFailed");
    const server = read("src/lib/decision-deck.functions.ts");
    expect(server).toContain("tomorrowRows: DecisionRunSheetRow[]");
    const block = server.slice(server.indexOf("5b. Tomorrow sheet"));
    expect(block).toContain("tomorrow.startIso");
    expect(block).toContain("tomorrow.endIso");
    // Same active statuses as the run sheet and the Tomorrow count —
    // cancelled bookings can never appear in the preview.
    expect(block).toContain("DECISION_ACTIVE_STATUSES");
    expect(block).toContain("customer_name");
    expect(block).toContain("service:services(name, duration_minutes)");
    expect(block).toContain("staff:staff_members(display_name)");
    expect(block).toContain("sortRunSheetChronologically");
  });

  it("the Tomorrow preview renders below the schedule, only after resolution", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("TomorrowPreview");
    expect(component).toContain("workspace-tomorrow-preview");
    expect(component).toContain("rows={deck.tomorrowRows");
    expect(component).toContain("Nothing booked tomorrow");
    expect(component).toContain("Tomorrow couldn&apos;t load");
    // Unboxed: no white-card class on the preview section, and the section
    // is gated on resolution like the run sheet — never during loading.
    expect(component).not.toContain("workspace-tomorrow-preview workspace-panel");
    const renderIdx = component.indexOf("<TomorrowPreview");
    expect(renderIdx).toBeGreaterThan(-1);
    expect(component.slice(0, renderIdx)).toContain("!isLoading");
  });

  it("KPI values are 24px (1.5rem) in the unboxed strip, desktop and mobile", () => {
    const css = read("src/styles/dashboard-fixes.css");
    const start = css.indexOf(".ws-kpi-strip--plain .ws-kpi-tile__value {");
    expect(start).toBeGreaterThan(-1);
    const rule = css.slice(start, css.indexOf("}", start));
    expect(rule).toContain("font-size: 1.5rem");
    const mobile = css.slice(css.indexOf("@media (max-width: 640px)", start));
    expect(mobile).toContain("font-size: 1.5rem");
  });

  it("the meta is 14px ink-2 with the ref in its own muted span, and past rows stay legible", () => {
    const css = read("src/styles/dashboard-fixes.css");
    const metaStart = css.lastIndexOf(".que-workspace .workspace-run-sheet-row__meta {");
    expect(metaStart).toBeGreaterThan(-1);
    const metaRule = css.slice(metaStart, css.indexOf("}", metaStart));
    expect(metaRule).toContain("font-size: 0.875rem");
    expect(metaRule).toContain("color: var(--ds-ink-2)");
    const refStart = css.indexOf(".que-workspace .workspace-run-sheet-row__ref {");
    expect(refStart).toBeGreaterThan(-1);
    const refRule = css.slice(refStart, css.indexOf("}", refStart));
    expect(refRule).toContain("color: var(--ds-muted)");
    // The v1 faintness was the base layer's past-row opacity (0.62), not
    // the meta colour: the fixes layer lifts it to 0.8.
    const pastStart = css.lastIndexOf(
      ".que-workspace .workspace-run-sheet-row--past {",
    );
    expect(pastStart).toBeGreaterThan(-1);
    const pastRule = css.slice(pastStart, css.indexOf("}", pastStart));
    expect(pastRule).toContain("opacity: 0.8");
  });

  it("the schedule header wraps to its own left-aligned line at narrow widths", () => {
    const css = read("src/styles/dashboard-fixes.css");
    const media = css.indexOf("@media (max-width: 640px)", css.indexOf("workspace-panel__header-actions"));
    expect(media).toBeGreaterThan(-1);
    const block = css.slice(media, media + 600);
    expect(block).toContain(".workspace-panel--schedule .workspace-panel__header {");
    expect(block).toContain("flex-wrap: wrap");
    expect(block).toContain("flex-basis: 100%");
    expect(block).toContain("justify-content: flex-start");
  });
});

/* ---------------------------------------------------------------------------
 * 16. Follow-up-6 (Worker B, schedule rows) — drop the redundant
 *     "On track" label, shorten the technical-looking refs, neutral hover,
 *     and a meta that can never dangle a separator at a line break.
 * --------------------------------------------------------------------------- */

describe("follow-up-6 schedule rows", () => {
  const confirmedRow = {
    id: "f3dedd7a-1234-5678-9abc-def012345678",
    customerName: "Amara Diallo",
    scheduledAt: "2026-11-21T16:00:00.000Z",
    status: "confirmed" as const,
    serviceName: "Consultation",
    durationMinutes: 30,
    staffDisplayName: "Staff A",
  };

  it("nextSafeActionFor returns null for confirmed rows, review for pending", () => {
    // Derivation: the run sheet carries only pending + confirmed rows, so
    // "On track" beside every CONFIRMED pill restated the status.
    expect(nextSafeActionFor(confirmedRow)).toBeNull();
    expect(nextSafeActionFor({ ...confirmedRow, status: "pending" })).toBe(
      "Review booking",
    );
  });

  it("no 'On track' label remains in the run-sheet code path", () => {
    // codeOnly strips comments and lowercases, so the probes are lowercase.
    const lib = codeOnly(read("src/lib/decision-deck.ts"));
    const component = codeOnly(read("src/components/decision-deck.tsx"));
    expect(lib).not.toContain("on track");
    expect(component).not.toContain("on track");
    expect(component).toContain("safeaction !== null");
  });

  it("the short reference is the first 6 of the id at every render site", () => {
    expect(shortBookingReference("f3dedd7a-1234-5678-9abc-def012345678")).toBe("#f3dedd");
    const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");
    expect(bookings).toContain("slice(0, 6)");
    // The public confirmation page shows the same form the owner sees.
    const book = read("src/routes/u.$slug.book.tsx");
    expect(book).toContain("confirmation.id.slice(0, 6)");
    // Search still indexes the first 8, so an older 8-char reference
    // (and the new 6-char one, a substring of it) still matches.
    expect(bookings).toContain("booking.id.slice(0, 8)");
  });

  it("the run-sheet hover is the neutral --ds-soft wash, not a live tint", () => {
    const css = read("src/styles/dashboard-fixes.css");
    const start = css.indexOf(".que-workspace .workspace-run-sheet-row:hover {");
    expect(start).toBeGreaterThan(-1);
    const rule = css.slice(start, css.indexOf("}", start));
    expect(rule).toContain("background: var(--ds-soft)");
    expect(rule).not.toContain("--ws-live-soft");
  });

  it("the meta is flex items with a gap and no literal separator between items", () => {
    const component = read("src/components/decision-deck.tsx");
    const metaStart = component.indexOf('className="workspace-run-sheet-row__meta"');
    expect(metaStart).toBeGreaterThan(-1);
    const metaBlock = component.slice(metaStart, component.indexOf("</p>", metaStart));
    expect(metaBlock).not.toContain('join(" · ")');
    // The old construction built the line by joining parts and appending
    // a trailing separator; the flex items carry no separator at all.
    expect(metaBlock).not.toContain("metaParts.join");
    expect(metaBlock).toContain("workspace-run-sheet-row__meta-item");
    // The staff+ref group still stays together inside nowrap; its
    // internal " · " can never straddle a break.
    expect(metaBlock).toContain('whiteSpace: "nowrap"');
    const css = read("src/styles/dashboard-fixes.css");
    const cssStart = css.lastIndexOf(".que-workspace .workspace-run-sheet-row__meta {");
    expect(cssStart).toBeGreaterThan(-1);
    const rule = css.slice(cssStart, css.indexOf("}", cssStart));
    expect(rule).toContain("display: flex");
    expect(rule).toContain("flex-wrap: wrap");
    expect(rule).toContain("column-gap: 0.5rem");
  });
});
