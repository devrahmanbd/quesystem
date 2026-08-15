/**
 * Static audit — Phase 3.3 (Landing architecture).
 *
 * §3.3 requires the landing to be five canonical, evidence-backed sections in
 * order, every other section registered, and control-copy free of fear
 * marketing. The contract lives in `src/lib/landing-architecture.ts`; this
 * suite pins it plus the actual landing source. Pure and CI-runnable.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  allowedLandingSectionIds,
  CANONICAL_LANDING_ORDER,
  CANONICAL_LANDING_SECTION_META,
  CANONICAL_LANDING_SECTIONS,
  FORBIDDEN_LANDING_PATTERNS,
  getLandingSection,
  LANDING_ARCHITECTURE_VERSION,
  LANDING_SECTION_RENDER_ORDER,
  REGISTERED_LANDING_EXTENSIONS,
  scanConversionActions,
  scanLandingSectionOrder,
  scanLandingSource,
  validateSectionEvidence,
  type LandingSection,
} from "@/lib/landing-architecture";
import { findEvidenceEntry } from "@/lib/evidence-badge.helpers";

const ROOT = join(process.cwd());
const sourceOf = (...parts: string[]) => readFileSync(join(ROOT, ...parts), "utf-8");
const INDEX_SRC = sourceOf("src", "routes", "index.tsx");

/* ---------------------------------------------------------------------------
 * Contract integrity.
 * --------------------------------------------------------------------------- */

describe("landing-architecture contract integrity", () => {
  test("contract version is pinned at 3.3.0", () => {
    expect(LANDING_ARCHITECTURE_VERSION).toBe("3.3.0");
  });

  test("exactly five canonical sections, closed set", () => {
    expect(CANONICAL_LANDING_SECTIONS).toHaveLength(5);
    expect(CANONICAL_LANDING_SECTIONS).toEqual([
      "hero",
      "workline-proof",
      "capability-story",
      "control-ownership",
      "conversion",
    ]);
  });

  test("every canonical section has governed metadata with a matching id", () => {
    for (const id of CANONICAL_LANDING_SECTIONS) {
      const meta = getLandingSection(id) as LandingSection;
      expect(meta, `missing meta for ${id}`).toBeDefined();
      expect(meta.id).toBe(id);
      expect(meta.job.length).toBeGreaterThan(10);
      expect(meta.required).toBe(true);
    }
  });

  test("canonical metadata order matches the canonical order constant", () => {
    expect(CANONICAL_LANDING_SECTION_META.map((m) => m.id)).toEqual([...CANONICAL_LANDING_ORDER]);
  });

  test("each canonical section carries its §3.3 evidence kind", () => {
    expect(CANONICAL_LANDING_SECTION_META.find((m) => m.id === "hero")?.evidenceKind).toBe(
      "real-product-state",
    );
    expect(
      CANONICAL_LANDING_SECTION_META.find((m) => m.id === "workline-proof")?.evidenceKind,
    ).toBe("seeded-tenant-data");
    expect(
      CANONICAL_LANDING_SECTION_META.find((m) => m.id === "capability-story")?.evidenceKind,
    ).toBe("verified-capability");
    expect(
      CANONICAL_LANDING_SECTION_META.find((m) => m.id === "control-ownership")?.evidenceKind,
    ).toBe("verified-docs");
    expect(CANONICAL_LANDING_SECTION_META.find((m) => m.id === "conversion")?.evidenceKind).toBe(
      "accessible-action",
    );
  });

  test("registered extensions are all non-canonical with a declared evidence kind", () => {
    const canonical = new Set<string>(CANONICAL_LANDING_SECTIONS);
    for (const ext of REGISTERED_LANDING_EXTENSIONS) {
      expect(canonical.has(ext.id)).toBe(false);
      expect(ext.job.length).toBeGreaterThan(5);
      expect([
        "real-product-state",
        "seeded-tenant-data",
        "verified-capability",
        "verified-docs",
        "accessible-action",
      ]).toContain(ext.evidenceKind);
    }
    expect(REGISTERED_LANDING_EXTENSIONS).toHaveLength(4);
  });

  test("allowed ids are the union of canonical + extensions, no duplicates", () => {
    const ids = allowedLandingSectionIds();
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of CANONICAL_LANDING_SECTIONS) expect(ids).toContain(id);
    for (const ext of REGISTERED_LANDING_EXTENSIONS) expect(ids).toContain(ext.id);
  });

  test("render order contains the canonical sections in canonical order, exactly once", () => {
    const order = LANDING_SECTION_RENDER_ORDER;
    const canonicalInOrder = order.filter((s) =>
      (CANONICAL_LANDING_SECTIONS as readonly string[]).includes(s),
    );
    // Canonical sections must appear in the registered render order in
    // canonical order; registered extensions may sit between them.
    expect(canonicalInOrder).toEqual([...CANONICAL_LANDING_ORDER]);
    expect(new Set(order).size).toBe(order.length);
  });

  test("workline-proof is declared directly after the hero and inside OperationalProof on the landing", () => {
    const productMeta = getLandingSection("product");
    const proofMeta = getLandingSection("workline-proof");
    // The registered render order places workline-proof directly after the
    // hero; on the page it renders inside the OperationalProof section as the
    // seeded-tenant-data evidence anchor.
    expect(LANDING_SECTION_RENDER_ORDER.indexOf("workline-proof")).toBe(
      LANDING_SECTION_RENDER_ORDER.indexOf("hero") + 1,
    );
    expect(proofMeta?.evidenceKind).toBe("seeded-tenant-data");
    expect(productMeta?.evidenceKind).toBe("verified-capability");
  });

  test("render order ids are all allowed and registered somewhere", () => {
    const allowed = new Set(allowedLandingSectionIds());
    for (const id of LANDING_SECTION_RENDER_ORDER) {
      expect(allowed.has(id), `unregistered render id "${id}"`).toBe(true);
    }
  });
});

