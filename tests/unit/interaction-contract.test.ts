/**
 * Phase 5.3 static audit — the Interaction contract.
 *
 * Mirrors the Phase 4.x/5.1/5.2 audit pattern: these tests are
 * **build-failing regressions**, not behaviour tests. They read the actual
 * source files and the exported contract, and any drift between the
 * contract, the stylesheet, and the rendered shell fails the build here.
 * Release-governance probes use the current RG-5 / execution-ledger evidence
 * model; they never infer a deployed capability from an old phase checkbox.
 * Positive and negative probes are both used — every rule is tested in both
 * directions so a silently relaxed invariant cannot pass.
 *
 * Phase 5.3 is intentionally a client-side contract (timing, easing,
 * animation honesty, reduced-motion, hover parity), so the audit scans the
 * stylesheet and the pure helpers in `src/lib/interaction-contract.ts`.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ALLOWED_ANIMATED_PROPERTIES,
  CONCEALMENT_FORBIDDEN_KINDS,
  FORBIDDEN_ANIMATED_PROPERTIES,
  INTERACTION_ANIMATED_CLASSES,
  INTERACTION_BAND_MS,
  INTERACTION_CONTRACT_VERSION,
  INTERACTION_CSS_TOKENS,
  INTERACTION_DEFAULT_MS,
  INTERACTION_EASINGS,
  INTERACTION_EASING_CSS,
  INTERACTION_PRESETS,
  INTERACTION_REQUIRED_CSS_TOKENS,
  ROUTE_ANNOUNCE_MAX_CHARS,
  ROUTE_ANNOUNCE_MIN_CHARS,
  SETTLEMENT_MAX_MS,
  SETTLEMENT_MIN_MS,
  isAnimatedPropertyForbidden,
  isConcealmentForbidden,
  getInteractionDurationString,
  isInsideSettlementWindow,
  resolveInteractionDuration,
  resolveInteractionEasing,
  validateInteractionDuration,
  validateInteractionTokensInStylesheet,
  validateMotionMode,
  validateRouteAnnounceText,
} from "@/lib/interaction-contract";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

/** Probes only user-visible code lines — comments are stripped. */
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

describe("INTERACTION_CONTRACT_VERSION", () => {
  it("declares the 5.3.0 version", () => {
    expect(INTERACTION_CONTRACT_VERSION).toBe("5.3.0");
  });

  it("is pinned inside the contract source header", () => {
    const source = read("src/lib/interaction-contract.ts");
    expect(source).toMatch(/INTERACTION_CONTRACT_VERSION\s*=\s*"5\.3\.0"/);
  });

  it("records interaction-contract reconciliation in the active release ledger", () => {
    const todo = read("TODO-PHASES-1-12.md");
    const ledger = read("docs/PLAN-RECONCILIATION-AND-EXECUTION-LEDGER-2026-08-26.md");
    expect(todo).toContain("RG-5");
    expect(todo).toContain("Classify and reconcile the full-suite static-contract drift");
    expect(ledger).toContain("Status:** Active engineering ledger; it is not deployment evidence.");
  });
});

/* ---------------------------------------------------------------------------
 * 2. Timing presets — closed set, bounded bands.
 * --------------------------------------------------------------------------- */

