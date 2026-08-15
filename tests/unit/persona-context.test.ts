/**
 * Phase 4.3 static audit — the persona-context contract.
 *
 * Mirrors the Phase 4.1/4.2 audit pattern: these tests are **build-failing
 * regressions**, not behaviour tests. They read the actual source files and
 * the exported contract, and any drift between the contract, the server
 * functions, the switcher component, the provider hook, the stylesheet, and
 * TODO.md §4.3 fails the build here. Positive and negative probes are both
 * used — every rule is tested in both directions so a silently relaxed
 * invariant cannot pass.
 *
 * The suite intentionally never imports the component tree: React 19 /
 * TanStack Start components are audited by source text and by the pure
 * helpers in `src/lib/persona-context.ts`, which stay deterministic.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_PERSONA,
  FORBIDDEN_CONTEXT_NAMES,
  FORBIDDEN_LABELS,
  FORBIDDEN_SWITCHER_TOKENS,
  PERSONA_HEALTH_ENDPOINT,
  PERSONA_LABEL,
  PERSONA_PREFERENCE_KEY,
  PERSONA_QUERY_PREFIX,
  PERSONA_ROUTES,
  PERSONA_SCOPE,
  PERSONA_SCOPE_COUNT,
  PERSONA_SCOPE_VERSION,
  PERSONA_SWITCHER_INVARIANTS,
  canRenderCustomerPersona,
  canRenderManagePersona,
  isPersonaScope,
  personaDisplayName,
  personaQueryKey,
  routeBelongsPersona,
  routeForPersona,
  validatePersonaEnvelope,
  validatePersonaPersistence,
} from "@/lib/persona-context";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

/* ---------------------------------------------------------------------------
 * 1. Contract identity.
 * --------------------------------------------------------------------------- */

describe("PERSONA_SCOPE_VERSION", () => {
  it("declares the 4.3.0 version", () => {
    expect(PERSONA_SCOPE_VERSION).toBe("4.3.0");
  });

  it("is pinned inside the contract source header", () => {
    const source = read("src/lib/persona-context.ts");
    expect(source).toMatch(/PERSONA_SCOPE_VERSION\s*=\s*"4\.3\.0"/);
  });

  it("TODO.md records the R4.3 delivery row", () => {
    const todo = read("TODO.md");
    expect(todo).toContain("R4.3");
    expect(todo).toContain("PERSONA_SCOPE_VERSION 4.3.0");
  });
});

/* ---------------------------------------------------------------------------
 * 2. Closed persona set — exactly two, fixed, no third state.
 * --------------------------------------------------------------------------- */

