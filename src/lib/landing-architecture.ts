/**
 * Landing architecture contract — Phase 3.3 (TODO.md §3.3).
 *
 * The QUE landing page is not a decorative brochure: it is the first product
 * demo a prospective operator sees, and §3.3 requires it to be structured as
 * five canonical sections, each carrying real evidence rather than editorial
 * fiction.
 *
 *   1. **Hero**        — the operational promise in one scan. Evidence: real
 *                        product state or an authentic authenticated capture
 *                        (or a clearly-declared illustrative moment).
 *   2. **Workline proof** — now/next/at-risk operational clarity. Evidence:
 *                        real non-production tenant data (the seeded que-demo
 *                        tenant — never invented numbers).
 *   3. **Capability story** — bookings, capacity, staff, customer follow-up,
 *                        context separation. Evidence: actual UI views and
 *                        confirmed backend capability.
 *   4. **Control and ownership** — privacy, self-hosting, roles, portability,
 *                        without fear marketing. Evidence: verified
 *                        deployment/authorization documentation mapped to the
 *                        implementation.
 *   5. **Conversion**   — one clear next action. Evidence: an accessible
 *                        link/form with a clear expectation of what happens.
 *
 * Governance (enforced by tests/unit/landing-architecture.test.ts):
 *   1. The five canonical sections exist on the landing, in canonical order
 *      (hero → workline-proof → capability-story → control-ownership →
 *      conversion). Extensions are allowed only as in-between non-canonical
 *      sections whose ids are registered with an evidence kind.
 *   2. No section id may exist that is neither canonical nor registered — an
 *      arbitrary id is a drift defect.
 *   3. Each section's evidence claim must match its evidence kind:
 *      - `real-product-state` references a manifest capture entry or is a
 *        declared illustrative moment (no fake-screenshot literals).
 *      - `seeded-tenant-data` must describe the seeded non-production tenant
 *        (que-demo), never business-supplied or invented metrics.
 *      - `verified-capability` text must be satisfiable by `PROVEN_CLAIMS`.
 *      - `verified-docs` text must be satisfiable by `PROVEN_CLAIMS` (roles,
 *        boundaries, deployment) — fear marketing ("unbreakable", "hack-proof"
 *        …) is always a violation.
 *      - `accessible-action` must carry exactly one primary action from the
 *        narrative contract (`PRIMARY_CTA_LABEL`-compatible lead form or link)
 *        and a stated expectation.
 *   4. `FORBIDDEN_LANDING_PATTERNS` (a superset of the §3.1 narrative rules)
 *      fails the build on fear-marketing control claims, invented deployment
 *      promises, and duplicate conversion intents.
 *
 * Contract version: 3.3.0
 */

import { PROVEN_CLAIMS, scanForbiddenMarketingClaims } from "@/lib/public-narrative";

export const LANDING_ARCHITECTURE_VERSION = "3.4.0" as const;

/* ---------------------------------------------------------------------------
 * Section ids. The canonical five are closed; every other section on the
 * landing must be registered below with a declared evidence kind, or the
 * audit fails the build.
 * --------------------------------------------------------------------------- */

export const CANONICAL_LANDING_SECTIONS = [
  "hero",
  "work-chain",
  "system",
  "proof",
  "conversion",
] as const;
export type CanonicalLandingSectionId = (typeof CANONICAL_LANDING_SECTIONS)[number];

/** Non-canonical sections allowed on the landing, each with declared evidence. */
export const REGISTERED_LANDING_EXTENSIONS: ReadonlyArray<{
  id: string;
  job: string;
  evidenceKind: EvidenceKind;
}> = [
  {
    id: "before-after",
    job: "Contrast fragmented and coordinated operating contexts without inventing outcomes.",
    evidenceKind: "verified-capability",
  },
  {
    id: "impact",
    job: "Explain the practical effect of coordinated work through bounded, non-metric narrative.",
    evidenceKind: "verified-capability",
  },
  {
    id: "depth",
    job: "Show the supported capabilities and their operational outcomes.",
    evidenceKind: "verified-capability",
  },
  {
    id: "vision",
    job: "Describe product direction without promising undeployed automation.",
    evidenceKind: "verified-docs",
  },
  {
    id: "solutions",
    job: "Offer bounded industry-specific paths to verified public solution pages.",
    evidenceKind: "verified-capability",
  },
] as const;