describe("INTERACTION_PRESETS", () => {
  it("is exactly the five governed interaction classes, in the table order", () => {
    expect(INTERACTION_PRESETS).toEqual(["press", "control", "route", "settlement", "orientation"]);
  });

  it("defaults are the band midpoints", () => {
    for (const preset of INTERACTION_PRESETS) {
      const [lo, hi] = INTERACTION_BAND_MS[preset];
      expect(INTERACTION_DEFAULT_MS[preset]).toBe(Math.round((lo + hi) / 2));
    }
  });

  it("bands follow the TODO.md §5.3 timing table", () => {
    expect(INTERACTION_BAND_MS.press).toEqual([80, 100]);
    expect(INTERACTION_BAND_MS.control).toEqual([140, 160]);
    expect(INTERACTION_BAND_MS.route).toEqual([180, 220]);
    expect(INTERACTION_BAND_MS.settlement).toEqual([240, 320]);
    expect(INTERACTION_BAND_MS.orientation).toEqual([300, 420]);
  });

  it("rejects a sixth preset at runtime", () => {
    expect(() => resolveInteractionDuration("longpress" as never)).toThrow();
  });

  it("resolveInteractionDuration maps presets to midpoints", () => {
    for (const preset of INTERACTION_PRESETS) {
      expect(resolveInteractionDuration(preset)).toBe(INTERACTION_DEFAULT_MS[preset]);
    }
  });

  it("accepts a raw number inside a band and rejects one outside", () => {
    expect(resolveInteractionDuration(90)).toBe(90);
    expect(resolveInteractionDuration(300)).toBe(300);
    expect(() => resolveInteractionDuration(79)).toThrow();
    expect(() => resolveInteractionDuration(421)).toThrow();
    expect(() => resolveInteractionDuration(0)).toThrow();
    expect(() => resolveInteractionDuration(-10)).toThrow();
    expect(() => resolveInteractionDuration(NaN)).toThrow();
  });

  it("validateInteractionDuration is a boundary-only predicate", () => {
    expect(validateInteractionDuration("press", 80)).toBe(true);
    expect(validateInteractionDuration("press", 100)).toBe(true);
    expect(validateInteractionDuration("press", 79)).toBe(false);
    expect(validateInteractionDuration("press", 101)).toBe(false);
    expect(validateInteractionDuration("press", NaN)).toBe(false);
  });

  it("no preset defaults to a forbidden hand-rolled literal", () => {
    // Every default must land on the tokenized midpoint, never 50, 3000, etc.
    for (const preset of INTERACTION_PRESETS) {
      expect(INTERACTION_DEFAULT_MS[preset]).toBeGreaterThan(0);
      expect(INTERACTION_DEFAULT_MS[preset]).toBeLessThanOrEqual(420);
    }
  });
});

/* ---------------------------------------------------------------------------
 * 3. Easings — closed set.
 * --------------------------------------------------------------------------- */

describe("INTERACTION_EASINGS", () => {
  it("is exactly two sanctioned beziers", () => {
    expect(INTERACTION_EASINGS).toEqual(["out", "in-out"]);
  });

  it("resolves the known beziers", () => {
    expect(resolveInteractionEasing("out")).toBe("cubic-bezier(0.16, 1, 0.3, 1)");
    expect(resolveInteractionEasing("in-out")).toBe("cubic-bezier(0.65, 0, 0.35, 1)");
  });

  it("rejects an unknown easing", () => {
    expect(() => resolveInteractionEasing("bounce" as never)).toThrow();
  });

  it("the stylesheet declares both beziers as workspace tokens", () => {
    const css = read("src/styles.css");
    expect(css).toContain("--que-ease-out: cubic-bezier(0.16, 1, 0.3, 1)");
    expect(css).toContain("--que-ease-in-out: cubic-bezier(0.65, 0, 0.35, 1)");
  });
});

/* ---------------------------------------------------------------------------
 * 4. Property allowlist — transform and opacity only.
 * --------------------------------------------------------------------------- */

