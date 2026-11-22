/**
 * Phase C premium polish — design-system tokens and palette audit.
 *
 * Mirrors the Phase 5.1 static-audit pattern: these tests are build-failing
 * regressions, not behaviour tests. They read the actual source files and
 * fail the build on drift between the approved design system
 * (dashboard-design-direction.md, "Design system — color, principles,
 * icons, layout"), the dashboard stylesheet, and the dashboard/book
 * sources. The suite intentionally never imports the component tree.
 *
 * Rules pinned here (v3.0 Warm Operational Precision, skin-system.md):
 * - The `--ds-*` tokens are defined once (light) in
 *   `src/styles/dashboard-fixes.css` as `var(--que-*)` aliases of the v3.0
 *   contract tokens (brand.ts 3.0.0). Dark is explicitly light-only (see
 *   the test below): the base stylesheet pins light surfaces with
 *   literals the token remap cannot reach.
 * - No banned palette literal survives in dashboard-fixes.css code lines
 *   (comments stripped): the old periwinkle action blue, the burnt-orange
 *   tenant accent, the teal/terracotta gradients, the violet, or any rose
 *   (red is reserved for a bad change on a meaningful base). The single
 *   permitted gradient is the time-off 45-degree stripe (see its test).
 * - The dashboard + book sources carry no rose utilities, no
 *   `text-signature-coral` (burnt orange), and no `#af3003`.
 * - Today renders a visible page title (never `sr-only`) and the decision
 *   action is the primary action.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

/** Probes only code lines — comments (JSDoc, //, CSS block) are stripped. */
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

const BANNED_PALETTE = [
  "#af3003", // burnt-orange tenant accent — off-brand on the book page
  "#215f80", // old teal
  "#a54d45", // old terracotta
  "#2459f3", // old periwinkle action blue — superseded by #2e4be6 (v3.0)
  "#6d5bd0", // old violet
  "rose", // red utilities — reserved for a bad change on a meaningful base
  "radial-gradient",
  // NOTE: no blanket "linear-gradient" ban — the time-off 45-degree stripe
  // is the single permitted gradient (see its dedicated test below).
] as const;

describe("dashboard design-system tokens", () => {
  it("defines the light tokens once in dashboard-fixes.css", () => {
    const css = read("src/styles/dashboard-fixes.css");
    expect(css).toMatch(/--ds-page:\s*var\(--que-canvas\);/);
    expect(css).toMatch(/--ds-card:\s*var\(--que-surface\);/);
    expect(css).toMatch(/--ds-soft:\s*var\(--que-surface-muted\);/);
    expect(css).toMatch(/--ds-ink:\s*var\(--que-ink\);/);
    expect(css).toMatch(/--ds-accent:\s*var\(--que-action\);/);
    expect(css).toMatch(/--ds-money:\s*var\(--que-completion\);/);
    expect(css).toMatch(/--ds-warn:\s*var\(--que-risk\);/);
    expect(css).toMatch(/--ds-live:\s*var\(--que-live\);/);
  });

  it("permits exactly one gradient: the time-off 45-degree stripe", () => {
    // v3.0 §9.1: the time-off band is the single permitted gradient-like
    // pattern — a 45-degree 4%-ink stripe on a surface-2 fill. Nothing
    // else in the file may use a gradient.
    const css = read("src/styles/dashboard-fixes.css");
    const stripes = css.match(/repeating-linear-gradient/g) ?? [];
    expect(stripes).toHaveLength(1);
    const band = css.split(".today-schedule__band--timeoff")[1] ?? "";
    expect(band.split("}")[0]).toContain("repeating-linear-gradient(");
    expect(css).not.toContain("linear-gradient(90deg");
    expect(css).not.toContain("linear-gradient(180deg");
    expect(css).not.toContain("radial-gradient");
  });

  it("is light-only by design: no prefers-color-scheme block", () => {
    // The approved system lists dark token values, but the base stylesheet
    // pins light surfaces with literals in late layers and `!important`
    // cream backgrounds on the topbar, decision card, and panels. A token
    // remap alone cannot reach them: a dark probe rendered near-white ink
    // on light surfaces (H1, schedule titles, service names invisible).
    // Until the base layers are reworked for dark, the dashboard renders
    // the verified light theme in every color scheme — never a half-dark
    // hybrid. Code lines only: comments may name the mechanism.
    const css = codeOnly(read("src/styles/dashboard-fixes.css"));
    expect(css).not.toContain("prefers-color-scheme");
  });

  it("carries no banned palette literal in dashboard-fixes.css code lines", () => {
    const css = codeOnly(read("src/styles/dashboard-fixes.css"));
    for (const banned of BANNED_PALETTE) {
      expect(css).not.toContain(banned);
    }
  });
});

describe("dashboard + book sources carry no off-brand colour", () => {
  const sources = [
    "src/routes/u.$slug.book.tsx",
    "src/routes/_authenticated/dashboard.billing.tsx",
    "src/routes/_authenticated/dashboard.bookings.tsx",
    "src/components/decision-deck.tsx",
  ] as const;

  for (const rel of sources) {
    it(`${rel} has no rose / signature-coral / burnt-orange literal`, () => {
      const source = codeOnly(read(rel));
      expect(source).not.toContain("rose");
      expect(source).not.toContain("text-signature-coral");
      expect(source).not.toContain("#af3003");
    });
  }
});

describe("Today page title and decision action", () => {
  it("renders a visible H1, never an sr-only one", () => {
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("<h1>Today</h1>");
    expect(component).not.toContain('<h1 className="sr-only">');
  });

  it("each surface owns one primary action: header (New booking) + drawer (Confirm)", () => {
    // Step 2: the shell topbar carries no primary action; the Today header
    // owns exactly one — New booking to the company's public book page.
    // v3.0 §9.7: the appointment drawer footer owns exactly one more —
    // Confirm. One primary per surface, never two on the same surface.
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("New booking");
    expect(component).toContain('to="/u/$slug/book"');
    expect(component).toContain('data-cluster-member="primary-action"');
    const primaries = component.match(/workspace-button--primary/g) ?? [];
    expect(primaries).toHaveLength(2);
    expect(component).toContain('action.to === "confirmed"');
    expect(component).not.toContain("DecisionLead");
  });
});
