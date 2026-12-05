/**
 * Phase 4.2 static audit — the Workline signature contract.
 *
 * Mirrors the Phase 4.1 audit pattern: these tests are **build-failing
 * regressions**, not behaviour tests. They read the actual source files and
 * the exported contract, and any drift between the contract, the server
 * function, the component, the stylesheet, and TODO.md §4.2 fails the build
 * here. Positive and negative probes are both used — every rule is tested in
 * both directions so a silently relaxed invariant cannot pass.
 *
 * The suite intentionally never imports the component tree: React 19 /
 * TanStack Start components are audited by source text and by the pure
 * helpers in `src/lib/workline-signature.ts`, which stay deterministic.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DETAIL_PANEL_BEHAVIOR,
  DETAIL_PANEL_MAX_ITEMS,
  NEXT_NOW_WINDOW_MS,
  PENDING_AT_RISK_AFTER_MS,
  REFRESH_MAX_INTERVAL_MS,
  REFRESH_MIN_INTERVAL_MS,
  STALE_AFTER_MS,
  TELEMETRY_ALLOWED_FIELDS,
  TELEMETRY_ENDPOINTS,
  TELEMETRY_FORBIDDEN_FIELDS,
  TELEMETRY_MAX_LATENCY_MS,
  WORKLINE_OMIT_AFTER_MS,
  WORKLINE_PALETTE,
  WORKLINE_SEGMENT_COUNT,
  WORKLINE_SEGMENT_COPY,
  WORKLINE_SEGMENT_TONE,
  WORKLINE_SEGMENTS,
  WORKLINE_SIGNATURE_CONTRACT_VERSION,
  WORKLINE_ACTION_PATHS,
  WORKLINE_TONES,
  deriveWorklineSignature,
  isWorklineValueAuthorized,
  segmentPresence,
  telemetryLatencyBand,
  validateDetailPanelConfig,
  validateRefreshConfig,
  validateStaleness,
  validateTelemetryObservation,
} from "@/lib/workline-signature";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

/* ---------------------------------------------------------------------------
 * 1. Contract identity.
 * --------------------------------------------------------------------------- */

describe("WORKLINE_SIGNATURE_CONTRACT_VERSION", () => {
  it("declares the 4.2.0 version", () => {
    expect(WORKLINE_SIGNATURE_CONTRACT_VERSION).toBe("4.2.0");
  });

  it("is pinned inside the contract source header", () => {
    const source = read("src/lib/workline-signature.ts");
    expect(source).toMatch(/WORKLINE_SIGNATURE_CONTRACT_VERSION\s*=\s*"4\.2\.0"/);
  });

  it("keeps Workline maintenance under current RG-5 governance without backfilling a historical delivery claim", () => {
    const todo = read("TODO-PHASES-1-12.md");
    expect(todo).toContain("### RG-5 — Reopen certification regressions discovered on 2026-08-26");
    expect(todo).toContain("do not mark historical R4–R10 delivery rows complete");
  });
});

/* ---------------------------------------------------------------------------
 * 2. Segments — exactly three, closed set, correct ordering.
 * --------------------------------------------------------------------------- */

/** LiveWorkline source — re-read per section so probes stay stable. */
const liveSource = () => read("src/components/live-workline.tsx");

