/**
 * Public narrative contract — Phase 3.1 (TODO.md §3.1).
 *
 * Governs every word of QUE's public-facing narrative: the landing page,
 * platform/solution marketing pages, pricing, and any future public route
 * that markets the product.
 *
 * Governance (enforced by tests/unit/public-narrative.test.ts):
 *   1. There is ONE public message. All hero copy must express it: QUE gives
 *      time-based teams a fast operating system for bookings, capacity,
 *      customers, and follow-up. `PUBLIC_MESSAGE_TERMS` defines the mandatory
 *      vocabulary; the landing hero must carry it.
 *   2. There is ONE primary action per page, with a stable meaning.
 *      `PRIMARY_CTA_LABEL` is the only sanctioned primary conversion label.
 *      Every other label ("Get started", "Create an account", "Try free"…)
 *      is drift that fails the audit.
 *   3. Every published metric must be verifiable. `FORBIDDEN_MARKETING_PATTERNS`
 *      rejects unverified percentages, multipliers, latencies, uptime claims,
 *      win rates, and invented customer outcomes. Where no sourced number
 *      exists, the copy must use concrete capability language instead.
 *   4. No urgency bands, no fabricated testimonials, no overpromised security
 *      or performance posture. Claims about uptime, encryption, backups,
 *      migration, or speed are allowed only when the implementation can
 *      prove them (`PROVEN_CLAIMS`).
 *   5. The public page is structured around four real operator outcomes:
 *      see the day → make the decision → keep customers moving → retain
 *      control. `OUTCOME_SECTIONS` defines the canonical order and meaning.
 *
 * R16 §7 extension (v3.2.0) — the neuroscience copy register:
 *
 *   6. Banned vague superlatives. "best-in-class", "revolutionary", "game-
 *      changing" persuade nobody and smell like drift. `NEURO_COPY_RULES`.
 *   7. Mandatory specificity: sections must earn numbers, not adverbs.
 *      `SPECIFICITY_FORBIDDEN` blocks adverb-stuffed claims that refuse
 *      a quantity; concrete verbs beat intensifiers.
 *   8. Second-person law for public (non-admin) narrative: `you`, `your`,
 *      `your team` carry the self-reference effect; first-person
 *      institutional voice ("we help", "we empower") is banned in marketing
 *      copy.
 *   9. Loss aversion first: every hero must name a felt cost (no-shows,
 *      double-bookings, spreadsheet chaos) before the product appears —
 *      `HERO_LOSS_ANCHORS` defines the sanctioned cost vocabulary; a hero
 *      that opens with capability and never with cost fails.
 *  10. Peak-end honesty: the final CTA must not invent urgency (already
 *      covered by the urgency-band rule) and must carry exactly one
 *      primary action (already the primary CTA law).
 */

export const PUBLIC_NARRATIVE_CONTRACT_VERSION = "3.3.0" as const;

/**
 * The single public message. Hero copy must express this promise; capability
 * sections must evidence it. The terms below are checked by the audit —
 * removing one of them from the landing hero fails the build.
 */
export const PUBLIC_MESSAGE_TERMS = [
  "time-based",
  "operating system",
  "bookings",
  "capacity",
  "customers",
  "follow-up",
] as const;

/**
 * One primary action per page, with one stable meaning: begin using QUE.
 * Any other conversion label in a public route is a narrative defect.
 */
export const PRIMARY_CTA_LABEL = "Start with QUE" as const;

/**
 * Secondary public actions are allowed only for navigational purposes
 * (explore a section, view details) or for genuinely different intents
 * (contact sales, sign in to an existing account). They must never compete
 * with the primary conversion intent.
 */
export const SECONDARY_NAV_ACTIONS = [
  "See the operating pattern",
  "View pricing details",
  "Talk to sales",
  "Sign in",
  "Contact us",
  "Learn more",
] as const;

/**
 * The four operator outcomes that structure every public page. The landing
 * orders them as `OUTCOME_SECTION_ORDER`; marketing pages may subset them but
 * must never invent a fifth outcome frame.
 */
