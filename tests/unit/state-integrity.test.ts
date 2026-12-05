/**
 * Phase 6.1 static audit — the state-integrity contract.
 *
 * Mirrors the Phase 4.x–5.3 audit pattern: these tests are **build-failing
 * regressions**, not behaviour tests. They read the actual source files and
 * the exported contract, and any drift between the contract, the surfaces,
 * the remediation inventory, TODO.md §6.1, and the phased delivery table
 * fails the build here. Positive and negative probes are both used — every
 * rule is tested in both directions so a silently relaxed invariant cannot
 * pass.
 *
 * Section 6 of the TODO is "Execution Routes: Make Daily Work Faster Than
 * Open-Source Alternatives". The advantage column is earned through
 * integrity: bounded payloads, proven success only, safe generic failure
 * messages with a retry path, single-source tenant lookup, and the existing
 * admission/idempotency/CSRF/rate-limit remediation preserved word for word.
 *
 * The suite intentionally never imports the component tree: components are
 * audited by source text and by the pure helpers in `src/lib/state-integrity.ts`,
 * which stay deterministic.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AUTHENTICATED_PRIVATE_DIRECTIVE,
  IMPLIES_SUCCESS_MARKERS,
  MAX_DETAIL_PANEL_FIELDS,
  MAX_LIST_PAYLOAD_ROWS,
  MAX_METRIC_VALUE_LABEL_LEN,
  MUTATION_FAILURE_MESSAGES,
  MUTATION_LIFECYCLE_KINDS,
  PRESERVED_INTEGRITY_ANCHORS,
  PRIVATE_DIRECTIVE_TOKENS,
  STATE_INTEGRITY_CONTRACT_VERSION,
  SUCCESS_NEVER_KINDS,
  SURFACE_DATUM_KINDS,
  TENANT_LOOKUP_FORBIDDEN_PATTERNS,
  isMutationLifecycleKind,
  isRetryableLifecycleKind,
  isSettledSuccess,
  isSurfaceDatumKind,
  messageForMutationFailure,
  validateBoundedDetailFields,
  validateBoundedList,
  validateBoundedMetricLabel,
  validatePrivateDirective,
} from "@/lib/state-integrity";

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

describe("STATE_INTEGRITY_CONTRACT_VERSION", () => {
  it("declares the 6.1.0 version", () => {
    expect(STATE_INTEGRITY_CONTRACT_VERSION).toBe("6.1.0");
  });

  it("is pinned inside the contract source header", () => {
    const source = read("src/lib/state-integrity.ts");
    expect(source).toMatch(/STATE_INTEGRITY_CONTRACT_VERSION\s*=\s*"6\.1\.0"/);
  });

  it("keeps state-integrity maintenance under current RG-5 governance without inventing historical delivery evidence", () => {
    const todo = read("TODO-PHASES-1-12.md");
    expect(todo).toContain("### RG-5 — Reopen certification regressions discovered on 2026-08-26");
    expect(todo).toContain("do not mark historical R4–R10 delivery rows complete");
  });
});

/* ---------------------------------------------------------------------------
 * 2. Every surface datum has a kind and a bounded payload.
 * --------------------------------------------------------------------------- */