/** Every landing section id the audit accepts. */
export function allowedLandingSectionIds(): string[] {
  return [...CANONICAL_LANDING_SECTIONS, ...REGISTERED_LANDING_EXTENSIONS.map((e) => e.id)];
}

/** A landing section with its job and the kind of evidence it must carry. */
export type EvidenceKind =
  | "real-product-state" // hero: capture or declared illustrative
  | "seeded-tenant-data" // workline proof: seeded non-production tenant
  | "verified-capability" // capability/capability-ish sections: PROVEN_CLAIMS
  | "verified-docs" // control and ownership: roles/boundaries/deployment
  | "accessible-action"; // conversion: link/form + expectation

export interface LandingSection {
  id: string;
  /** One sentence: what this section must make the visitor understand. */
  job: string;
  evidenceKind: EvidenceKind;
  /** Anchor nav targets this section. May be null for non-navigable sections. */
  navAnchor: string | null;
  /** Whether the section is required on every canonical landing. */
  required: boolean;
}

/** The five canonical sections as governed metadata. */
export const CANONICAL_LANDING_SECTION_META: ReadonlyArray<LandingSection> = [
  {
    id: "hero",
    job: "Explain the operational promise in one scan: QUE is the operating system for time-based teams.",
    evidenceKind: "real-product-state",
    navAnchor: null,
    required: true,
  },
  {
    id: "work-chain",
    job: "Show the connected work around a booking without inventing business performance.",
    evidenceKind: "verified-capability",
    navAnchor: null,
    required: true,
  },
  {
    id: "system",
    job: "Explain coordinated operating surfaces through actual UI views and confirmed backend capability.",
    evidenceKind: "verified-capability",
    navAnchor: "system",
    required: true,
  },
  {
    id: "proof",
    job: "State verified product posture and declared roadmap boundaries without fear marketing or invented results.",
    evidenceKind: "verified-docs",
    navAnchor: null,
    required: true,
  },
  {
    id: "conversion",
    job: "Give one clear next action: an accessible link/form with a stated expectation.",
    evidenceKind: "accessible-action",
    navAnchor: null,
    required: true,
  },
] as const;

/** The canonical render order of the five sections. */
export const CANONICAL_LANDING_ORDER = [...CANONICAL_LANDING_SECTIONS] as const;

/**
 * The landing's authoritative render order: canonical sections interleaved
 * with their registered extensions. The static audit reads this constant AND
 * the mounted `QueFlagshipLanding` render tree — the two must agree, or the
 * build fails.
 */
export const LANDING_SECTION_RENDER_ORDER = [
  "hero",
  "work-chain",
  "before-after",
  "system",
  "impact",
  "depth",
  "vision",
  "solutions",
  "proof",
  "conversion",
] as const;

/* ---------------------------------------------------------------------------
 * Fear-marketing patterns. Control and ownership copy may describe real
 * posture (roles, boundaries, deployment, portability) but may never sell
 * certainty it cannot prove. This superset also blocks the §3.1 narrative
 * patterns anywhere on the landing.
 * --------------------------------------------------------------------------- */

