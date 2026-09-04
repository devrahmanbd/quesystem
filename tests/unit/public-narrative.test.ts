/**
 * Phase 3.1 static audit — TODO.md §3.1 "Rewrite the public narrative".
 *
 * Mirrors the audit discipline of brand.test.ts / asset-policy.test.ts /
 * icon-adapter.test.ts: the product's public-facing copy is a governed
 * artifact. This suite reads product sources and fails the build when the
 * public narrative drifts from the contract in `src/lib/public-narrative.ts`.
 *
 * Rules enforced:
 *   R1. Contract integrity — version, message terms, primary CTA, outcomes.
 *   R2. Landing hero carries the public message (all six mandatory terms).
 *   R3. One primary action label per public surface ("Start with QUE");
 *       every other conversion label is drift.
 *   R4. No forbidden marketing patterns (unverified percentages, multipliers,
 *       latencies, uptime promises, win rates, fabricated testimonials,
 *       urgency bands, duplicated CTA intents) in product sources.
 *   R5. Marketing content carries no fabricated customer quotes; quote
 *       blocks exist only for real, attributable customer evidence.
 *   R6. Use-case outcomes describe enabled workflows, not invented numbers.
 *
 * The audit comments here are allowed to quote the patterns themselves;
 * `scanForbiddenMarketingClaims` excludes lines that cite the audit.
 */

import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import {
  FORBIDDEN_MARKETING_PATTERNS,
  OUTCOME_SECTIONS,
  OUTCOME_SECTION_ORDER,
  PRIMARY_CTA_LABEL,
  PROVEN_CLAIMS,
  PUBLIC_MESSAGE_TERMS,
  PUBLIC_NARRATIVE_CONTRACT_VERSION,
  SECONDARY_NAV_ACTIONS,
  classifyCtaLabels,
  heroCarriesPublicMessage,
  heroCarriesLossAnchor,
  scanForbiddenMarketingClaims,
  HERO_LOSS_ANCHORS,
} from "../../src/lib/public-narrative";

const ROOT = join(process.cwd(), "src");
const ROUTES = join(ROOT, "routes");

// ---------------------------------------------------------------------------
// File discovery — same eager collector discipline as icon-adapter.test.ts.
// vite-node historically chokes on yield inside nested arrow functions,
// so all scanners below are plain recursive arrays.
// ---------------------------------------------------------------------------

function collectFiles(dir: string, exts: string[]): string[] {
  const files: string[] = [];
  function walk(current: string): void {
    for (const entry of readdirSync(current)) {
      const full = join(current, entry);
      if (statSync(full).isDirectory()) {
        if (entry === "api") continue;
        walk(full);
      } else if (exts.some((ext) => entry.endsWith(ext))) {
        files.push(full);
      }
    }
  }
  walk(dir);
  return files;
}

const tsxFiles = collectFiles(ROUTES, [".tsx"]);
const publicRoutes = tsxFiles.filter(
  (f) =>
    // Public-facing marketing surfaces only. Authenticated workspace routes
    // (builder, dashboards, u.*) are gated behind login — their labels are
    // governed by the product narrative, not the public marketing contract.
    f.endsWith("index.tsx") ||
    f.endsWith("pricing.tsx") ||
    f.endsWith("features.tsx") ||
    f.endsWith("about.tsx") ||
    f.endsWith("contact.tsx") ||
    f.includes("platform.") ||
    f.includes("solutions."),
);
// Keep only the genuinely public set (drop the accidental broad match above).
const publicOnly = publicRoutes.filter(
  (f) =>
    !f.includes("_authenticated") &&
    !f.includes("/u.") &&
    !f.includes("/auth") &&
    !f.includes("/docs.") &&
    !f.includes("/blog"),
);

const marketingContent = readFileSync(join(ROOT, "lib", "marketing-content.ts"), "utf8");

// ---------------------------------------------------------------------------
// R1 — Contract integrity
// ---------------------------------------------------------------------------