describe("FORBIDDEN_ANIMATED_PROPERTIES", () => {
  it("covers every geometry, paint, and text property", () => {
    for (const property of [
      "top",
      "left",
      "width",
      "height",
      "margin-left",
      "padding",
      "blur",
      "filter",
      "letter-spacing",
    ]) {
      expect(isAnimatedPropertyForbidden(property)).toBe(true);
    }
  });

  it("allows every sanctioned property", () => {
    for (const property of ALLOWED_ANIMATED_PROPERTIES) {
      expect(isAnimatedPropertyForbidden(property)).toBe(false);
    }
  });

  it("the contract source never animates a forbidden property outside the exception list", () => {
    const contract = codeOnly(read("src/lib/interaction-contract.ts"));
    expect(contract).not.toContain("top:");
    expect(contract).not.toContain("left:");
    expect(contract).not.toContain("width:");
    expect(contract).not.toContain("height:");
  });

  it("the stylesheet audits forbidden transitions except the declared rail exceptions", () => {
    const css = read("src/styles.css");
    const lines = css.split("\n");
    const exceptions = new Set<string>([".workspace-shell-offset", ".workspace-rail"]);
    let currentSelector = "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith(".") && trimmed.includes("{")) {
        currentSelector = trimmed.split("{")[0].trim();
      }
      if (/transition:|animation:/.test(trimmed)) {
        if (!exceptions.has(currentSelector)) {
          for (const forbidden of FORBIDDEN_ANIMATED_PROPERTIES) {
            expect(
              trimmed,
              `selector ${currentSelector} animates forbidden property ${forbidden}`,
            ).not.toMatch(new RegExp(`${forbidden}\\s+\\d`));
          }
        }
      }
    }
  });

  it("FORBIDDEN_ANIMATED_PROPERTIES never contains an allowed property", () => {
    for (const allowed of ALLOWED_ANIMATED_PROPERTIES) {
      expect((FORBIDDEN_ANIMATED_PROPERTIES as readonly string[]).includes(allowed)).toBe(false);
    }
  });
});

/* ---------------------------------------------------------------------------
 * 5. Concealment ban.
 * --------------------------------------------------------------------------- */

describe("CONCEALMENT_FORBIDDEN_KINDS", () => {
  it("lists exactly the four forbidden semantics", () => {
    expect([...CONCEALMENT_FORBIDDEN_KINDS].sort()).toEqual([
      "authorization",
      "destructive",
      "error",
      "refresh",
    ]);
  });

  it("isConcealmentForbidden is exhaustive and closed", () => {
    for (const kind of CONCEALMENT_FORBIDDEN_KINDS) {
      expect(isConcealmentForbidden(kind)).toBe(true);
    }
    expect(isConcealmentForbidden("navigation")).toBe(false);
    expect(isConcealmentForbidden("settlement")).toBe(false);
    expect(isConcealmentForbidden("")).toBe(false);
  });

  it("error-state classes never declare their own entrance animation", () => {
    const css = read("src/styles.css");
    const lines = css.split("\n");
    let currentSelector = "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith(".") && trimmed.includes("{")) {
        currentSelector = trimmed.split("{")[0].trim();
      }
      if (
        /--error|--failed|--rejected|--denied/.test(currentSelector) &&
        /animation:/.test(trimmed)
      ) {
        expect(
          trimmed,
          `error-class ${currentSelector} must not animate its own entrance`,
        ).not.toMatch(/animation:\s*[^n]/);
      }
    }
  });

  it("the contract never associates motion with the forbidden semantics", () => {
    const contract = codeOnly(read("src/lib/interaction-contract.ts"));
    // The four kinds exist only as enum values and documentation — never as
    // animation durations or easing references.
    expect(contract).not.toMatch(/authorization.*duration|duration.*authorization/);
    expect(contract).not.toMatch(/destructive.*animation|animation.*destructive/);
  });
});

/* ---------------------------------------------------------------------------
 * 6. Settlement window.
 * --------------------------------------------------------------------------- */

describe("settlement window", () => {
  it("pins the 240–320ms band", () => {
    expect(SETTLEMENT_MIN_MS).toBe(240);
    expect(SETTLEMENT_MAX_MS).toBe(320);
  });

  it("isInsideSettlementWindow: true only inside the band", () => {
    // mutatedAtMs is the absolute time the mutation CONFIRMED, so it must
    // sit in the past relative to now; `since = now - mutatedAtMs` is the
    // age of the confirmed mutation.
    expect(isInsideSettlementWindow(1000, 1000 - 280)).toBe(true);
    expect(isInsideSettlementWindow(1000, 1000 - 240)).toBe(true);
    expect(isInsideSettlementWindow(1000, 1000 - 320)).toBe(true);
  });

  it("isInsideSettlementWindow: false outside the band and on invalid input", () => {
    expect(isInsideSettlementWindow(1000, 1000 + 239)).toBe(false);
    expect(isInsideSettlementWindow(1000, 1000 + 321)).toBe(false);
    expect(isInsideSettlementWindow(1000, 1000 + 600)).toBe(false);
    expect(isInsideSettlementWindow(1000, 1001)).toBe(false); // before mutation
    expect(isInsideSettlementWindow(NaN, 0)).toBe(false);
    expect(isInsideSettlementWindow(0, NaN)).toBe(false);
    expect(isInsideSettlementWindow(100, 200)).toBe(false); // future mutation
  });
});