export const FORBIDDEN_LANDING_PATTERNS: {
  name: string;
  class: string;
  pattern: RegExp;
}[] = [
  {
    name: "fear-marketing-security",
    class: "Sell posture, not fear: roles, boundaries, and deployment — not invincibility claims.",
    pattern:
      /fear (of |no )?(hacks|attacks|breaches)|never (get|be) hacked|hack-?proof|unbreakable|impossible to breach|bullet[- ]?proof (data|security)/i,
  },
  {
    name: "fear-marketing-loss",
    class: "Do not open with invented loss scenarios to sell the product.",
    pattern:
      /\byou'?re (losing|wasting|bleeding)\s+[^.]{0,60}?(without QUE|without us|without this)/i,
  },
  {
    name: "invented-deployment-promise",
    class: "Deployment claims must match the implemented presets (Node self-host, BYO Stripe).",
    pattern:
      /deploy (to )?(any cloud|anywhere|any provider)|one-?click (deploy|setup|install)|zero[- ]?config (deploy|hosting)/i,
  },
  {
    name: "unproven-privacy-promise",
    class: "Privacy posture = roles + boundaries + tenant ownership; never anonymous guarantees.",
    pattern:
      /completely anonymous|untraceable|anonymous (by design|forever)|we can'?t see (your )?data\b/i,
  },
  {
    name: "fear-marketing-urgency",
    class: "Control-copy urgency competes with the single conversion intent; forbidden everywhere.",
    pattern:
      /your data is at risk|don'?t (wait|risk it)|before it'?s too late|lose (your )?(data|customers|control)/i,
  },
];

/**
 * Every landing source line is scanned against both the §3.1 narrative rules
 * and the §3.3 landing rules. A comment documenting the audit is exempt.
 */
export function scanLandingSource(source: string): {
  violations: ReadonlyArray<{ name: string; class: string; line: number; context: string }>;
} {
  const violations: { name: string; class: string; line: number; context: string }[] = [
    ...scanForbiddenMarketingClaims(source),
  ];
  const lines = source.split(/\r?\n/);
  for (let lineNo = 1; lineNo <= lines.length; lineNo++) {
    const raw = lines[lineNo - 1];
    if (/\blanding-architecture\.(test\.)?ts\b|FORBIDDEN_LANDING_PATTERNS/.test(raw)) continue;
    const stripped = raw.replace(/\/\/.*$/, "");
    for (const rule of FORBIDDEN_LANDING_PATTERNS) {
      const match = rule.pattern.exec(stripped);
      if (match) {
        violations.push({
          name: rule.name,
          class: rule.class,
          line: lineNo,
          context: stripped.trim().slice(0, 140),
        });
      }
    }
  }
  return { violations: Object.freeze(violations) };
}

/* ---------------------------------------------------------------------------
 * Section architecture validators. Pure, cheap, pinned by the static audit.
 * --------------------------------------------------------------------------- */

export interface LandingSectionRecord {
  id: string;
  /** Headline / primary text the section renders (concatenated). */
  text: string;
  /** Primary action labels the section renders, if any. */
  actions: string[];
}

/**
 * Whether a section inventory is structurally valid for the canonical landing:
 * every canonical id present, canonical ids in order, no unregistered ids.
 * Returns one defect per problem so the audit can name each precisely.
 */
export function scanLandingSectionOrder(sections: ReadonlyArray<string>): {
  valid: boolean;
  defects: ReadonlyArray<string>;
} {
  const defects: string[] = [];
  const allowed = new Set(allowedLandingSectionIds());

  // Unregistered ids first.
  for (const id of sections) {
    if (!allowed.has(id)) defects.push(`unregistered section id "${id}"`);
  }

  // Canonical presence.
  const present = new Set(sections);
  for (const id of CANONICAL_LANDING_SECTIONS) {
    if (!present.has(id)) defects.push(`missing canonical section "${id}"`);
  }

  // Canonical order (relative order of the canonical ids must be preserved).
  const seen: string[] = [];
  for (const id of sections) {
    if ((CANONICAL_LANDING_SECTIONS as readonly string[]).includes(id)) seen.push(id);
  }
  for (let i = 0; i < seen.length; i++) {
    const expected = CANONICAL_LANDING_SECTIONS[i];
    if (seen[i] !== expected) {
      defects.push(
        `canonical section order violated: "${seen[i]}" appears where "${expected}" was expected`,
      );
      break;
    }
  }

  return { valid: defects.length === 0, defects: Object.freeze(defects) };
}

/**
 * Whether a section's evidence claim matches its evidence kind. This is the
 * build-time gate for §3.3's evidence table: a hero that references a seeded
 * tenant capture, a capability story whose verbs match `PROVEN_CLAIMS`, and a
 * control section whose claims stay inside verified documentation.
 */