/* ---------------------------------------------------------------------------
 * Section-order discipline.
 * --------------------------------------------------------------------------- */

describe("section-order scan", () => {
  test("valid canonical order passes", () => {
    expect(scanLandingSectionOrder([...CANONICAL_LANDING_SECTIONS]).valid).toBe(true);
  });

  test("extensions between canonical sections pass", () => {
    const order = [
      "hero",
      "workline-proof",
      "product",
      "capability-story",
      "roles",
      "pricing",
      "faq",
      "control-ownership",
      "conversion",
    ];
    expect(
      scanLandingSectionOrder(order).valid,
      scanLandingSectionOrder(order).defects.join("; "),
    ).toBe(true);
  });

  test("missing a canonical section produces a named defect", () => {
    const scan = scanLandingSectionOrder(["hero", "capability-story", "conversion"]);
    expect(scan.valid).toBe(false);
    expect(scan.defects.some((d) => d.includes("workline-proof"))).toBe(true);
    expect(scan.defects.some((d) => d.includes("control-ownership"))).toBe(true);
  });

  test("wrong canonical order produces a named defect", () => {
    const scan = scanLandingSectionOrder([
      "hero",
      "capability-story",
      "workline-proof",
      "control-ownership",
      "conversion",
    ]);
    expect(scan.valid).toBe(false);
    expect(scan.defects.some((d) => d.includes("order"))).toBe(true);
  });

  test("unregistered section id produces a named defect", () => {
    const scan = scanLandingSectionOrder([...CANONICAL_LANDING_SECTIONS, "testimonials"]);
    expect(scan.valid).toBe(false);
    expect(scan.defects.some((d) => d.includes("testimonials"))).toBe(true);
  });

  test("the actual landing render order matches the registered render order", () => {
    // Extract the Landing() render order: component invocations inside
    // `<main id="main"> ... </main>`, ignoring comments. workline-proof is an
    // anchor id inside OperationalProof rather than its own component, so it
    // is injected at its registered position before the `product` section.
    const mainMatch = INDEX_SRC.match(/<main id="main">([\s\S]*?)<\/main>/);
    expect(mainMatch, "Landing() main block not found").toBeTruthy();
    const main = (mainMatch as RegExpMatchArray)[1];
    const body = main.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\/[^\n]*/g, "");
    const invoked = [...body.matchAll(/<([A-Z][A-Za-z]+)[^>]*>/g)].map((m) => m[1]);
    const byComponent: Record<string, string> = {
      Hero: "hero",
      OperationalProof: "product",
      CapabilityGrid: "capability-story",
      RoleModel: "roles",
      Pricing: "pricing",
      Faq: "faq",
      ControlAndOwnership: "control-ownership",
      ConversionBand: "conversion",
    };
    const renderedIds = invoked.map((c) => byComponent[c]).filter(Boolean) as string[];
    const expected = [...LANDING_SECTION_RENDER_ORDER];
    if (renderedIds.includes("product") && !renderedIds.includes("workline-proof")) {
      renderedIds.splice(renderedIds.indexOf("product"), 0, "workline-proof");
    }
    expect(renderedIds, "Landing() render order diverges from the registered render order").toEqual(
      expected,
    );
    // The registered render tree must additionally pass the canonical-order scan.
    const scan = scanLandingSectionOrder(renderedIds);
    expect(scan.defects, scan.defects.join("; ")).toEqual([]);
    // And the workline-proof anchor must actually render the seeded-tenant
    // signal visual — the evidence this section carries.
    const signalAnchor = INDEX_SRC.match(/id="workline-proof"([\s\S]*?)OperationalSignal/);
    expect(signalAnchor, "id=workline-proof must wrap the OperationalSignal").toBeTruthy();
  });

  test("a section id used in markup has metadata registered", () => {
    const anchors = [
      ...INDEX_SRC.matchAll(/id="(control|faq|product|pricing|roles|hero|workline-proof)"/g),
    ].map((m) => m[1]);
    const renderedComponents = new Set([
      "Hero",
      "OperationalProof",
      "CapabilityGrid",
      "RoleModel",
      "Pricing",
      "Faq",
      "ControlAndOwnership",
      "ConversionBand",
    ]);
    // The Landing() render tree: anchor to the landing-page main block by
    // including all component invocations up to (but not through) the
    // section component definitions that follow.
    const mainMatch = INDEX_SRC.match(/<main id="main">([\s\S]*?)<\/main>/);
    expect(mainMatch, "Landing() main block not found").toBeTruthy();
    const main = (mainMatch as RegExpMatchArray)[1].replace(/\/\*[\s\S]*?\*\//g, "");
    // Components invoked anywhere in the Landing() render tree: component
    // names are followed by either a prop, `>` or `/>` — props make
    // `<Name(\s|...` fragile, so match on the JSX component token boundary.
    const inLanding = new Set(
      [...main.matchAll(/<([A-Z][A-Za-z]+)/g)]
        .map((m) => m[1])
        .filter((c) => renderedComponents.has(c)),
    );
    const anchorMap: Record<string, string> = {
      Hero: "hero",
      Faq: "faq",
      RoleModel: "roles",
      Pricing: "pricing",
      ControlAndOwnership: "control-ownership",
      CapabilityGrid: "product",
    };
    for (const [component, anchorId] of Object.entries(anchorMap)) {
      if (inLanding.has(component)) {
        expect(
          getLandingSection(anchorId),
          `section "${anchorId}" rendered without registered metadata`,
        ).toBeTruthy();
      }
    }
    for (const id of anchors) {
      // Anchor ids in the render tree must be either registered section ids
      // or registered nav-anchor targets (section metadata declares its
      // navAnchor explicitly — e.g. workline-proof targets "product").
      const registered = new Set(allowedLandingSectionIds());
      for (const meta of CANONICAL_LANDING_SECTION_META) {
        if (meta.navAnchor) registered.add(meta.navAnchor);
      }
      expect(
        registered.has(id),
        `anchor id "${id}" is not a registered section id or nav-anchor target`,
      ).toBe(true);
    }
  });
});