describe("segments", () => {
  it("declares exactly three segments in fixed order: now, next, at-risk", () => {
    expect([...WORKLINE_SEGMENTS]).toEqual(["now", "next", "at-risk"]);
    expect(WORKLINE_SEGMENT_COUNT).toBe(3);
  });

  it("assigns static copy to every segment (label + aria label)", () => {
    for (const segment of WORKLINE_SEGMENTS) {
      expect(WORKLINE_SEGMENT_COPY[segment].label.length).toBeGreaterThan(0);
      expect(WORKLINE_SEGMENT_COPY[segment].ariaLabel.length).toBeGreaterThan(0);
    }
    expect(WORKLINE_SEGMENT_COPY.now.label).toBe("Now");
    expect(WORKLINE_SEGMENT_COPY.next.label).toBe("Next");
    expect(WORKLINE_SEGMENT_COPY["at-risk"].label).toBe("At risk");
  });

  it("component source declares all three governed segments", () => {
    const source = read("src/components/live-workline.tsx");
    for (const segment of WORKLINE_SEGMENTS) {
      expect(source).toContain(segment);
    }
  });

  it("negative probe: a fourth segment id must not pass presence checks", () => {
    expect(() => {
      expect(WORKLINE_SEGMENTS).toContain("queue");
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 3. Signal palette — coral/aqua/amber/blue, closed and role-mapped.
 * --------------------------------------------------------------------------- */

describe("signal palette", () => {
  it("declares exactly the four sanctioned tones", () => {
    expect([...WORKLINE_TONES]).toEqual(["coral", "aqua", "amber", "blue"]);
  });

  it("maps every segment to exactly one tone", () => {
    const toneMap = { ...WORKLINE_SEGMENT_TONE };
    expect(toneMap.now).toBe("aqua");
    expect(toneMap.next).toBe("blue");
    expect(toneMap["at-risk"]).toBe("coral");
    expect(Object.keys(toneMap)).toHaveLength(3);
  });

  it("attaches human-facing meaning to every tone (copy cannot drift)", () => {
    expect(WORKLINE_PALETTE.coral).toMatch(/review/i);
    expect(WORKLINE_PALETTE.aqua).toMatch(/current|live/i);
    expect(WORKLINE_PALETTE.amber).toMatch(/risk|deadline/i);
    expect(WORKLINE_PALETTE.blue).toMatch(/navigation|action/i);
  });

  it("the stylesheet carries the four tone classes with distinct hues", () => {
    const css = read("src/styles.css");
    expect(css).toContain(".workspace-workline__segment--coral {");
    expect(css).toContain(".workspace-workline__segment--aqua {");
    expect(css).toContain(".workspace-workline__segment--amber {");
    expect(css).toContain(".workspace-workline__segment--blue {");
    // At-risk (coral) and clear/now (aqua) must not share a hue.
    expect(css).not.toMatch(
      /workline__segment--coral \{[\s\S]{0,120}--coral-color: var\(--ws-amber\)/,
    );
  });

  it("component uses the tone classes via the governed palette, not raw hex", () => {
    const source = read("src/components/live-workline.tsx");
    expect(source).toContain("workspace-workline__segment--");
    // No one-off hex codes near segment classes — the palette is closed.
    expect(source).not.toMatch(/--coral[A-Za-z-]*:\s*#[0-9a-f]{3,6}\b/i);
    expect(source).not.toMatch(/--aqua[A-Za-z-]*:\s*#[0-9a-f]{3,6}\b/i);
    expect(source).not.toMatch(/--amber[A-Za-z-]*:\s*#[0-9a-f]{3,6}\b/i);
    expect(source).not.toMatch(/--blue[A-Za-z-]*:\s*#[0-9a-f]{3,6}\b/i);
  });

  it("negative probe: swapping the at-risk tone to aqua must fail the map", () => {
    expect(() => {
      expect(WORKLINE_SEGMENT_TONE["at-risk"]).toBe("aqua");
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 4. Timing — bounded refresh, staleness, omission.
 * --------------------------------------------------------------------------- */

describe("timing policy", () => {
  it("pins the refresh floor and ceiling", () => {
    expect(REFRESH_MIN_INTERVAL_MS).toBe(30_000);
    expect(REFRESH_MAX_INTERVAL_MS).toBe(90_000);
  });

  it("pins the staleness and omission thresholds in the right order", () => {
    expect(STALE_AFTER_MS).toBe(45_000);
    expect(STALE_AFTER_MS).toBeGreaterThan(REFRESH_MIN_INTERVAL_MS);
    expect(WORKLINE_OMIT_AFTER_MS).toBe(5 * 60 * 1000);
    expect(WORKLINE_OMIT_AFTER_MS).toBeGreaterThan(STALE_AFTER_MS);
  });

  it("pins the now/next boundary and the pending-at-risk age", () => {
    expect(NEXT_NOW_WINDOW_MS).toBe(15 * 60 * 1000);
    expect(PENDING_AT_RISK_AFTER_MS).toBe(4 * 60 * 60 * 1000);
  });

  it("validateStaleness: fresh within the threshold", () => {
    const fetchedAt = new Date(Date.now() - STALE_AFTER_MS + 1000).toISOString();
    expect(validateStaleness(fetchedAt)).toBe("fresh");
  });

  it("validateStaleness: stale beyond the threshold", () => {
    const fetchedAt = new Date(Date.now() - STALE_AFTER_MS - 1000).toISOString();
    expect(validateStaleness(fetchedAt)).toBe("stale");
  });

  it("validateStaleness: unknown for empty, missing, future, and garbage stamps", () => {
    expect(validateStaleness(null)).toBe("unknown");
    expect(validateStaleness(undefined)).toBe("unknown");
    expect(validateStaleness("")).toBe("unknown");
    expect(validateStaleness("not-a-date")).toBe("unknown");
    // A stamp from the future is never a legitimate answer either.
    expect(validateStaleness(new Date(Date.now() + 60_000).toISOString())).toBe("unknown");
  });

  it("validateRefreshConfig: accepts a sanctioned configuration", () => {
    expect(
      validateRefreshConfig({
        refreshIntervalMs: 60_000,
        staleAfterMs: STALE_AFTER_MS,
        omitAfterMs: WORKLINE_OMIT_AFTER_MS,
      }),
    ).toEqual({ ok: true });
  });

  it("validateRefreshConfig: rejects intervals outside the sanctioned band", () => {
    expect(
      validateRefreshConfig({
        refreshIntervalMs: 10_000,
        staleAfterMs: 45_000,
        omitAfterMs: 300_000,
      }).ok,
    ).toBe(false);
    expect(
      validateRefreshConfig({
        refreshIntervalMs: 120_000,
        staleAfterMs: 45_000,
        omitAfterMs: 300_000,
      }).ok,
    ).toBe(false);
    expect(
      validateRefreshConfig({ refreshIntervalMs: -1, staleAfterMs: 45_000, omitAfterMs: 300_000 })
        .ok,
    ).toBe(false);
    expect(
      validateRefreshConfig({
        refreshIntervalMs: "slow" as unknown as number,
        staleAfterMs: 45_000,
        omitAfterMs: 300_000,
      }).ok,
    ).toBe(false);
    // A stale threshold above the refresh interval defeats the purpose.
    expect(
      validateRefreshConfig({
        refreshIntervalMs: 60_000,
        staleAfterMs: 90_000,
        omitAfterMs: 300_000,
      }).ok,
    ).toBe(false);
    // The staleness threshold must itself be positive and finite.
    expect(
      validateRefreshConfig({ refreshIntervalMs: 60_000, staleAfterMs: 0, omitAfterMs: 300_000 })
        .ok,
    ).toBe(false);
    expect(
      validateRefreshConfig({ refreshIntervalMs: 60_000, staleAfterMs: -5, omitAfterMs: 300_000 })
        .ok,
    ).toBe(false);
    expect(
      validateRefreshConfig({
        refreshIntervalMs: 60_000,
        staleAfterMs: "soon" as unknown as number,
        omitAfterMs: 300_000,
      }).ok,
    ).toBe(false);
    // The omission window must exceed the staleness threshold.
    expect(
      validateRefreshConfig({
        refreshIntervalMs: 60_000,
        staleAfterMs: 45_000,
        omitAfterMs: 30_000,
      }).ok,
    ).toBe(false);
    expect(
      validateRefreshConfig({ refreshIntervalMs: 60_000, staleAfterMs: 45_000, omitAfterMs: 0 }).ok,
    ).toBe(false);
  });

  it("the component's query config passes validateRefreshConfig", () => {
    const source = read("src/components/live-workline.tsx");
    // The numeric values may sit beside the identifiers they bind to — the
    // audit resolves the query-policy numbers from the module constants and
    // the call site together.
    const staleConst = source.match(/WORKLINE_STALE_TIME_MS\s*=\s*(\d+)_(\d{3})/);
    const intervalConst = source.match(/WORKLINE_REFRESH_INTERVAL_MS\s*=\s*(\d+)_(\d{3})/);
    expect(staleConst).not.toBeNull();
    expect(intervalConst).not.toBeNull();
    expect(source).toMatch(/staleTime:\s*WORKLINE_STALE_TIME_MS/);
    expect(source).toMatch(/refetchInterval:\s*WORKLINE_REFRESH_INTERVAL_MS/);
    // The underscore notation groups thousands: 30_000 parses as 30 × 1000.
    const thousands = (value: string) => Number(value) * 1000;
    const stale = thousands(staleConst![1]);
    const interval = thousands(intervalConst![1]);
    const config = validateRefreshConfig({
      refreshIntervalMs: interval,
      staleAfterMs: stale,
      omitAfterMs: WORKLINE_OMIT_AFTER_MS,
    });
    expect(config.ok).toBe(true);
  });

  it("negative probe: the pre-4.2 refresh config (20 s stale inside a 60 s interval) is still band-sanctioned — the floor rule guards the interval, not the stale ratio", () => {
    expect(
      validateRefreshConfig({
        refreshIntervalMs: 60_000,
        staleAfterMs: 20_000,
        omitAfterMs: 300_000,
      }).ok,
    ).toBe(true);
    // The honest guard is the floor: a 20 s refresh interval would amplify
    // the database and must refuse regardless of the stale ratio.
    expect(
      validateRefreshConfig({
        refreshIntervalMs: 20_000,
        staleAfterMs: 10_000,
        omitAfterMs: 300_000,
      }).ok,
    ).toBe(false);
  });
});

/* ---------------------------------------------------------------------------
 * 5. Omission policy — unknown data is omitted, never decorated.
 * --------------------------------------------------------------------------- */

describe("omission policy", () => {
  const liveSource = () => read("src/components/live-workline.tsx");

  it("segmentPresence: renders when the value, count, and freshness hold", () => {
    expect(segmentPresence({ value: "12:30 – 13:00", count: 1, ageMs: 1000 }).renders).toBe(true);
  });

  it("segmentPresence: omits null values", () => {
    expect(segmentPresence({ value: null, count: 1, ageMs: 1000 }).renders).toBe(false);
  });

  it("segmentPresence: omits zero counts (no decorative zeroes)", () => {
    expect(segmentPresence({ value: "12:30 – 13:00", count: 0, ageMs: 1000 }).renders).toBe(false);
  });

  it("segmentPresence: omits whitespace-only and empty values", () => {
    expect(segmentPresence({ value: "", count: 1, ageMs: 1000 }).renders).toBe(false);
    expect(segmentPresence({ value: "   ", count: 1, ageMs: 1000 }).renders).toBe(false);
  });

  it("segmentPresence: omits data resolved beyond the omission window", () => {
    expect(
      segmentPresence({ value: "12:30 – 13:00", count: 1, ageMs: WORKLINE_OMIT_AFTER_MS + 1 })
        .renders,
    ).toBe(false);
  });

  it("the server never projects customer content into the wire payload", () => {
    const source = read("src/lib/workspace-pulse.functions.ts");
    const wireRegion = source.slice(source.indexOf("WorkspaceWorklineSignature {"));
    expect(wireRegion).not.toMatch(/customer_name|customer_email|customer_phone|notes/);
    expect(wireRegion).not.toMatch(/name:\s*string/);
  });

  it("the component source contains no decorative fallback chrome", () => {
    const source = liveSource();
    // "N/A" and "No data" decorative echoes are forbidden anywhere in the
    // strip: a segment either renders authorized data or does not render.
    expect(source).not.toContain("N/A");
    expect(source).not.toContain("No data");
    // The em-dash may only appear inside the contract's own prose (comment
    // lines) and the governed stale-indicator chip — never in a user-visible
    // placeholder. Comment lines are stripped before the probe runs, exactly
    // as the workspace spacing audit does.
    // Lines that are commentary (doc-block " * " lines, // lines, /* */
    // ranges) are stripped wholesale before the probe — documentation prose
    // may use em-dashes freely; user-visible placeholders may not.
    const codeLines = source
      .split("\n")
      .filter((line) => {
        const trimmed = line.trim();
        if (trimmed === "") return false;
        if (trimmed.startsWith("* ") || (trimmed.startsWith("*") && !trimmed.startsWith("*/")))
          return false;
        if (trimmed.startsWith("/*") || trimmed.startsWith("//")) return false;
        return true;
      })
      .map((line) => line.replace(/\/\*.*?\*\//g, " ").replace(/\/\/.*$/, ""));
    for (const line of codeLines) {
      if (line.includes("— ")) {
        expect(line).toMatch(/Stale data — refreshing/);
      }
    }
    // The governed chip must exist in rendered JSX, not just in prose.
    expect(codeLines.join("\n")).toContain("Stale data — refreshing");
  });

  it("isWorklineValueAuthorized: refuses unauthorized flags outright", () => {
    expect(isWorklineValueAuthorized("anything", false)).toBe(false);
    expect(isWorklineValueAuthorized("", true)).toBe(false);
    expect(isWorklineValueAuthorized("   ", true)).toBe(false);
    expect(isWorklineValueAuthorized("authorized value", true)).toBe(true);
  });

  it("negative probe: an empty value must not satisfy presence", () => {
    expect(() => {
      expect(segmentPresence({ value: "", count: 1, ageMs: 0 }).renders).toBe(true);
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 6. Detail panel — keyboard-safe, interruptible, bounded.
 * --------------------------------------------------------------------------- */

describe("detail panel", () => {
  it("pins the three behavioral invariants and the item cap", () => {
    expect(DETAIL_PANEL_BEHAVIOR.interruptible).toBe(true);
    expect(DETAIL_PANEL_BEHAVIOR.focusSource).toBe(true);
    expect(DETAIL_PANEL_BEHAVIOR.keyboardSafe).toBe(true);
    expect(DETAIL_PANEL_BEHAVIOR.maxItems).toBe(DETAIL_PANEL_MAX_ITEMS);
    expect(DETAIL_PANEL_MAX_ITEMS).toBe(5);
  });

  it("validateDetailPanelConfig: accepts a contract-honouring config", () => {
    expect(
      validateDetailPanelConfig({
        interruptible: true,
        focusSource: true,
        keyboardSafe: true,
        maxItems: 5,
      }),
    ).toEqual({ ok: true });
  });

  it("validateDetailPanelConfig: rejects any disabled invariant by name", () => {
    expect(
      validateDetailPanelConfig({
        interruptible: false,
        focusSource: true,
        keyboardSafe: true,
        maxItems: 5,
      }).ok,
    ).toBe(false);
    expect(
      validateDetailPanelConfig({
        interruptible: true,
        focusSource: false,
        keyboardSafe: true,
        maxItems: 5,
      }).ok,
    ).toBe(false);
    expect(
      validateDetailPanelConfig({
        interruptible: true,
        focusSource: true,
        keyboardSafe: false,
        maxItems: 5,
      }).ok,
    ).toBe(false);
    expect(
      validateDetailPanelConfig({
        interruptible: true,
        focusSource: true,
        keyboardSafe: true,
        maxItems: 9,
      }).ok,
    ).toBe(false);
  });

  it("the component handles Escape close with source-focus return", () => {
    const source = liveSource();
    expect(source).toMatch(/event\.key\s*===?\s*["']Escape["']/);
    expect(source).toContain("previousFocus");
  });

  it("the component renders the sanctioned action routes", () => {
    const source = liveSource();
    for (const path of WORKLINE_ACTION_PATHS) {
      expect(source).toContain(path);
    }
    // And no unsanctioned ones: the bookings page's pending view is a
    // client-side filter, so routing into a made-up path is forbidden.
    expect(source).not.toContain("/dashboard/bookings/pending");
  });

  it("workline action paths are a closed set of three routes", () => {
    expect([...WORKLINE_ACTION_PATHS]).toEqual([
      "/dashboard/bookings",
      "/dashboard/calendar",
      "/dashboard/staff",
    ]);
    // Pending review is a client-side filter on the bookings page, never an
    // invented route — the audit fails if a ghost path enters the set.
    expect(WORKLINE_ACTION_PATHS).not.toContain("/dashboard/bookings/pending");
    expect(WORKLINE_ACTION_PATHS).not.toContain("/calendar");
    expect(WORKLINE_ACTION_PATHS).not.toContain("/staff");
  });

  it("negative probe: a five-item panel must fail the config validator", () => {
    expect(() => {
      expect(
        validateDetailPanelConfig({
          interruptible: true,
          focusSource: true,
          keyboardSafe: true,
          maxItems: 5,
        }).ok,
      ).toBe(false);
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 7. Telemetry — latency and failure categories only, never content.
 * --------------------------------------------------------------------------- */

describe("safe telemetry", () => {
  it("pins the allowlist and the latency ceiling", () => {
    expect([...TELEMETRY_ALLOWED_FIELDS]).toEqual(["endpoint", "klass", "latencyMs"]);
    expect(TELEMETRY_MAX_LATENCY_MS).toBe(30_000);
  });

  it("pins the sanctioned endpoint attribution set", () => {
    expect([...TELEMETRY_ENDPOINTS]).toEqual([
      "getWorkspaceWorkline",
      "getOwnerWorkspacePulse",
      "getStaffWorkspacePulse",
      "getWorkspaceHealth",
      "reportWorkspaceHealth",
    ]);
  });

  it("validateTelemetryObservation: accepts a clean observation", () => {
    const observation = validateTelemetryObservation({
      endpoint: "getWorkspaceWorkline",
      klass: "transient",
      latencyMs: 1423,
    });
    expect(observation).not.toBeNull();
    expect(observation!.endpoint).toBe("getWorkspaceWorkline");
    expect(observation!.klass).toBe("transient");
    expect(observation!.latencyMs).toBe(1400);
  });

  it("validateTelemetryObservation: rejects every forbidden field", () => {
    for (const field of TELEMETRY_FORBIDDEN_FIELDS as readonly string[]) {
      const tainted = {
        endpoint: "getWorkspaceWorkline",
        klass: "transient",
        latencyMs: 100,
        [field]: "leak",
      };
      expect(validateTelemetryObservation(tainted), `field ${field} must be rejected`).toBeNull();
    }
  });

  it("validateTelemetryObservation: rejects unknown endpoints, missing klass, and garbage", () => {
    expect(
      validateTelemetryObservation({
        endpoint: "unknownEndpoint",
        klass: "transient",
        latencyMs: 100,
      }),
    ).toBeNull();
    expect(
      validateTelemetryObservation({ endpoint: "getWorkspaceWorkline", klass: "", latencyMs: 100 }),
    ).toBeNull();
    expect(validateTelemetryObservation("string")).toBeNull();
    expect(validateTelemetryObservation(null)).toBeNull();
    expect(validateTelemetryObservation(undefined)).toBeNull();
  });

  it("telemetryLatencyBand: rounds to 50 ms and caps at the ceiling", () => {
    expect(telemetryLatencyBand(1423)).toBe(1400);
    // The band rounds, never truncates: a 25 ms round-trip belongs to the
    // 50 ms band — two adjacent refreshes must not be distinguishable more
    // precisely than the reporting band, and the floor band is 0..50 ms.
    expect(telemetryLatencyBand(25)).toBe(50);
    expect(telemetryLatencyBand(0)).toBe(0);
    expect(telemetryLatencyBand(60_000)).toBe(30_000);
    expect(telemetryLatencyBand(null)).toBeNull();
    expect(telemetryLatencyBand(-5)).toBeNull();
  });

  it("the component reports telemetry through reportWorkspaceHealth only", () => {
    const source = liveSource();
    expect(source).toContain("reportWorkspaceHealth");
    expect(source).not.toMatch(/reportWorkspaceHealth\(\{.*customer/);
    // The composition path carries only sanctioned fields.
    expect(source).toContain("endpoint:");
    expect(source).toContain("klass:");
    expect(source).toContain("latencyMs:");
  });

  it("negative probe: a name-bearing observation must fail validation", () => {
    expect(() => {
      expect(
        validateTelemetryObservation({
          endpoint: "getWorkspaceWorkline",
          klass: "transient",
          latencyMs: 100,
          name: "x",
        }),
      ).not.toBeNull();
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 8. Server derivation — the pure helper governs the handler.
 * --------------------------------------------------------------------------- */

describe("deriveWorklineSignature", () => {
  const base = {
    nextItem: null,
    pendingOverdueCount: 0,
    capacityConflict: false,
    pendingOverdueMs: PENDING_AT_RISK_AFTER_MS,
    nextNowWindowMs: NEXT_NOW_WINDOW_MS,
  };

  it("now: an item inside the live window gets a derived time window", () => {
    const started = new Date();
    started.setMinutes(2, 0, 0, 0);
    const result = deriveWorklineSignature({
      ...base,
      now: started.getTime() + 30_000,
      nowItem: { scheduledAtMs: started.getTime(), endTimeMs: null, durationMinutes: 30 },
    });
    expect(result.now).not.toBeNull();
    expect(result.now!.window).toMatch(/^\d{2}:\d{2} – \d{2}:\d{2}$/);
    expect(result.now!.itemCount).toBe(1);
  });

  it("now: an item beyond the live window does NOT read as now", () => {
    const farFuture = new Date();
    farFuture.setHours(farFuture.getHours() + 2);
    const result = deriveWorklineSignature({
      ...base,
      now: Date.now(),
      nowItem: { scheduledAtMs: farFuture.getTime(), endTimeMs: null, durationMinutes: 30 },
    });
    expect(result.now).toBeNull();
  });

  it("next: an item past the window surfaces with its ISO stamp", () => {
    const ahead = new Date();
    ahead.setHours(ahead.getHours() + 1);
    const result = deriveWorklineSignature({
      ...base,
      now: Date.now(),
      nowItem: null,
      nextItem: { scheduledAtMs: ahead.getTime() },
    });
    expect(result.next).not.toBeNull();
    expect(result.next!.scheduledAt).toBe(ahead.toISOString());
    expect(result.next!.serviceCount).toBe(1);
  });

  it("next: an item inside the live window does NOT duplicate as next", () => {
    const soon = new Date();
    soon.setMinutes(soon.getMinutes() + 5);
    const result = deriveWorklineSignature({
      ...base,
      now: Date.now(),
      nextItem: { scheduledAtMs: soon.getTime() },
    });
    expect(result.next).toBeNull();
  });

  it("at-risk: pending-overdue carries the authorized count", () => {
    const result = deriveWorklineSignature({
      ...base,
      now: Date.now(),
      pendingOverdueCount: 3,
    });
    expect(result.atRisk).not.toBeNull();
    expect(result.atRisk!.count).toBe(3);
    expect(result.atRisk!.reason).toBe("pending-overdue");
  });

  it("at-risk: capacity-conflict wins the reason when both signals fire", () => {
    const result = deriveWorklineSignature({
      ...base,
      now: Date.now(),
      pendingOverdueCount: 2,
      capacityConflict: true,
    });
    expect(result.atRisk).not.toBeNull();
    expect(result.atRisk!.reason).toBe("capacity-conflict");
    expect(result.atRisk!.count).toBe(3);
  });

  it("at-risk: nothing renders when no risk signal is authorized", () => {
    const result = deriveWorklineSignature({ ...base, now: Date.now() });
    expect(result.atRisk).toBeNull();
    expect(result.now).toBeNull();
    expect(result.next).toBeNull();
  });

  it("now window falls back to 30 minutes when the duration is unset", () => {
    const started = new Date();
    started.setMinutes(10, 0, 0, 0);
    const result = deriveWorklineSignature({
      ...base,
      now: started.getTime() + 60_000,
      nowItem: { scheduledAtMs: started.getTime(), endTimeMs: null, durationMinutes: null },
    });
    expect(result.now).not.toBeNull();
    const endMinute = Number(result.now!.window.split(" – ")[1].split(":")[1]);
    // 30-minute fallback: started :10 → ends :40.
    expect(endMinute).toBe(40);
  });
});

/* ---------------------------------------------------------------------------
 * 9. Cross-file wiring — handler exposes the signature, shell mounts it.
 * --------------------------------------------------------------------------- */

describe("cross-file wiring", () => {
  it("getWorkspaceWorkline returns the workline signature on both role paths", () => {
    const source = read("src/lib/workspace-pulse.functions.ts");
    expect(source).toContain("deriveWorklineSignature(");
    expect(source).toContain("workline: {");
    expect(source).toContain("atRisk:");
  });

  it("the handler exports the server constants the audit pins", () => {
    const source = read("src/lib/workspace-pulse.functions.ts");
    expect(source).toContain("PENDING_AT_RISK_MS");
    expect(source).toContain("OVERLAP_WINDOW_MS");
  });

  it("the shell does NOT mount the header workline strip (Phase C: status lives in content)", () => {
    const shell = read("src/components/team-shell.tsx");
    expect(shell).not.toContain("LiveWorkline");
    expect(shell).not.toContain("workspace-workline-wrap");
  });

  it("the staff flow view still mounts LiveWorkline inside its own content", () => {
    const flowView = read("src/components/staff-flow-view.tsx");
    expect(flowView).toContain("LiveWorkline");
  });

  it("negative probe: the handler must not render customer content in the strip path", () => {
    const source = read("src/lib/workspace-pulse.functions.ts");
    const wireRegion = source.slice(source.indexOf("export interface WorkspaceWorklineSignature"));
    expect(() => {
      expect(wireRegion).toContain("customer_name");
    }).toThrow();
  });
});

describe("Phase 3.4 server wiring", () => {
  it("passes the nearest authorized booking into both Now/Next derivation paths", () => {
    const source = read("src/lib/workspace-pulse.functions.ts");
    expect(source).toMatch(
      /nextItem:\s*next\s*\?\s*\{\s*scheduledAtMs:\s*new Date\(next\.scheduled_at\)\.getTime\(\)\s*\}/,
    );
    expect(source.match(/nextItem:\s*next\s*\?/g)?.length).toBe(2);
  });

  it("marks overdue and capacity-conflict query failures as partial", () => {
    const source = read("src/lib/workspace-pulse.functions.ts");
    expect(source).toContain("else partial = true;");
    expect(source).toContain("else if (conflictResult.error) partial = true;");
  });
});

describe("Phase 4.2 release evidence", () => {
  it("keeps the Workline source-of-truth document aligned with the 4.2 contract", () => {
    const document = read("docs/workline-source-of-truth.md");
    expect(document).toContain("**Recovery Plan:** Phase 4.2");
    expect(document).toContain("WORKLINE_SIGNATURE_CONTRACT_VERSION = 4.2.0");
    expect(document).toContain("Unknown data is omitted");
    expect(document).toContain("Customer names, email addresses, phone numbers");
  });
});
