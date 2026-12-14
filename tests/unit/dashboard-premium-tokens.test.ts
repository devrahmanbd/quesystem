/**
 * Workspace Design contract — canonical tokens and palette audit.
 *
 * Mirrors the Phase 5.1 static-audit pattern: these tests are build-failing
 * regressions, not behaviour tests. They read the actual source files and
 * fail the build on drift between the approved design system
 * (docs/WORKSPACE-DESIGN.md, brand.ts v2.1.0, typography.ts v2.3.0),
 * the workspace stylesheets, and the dashboard/book sources. The suite
 * intentionally never imports the component tree.
 *
 * Rules pinned here:
 * - The `--que-*` contract tokens are defined once in `src/styles.css`
 *   :root (Phase 2.1 block) with the canonical values from brand.ts
 *   v2.1.0. The retired `--ds-*` / `--ws-*` / `--sig-*` layers are gone:
 *   no such token is defined or referenced anywhere in the workspace
 *   stylesheets (see the retirement test in decision-deck.test.ts).
 *   Dark is explicitly light-only (see the test below).
 * - No banned palette literal survives in dashboard-fixes.css code lines
 *   (comments stripped): the old periwinkle action blue, the retired
 *   Phase C accent, the burnt-orange tenant accent, the teal/terracotta
 *   gradients, the violet, or any rose (red is reserved for a bad change
 *   on a meaningful base).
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
  "#2459f3", // old periwinkle action blue — superseded by #2F6BFF
  "#3e63dd", // retired Phase C accent — superseded by #2F6BFF
  "#6d5bd0", // old violet
  "rose", // red utilities — reserved for a bad change on a meaningful base
  "linear-gradient",
  "radial-gradient",
] as const;

describe("dashboard design-system tokens", () => {
  it("defines the canonical --que-* tokens once in src/styles.css :root", () => {
    const css = read("src/styles.css");
    expect(css).toMatch(/--que-canvas:\s*#f7f9fc;/i);
    expect(css).toMatch(/--que-surface-opaque:\s*#ffffff;/i);
    expect(css).toMatch(/--que-surface-muted:\s*#eef3f9;/i);
    expect(css).toMatch(/--que-ink:\s*#07111f;/i);
    expect(css).toMatch(/--que-ink-muted:\s*#5c6b82;/i);
    expect(css).toMatch(/--que-hairline:\s*#dce5f1;/i);
    expect(css).toMatch(/--que-action:\s*#2f6bff;/i);
    expect(css).toMatch(/--que-action-soft:\s*#eaf0ff;/i);
    expect(css).toMatch(/--que-energy:\s*#7c4dff;/i);
    expect(css).toMatch(/--que-attention:\s*#ff4f78;/i);
    expect(css).toMatch(/--que-live:\s*#00bfc6;/i);
    expect(css).toMatch(/--que-risk:\s*#f5a524;/i);
    expect(css).toMatch(/--que-completion:\s*#16a36a;/i);
    expect(css).toMatch(/--que-failure:\s*#e5484d;/i);
  });

  it("is light-only by design: no prefers-color-scheme block", () => {
    // The workspace renders the verified light theme in every color
    // scheme by decision: a dark probe rendered near-white ink on light
    // surfaces (H1, schedule titles, service names invisible), so no
    // dark-scheme block ships until the base layers are reworked for
    // dark. Code lines only: comments may name the mechanism.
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
    expect(component).toMatch(/<h1>\{.*"Day schedule".*"Today".*\}<\/h1>/);
    expect(component).not.toContain('<h1 className="sr-only">');
  });

  it("the Today header owns the single primary action (New booking)", () => {
    // Step 2: the shell topbar carries no primary action; the Today header
    // owns exactly one — New booking to the authenticated creation form.
    // The deck is the only file that may render the primary-action cluster
    // member, and it renders it once.
    const component = read("src/components/decision-deck.tsx");
    expect(component).toContain("New booking");
    expect(component).toContain('to="/dashboard/bookings/new"');
    expect(component).toContain('data-cluster-member="primary-action"');
    // The header rule is scoped to the DecisionDeck function body: the
    // appointment detail drawer is a different surface earlier in the
    // file, and its lead transition (Confirm booking / Mark completed)
    // legitimately carries the primary signal once (fix-up D10). Counting
    // the whole file would conflate the two surfaces.
    const [, drawerAndRest] = component.split("export function AppointmentDetailDrawer({");
    const [drawer, deckTail] = drawerAndRest.split("export function DecisionDeck({");
    const headerPrimaries = deckTail.match(/workspace-button--primary/g) ?? [];
    expect(headerPrimaries).toHaveLength(1);
    const drawerPrimaries = drawer.match(/workspace-button--primary/g) ?? [];
    expect(drawerPrimaries).toHaveLength(1);
    expect(component).not.toContain("DecisionLead");
  });
});