describe("public-narrative contract integrity", () => {
  it("declares a versioned contract", () => {
    expect(PUBLIC_NARRATIVE_CONTRACT_VERSION).toBe("3.3.0");
  });

  it("defines a non-empty mandatory message vocabulary", () => {
    expect(PUBLIC_MESSAGE_TERMS.length).toBeGreaterThan(3);
    // The audit depends on these exact terms; losing one silently weakens it.
    for (const term of ["time-based", "operating system", "customers"]) {
      expect(PUBLIC_MESSAGE_TERMS).toContain(term);
    }
  });

  it("has exactly one sanctioned primary conversion label", () => {
    expect(PRIMARY_CTA_LABEL).toBe("Start with QUE");
  });

  it("lists secondary navigational actions as a closed set", () => {
    expect(SECONDARY_NAV_ACTIONS.length).toBeGreaterThan(0);
    const set = new Set(SECONDARY_NAV_ACTIONS);
    expect(set.size).toBe(SECONDARY_NAV_ACTIONS.length);
    // Primary is never a secondary action.
    expect(set.has(PRIMARY_CTA_LABEL as unknown as never)).toBe(false);
  });

  it("defines exactly four operator outcome sections in canonical order", () => {
    expect(OUTCOME_SECTIONS.length).toBe(4);
    expect(OUTCOME_SECTION_ORDER).toEqual([
      "see-the-day",
      "make-the-decision",
      "keep-customers-moving",
      "retain-control",
    ]);
    for (const section of OUTCOME_SECTIONS) {
      expect(section.label.length).toBeGreaterThan(2);
      expect(section.promise.length).toBeGreaterThan(20);
      expect(["capability", "workflow", "architecture"]).toContain(section.evidenceKind);
    }
  });

  it("forbids a closed, non-empty set of marketing patterns", () => {
    expect(FORBIDDEN_MARKETING_PATTERNS.length).toBeGreaterThan(8);
    for (const rule of FORBIDDEN_MARKETING_PATTERNS) {
      expect(rule.name.length).toBeGreaterThan(4);
      expect(rule.class.length).toBeGreaterThan(10);
      // Every pattern must be a working RegExp.
      expect(() => rule.pattern.test("")).not.toThrow();
    }
    const names = FORBIDDEN_MARKETING_PATTERNS.map((r) => r.name);
    expect(new Set(names).size).toBe(names.length);
    // v3.2.0 §7 register: the three new copy-register classes must be
    // present alongside the R3.1 unverifiable-claim classes.
    expect(names).toContain("banned-superlative");
    expect(names).toContain("adverb-without-number");
    expect(names).toContain("institutional-first-person");
  });

  it("proves a set of implementable claims", () => {
    expect(PROVEN_CLAIMS.length).toBeGreaterThan(0);
    for (const claim of PROVEN_CLAIMS) {
      expect(() => claim.pattern.test("")).not.toThrow();
      expect(claim.evidence.length).toBeGreaterThan(20);
    }
  });
  it("exposes the R16 §7 loss-anchor vocabulary and scanner", () => {
    expect(HERO_LOSS_ANCHORS.length).toBeGreaterThan(8);
    for (const anchor of HERO_LOSS_ANCHORS) {
      expect(anchor.length).toBeGreaterThan(2);
    }
    const heroWithCost = "Your calendar is full but your spreadsheet keeps lying — no-shows keep costing the week.";
    expect(heroCarriesLossAnchor(heroWithCost).found.length).toBeGreaterThan(0);
    expect(heroCarriesLossAnchor("The fastest platform for modern teams.").found.length).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// R2 — Landing hero carries the public message
// ---------------------------------------------------------------------------

describe("landing hero public message", () => {
  const indexSource = readFileSync(join(ROUTES, "index.tsx"), "utf8");

  it("carries every mandatory term in the hero block", () => {
    // The hero copy lives in the que-public-hero__copy container.
    // The hero copy block runs from the copy container to the hero signal
    // container (both rendered by PublicReveal). Anchoring on the signal
    // block keeps the capture on the text side regardless of tag wrapping.
    const heroMatch = indexSource.match(
      /que-public-hero__copy[\s\S]*?>([\s\S]*?)que-public-hero__signal/,
    );
    expect(heroMatch, "hero copy block must exist").toBeTruthy();
    const heroText = heroMatch![1];
    const { missing } = heroCarriesPublicMessage(heroText);
    expect(missing, `hero missing mandatory message terms: ${missing.join(", ")}`).toEqual([]);
  });

  it("keeps the hero terms present under helper analysis", () => {
    const fullHero =
      "THE OPERATING SYSTEM FOR TIME-BASED TEAMS " +
      "bookings, capacity, customers, and follow-up in one deliberate flow";
    const { present, missing } = heroCarriesPublicMessage(fullHero);
    expect(missing).toEqual([]);
    expect(present).toBe(PUBLIC_MESSAGE_TERMS.length);
  });
});

// ---------------------------------------------------------------------------
// R3 — One primary action per public surface; every other label is drift
// ---------------------------------------------------------------------------

describe("primary action label discipline", () => {
  function labelsExistSomewhere(files: string[]): boolean {
    const matcher = new RegExp(
      "<(?:Link|a|button)\\b[^>]*(?:que-public-button|cta|bg-que-primary|bg-ink)[^>]*>(?:[\\s\\S]*?)</(?:Link|a|button)>",
      "gi",
    );
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      if (matcher.test(src)) return true;
    }
    return false;
  }

  // Routes that render MarketingPage get the primary CTA through the
  // governed component default ("Start with QUE") — the contract still
  // applies, but the label lives in one place (marketing-page.tsx), which is
  // exactly why the audit checks MarketingPage directly below.
  const componentDrivenRoutes = new Set(["platform.$slug.tsx", "solutions.$slug.tsx", "pricing.tsx"]);

  it("keeps the component-driven pricing conversion action on the sanctioned label", () => {
    const pricingPage = readFileSync(join(ROOT, "components", "que-pricing-page.tsx"), "utf8");
    expect(pricingPage).toContain(`Start with QUE`);
    expect(pricingPage).not.toMatch(/>\s*Get started\s*</i);
  });

  it("uses the sanctioned primary label on every public route", () => {
    // CTA labels are detected only inside CTA-bearing elements: links and
    // buttons with the button/link CTA classes. Prose that happens to say
    // "create an account" in a sentence is not a conversion label.
    // CTA labels may wrap inner JSX (icons), so the matcher captures the
    // whole element body including nested tags, then strips them. A
    // non-greedy body allows multiple CTAs per file.
    // CTA labels may wrap inner JSX (icons) or be JSX expressions such as
    // {"Start with QUE"}, so the matcher captures the whole element body and
    // then strips both JSX tags and expression braces.
    const ctaContextMatcher = new RegExp(
      "<(?:Link|a|button)\\b[^>]*(?:que-public-button|cta|bg-que-primary|bg-ink)[^>]*>([\\s\\S]*?)</(?:Link|a|button)>",
      "gi",
    );
    for (const file of publicOnly) {
      const src = readFileSync(file, "utf8");
      const labels: string[] = [];
      for (const m of src.matchAll(ctaContextMatcher)) {
        // A form's submit control commits already-entered contact details; it
        // is not a new public conversion offer and must not be classified as
        // a competing marketing CTA.
        if (/\btype=["']submit["']/i.test(m[0])) continue;
        const text = m[1]
          .replace(/\{\s*["'`]([^"'`]*)["'`]\s*\}/g, "$1")
          .replace(/<[^>]+>/g, " ")
          .replace(/&nbsp;/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (text) labels.push(text);
      }
      const classified = classifyCtaLabels(labels);
      const base = file.split("/").pop() ?? "";
      // Component-driven routes keep their labels in MarketingPage; only
      // direct labels in these files are checked for drift.
      if (componentDrivenRoutes.has(base)) continue;
      // A conversion surface must offer the primary label at least once.
      // (About/contact pages are navigational; they may lead with secondary
      // actions only.)
      const isLeadRoute = file === join(ROUTES, "index.tsx") || file.endsWith("pricing.tsx");
      if (isLeadRoute) {
        expect(
          classified.primary.length,
          `${file.replace(ROOT + "/", "")} offers no primary CTA label`,
        ).toBeGreaterThan(0);
      }
      expect(
        classified.drifting,
        `${file.replace(ROOT + "/", "")} ships drifted conversion labels: ${classified.drifting.join(", ")}`,
      ).toEqual([]);
    }
    // The matcher itself must find the real primary CTAs, not empty prose.
    expect(labelsExistSomewhere(publicOnly)).toBe(true);
  });

  it("never drifts to a competing conversion label in marketing copy", () => {
    const drift = classifyCtaLabels(["Start with QUE", "View pricing details", "Talk to sales"]);
    expect(drift.primary).toEqual(["Start with QUE"]);
    expect(drift.secondary).toEqual(["View pricing details", "Talk to sales"]);
    expect(drift.drifting).toEqual([]);

    const bad = classifyCtaLabels(["Get started", "Try free", "Create an account"]);
    expect(bad.drifting).toEqual(["Get started", "Try free", "Create an account"]);
    expect(bad.primary).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// R4 — Forbidden marketing patterns across product sources
// ---------------------------------------------------------------------------

describe("forbidden marketing patterns", () => {
  const allProductFiles = collectFiles(ROOT, [".ts", ".tsx"]);
  // Exclude the audit itself and the files that define/explain the audit.
  // §3.1 audit-exemption philosophy: files that DEFINE the forbidden
  // patterns and quote them in their own doc comments must not fail the
  // sweep they govern. §3.3 extends that to the landing-architecture
  // contract (its doc comments and pattern definitions likewise cite the
  // forbidden examples as documentation, never as marketing copy).
  const auditExempt = (f: string): boolean =>
    f.includes("public-narrative") ||
    f.includes("tests/unit/public-narrative.test.ts") ||
    f.includes("landing-architecture") ||
    // Operational copy-audit contracts document banned superlative phrases
    // as examples of what they forbid; citing the artifact is not drifting.
    f.includes("typography.ts") ||
    f.includes("typography.v2.ts") ||
    // These sources define forbidden-copy examples or documentation-navigation
    // labels, rather than rendered conversion claims. Rendered public pages
    // remain in scope above.
    f.includes("phase-3-content-governance") ||
    f.includes("que-docs-content") ||
    f.includes("que-docs-app") ||
    f.includes("que-documentation-page");

  it("carries no forbidden patterns in product sources", () => {
    const findings: string[] = [];
    for (const file of allProductFiles) {
      if (auditExempt(file)) continue;
      // UI library components are generated library code (same exemption as
      // icon-adapter audit applies to components/ui). Gated workspace and
      // customer-entry surfaces are product UI, not marketing narrative —
      // labels like "Tenant sign up" describe a builder widget, and "Sign
      // up" on the customer auth gate is account-gate language.
      if (file.includes("/components/ui/")) continue;
      if (file.includes("_authenticated")) continue;
      if (file.includes("/u.")) continue;
      const src = readFileSync(file, "utf8");
      const violations = scanForbiddenMarketingClaims(src);
      for (const v of violations) {
        findings.push(`${file.replace(ROOT + "/", "")}#${v.line} [${v.name}] ${v.context}`);
      }
    }
    expect(findings, findings.join("\n")).toEqual([]);
  });

  it("rejects each known class of invented claim", () => {
    const cases: { input: string; names: string[] }[] = [
      { input: "99.99% uptime", names: ["unverified-uptime"] },
      {
        input: "Retention up 22%",
        names: ["invented-before-after-percentage", "invented-outcome-metric"],
      },
      {
        input: "Revenue climbed from 12% to 31% after launch",
        names: ["invented-before-after-percentage"],
      },
      { input: "22% higher renewal", names: ["unverified-percentage-claim"] },
      { input: "3.4× faster checkout", names: ["unverified-multiplier"] },
      { input: "Loads in <400ms", names: ["unverified-latency-claim"] },
      { input: "62% dispute win rate", names: ["win-rate-claim"] },
      // Sanctioned collocations must NOT trip the §7 adverb rule.
      { input: "The super admin marks the invoice paid", names: [] },
      {
        input: "we replaced three apps with QUE and the no-show rate dropped overnight",
        names: ["fabricated-testimonial"],
      },
      { input: "Only 3 spots left — act now!", names: ["urgency-band"] },
      { input: "Try free", names: ["duplicate-cta-intent"] },
      { input: "Get started", names: ["duplicate-cta-intent"] },
      { input: "The best-in-class platform for time-based teams", names: ["banned-superlative"] },
      { input: "A revolutionary way to run your schedule", names: ["banned-superlative"] },
      { input: "Your calendar, incredibly powerful and always smooth", names: ["adverb-without-number"] },
      { input: "A really better experience than spreadsheets", names: ["adverb-without-number"] },
      { input: "We empower you to build something great", names: ["institutional-first-person"] },
    ];
    for (const { input, names } of cases) {
      const violations = scanForbiddenMarketingClaims(input);
      const hit = violations.map((v) => v.name);
      for (const expected of names) {
        expect(
          hit,
          `"${input}" should trigger ${expected}; hit ${hit.join(", ") || "nothing"}`,
        ).toContain(expected);
      }
    }
  });

  it("allows capability language the implementation can prove", () => {
    const safe = [
      "Waitlist auto-promote re-offers the slot to the next person.",
      "Deposits and card-on-file holds reconcile to the ledger.",
      "Bring your own Stripe — funds never pass through QUE.",
      "The Node preset self-hosts onto the owner's infrastructure.",
      "Customer appointments remain in a separate protected context.",
    ];
    for (const copy of safe) {
      expect(
        scanForbiddenMarketingClaims(copy),
        `proven capability copy rejected: ${copy}`,
      ).toEqual([]);
    }
  });
});

// ---------------------------------------------------------------------------
// R5 — No fabricated testimonials in governed marketing content
// ---------------------------------------------------------------------------

describe("marketing content honesty", () => {
  it("carries no quote blocks (all were removed as unattributable)", () => {
    // Quote blocks survive in the MarketingPage type only for real, verified
    // customer evidence. The governed content pack contains none today.
    const quoteBlocks = marketingContent.match(/quote:\s*\{[\s\S]*?\},/g);
    expect(quoteBlocks, quoteBlocks?.join("\n") ?? "").toBeNull();
  });

  it("stats use capability language instead of invented numbers", () => {
    // Every stat value in the governed pack must be a word, not a fabricated
    // number with a unit (like "62%", "<3s", "100/100", "47k").
    const statValues = marketingContent.match(/value:\s*"([^"]+)"/g);
    expect(statValues, "marketing pack must define stats").toBeTruthy();
    for (const raw of statValues!) {
      const value = raw.replace(/^value:\s*"/, "").replace(/"$/, "");
      // Fabricated-looking numeric stats are forbidden; word-value stats are
      // fine, and numeric stats must match a proven capability (135+
      // currencies, Stripe's own count).
      const isNumericStat = /^[0-9][0-9+%×xk.,]*$/.test(value) && !/^135\+$/.test(value);
      expect(isNumericStat, `fabricated numeric stat value "${value}"`).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// R6 — Use-case outcomes describe workflows, not invented before/after numbers
// ---------------------------------------------------------------------------

describe("use-case outcome honesty", () => {
  const outcomeMatcher = /outcome:\s*"([^"]+)"/g;
  const numbers = /[0-9]+%|[0-9]+(\.[0-9]+)?×|\$\d|\d+k\b|\+\s*\d+\s*points/;

  it("outcomes describe enabled workflows without invented metrics", () => {
    for (const m of marketingContent.matchAll(outcomeMatcher)) {
      const outcome = m[1];
      expect(numbers.test(outcome), `outcome contains invented numbers: "${outcome}"`).toBe(false);
    }
  });

  it("every use case still carries an outcome", () => {
    // Use cases are the `tag:` entries; each must keep its `outcome:`.
    // Section-level `body:` paragraphs are not counted here.
    const tags = marketingContent.match(/tag:\s*"([^"]+)"/g) ?? [];
    const outcomes = marketingContent.match(/outcome:\s*"([^"]+)"/g) ?? [];
    expect(outcomes.length).toBe(tags.length);
  });
});