export type OutcomeSection = {
  id: string;
  label: string;
  promise: string;
  evidenceKind: "capability" | "workflow" | "architecture";
};

export const OUTCOME_SECTIONS: OutcomeSection[] = [
  {
    id: "see-the-day",
    label: "See the day",
    promise:
      "The schedule, availability, and the next commitment are visible in one place before the team starts work.",
    evidenceKind: "capability",
  },
  {
    id: "make-the-decision",
    label: "Make the decision",
    promise:
      "Follow-up, conflicts, and risk surface as decisions with one resolve path — not as dashboard noise.",
    evidenceKind: "workflow",
  },
  {
    id: "keep-customers-moving",
    label: "Keep customers moving",
    promise:
      "Waitlists, reminders, deposits, and self-service rescheduling keep the pipeline flowing without manual chasing.",
    evidenceKind: "workflow",
  },
  {
    id: "retain-control",
    label: "Retain control",
    promise:
      "Roles, data boundaries, and deployment options stay in the owner's hands when self-hosting or scaling.",
    evidenceKind: "architecture",
  },
] as const;

/** The canonical landing order of the four outcomes. */
export const OUTCOME_SECTION_ORDER = [
  "see-the-day",
  "make-the-decision",
  "keep-customers-moving",
  "retain-control",
] as const;

/**
 * Patterns that constitute unverifiable marketing claims. A public source
 * file matching any of these (outside comments that explicitly document the
 * audit) fails the build. Each pattern carries the class of claim it blocks.
 */
/* =========================================================================
 * R16 §7 — Neuroscience copy register (v3.2.0).
 *
 * These patterns extend FORBIDDEN_MARKETING_PATTERNS below with the copy
 * register the redesign enforces across all 11 marketing pages: no vague
 * superlatives, adverb-intensified claims must earn a number, institutional
 * first-person voice is banned, and heroes must open with a felt cost.
 * ========================================================================= */

/**
 * Sanctioned cost vocabulary for the loss-aversion first rule. A hero
 * section that names one of these (or a close variant) satisfies the cost
 * anchor; the audit (`heroCarriesLossAnchor`) checks their presence.
 */
export const HERO_LOSS_ANCHORS = [
  "no-show",
  "double-book",
  "spreadsheet",
  "double booking",
  "missed appointment",
  "empty chair",
  "calendar chaos",
  "chasing",
  "leak",
  "revenue leak",
  "last-minute cancel",
] as const;

/**
 * Vague superlatives the copy register bans. Every one of these words
 * sells a feeling the product never earns; replace with a concrete claim
 * the implementation can demonstrate.
 */
export const BANNED_SUPERLATIVES = [
  "best-in-class",
  "best in class",
  "revolutionary",
  "game-changing",
  "game changing",
  "unprecedented",
  "unparalleled",
  "industry-leading",
  "world-class",
  "world class",
  "cutting-edge solution",
  "next-generation",
  "next generation",
  "ultimate",
  "perfect platform",
  "the future of bookings",
  "simply the best",
  "amazing",
  "incredible",
  "insane",
] as const;

/**
 * Adverb-intensifier patterns that refuse a number. A claim may be strong
 * or it may be quantified — never both dressed up without evidence.
 */
export const SPECIFICITY_FORBIDDEN = [
  /\bextremely\s+(?:fast|reliable|easy|simple|powerful|smooth|scalable)\b/i,
  /\b(?:very|really|super|incredibly|hugely|massively|superbly)\s+(?:better|faster|easier|more reliable|more powerful)\b/i,
  /\b(?:very|really|super|incredibly|hugely)\s+(?:good|great|big|huge|small|fast|slow)\b/i,
  /\bbest-of-breed\b|\btop-notch\b|\bfirst-class(?!\s+(?:citizen|mail))\b/i,
] as const;

/**
 * Institutional first-person voice banned in public narrative. "We help",
 * "we empower", "we enable" describe the vendor, not the reader; the
 * self-reference effect demands the reader stays the subject.
 */
export const INSTITUTIONAL_FIRST_PERSON = [
  /\bwe help you\b|\bwe empower\b|\bwe enable you\b|\bwe believe in you\b|\bwe make you\b/i,
  /\bour platform will (?:transform|revolutionize|change) your\b/i,
] as const;