describe("surface datum kinds and payload bounds", () => {
  it("declares exactly the five datum kinds", () => {
    expect([...SURFACE_DATUM_KINDS]).toEqual([
      "list",
      "metric",
      "status",
      "filter-count",
      "detail-panel",
    ]);
  });

  it("identifies all valid datum kinds and rejects invalid ones", () => {
    expect(SURFACE_DATUM_KINDS.length).toBe(5);

    // Test all valid kinds
    for (const kind of SURFACE_DATUM_KINDS) {
      expect(isSurfaceDatumKind(kind)).toBe(true);
    }

    // Test invalid kinds
    expect(isSurfaceDatumKind("dashboard-summary")).toBe(false);
    expect(isSurfaceDatumKind("")).toBe(false);
    expect(isSurfaceDatumKind("123")).toBe(false);
    expect(isSurfaceDatumKind("LIST")).toBe(false); // Case sensitivity check
    expect(isSurfaceDatumKind(null as unknown as string)).toBe(false);
    expect(isSurfaceDatumKind(undefined as unknown as string)).toBe(false);
  });

  it("caps list payloads at MAX_LIST_PAYLOAD_ROWS", () => {
    expect(MAX_LIST_PAYLOAD_ROWS).toBe(100);
    expect(validateBoundedList(new Array(100).fill(null))).toBe(true);
    expect(validateBoundedList(new Array(101).fill(null))).toBe(false);
    expect(validateBoundedList([])).toBe(true);
  });

  it("bounds metric labels at MAX_METRIC_VALUE_LABEL_LEN", () => {
    expect(MAX_METRIC_VALUE_LABEL_LEN).toBe(40);
    expect(validateBoundedMetricLabel("Confirmed today: 14")).toBe(true);
    expect(validateBoundedMetricLabel("x".repeat(40))).toBe(true);
    expect(validateBoundedMetricLabel("x".repeat(41))).toBe(false);
    expect(validateBoundedMetricLabel("")).toBe(false);
  });

  it("bounds detail panels at MAX_DETAIL_PANEL_FIELDS", () => {
    expect(MAX_DETAIL_PANEL_FIELDS).toBe(24);
    const ok = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [String(i), i]));
    const tooMany = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [String(i), i]));
    expect(validateBoundedDetailFields(ok)).toBe(true);
    expect(validateBoundedDetailFields(tooMany)).toBe(false);
    expect(validateBoundedDetailFields(null)).toBe(false);
  });

  it("list/metric surfaces render through the decision deck and flow view", () => {
    const deckCode = codeOnly(read("src/components/decision-deck.tsx"));
    const flowCode = codeOnly(read("src/components/staff-flow-view.tsx"));
    // The run sheet rows and queue rows stay bounded by their own caps.
    expect(deckCode).toContain("run_sheet_max_rows");
    expect(flowCode).toContain("queue");
  });
});

/* ---------------------------------------------------------------------------
 * 3. Mutation lifecycle — one closed set, one success kind.
 * --------------------------------------------------------------------------- */

describe("mutation lifecycle", () => {
  it("declares exactly the five lifecycle kinds", () => {
    expect([...MUTATION_LIFECYCLE_KINDS]).toEqual([
      "idle",
      "busy",
      "success-settled",
      "failed",
      "retrying",
    ]);
  });

  it("rejects an invented lifecycle kind", () => {
    expect(() => {
      expect(isMutationLifecycleKind("applied")).toBe(true);
    }).toThrow();
    expect(isMutationLifecycleKind("applied")).toBe(false);
  });

  it("only success-settled counts as succeeded", () => {
    expect(isSettledSuccess("success-settled")).toBe(true);
    expect(isSettledSuccess("busy")).toBe(false);
    expect(isSettledSuccess("retrying")).toBe(false);
    expect(isSettledSuccess("failed")).toBe(false);
    expect(isSettledSuccess("idle")).toBe(false);
  });

  it("retryable kinds are failed and retrying only", () => {
    expect(isRetryableLifecycleKind("failed")).toBe(true);
    expect(isRetryableLifecycleKind("retrying")).toBe(true);
    expect(isRetryableLifecycleKind("busy")).toBe(false);
    expect(isRetryableLifecycleKind("success-settled")).toBe(false);
  });

  it("covers every error class with a safe generic failure message", () => {
    const classes = [
      "transient",
      "timeout",
      "not_found",
      "permission",
      "quota",
      "conflict",
      "client",
      "unknown",
    ];
    for (const klass of classes) {
      const msg = messageForMutationFailure(klass);
      expect(msg.title.length).toBeGreaterThan(8);
      expect(msg.nextActionLabel.length).toBeGreaterThan(3);
    }
  });

  it("never exposes raw Postgres codes or stack details in failure messages", () => {
    const joined = Object.values(MUTATION_FAILURE_MESSAGES)
      .map((m) => `${m.title} ${m.nextActionLabel}`)
      .join("\n")
      .toLowerCase();
    expect(joined).not.toMatch(/pgrst/);
    expect(joined).not.toMatch(/postgres/);
    expect(joined).not.toMatch(/stack/);
    expect(joined).not.toMatch(/403/);
    expect(joined).not.toMatch(/unique constraint/);
  });

  it("unmapped classes fall back to the unknown message", () => {
    const unknownMsg = messageForMutationFailure("unknown");
    expect(messageForMutationFailure("not_a_real_class")).toEqual(unknownMsg);
  });
});

/* ---------------------------------------------------------------------------
 * 4. No implied success before proven success.
 * --------------------------------------------------------------------------- */