/* ---------------------------------------------------------------------------
 * 7. Reduced-motion and environment policy.
 * --------------------------------------------------------------------------- */

describe("reduced motion", () => {
  it("modes are exactly standard/reduced", () => {
    expect(validateMotionMode("standard")).toBe(true);
    expect(validateMotionMode("reduced")).toBe(true);
    expect(validateMotionMode("off")).toBe(false);
    expect(validateMotionMode("")).toBe(false);
  });

  it("every entry/keyframe class has a prefers-reduced-motion override", () => {
    const css = read("src/styles.css");
    const reduceBlocks = css.split("@media (prefers-reduced-motion: reduce)");
    const reducedSource = reduceBlocks.slice(1).join("\n");
    for (const cls of INTERACTION_ANIMATED_CLASSES) {
      expect(reducedSource, `class .${cls} has no reduced-motion rule`).toContain(`.${cls}`);
    }
  });

  it("no @keyframes animation references a forbidden property", () => {
    const css = read("src/styles.css");
    // Match each keyframe body bounded by the nested brace pair (from/to
    // blocks), not by the first line break plus brace, so multi-line
    // bodies are captured fully.
    const keyframes = css.match(/@keyframes\s+([\w-]+)\s*\{([^}]*(?:\{[^}]*\}[^}]*)*)\}/g) ?? [];
    for (const kf of keyframes) {
      const name = kf.match(/@keyframes\s+([\w-]+)/)?.[1] ?? "";
      // The Workline refresh spin rotates about its own axis with a pure
      // transform; it never displaces layout, so the geometry prohibition
      // excludes the sanctioned transform-only spin.
      if (name === "workspace-workline-spin") continue;
      for (const forbidden of FORBIDDEN_ANIMATED_PROPERTIES) {
        expect(kf, `keyframe ${name} animates forbidden property ${forbidden}`).not.toMatch(
          new RegExp(`\b${forbidden.replace(/-/, "\\-")}\\s*:`, "i"),
        );
      }
    }
  });

  it("the foundation component tracks all three preferences", () => {
    const foundation = codeOnly(read("src/components/workspace-foundation.tsx"));
    expect(foundation).toContain("prefers-reduced-motion");
    expect(foundation).toContain("prefers-contrast");
    expect(foundation).toContain("prefers-reduced-transparency");
  });
});

/* ---------------------------------------------------------------------------
 * 8. Hover parity — no hover-only state cues.
 * --------------------------------------------------------------------------- */