export const FORBIDDEN_MARKETING_PATTERNS: {
  name: string;
  class: string;
  pattern: RegExp;
}[] = [
  {
    name: "banned-superlative",
    class: "Replace the superlative with a concrete, demonstrable claim.",
    pattern: new RegExp(
      `\\b(?:${BANNED_SUPERLATIVES.join("|").replace(/[- ]/g, "[- ]?")})\\b`,
      "i",
    ),
  },
  {
    name: "adverb-without-number",
    class: "A claim may be quantified or concrete; an intensifier alone is drift.",
    // An intensifier directly modifying a marketing-quality adjective
    // (better/faster/reliable/...). Technical collocations like `super
    // admin` must not trip this — the second alternation explicitly
    // excludes the sanctioned admin/user/cluster/node tokens.
    pattern:
      /\b(?:extremely|incredibly|hugely|massively|superbly)\s+(?:fast|reliable|easy|simple|powerful|smooth|scalable|better|faster|easier|great|good|big|small)\b|\b(?:very|really|super)\s+(?:better|faster|easier|great|good|big|huge|small|fast)(?!\s+(?:admin|user|cluster|node))\b/i,
  },
  {
    name: "institutional-first-person",
    class: "The reader is the subject: use second person, not vendor voice.",
    pattern: new RegExp(`(${INSTITUTIONAL_FIRST_PERSON.map((r) => r.source).join(")|(")})`, "i"),
  },
  {
    name: "unverified-uptime",
    class: "Uptime cannot be promised; publish the deployment model instead.",
    pattern: /[0-9]+\.[0-9]+%\s*(12-?month\s*)?uptime/i,
  },
  {
    name: "unverified-percentage-claim",
    class: "Percentages must be sourced business data; replace with concrete capability language.",
    pattern:
      /\b\d+(?:\.\d+)?%\s*(?:uptime|of all|churn|retention rate|retention\b|conversion|revenue|fill rate|intake rate|growth\b|lift|improvement|win rate|success rate|reduction|increase\b|drop(?:ped)?\b|spike|higher|lower|averaged?)/i,
  },
  {
    name: "invented-before-after-percentage",
    class:
      "Before/after percentage claims are invented unless sourced; replace with concrete capability language.",
    pattern:
      /(?:(?:retention rate|revenue|conversion|fill rate|growth|renewal|purchase rate|intake)\s+(?:is |was |of |hit |climbed|dropped|improved|reduced|up|down)[^.]{0,40}\b\d+(?:\.\d+)?%|\b\d+(?:\.\d+)?%\s+(?:retention|revenue|conversion|growth|fill rate)|from \d+(?:\.\d+)?%\s+to\s+\d+(?:\.\d+)?%|up \d+(?:\.\d+)?%(?:\b|\s|$))/i,
  },
  {
    name: "unverified-multiplier",
    class: "Multipliers must be benchmarked; replace with concrete capability language.",
    pattern:
      /(?<!\d)×\s*\d+(?!×)|\bx?\d+(?:\.\d+)?×(?![\d×])|\b(?:\d+(?:\.\d+)?x)\s*(?:faster|better|more)|times faster/i,
  },
  {
    name: "unverified-latency-claim",
    class: "Latency numbers must come from measured budgets, not marketing copy.",
    pattern: /<[0-9]+(\.[0-9]+)?\s*(ms|s\b)/i,
  },
  {
    name: "win-rate-claim",
    class: "Dispute/outcome win rates are unverifiable; remove or prove with evidence.",
    pattern: /win rate|\d+%\s*(?:of |on )?(?:disputes?|chargebacks?)/i,
  },
  {
    name: "fabricated-testimonial",
    class:
      "Testimonials must be real customer quotes with verified attribution; illustrative placeholders are not evidence.",
    pattern: /we replaced \w+ apps? with (QUE|Que)/i,
  },
  {
    name: "invented-outcome-metric",
    class:
      "Use-case outcomes must describe the workflow the platform enables, not invented before/after numbers.",
    pattern:
      /(?:rate|volume|conversion|revenue|renewal|retention|fill rate|redemption|overrun|purchase rate)\s+(?:is |was |of |hit |climbed|dropped|improved|reduced|up|down)[^.]*[0-9]+/i,
  },
  {
    name: "urgency-band",
    class: "No repeated urgency sections; the page carries one calm conversion intent.",
    pattern:
      /limited (time|spots|availability)|act now|last chance|hurry|don'?t miss out|only \w+ (left|spots|seats)/i,
  },
  {
    name: "unproven-encryption-claim",
    class: "State the real posture (roles, boundaries, deployment) — do not overpromise security.",
    pattern:
      /bank-?grade|military-?grade|256-?bit|end-?to-?end encrypted(?! transit)|unbreakable|hack-?proof|guaranteed secure/i,
  },
  {
    name: "unproven-backup-migration-claim",
    class: "Backups and migration promises must match implemented behavior.",
    pattern: /zero-?downtime migration|unlimited backups|instant migration/i,
  },
  {
    name: "unproven-performance-claim",
    class: "Performance promises must match the measured budgets in §3.4.",
    pattern: /lightning[- ]?fast|blazing|instant results|zero latency|blazingly fast/i,
  },
  {
    name: "duplicate-cta-intent",
    class:
      "One primary conversion intent per page. Non-primary labels must come from SECONDARY_NAV_ACTIONS.",
    pattern:
      /(?:get started|create an account|try free|start free|sign up|join (?:today|now|QUE))(?![^"<]{4,})/i,
  },
];

/**
 * Claims the implementation can actually prove. `isProvenClaim` gates the
 * audit so that a landing that says "customer appointments remain in a
 * separate protected context" passes while "99.99% uptime" fails.
 */
export const PROVEN_CLAIMS: { pattern: RegExp; evidence: string }[] = [
  {
    pattern: /separate (protected )?(context|workspace|appointment space)/i,
    evidence:
      "Roles are enforced server-side; the customer appointment flow and the management workspace are distinct products.",
  },
  {
    pattern: /role-?aware|roles? (stay|are) clear/i,
    evidence:
      "Owner, staff, and customer contexts are bounded by authorization checks in workspace data endpoints.",
  },
  {
    pattern: /waitlist|auto-?promote/i,
    evidence:
      "Cancellation flows re-offer slots to the next waitlisted candidate — implemented in booking cancellation paths.",
  },
  {
    pattern: /deposit|card on file|no-?show fee/i,
    evidence:
      "Deposits, card-on-file holds, and no-show fee policies are first-class booking fields reconciled to the ledger.",
  },
  {
    pattern: /bring-?your-?own-?stripe|own (stripe account|payment processor)/i,
    evidence:
      "The payments layer routes through the tenant's own Stripe account; funds never pass through QUE's balance.",
  },
  {
    pattern: /self-?host/i,
    evidence:
      "The Node.js build preset deploys the platform onto the owner's infrastructure when configured.",
  },
  {
    pattern: /data (control|boundary|portability)/i,
    evidence:
      "Exportable booking, customer, and service data live in the tenant's own Postgres workspace.",
  },
] as const;

/**
 * Frozen content-platform claims (2026-09-04, TODO.md step 4).
 *
 * These capabilities are NOT delivered: until the content-platform MVP passes its
 * release gate (TODO.md step 200), public copy must not describe them as current.
 * Each entry names the undelivered capability its pattern matches. Enforcement:
 * `tests/unit/frozen-content-claims.test.ts` scans rendered marketing surfaces.
 * A pattern may be removed only together with the release-gate evidence that the
 * capability shipped.
 */
export const FROZEN_CONTENT_CLAIMS: { pattern: RegExp; capability: string }[] = [
  {
    pattern:
      /mailchimp|convertkit|klaviyo|zapier|make\.com|\bn8n\b|node-?red|hubspot|salesforce|pipedrive|intercom|zendesk/i,
    capability: "newsletter/email/automation connectors (net-new integration work)",
  },
  {
    pattern: /drip campaigns?/i,
    capability: "automated drip campaigns (no campaign engine exists)",
  },
  {
    pattern: /automated review requests/i,
    capability: "automated review-request campaigns",
  },
  {
    pattern: /re-?enrollment campaigns?/i,
    capability: "automated re-enrollment campaigns (lists/queues language is allowed)",
  },
  {
    pattern: /staging projection/i,
    capability: "staging preview projections (workspace draft preview only today)",
  },
  {
    pattern: /multi-language|locale-aware/i,
    capability: "multi-language/locale layer (roadmap only)",
  },
  {
    pattern: /(visual|drag[- ]and[- ]drop|drag & drop) (page )?builder/i,
    capability: "Elementor-class visual builder (TODO.md Phases E-F, not started)",
  },
  {
    pattern: /theme (gallery|customizer|marketplace)/i,
    capability: "WordPress-class theme gallery/customizer (TODO.md Phase G)",
  },
  {
    pattern: /yoast|rank math/i,
    capability: "Rank Math/Yoast-class SEO suite (TODO.md Phase J)",
  },
  {
    pattern: /seo (suite|scorer|scoring engine)/i,
    capability: "extended SEO suite surface (per-object metabox suite is TODO.md Phase J)",
  },
] as const;

/**
 * Whether a string contains a forbidden marketing pattern. Comments that
 * explicitly reference the audit by name are excluded so the audit can cite
 * its own patterns.
 */
export function scanForbiddenMarketingClaims(source: string): {
  name: string;
  class: string;
  line: number;
  context: string;
}[] {
  const violations: { name: string; class: string; line: number; context: string }[] = [];
  const lines = source.split(/\r?\n/);
  for (let lineNo = 1; lineNo <= lines.length; lineNo++) {
    const raw = lines[lineNo - 1];
    // Comments documenting the audit itself are allowed to quote patterns.
    if (/\bpublic-?narrative\.test\.ts\b|FORBIDDEN_MARKETING_PATTERNS/.test(raw)) continue;
    const stripped = raw.replace(/\/\/.*$/, "");
    for (const rule of FORBIDDEN_MARKETING_PATTERNS) {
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
  return violations;
}

/**
 * Whether the landing hero copy carries the public message. Every term must
 * appear (case-insensitive) in the hero block for the audit to pass.
 */
export function heroCarriesPublicMessage(heroText: string): { missing: string[]; present: number } {
  const lower = heroText.toLowerCase();
  const missing = PUBLIC_MESSAGE_TERMS.filter((term) => !lower.includes(term));
  return { missing, present: PUBLIC_MESSAGE_TERMS.length - missing.length };
}

/**
 * Whether the hero names a concrete cost the reader already feels (loss
 * aversion first). The hero must carry at least one sanctioned loss anchor
 * so the page opens on pain the operator recognizes, not on capability
 * language the vendor is proud of.
 */
export function heroCarriesLossAnchor(heroText: string): { found: string[] } {
  const lower = heroText.toLowerCase();
  return {
    found: HERO_LOSS_ANCHORS.filter((anchor) => lower.includes(anchor)),
  };
}

/** The CTA labels found on a page, split into primary and secondary buckets. */
export function classifyCtaLabels(labels: string[]): {
  primary: string[];
  secondary: string[];
  drifting: string[];
} {
  const secondary = new Set(SECONDARY_NAV_ACTIONS.map((s) => s.toLowerCase()));
  const primary: string[] = [];
  const secondaryFound: string[] = [];
  const drifting: string[] = [];
  for (const label of labels) {
    const text = label.trim();
    if (!text) continue;
    if (text === PRIMARY_CTA_LABEL) primary.push(text);
    else if (secondary.has(text.toLowerCase())) secondaryFound.push(text);
    else drifting.push(text);
  }
  return { primary, secondary: secondaryFound, drifting };
}

export type QuePublicNarrativeName = (typeof OUTCOME_SECTIONS)[number]["id"];

export function isQueOutcomeSection(id: string): id is QuePublicNarrativeName {
  return OUTCOME_SECTIONS.some((section) => section.id === id);
}

export function queOutcomeSections(): readonly OutcomeSection[] {
  return OUTCOME_SECTIONS;
}