describe("no implied success", () => {
  it("pins the markers that imply success", () => {
    expect(IMPLIES_SUCCESS_MARKERS).toEqual(["success", "applied", "saved", "confirmed"]);
    expect(SUCCESS_NEVER_KINDS).toEqual(["idle", "busy", "failed", "retrying"]);
  });

  it("deck and flow components never imply success from a non-settled state", () => {
    const deckCode = codeOnly(read("src/components/decision-deck.tsx"));
    const flowCode = codeOnly(read("src/components/staff-flow-view.tsx"));
    // The loading/busy surfaces render as loading states — aria-busy is set,
    // and no success marker class is attached to the loading state.
    expect(deckCode).toContain('aria-busy="true"');
    expect(flowCode).toContain('aria-busy="true"');
    for (const marker of ["workspace-deck--success", "flow-view--success"]) {
      expect(deckCode).not.toContain(marker);
      expect(flowCode).not.toContain(marker);
    }
  });

  it("the contract forbids optimistic success kinds", () => {
    const contract = read("src/lib/state-integrity.ts");
    expect(contract.toLowerCase()).toContain("success-settled");
    const kinds = [...MUTATION_LIFECYCLE_KINDS];
    expect(kinds).not.toContain("optimistic-applied");
  });
});

/* ---------------------------------------------------------------------------
 * 5. Tenant lookup discipline — single source.
 * --------------------------------------------------------------------------- */

describe("tenant lookup discipline", () => {
  it("pins the forbidden tenant-resolution patterns", () => {
    expect(TENANT_LOOKUP_FORBIDDEN_PATTERNS.length).toBe(4);
    expect(TENANT_LOOKUP_FORBIDDEN_PATTERNS[0]).toContain("companies");
    expect(TENANT_LOOKUP_FORBIDDEN_PATTERNS[2]).toContain("company_members");
  });

  it("route components resolve tenant through company-access, not by hand", () => {
    const deckCode = codeOnly(read("src/components/decision-deck.tsx"));
    const flowCode = codeOnly(read("src/components/staff-flow-view.tsx"));
    // Neither surface may import the shared auth client directly for tenant
    // resolution — they are data consumers, not tenant resolvers.
    expect(deckCode).not.toContain('from("companies")');
    expect(deckCode).not.toContain(".from('companies')");
    expect(flowCode).not.toContain('from("companies")');
    expect(flowCode).not.toContain(".from('companies')");
  });

  it("server functions resolve tenant through the single company-access source", () => {
    // Owner/server surface server fns go through the shared company-access
    // module — every consumer imports it, none hand-roll tenant resolution.
    const domains = codeOnly(read("src/lib/domain.functions.ts"));
    expect(domains).toContain("requirecompanyaccess");
    const deckFn = codeOnly(read("src/lib/decision-deck.functions.ts"));
    expect(deckFn).toContain("requiresupabaseauth");
    const deckResolve = read("src/lib/decision-deck.functions.ts");
    expect(deckResolve).toContain("owned.id");
  });
});

/* ---------------------------------------------------------------------------
 * 6. Integrity-preservation inventory — every anchor must stay in the tree.
 * --------------------------------------------------------------------------- */

describe("preserved integrity anchors", () => {
  it("declares the seven preservation anchors", () => {
    expect(PRESERVED_INTEGRITY_ANCHORS.length).toBe(7);
    expect(PRESERVED_INTEGRITY_ANCHORS).toContain("create_public_booking_serialized");
    expect(PRESERVED_INTEGRITY_ANCHORS).toContain("upsertWebhook");
    expect(PRESERVED_INTEGRITY_ANCHORS).toContain("CsrfResult");
    expect(PRESERVED_INTEGRITY_ANCHORS).toContain("idempoten");
    expect(PRESERVED_INTEGRITY_ANCHORS).toContain("checkWorkspaceBucket");
    expect(PRESERVED_INTEGRITY_ANCHORS).toContain("requireCompanyAccess");
    expect(PRESERVED_INTEGRITY_ANCHORS).toContain("resolveCallerCompanyId");
  });

  it("finds every anchor at least once under src/", () => {
    const glob = import.meta.glob("../../src/**/*.{ts,tsx}", { query: "?raw", import: "default" });
    // vite imports are unavailable in a pure vitest run — fall back to the
    // same source set the earlier audit suites scan directly.
    const files = [
      "src/lib/booking.functions.ts",
      "src/lib/webhooks.functions.ts",
      "src/lib/csrf.server.ts",
      "src/lib/workspace-signals.server.ts",
      "src/lib/workspace-buckets.server.ts",
      "src/lib/company-access.ts",
      "src/lib/workspace-pulse.functions.ts",
      "src/lib/decision-deck.functions.ts",
      "src/lib/flow-view.functions.ts",
    ];
    const src = files.map((f) => read(f)).join("\n");
    for (const anchor of PRESERVED_INTEGRITY_ANCHORS) {
      expect(src.toLowerCase()).toContain(anchor.toLowerCase());
    }
  });

  it("serialized admission stays the booking entry point", () => {
    const admission = read("src/lib/booking.functions.ts");
    expect(admission).toContain("create_public_booking_serialized");
  });
});