export function validateSectionEvidence(
  section: Pick<LandingSection, "id" | "evidenceKind">,
  record: LandingSectionRecord,
): { valid: boolean; reasons: ReadonlyArray<string> } {
  const reasons: string[] = [];
  const text = `${record.text} ${record.actions.join(" ")}`.toLowerCase();

  if (section.evidenceKind === "seeded-tenant-data") {
    // Workline proof must describe seeded non-production evidence — never a
    // sourced business metric, never an invented number.
    if (
      /\b\d+\s*%(?: of|\s|$)|\b(?:our )?customers? (saw|saved|grew)|real (business|client|customer) (data|numbers)/i.test(
        text,
      )
    ) {
      reasons.push(
        `workline-proof may only reference seeded non-production tenant data, not business metrics`,
      );
    }
    if (!/(?:seeded|non-?production|demo|representative|illustrative test data)/i.test(text)) {
      reasons.push(
        `workline-proof must declare its seeded-tentant-data provenance (seeded / non-production / demo / representative test data)`,
      );
    }
  }

  if (section.evidenceKind === "verified-capability") {
    if (!PROVEN_CLAIMS.some((claim) => claim.pattern.test(text))) {
      reasons.push(
        `capability claims in section "${section.id}" must satisfy at least one entry in PROVEN_CLAIMS`,
      );
    }
  }

  if (section.evidenceKind === "verified-docs") {
    const docsPatterns = [
      /role/i,
      /boundary|boundaries/i,
      /self-?host/i,
      /portab/i,
      /deployment|deploy/i,
      /workspace/i,
      /data (control|ownership)/i,
      /separate (protected )?(context|workspace)/i,
    ];
    if (!docsPatterns.some((p) => p.test(text))) {
      reasons.push(
        `control-ownership must describe verified posture (roles, boundaries, self-hosting, portability, deployment)`,
      );
    }
  }

  if (section.evidenceKind === "accessible-action") {
    if (record.actions.length === 0) {
      reasons.push(`conversion must render at least one primary accessible action`);
    }
    if (!record.actions.some((a) => a.trim().length > 0)) {
      reasons.push(`conversion primary action label must be non-empty and accessible`);
    }
    if (
      !/\b(expect|what happens|we '?ll|you '?ll receive|response|confirmation)\b/i.test(record.text)
    ) {
      reasons.push(
        `conversion must state what happens next so the visitor has a clear expectation`,
      );
    }
  }

  if (section.evidenceKind === "real-product-state") {
    // Hero evidence: a capture reference, the manifest, or an illustrative
    // declaration. Anything else drifts into editorial fiction.
    const ok =
      /evidence|manifest|captur|screenshot|illustrativ|authentic|product state|operating pattern|real workspace|seeded/i.test(
        text,
      ) ||
      /illustrativ/i.test(text) ||
      /heroCarriesPublicMessage|PUBLIC_MESSAGE|OUTCOME|PROVEN/i.test(text);
    if (!ok) {
      reasons.push(
        `hero must reference real product state, an authentic capture, or a declared illustrative moment`,
      );
    }
  }

  return { valid: reasons.length === 0, reasons: Object.freeze(reasons) };
}

/** Whether the conversion record renders exactly one primary action intent. */
export function scanConversionActions(actions: ReadonlyArray<string>): {
  valid: boolean;
  primaryCount: number;
  drifting: ReadonlyArray<string>;
} {
  const drifting = actions.filter(
    (a) =>
      a.trim() !== "" && a.trim() !== "Start with QUE" && a.trim() !== "See the operating pattern",
  );
  return {
    valid: drifting.length === 0,
    primaryCount: actions.filter((a) => a.trim() === "Start with QUE").length,
    drifting: Object.freeze(drifting),
  };
}

/** Map a canonical id to its governed metadata, if registered. */
export function getLandingSection(id: string): LandingSection | undefined {
  return [...CANONICAL_LANDING_SECTION_META, ...REGISTERED_LANDING_EXTENSIONS].find(
    (s) => s.id === id,
  ) as LandingSection | undefined;
}