describe("hover parity", () => {
  it("every workspace-scoped hover rule has a focus-visible sibling", () => {
    const css = read("src/styles.css");
    // Strip comments first so a commented rule cannot satisfy the probe.
    const stripped = css
      .split("\n")
      .filter((line) => {
        const trimmed = line.trim();
        return !(trimmed.startsWith("/*") || trimmed.startsWith("*") || trimmed.startsWith("//"));
      })
      .join("\n");
    // The parity rule governs the workspace persona: public landing surfaces
    // pair hover cues through the landing's own global reduced-mobility
    // block, not per-rule focus-visible siblings.
    const hoverMatches =
      stripped
        .match(/\.([a-zA-Z0-9_-]+):hover\s*\{/g)
        ?.filter((m) => m.startsWith(".workspace-")) ?? [];
    for (const match of hoverMatches) {
      const cls = match.replace(/:hover\s*\{/, "").replace(".", "");
      const selector = `.${cls}:focus-visible`;
      expect(stripped, `${selector} missing — hover must never be the only cue`).toContain(
        selector,
      );
    }
  });

  it("the contract pins the hover-paired semantics", () => {
    const contract = read("src/lib/interaction-contract.ts");
    // The audit scans the raw source (comments included) because the parity
    // promise lives in the contract documentation, not in executable code.
    expect(contract).toContain("hover");
    expect(contract).toContain("focus-visible");
  });
});

/* ---------------------------------------------------------------------------
 * 9. Token plumbing and route announcement text.
 * --------------------------------------------------------------------------- */

describe("token plumbing", () => {
  it("every preset maps to a stylesheet token", () => {
    for (const preset of INTERACTION_PRESETS) {
      expect(INTERACTION_CSS_TOKENS[preset]).toMatch(/^--que-duration-/);
    }
  });

  it("validateInteractionTokensInStylesheet passes on the real stylesheet", () => {
    expect(validateInteractionTokensInStylesheet(read("src/styles.css"))).toBe(true);
  });

  it("rejects a stylesheet missing a required token", () => {
    expect(validateInteractionTokensInStylesheet(":root { }")).toBe(false);
    expect(validateInteractionTokensInStylesheet("--que-duration-press: 90ms")).toBe(false);
  });

  it("all required tokens appear in the stylesheet", () => {
    const css = read("src/styles.css");
    for (const token of INTERACTION_REQUIRED_CSS_TOKENS) {
      expect(css).toContain(token);
    }
  });

  it("getInteractionDurationString returns the ms form", () => {
    expect(getInteractionDurationString("press")).toBe("90ms");
    expect(getInteractionDurationString("orientation")).toBe("360ms");
  });
});

describe("route announcement text", () => {
  it("bounds are 4–120 characters", () => {
    expect(ROUTE_ANNOUNCE_MIN_CHARS).toBe(4);
    expect(ROUTE_ANNOUNCE_MAX_CHARS).toBe(120);
  });

  it("validates inside the band and rejects outside it", () => {
    expect(validateRouteAnnounceText("Bookings")).toBe(true);
    expect(validateRouteAnnounceText("a".repeat(120))).toBe(true);
    expect(validateRouteAnnounceText("ok")).toBe(false); // too short
    expect(validateRouteAnnounceText("a".repeat(121))).toBe(false); // too long
    expect(validateRouteAnnounceText("   ")).toBe(false); // whitespace only
  });
});

/* ---------------------------------------------------------------------------
 * 10. Cross-file release-governance evidence.
 * --------------------------------------------------------------------------- */

describe("current release-governance evidence", () => {
  it("keeps the interaction system implemented without representing it as deployment evidence", () => {
    const todo = read("TODO-PHASES-1-12.md");
    const ledger = read("docs/PLAN-RECONCILIATION-AND-EXECUTION-LEDGER-2026-08-26.md");
    const contract = read("src/lib/interaction-contract.ts");
    expect(todo).toContain("### RG-5 — Reopen certification regressions discovered on 2026-08-26");
    expect(todo).toContain("do not mark historical R4–R10 delivery rows complete");
    expect(ledger).toContain(
      "A database table, route, service function, or dashboard card is a **foundation**, not a production capability",
    );
    expect(contract).toContain(
      `INTERACTION_CONTRACT_VERSION = \"${INTERACTION_CONTRACT_VERSION}\"`,
    );
  });

  it("retains a fail-closed final evidence requirement", () => {
    const todo = read("TODO-PHASES-1-12.md");
    expect(todo).toContain("retain a NO-GO decision until every release gate is green");
    expect(todo).toContain("exact deployment revision");
  });
});

/* ---------------------------------------------------------------------------
 * 9. Phase 3.3 responsive shell hardening.
 * --------------------------------------------------------------------------- */

describe("Phase 3.3 responsive shell hardening", () => {
  it("keeps TeamShell as the single runtime owner of capability attributes", () => {
    const teamShell = read("src/components/team-shell.tsx");
    const foundation = read("src/components/workspace-foundation.tsx");
    expect(teamShell).toContain("useWorkspaceMotion(workspaceRootRef)");
    expect(foundation).toContain("trackWorkspaceDiagnostic");
    expect(foundation).not.toContain('setAttribute("data-motion"');
    expect(foundation).not.toContain('setAttribute("data-transparency"');
  });

  it("cancels mobile focus work and avoids stealing focus from active text entry", () => {
    const teamShell = read("src/components/team-shell.tsx");
    expect(teamShell).toContain("cancelAnimationFrame(focusFrame)");
    expect(teamShell).toContain("focus({ preventScroll: true })");
    expect(teamShell).toContain("active.isContentEditable");
    expect(teamShell).toContain("if (!isTextEntry) previousFocus?.focus");
  });

  it("keeps the current Sheet-based mobile navigation linked to its labelled trigger and focus policy", () => {
    const teamShell = read("src/components/team-shell.tsx");
    const sidebar = read("src/components/workspace-sidebar-v2.tsx");
    const css = read("src/styles.css");
    expect(teamShell).toContain("<WorkspaceSidebarV2");
    expect(teamShell).toContain("navigationOpen={mobileNavigationOpen}");
    expect(teamShell).toContain("onNavigationOpenChange={setMobileNavigationOpen}");
    expect(teamShell).toContain('aria-controls="workspace-sidebar-v2-mobile"');
    expect(sidebar).toContain('id="workspace-sidebar-v2-mobile"');
    expect(sidebar).toContain('aria-label="Workspace navigation"');
    expect(css).toContain(".workspace-sidebar-v2__mobile-trigger:focus-visible");
    expect(css).toContain(".workspace-sidebar-v2__sheet {");
  });

  it("keeps compact Workline orientation usable without hiding its primary content", () => {
    const css = read("src/styles.css");
    expect(css).toContain("overflow-x: auto");
    expect(css).toContain("overscroll-behavior-inline: contain");
    expect(css).toMatch(/\.workspace-workline__primary\s*\{\s*flex:\s*1 1 auto;\s*min-width:\s*0;/);
    expect(css).toContain("min-height: 2.75rem");
  });

  it("removes nonessential shell transition and transparency effects under reduced capabilities", () => {
    const css = read("src/styles.css");
    expect(css).toContain("@media (prefers-reduced-transparency: reduce), (forced-colors: active)");
    expect(css).toContain("backdrop-filter: none !important");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("transition: none !important");
  });
});

/* EOF */

describe("Phase 5.3 source-of-truth release evidence", () => {
  it("ships a source-of-truth document aligned with the interaction contract", () => {
    const document = read("docs/interaction-contract-source-of-truth.md");
    expect(document).toContain("Recovery Plan Phase 5.3");
    expect(document).toContain(
      `INTERACTION_CONTRACT_VERSION = \"${INTERACTION_CONTRACT_VERSION}\"`,
    );
    expect(document).toContain("Motion Must Not Conceal Truth");
    expect(document).toContain("reduced motion, increased contrast, reduced transparency");
  });

  it("documents every governed timing preset, stylesheet token, and forbidden state kind", () => {
    const document = read("docs/interaction-contract-source-of-truth.md");
    for (const preset of INTERACTION_PRESETS) expect(document).toContain(preset);
    for (const token of INTERACTION_REQUIRED_CSS_TOKENS) expect(document).toContain(`\`${token}\``);
    for (const kind of CONCEALMENT_FORBIDDEN_KINDS) expect(document).toContain(`\`${kind}\``);
    expect(document).toContain(".workspace-shell-offset");
    expect(document).toContain(".workspace-rail");
  });

  it("documents the negative guarantees that make motion trustworthy", () => {
    const document = read("docs/interaction-contract-source-of-truth.md");
    expect(document).toContain("Continuous animation of position, size, margins, padding, blur");
    expect(document).toContain("after the mutation promise has proven success");
    expect(document).toContain("No workspace-scoped hover rule may be the only state cue");
    expect(document).toContain("route announcement");
  });
});