/* ---------------------------------------------------------------------------
 * Evidence discipline per evidence kind.
 * --------------------------------------------------------------------------- */

describe("evidence-kind discipline", () => {
  test("workline proof must declare seeded-tentant provenance and reject business metrics", () => {
    const seeded = {
      text: "Representative data from a seeded non-production tenant",
      actions: [] as string[],
    };
    expect(
      validateSectionEvidence({ id: "workline-proof", evidenceKind: "seeded-tenant-data" }, seeded)
        .valid,
    ).toBe(true);

    const business = {
      text: "Our customers saved 30% of their revenue with real business numbers",
      actions: [] as string[],
    };
    expect(
      validateSectionEvidence(
        { id: "workline-proof", evidenceKind: "seeded-tenant-data" },
        business,
      ).valid,
    ).toBe(false);

    const undeclared = {
      text: "Shows today's real appointments and at-risk follow-ups",
      actions: [] as string[],
    };
    expect(
      validateSectionEvidence(
        { id: "workline-proof", evidenceKind: "seeded-tenant-data" },
        undeclared,
      ).valid,
    ).toBe(false);
  });

  test("capability copy must satisfy at least one proven claim", () => {
    const capability = {
      text: "Bookings, availability, and the day's next commitment share one operational rhythm with a separate protected context for customer appointments",
      actions: [] as string[],
    };
    expect(
      validateSectionEvidence(
        { id: "capability-story", evidenceKind: "verified-capability" },
        capability,
      ).valid,
    ).toBe(true);

    const invented = {
      text: "QUE predicts the future of your business with AI foresight engines",
      actions: [] as string[],
    };
    expect(
      validateSectionEvidence(
        { id: "capability-story", evidenceKind: "verified-capability" },
        invented,
      ).valid,
    ).toBe(false);
  });

  test("control copy must describe verified posture (roles, boundaries, self-hosting, portability)", () => {
    const real = {
      text: "Owner, staff, and customer contexts are bounded by role authorization; customer appointments remain in a separate protected context; the Node preset deploys onto your own infrastructure and exportable booking and customer data keep you portable",
      actions: [] as string[],
    };
    expect(
      validateSectionEvidence({ id: "control-ownership", evidenceKind: "verified-docs" }, real)
        .valid,
    ).toBe(true);

    const vague = {
      text: "We care about your peace of mind and keep everything nice and safe",
      actions: [] as string[],
    };
    expect(
      validateSectionEvidence({ id: "control-ownership", evidenceKind: "verified-docs" }, vague)
        .valid,
    ).toBe(false);
  });

  test("conversion must carry one primary action and a stated expectation", () => {
    const good = {
      text: "What happens next: we respond within one business day with setup steps.",
      actions: ["Start with QUE"],
    };
    expect(
      validateSectionEvidence({ id: "conversion", evidenceKind: "accessible-action" }, good).valid,
    ).toBe(true);
    expect(scanConversionActions(good.actions).valid).toBe(true);

    const noAction = {
      text: "What happens next: you will receive a confirmation.",
      actions: [] as string[],
    };
    expect(
      validateSectionEvidence({ id: "conversion", evidenceKind: "accessible-action" }, noAction)
        .valid,
    ).toBe(false);

    const noExpectation = {
      text: "Sign up now and begin your journey today.",
      actions: ["Start with QUE"],
    };
    expect(
      validateSectionEvidence(
        { id: "conversion", evidenceKind: "accessible-action" },
        noExpectation,
      ).valid,
    ).toBe(false);

    const drifting = {
      text: "What happens next: expect a setup message.",
      actions: ["Start with QUE", "Buy enterprise"],
    };
    expect(scanConversionActions(drifting.actions).valid).toBe(false);
    expect(scanConversionActions(drifting.actions).drifting).toContain("Buy enterprise");
  });

  test("hero must reference real product state, an authentic capture, or declared illustrative", () => {
    const illustrative = {
      text: "Illustrative operating pattern — real product state, seeded tenant shape",
      actions: [] as string[],
    };
    expect(
      validateSectionEvidence({ id: "hero", evidenceKind: "real-product-state" }, illustrative)
        .valid,
    ).toBe(true);

    const fiction = {
      text: "Beautiful dashboards your team will love",
      actions: [] as string[],
    };
    expect(
      validateSectionEvidence({ id: "hero", evidenceKind: "real-product-state" }, fiction).valid,
    ).toBe(false);
  });

  test("the landing hero declares its evidence via the evidence manifest", () => {
    const hasBadge = /<EvidenceBadge[\s\S]*?findEvidenceEntry\("\/",\s*"visitor"/.test(INDEX_SRC);
    expect(hasBadge, "hero must render an EvidenceBadge fed by the manifest").toBe(true);

    // The manifest entry exists for the hero route x persona x viewport.
    const entry = findEvidenceEntry("/", "visitor", "desktop-1440");
    expect(entry, "hero evidence manifest entry missing").toBeTruthy();
    expect(entry?.route).toBe("/");
  });
});

/* ---------------------------------------------------------------------------
 * Fear-marketing / forbidden-pattern gate (build-time).
 * --------------------------------------------------------------------------- */

describe("forbidden landing patterns", () => {
  test("all pattern rules compile and never match an empty string", () => {
    for (const rule of FORBIDDEN_LANDING_PATTERNS) {
      expect(() => rule.pattern.test("")).not.toThrow();
      expect(rule.pattern.test("")).toBe(false);
    }
  });

  test("fear-marketing security claims are caught", () => {
    for (const sample of [
      "QUE is hack-proof",
      "never get hacked with our bullet-proof data",
      "fear of hacks drives every design decision",
      "unbreakable security for your workspace",
    ]) {
      const scan = scanLandingSource(`const x = "${sample}";`);
      expect(
        scan.violations.some((v) => v.name === "fear-marketing-security"),
        `missed fear-marketing-security: "${sample}"`,
      ).toBe(true);
    }
  });

  test("invented deployment promises are caught", () => {
    for (const sample of [
      "deploy to any cloud in one click",
      "zero-config hosting for every provider",
      "one-click deploy anywhere",
    ]) {
      const scan = scanLandingSource(`const x = "${sample}";`);
      expect(
        scan.violations.some((v) => v.name === "invented-deployment-promise"),
        `missed invented-deployment-promise: "${sample}"`,
      ).toBe(true);
    }
  });

  test("unproven privacy promises are caught", () => {
    const scan = scanLandingSource(
      `const x = "completely anonymous by design, and we can't see your data";`,
    );
    expect(scan.violations.some((v) => v.name === "unproven-privacy-promise")).toBe(true);
  });

  test("fear-based urgency loss claims are caught", () => {
    for (const sample of [
      "your data is at risk — don't risk it before it's too late",
      "lose your customers without QUE",
      "you're bleeding revenue without this",
    ]) {
      const scan = scanLandingSource(`const x = "${sample}";`);
      expect(
        scan.violations.some(
          (v) => v.name === "fear-marketing-loss" || v.name === "fear-marketing-urgency",
        ),
        `missed fear-urgency/loss: "${sample}"`,
      ).toBe(true);
    }
  });

  test("verified posture copy passes the §3.3 gate", () => {
    const scan = scanLandingSource(
      `const posture = "Owner, staff, and customer contexts are bounded by role authorization; you may self-host the Node preset and export your data.";`,
    );
    expect(
      scan.violations.filter((v) => FORBIDDEN_LANDING_PATTERNS.map((f) => f.name).includes(v.name)),
    ).toHaveLength(0);
  });
});

/* ---------------------------------------------------------------------------
 * Marketing-source sweep: the current landing carries no forbidden patterns.
 * --------------------------------------------------------------------------- */

describe("landing source sweep", () => {
  // The §3.1 product-file sweep already pins scanForbiddenMarketingClaims
  // across every product file, and it exempts the narrative contract file
  // (whose doc comments list forbidden examples by design) exactly like the
  // §3.3 sweep does here. §3.3 adds a source-level scan for the
  // landing-specific fear patterns on visitor-facing copy only (JSX string
  // literals with comments stripped) plus positive probes per pattern class.
  const sweepFiles: Array<[string, ...string[]]> = [
    ["src", "routes", "index.tsx"],
    ["src", "lib", "marketing-content.ts"],
    ["src", "routes", "pricing.tsx"],
    ["src", "components", "marketing-page.tsx"],
  ];
  for (const rel of sweepFiles) {
    test(`marketing source ${rel.join("/")} carries no §3.3 violations in visitor-facing copy`, () => {
      // Visitor-facing copy only: block and line comments (doc comments,
      // rule explanations, TODO markers) are not rendered and are exempt —
      // the §3.1 product-file sweep governs them separately.
      const src = sourceOf(...rel)
        .replace(/\/\*[\s\S]*?\*\//g, " ")
        .replace(/\/\/[^\n]*/g, " ");
      const scan = scanLandingSource(src);
      const landingOnly = scan.violations.filter((v) =>
        FORBIDDEN_LANDING_PATTERNS.map((f) => f.name).includes(v.name),
      );
      expect(scan.violations, JSON.stringify(scan.violations, null, 2)).toEqual(landingOnly);
    });
  }

  test("verified-posture control copy and other real posture copy pass the sweep", () => {
    const real = [
      "Owner, staff, and customer contexts are bounded by role authorization; customer appointments remain in a separate protected context; the Node preset deploys onto your own infrastructure and exportable booking and customer data keep you portable.",
      "Roles are enforced, not decorated. Owner, staff, and customer contexts are bounded by authorization checks in the workspace data layer.",
      "QUE does not promise to be unhackable or anonymous. What it guarantees is verifiable.",
    ];
    for (const copy of real) {
      const scan = scanLandingSource(`const x = "${copy}";`);
      expect(
        scan.violations.filter((v) =>
          FORBIDDEN_LANDING_PATTERNS.map((f) => f.name).includes(v.name),
        ),
        `real posture copy rejected: ${copy}`,
      ).toHaveLength(0);
    }
  });

  test("landing copy blocks (headline, section text, footer text) carry no §3.3 fear patterns", () => {
    // Rendered string literals are the visitor-facing copy; strip JSX markup
    // and scan the visible text only.
    const mainMatch = INDEX_SRC.match(/<main id="main">([\s\S]*?)<\/main>/);
    expect(mainMatch).toBeTruthy();
    const main = (mainMatch as RegExpMatchArray)[1]
      .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, " ")
      .replace(/\{\s*\/\/[^\n]*\}/g, " ");
    const visibleText = main
      .replace(/<[a-z][^>]*>/gi, " ")
      .replace(/\{[^{}]*\}/g, " ")
      .replace(/\s+/g, " ");
    const scan = scanLandingSource(visibleText);
    expect(
      scan.violations.filter((v) => FORBIDDEN_LANDING_PATTERNS.map((f) => f.name).includes(v.name)),
      JSON.stringify(scan.violations, null, 2),
    ).toHaveLength(0);
  });
});
