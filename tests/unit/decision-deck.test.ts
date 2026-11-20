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
  sortRunSheetChronologically,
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
  it("declares the 5.1.0 version", () => {
    expect(DECISION_DECK_CONTRACT_VERSION).toBe("5.1.0");
  });

  it("is pinned inside the contract source header", () => {
    const source = read("src/lib/decision-deck.ts");
    expect(source).toMatch(/DECISION_DECK_CONTRACT_VERSION\s*=\s*"5\.1\.0"/);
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
        customerLabel: "Customer booking",
        scheduledAt: "2026-08-16T12:00:00Z",
        status: "confirmed",
        serviceName: null,
        durationMinutes: null,
        staffDisplayName: null,
      },
      {
        id: "a",
        customerLabel: "Customer booking",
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

  it("negative probe: the server run-sheet query must select no customer contact field", () => {
    const server = read("src/lib/decision-deck.functions.ts");
    expect(() => {
      expect(server).toContain("customer_name");
    }).toThrow();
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

  it("negative probe: the component must never render 'Customer booking' with identity context", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("Customer booking");
    const wire = read("src/lib/decision-deck.functions.ts");
    expect(() => {
      expect(wire.slice(wire.indexOf("runSheet"))).toContain("customer_name");
    }).toThrow();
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
    expect(DECISION_WIRE_PAYLOAD_FORBIDDEN_FIELDS).toContain("customer_name");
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
    expect(document).toContain("identity-free run sheet");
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
    expect(document).toContain("Customer names, email addresses, phone numbers");
  });
});