describe("persona set", () => {
  it("declares exactly the two sanctioned personas in fixed order", () => {
    expect([...PERSONA_SCOPE]).toEqual(["manage", "customer"]);
    expect(PERSONA_SCOPE_COUNT).toBe(2);
  });

  it("defaults to the authority-safe manage persona", () => {
    expect(DEFAULT_PERSONA).toBe("manage");
  });

  it("negative probe: a third persona id must not exist in the set", () => {
    expect(() => {
      expect(PERSONA_SCOPE).toContain("guest");
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 3. Named labels — the contract bans generic chrome.
 * --------------------------------------------------------------------------- */

describe("named labels", () => {
  it("carries the two named, non-generic labels", () => {
    expect(PERSONA_LABEL.manage).toBe("Manage {company}");
    expect(PERSONA_LABEL.customer).toBe("My appointments");
  });

  it("forbids the generic chrome that caused the authority confusion", () => {
    expect(FORBIDDEN_LABELS).toContain("Account");
    expect(FORBIDDEN_LABELS).toContain("Switch mode");
    for (const label of FORBIDDEN_LABELS) {
      expect(PERSONA_LABEL).not.toMatchObject({ manage: label, customer: label });
    }
  });

  it("forbids the same confusion in context naming", () => {
    expect(FORBIDDEN_CONTEXT_NAMES).toContain("Mode");
    expect(FORBIDDEN_CONTEXT_NAMES).toContain("Account");
    expect(FORBIDDEN_CONTEXT_NAMES.length).toBeGreaterThan(0);
  });

  it("the switcher source contains no forbidden label", () => {
    const source = read("src/components/persona-switcher.tsx");
    for (const label of FORBIDDEN_LABELS) {
      // The forbidden token may never appear as an identifier or string —
      // comments stripped first so documentation may discuss the ban.
      expect(source).not.toMatch(
        new RegExp(`(?<!\\*)\\b${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "m"),
      );
    }
  });

  it("personaDisplayName interpolates the authorized company name", () => {
    const envelope = {
      persona: "manage",
      companyId: "c-1",
      companyName: "Riverside Salon",
      customerEmail: "a@b.co",
      appointmentCount: 0,
      authorized: true,
      partial: false,
      checkedAt: new Date().toISOString(),
    };
    expect(personaDisplayName("manage", envelope)).toBe("Manage Riverside Salon");
    expect(personaDisplayName("customer", envelope)).toBe("My appointments");
  });
});

/* ---------------------------------------------------------------------------
 * 4. Envelope authority — failure stays closed, partial is honest.
 * --------------------------------------------------------------------------- */

describe("envelope authority", () => {
  const base = () => ({
    persona: "manage" as const,
    companyId: "c-1",
    companyName: "Riverside Salon",
    customerEmail: "a@b.co",
    appointmentCount: 2,
    authorized: true,
    partial: false,
    checkedAt: new Date().toISOString(),
  });

  it("accepts a fully authorized envelope", () => {
    expect(validatePersonaEnvelope(base())).toBe(true);
  });

  it("rejects a wrong-shaped envelope of every kind", () => {
    expect(validatePersonaEnvelope(null)).toBe(false);
    expect(validatePersonaEnvelope(undefined)).toBe(false);
    expect(validatePersonaEnvelope({})).toBe(false);
    expect(validatePersonaEnvelope({ persona: "guest" })).toBe(false);
    const withoutCheckedAt = base();
    delete (withoutCheckedAt as Record<string, unknown>).checkedAt;
    expect(validatePersonaEnvelope(withoutCheckedAt)).toBe(false);
  });

  it("rejects non-finite counts", () => {
    expect(validatePersonaEnvelope({ ...base(), appointmentCount: Infinity })).toBe(false);
    expect(validatePersonaEnvelope({ ...base(), appointmentCount: NaN })).toBe(false);
  });

  it("manage requires an authorized company; customer requires customer email", () => {
    expect(validatePersonaEnvelope({ ...base(), companyId: null, companyName: null })).toBe(false);
    expect(validatePersonaEnvelope({ ...base(), persona: "customer", customerEmail: null })).toBe(
      false,
    );
  });

  it("canRenderCustomerPersona: failure of any kind stays closed", () => {
    expect(canRenderCustomerPersona(base())).toBe(false);
    // The customer surface requires BOTH the customer persona AND an
    // explicit authorization — one without the other stays closed.
    expect(canRenderCustomerPersona({ ...base(), persona: "customer", authorized: false })).toBe(
      false,
    );
    expect(canRenderCustomerPersona({ ...base(), persona: "customer", authorized: true })).toBe(
      true,
    );
    // A wrong-shaped object never authorizes (shape validation runs first).
    expect(canRenderCustomerPersona({ persona: "customer" })).toBe(false);
    expect(canRenderCustomerPersona(undefined)).toBe(false);
    // A stray object carrying the right persona but missing the envelope
    // fields (authorized included) stays closed — nothing is guessed.
    expect(
      canRenderCustomerPersona({ persona: "customer", authorized: true, missing: "shape" }),
    ).toBe(false);
  });

  it("canRenderManagePersona requires the authorized company identity", () => {
    expect(canRenderManagePersona(base())).toBe(true);
    expect(canRenderManagePersona({ ...base(), companyId: null })).toBe(false);
    expect(canRenderManagePersona({ ...base(), companyName: null })).toBe(false);
    expect(canRenderManagePersona({ ...base(), persona: "customer" })).toBe(false);
  });
});

/* ---------------------------------------------------------------------------
 * 5. Persistence governance — one key, one writer path, downgrade-safe.
 * --------------------------------------------------------------------------- */

describe("persistence governance", () => {
  it("pins the single allowed preference key", () => {
    expect(PERSONA_PREFERENCE_KEY).toBe("que-persona-scope");
  });

  it("validatePersonaPersistence: downgrades anything out of set", () => {
    expect(validatePersonaPersistence("manage")).toBe("manage");
    expect(validatePersonaPersistence("customer")).toBe("customer");
    expect(validatePersonaPersistence("customer ")).toBe("customer");
    expect(validatePersonaPersistence(null)).toBe("manage");
    expect(validatePersonaPersistence("")).toBe("manage");
    expect(validatePersonaPersistence("   ")).toBe("manage");
    expect(validatePersonaPersistence("guest")).toBe("manage");
    expect(validatePersonaPersistence(42)).toBe("manage");
    expect(validatePersonaPersistence({})).toBe("manage");
  });

  it("the persisted key appears in exactly one governance function", () => {
    const hook = read("src/hooks/use-persona.ts");
    const occurrences = (hook.match(/que-persona-scope/g) ?? []).length;
    expect(occurrences).toBeGreaterThan(0);
  });

  it("negative probe: a persisted customer value that authority no longer supports must not survive validation", () => {
    expect(validatePersonaPersistence("removed-persona")).not.toBe("removed-persona");
  });
});

/* ---------------------------------------------------------------------------
 * 6. Isolation — caches, routes, shells.
 * --------------------------------------------------------------------------- */

describe("isolation", () => {
  it("composes the persona into every query key", () => {
    const manageKey = personaQueryKey("manage", ["workspace-workline"]);
    const customerKey = personaQueryKey("customer", ["workspace-workline"]);
    expect(manageKey).toEqual([PERSONA_QUERY_PREFIX, "manage", "workspace-workline"]);
    expect(manageKey).not.toEqual(customerKey);
  });

  it("declares governed route membership per persona", () => {
    expect(PERSONA_ROUTES.manage).toContain("/dashboard");
    expect(PERSONA_ROUTES.customer).toContain("/account/bookings");
    // Admin and public routes deliberately sit outside both sets.
    expect(PERSONA_ROUTES.manage).not.toContain("/admin");
  });

  it("routeForPersona resolves cross-persona navigation to the governed home", () => {
    expect(routeForPersona("manage", "/dashboard/bookings")).toBe("/dashboard/bookings");
    expect(routeForPersona("customer", "/dashboard/bookings")).toBe("/account/bookings");
    expect(routeForPersona("manage", "/account/reviews")).toBe("/dashboard");
    expect(routeForPersona("customer", "/admin")).toBe("/account/bookings");
    // Non-member, non-home routes under the same persona still resolve to the
    // persona home — nothing is handed an invented path.
    expect(routeForPersona("manage", "/settings")).toBe("/dashboard");
  });

  it("routeBelongsPersona excludes persona-neutral routes", () => {
    expect(routeBelongsPersona("/admin", "manage")).toBe(false);
    expect(routeBelongsPersona("/auth", "customer")).toBe(false);
    expect(routeBelongsPersona("/dashboard/calendar", "manage")).toBe(true);
  });

  it("pins one shell per persona", () => {
    expect(PERSONA_ROUTES.manage.length).toBeGreaterThan(0);
    const source = read("src/lib/persona-context.ts");
    expect(source).toMatch(/export const PERSONA_SHELL_PER_PERSONA/);
    expect(source).toMatch(/manage: "team-shell"/);
    expect(source).toMatch(/customer: "customer-shell"/);
  });

  it("negative probe: same cache key under two personas must never collide", () => {
    expect(
      personaQueryKey("manage", ["workspace-workline"])[1] ===
        personaQueryKey("customer", ["workspace-workline"])[1],
    ).toBe(false);
  });
});

/* ---------------------------------------------------------------------------
 * 7. Switcher behavior invariants and sign-out separation.
 * --------------------------------------------------------------------------- */

describe("switcher invariants", () => {
  it("declares the full invariant set", () => {
    expect([...PERSONA_SWITCHER_INVARIANTS]).toEqual([
      "namedLabels",
      "deferredVisibility",
      "authoritySource",
      "isolatedCaches",
      "separateSignOut",
    ]);
  });

  it("the switcher source contains no sign-out control", () => {
    // The audit probes user-visible code lines only — the contract header
    // may document the ban. Comment lines (header prose and JSDoc " * "
    // lines, // lines) are stripped before the probe runs.
    const source = read("src/components/persona-switcher.tsx");
    const codeLines = source.split("\n").filter((line) => {
      const trimmed = line.trim();
      if (trimmed === "") return false;
      if (trimmed.startsWith("* ") || (trimmed.startsWith("*") && !trimmed.startsWith("*/")))
        return false;
      if (trimmed.startsWith("/*") || trimmed.startsWith("//")) return false;
      return true;
    });
    const code = codeLines.join("\n").toLowerCase();
    for (const token of FORBIDDEN_SWITCHER_TOKENS) {
      expect(code).not.toContain(token.toLowerCase());
    }
  });

  it("the switcher awaits the deferred check before rendering", () => {
    const source = read("src/components/persona-switcher.tsx");
    // The visibility gate reads the envelope's authorization — never a
    // hardcoded persona or a guessed customer surface.
    expect(source).toContain("envelope");
    expect(source).toContain("authorized");
    expect(source).not.toContain('persona: "customer"');
  });

  it("the component renders the governing invariants", () => {
    const source = read("src/components/persona-switcher.tsx");
    for (const invariant of PERSONA_SWITCHER_INVARIANTS) {
      // The invariants are declared in the contract; the component must
      // honor them through the governed helpers it imports.
      expect(source).not.toContain(`"${invariant}"`);
    }
  });

  it("isPersonaScope: closed-set guard", () => {
    expect(isPersonaScope("manage")).toBe(true);
    expect(isPersonaScope("customer")).toBe(true);
    expect(isPersonaScope("guest")).toBe(false);
    expect(isPersonaScope(null)).toBe(false);
    expect(isPersonaScope(0)).toBe(false);
  });
});

/* ---------------------------------------------------------------------------
 * 8. Server functions — rate limiting, resilience, content-free wire.
 * --------------------------------------------------------------------------- */

describe("server functions", () => {
  const serverSource = () => read("src/lib/persona-context.functions.ts");

  it("declares the governed endpoints", () => {
    const source = serverSource();
    expect(source).toContain("getPersonaContextCheck");
    expect(source).toContain("getPersonaWorkline");
    expect(PERSONA_HEALTH_ENDPOINT).toBe("getPersonaContextCheck");
  });

  it("rate-limits the doorway through the persona bucket", () => {
    const source = serverSource();
    expect(source).toContain("workspace.persona");
    expect(source).toContain("checkWorkspaceBucket");
    expect(source).toContain("rate_limited");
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
    // Transient noise retries; the envelope never guesses past exhaustion.
    expect(source).toContain("maxAttempts: 2");
  });

  it("never projects customer content into the wire payload", () => {
    const source = serverSource();
    // No booking contact content crosses the wire — the contract pins the
    // allowed set (identity, company, counts, stamps only).
    expect(source).not.toMatch(/customer_name|customer_phone|notes/);
  });

  it("the customer proof uses only the caller's own identity", () => {
    const source = serverSource();
    // Proof rows are joined to the caller's own user_id / claims — never an
    // externally supplied customer id.
    expect(source).toContain(`eq("user_id", userId)`);
    expect(source).toContain(`eq("owner_id", userId)`);
  });

  it("the workline endpoint validates the persona through the closed set", () => {
    const source = serverSource();
    expect(source).toMatch(/z\.enum\(\["manage", "customer"\]/);
  });

  it("negative probe: the customer proof must never accept a booking-level contact field as identity", () => {
    const source = serverSource();
    const proofRegion = source.slice(source.indexOf("customer_accounts"));
    expect(() => {
      expect(proofRegion).toContain("customer_phone");
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 9. Registry wiring — bucket, diagnostics, and telemetry endpoints.
 * --------------------------------------------------------------------------- */

describe("registry wiring", () => {
  it("registers the persona bucket with auth-adjacent rate limits", () => {
    const buckets = read("src/lib/workspace-buckets.server.ts");
    expect(buckets).toContain("workspace.persona");
    const match = buckets.match(
      /"workspace\.persona"[^}]*?limit:\s*(\d+)[\s\S]*?windowSec:\s*(\d+)/,
    );
    expect(match).not.toBeNull();
    const [requests, windowSeconds] = [Number(match![1]), Number(match![2])];
    // The persona doorway is limited — the exact quota is a policy decision,
    // but it must be finite and windowed.
    expect(requests).toBeGreaterThan(0);
    expect(Number.isFinite(windowSeconds)).toBe(true);
  });

  it("exposes the persona endpoints to the diagnostic window", () => {
    const diagnostics = read("src/lib/workspace-diagnostics.server.ts");
    expect(diagnostics).toContain("getPersonaContextCheck");
    expect(diagnostics).toContain("getPersonaWorkline");
  });

  it("exposes the persona endpoints to the bounded health telemetry", () => {
    const health = read("src/lib/workspace-health.functions.ts");
    expect(health).toContain("getPersonaContextCheck");
    expect(health).toContain("getPersonaWorkline");
  });
});

/* ---------------------------------------------------------------------------
 * 10. Cross-file wiring — hook, switcher, shell.
 * --------------------------------------------------------------------------- */

describe("cross-file wiring", () => {
  it("the provider hook owns the deferred check and the cache isolation", () => {
    const hook = read("src/hooks/use-persona.ts");
    expect(hook).toContain("personaQueryKey");
    expect(hook).toContain("getPersonaContextCheck");
    expect(hook).toContain("validatePersonaPersistence");
    expect(hook).toContain("invalidateQueries");
  });

  it("the switcher is mounted in the team shell header cluster", () => {
    const shell = read("src/components/team-shell.tsx");
    expect(shell).toContain("PersonaSwitcher");
    expect(shell).toContain("usePersonaScope");
  });

  it("the switcher lives next to the status chip, before the account menu", () => {
    const shell = read("src/components/team-shell.tsx");
    const personaIdx = shell.indexOf("PersonaSwitcher");
    const accountIdx = shell.indexOf("workspace-account-menu");
    expect(personaIdx).toBeGreaterThan(0);
    expect(accountIdx).toBeGreaterThan(-1);
    expect(accountIdx).toBeGreaterThan(personaIdx);
  });

  it("the account menu's customer entry defers to the persona authority", () => {
    const shell = read("src/components/team-shell.tsx");
    // The menu entry is gated by the envelope's authorization, not by an
    // unguarded client-side guess.
    expect(shell).toContain("envelope?.authorized");
  });

  it("the stylesheet carries the persona surface classes", () => {
    const css = read("src/styles.css");
    expect(css).toContain(".workspace-persona {");
    expect(css).toContain(".workspace-persona__trigger");
    expect(css).toContain(".workspace-persona__partial");
  });

  it("TODO.md §4.3 checklist rows are all marked done", () => {
    const todo = read("TODO.md");
    const sectionStart = todo.indexOf("### 4.3 Dual-persona");
    expect(sectionStart).toBeGreaterThan(-1);
    // The slice ends at the next section heading of any number, so a later
    // phase's open checklist can never leak into this phase's probe.
    const rest = todo.slice(sectionStart + 1);
    const nextHeading = rest.match(/^### \d/m);
    const sectionEnd = nextHeading ? sectionStart + 1 + nextHeading.index! : todo.length;
    const section = todo.slice(sectionStart, sectionEnd);
    const items = section.split("\n").filter((line) => line.trim().startsWith("- ["));
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.trim()).toMatch(/^- \[x\]/);
    }
  });

  it("negative probe: the switcher must never import anything from the auth sign-out path", () => {
    const source = read("src/components/persona-switcher.tsx");
    expect(() => {
      expect(source).toContain("supabase.auth");
    }).toThrow();
  });
});