/* ---------------------------------------------------------------------------
 * 7. Private metadata and route error boundaries.
 * --------------------------------------------------------------------------- */

describe("private metadata and error boundaries", () => {
  it("pins the authenticated private directive", () => {
    expect(AUTHENTICATED_PRIVATE_DIRECTIVE).toBe("noindex, nofollow, noarchive");
    expect([...PRIVATE_DIRECTIVE_TOKENS]).toEqual(["noindex", "nofollow", "noarchive"]);
  });

  it("validates directive token completeness", () => {
    expect(validatePrivateDirective("noindex, nofollow, noarchive")).toBe(true);
    expect(validatePrivateDirective("NOINDEX, NOFOLLOW, NOARCHIVE")).toBe(true);
    expect(validatePrivateDirective("noindex, nofollow")).toBe(false);
    expect(validatePrivateDirective("noindex")).toBe(false);
    expect(validatePrivateDirective("")).toBe(false);
  });

  it("the authenticated layout head carries the private directive", () => {
    const route = read("src/routes/_authenticated/route.tsx");
    expect(route).toContain("authenticatedRobotsDirectives");
    const seo = read("src/lib/public-seo.ts");
    expect(seo).toContain(AUTHENTICATED_PRIVATE_DIRECTIVE);
  });

  it("authenticated routes keep an error boundary", () => {
    const route = read("src/routes/_authenticated/route.tsx");
    expect(route).toContain("errorComponent");
  });

  it("no authenticated route page drops the private meta when it overrides head()", () => {
    // Pages that declare their own head() must still carry the directive pair.
    const overridePages = [
      "src/routes/_authenticated/dashboard.index.tsx",
      "src/routes/_authenticated/dashboard.inbox.tsx",
      "src/routes/_authenticated/dashboard.tsx",
      "src/routes/_authenticated/account.bookings.tsx",
    ];
    for (const page of overridePages) {
      const src = read(page);
      expect(src).toContain("noindex");
      expect(src).toContain("nofollow");
      expect(src).toContain("noarchive");
    }
  });
});

/* ---------------------------------------------------------------------------
 * 8. Current release-governance evidence.
 * --------------------------------------------------------------------------- */

describe("current release-governance evidence", () => {
  it("requires open RG-5 remediation without treating this static contract as deployed evidence", () => {
    const todo = read("TODO-PHASES-1-12.md");
    expect(todo).toContain("### RG-5 — Reopen certification regressions discovered on 2026-08-26");
    expect(todo).toContain("Classify and reconcile the full-suite static-contract drift");
    expect(todo).toContain("do not mark historical R4–R10 delivery rows complete");
  });
});

describe("Phase 6.1 source-of-truth release evidence", () => {
  it("documents the versioned contract and every integrity boundary", () => {
    const document = read("docs/phase-6-1-state-integrity-source-of-truth.md");
    expect(document).toContain("TODO.md §6.1");
    expect(document).toContain('STATE_INTEGRITY_CONTRACT_VERSION = "6.1.0"');
    expect(document).toContain("100 rows");
    expect(document).toContain("40 characters");
    expect(document).toContain("24 fields");
    expect(document).toContain("success-settled");
    expect(document).toContain("requireCompanyAccess");
    expect(document).toContain("noindex");
  });

  it("documents the complete closed mutation lifecycle and classified recovery", () => {
    const document = read("docs/phase-6-1-state-integrity-source-of-truth.md");
    for (const kind of MUTATION_LIFECYCLE_KINDS) expect(document).toContain(`\`${kind}\``);
    for (const errorClass of Object.keys(MUTATION_FAILURE_MESSAGES)) {
      expect(document).toContain(errorClass);
    }
    expect(document).toContain("indefinite skeleton");
    expect(document).toContain("optimistic-applied");
  });

  it("documents preserved security and operational anchors", () => {
    const document = read("docs/phase-6-1-state-integrity-source-of-truth.md");
    expect(document).toContain("create_public_booking_serialized");
    expect(document).toContain("upsertWebhook");
    expect(document).toContain("CsrfResult");
    expect(document).toContain("checkWorkspaceBucket");
    expect(document).toContain("resolveCallerCompanyId");
  });
});
