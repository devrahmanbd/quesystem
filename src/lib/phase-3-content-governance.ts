import {
  MARKETING_PAGE_CONTRACTS,
  MARKETING_PAGE_WORD_TARGET,
  type MarketingPageId,
  type MarketingSchemaCandidate,
} from "./marketing-seo";

export { MARKETING_PAGE_WORD_TARGET };

export const PHASE_3_CONTENT_CONTRACT_VERSION = "3.0.0" as const;

export type ClaimStatus = "verified" | "supported-design" | "roadmap" | "unknown" | "prohibited";
export type ContentReviewStage =
  | "brief"
  | "draft"
  | "evidence-review"
  | "legal-review"
  | "editorial-review"
  | "approved"
  | "published"
  | "refresh-required";
export type LeadFieldId =
  | "name"
  | "work-email"
  | "role"
  | "company-type"
  | "team-size"
  | "current-system"
  | "primary-workflow"
  | "timeline"
  | "self-hosting"
  | "request-type"
  | "message"
  | "consent";

export type VoiceRule = {
  id: string;
  rule: string;
  example: string;
  antiPattern: string;
};

export const QUE_VOICE_RULES: readonly VoiceRule[] = [
  {
    id: "operationally-specific",
    rule: "Name the work, actor, state, and consequence instead of using abstract transformation language.",
    example: "See which bookings need attention before the next shift starts.",
    antiPattern: "Transform your business with next-generation innovation.",
  },
  {
    id: "calmly-confident",
    rule: "State supported capabilities directly and disclose boundaries without apologetic or inflated language.",
    example:
      "QUE supports role-aware booking operations; advanced calling remains a future integration.",
    antiPattern: "QUE handles absolutely everything your team could ever need.",
  },
  {
    id: "decision-helpful",
    rule: "Reduce cognitive load with a concrete next action, trade-off, or evaluation question.",
    example: "If your team needs self-hosted Postgres and Redis, start with the deployment guide.",
    antiPattern: "Contact us to learn more about our powerful platform.",
  },
  {
    id: "evidence-led",
    rule: "Connect product language to a reproducible workflow, source record, or clearly labeled proposal.",
    example:
      "The booking flow records the selected service, staff member, time, and customer context.",
    antiPattern: "Teams love the seamless experience.",
  },
  {
    id: "human-without-manipulation",
    rule: "Acknowledge attention, uncertainty, and operational pressure without manufacturing urgency, fear, or scarcity.",
    example:
      "Start with one workflow, measure the handoffs, and expand when the operating model is clear.",
    antiPattern: "Act now before your competitors take every available slot.",
  },
] as const;

export const FORBIDDEN_COPY_RULES = [
  {
    id: "fabricated-proof",
    pattern: /\b(our customers|customers report|trusted by|used by)\b/i,
    reason: "Requires a named, approved evidence source.",
  },
  {
    id: "unsupported-superlative",
    pattern: /\b(best|number one|#1|leading|world[- ]class|revolutionary|unmatched)\b/i,
    reason: "Superlative needs independently verifiable evidence.",
  },
  {
    id: "manufactured-urgency",
    pattern: /\b(last chance|act now|limited time|only today|don't miss out)\b/i,
    reason: "Artificial urgency is not an approved QUE conversion pattern.",
  },
  {
    id: "guaranteed-outcome",
    pattern: /\b(guarantee|guaranteed|will increase|will double|zero no[- ]shows)\b/i,
    reason: "Outcome claims require measured evidence and defined conditions.",
  },
  {
    id: "vague-ai",
    pattern: /\b(ai[- ]powered|intelligent automation|smart magic|powered by ai)\b/i,
    reason: "Name the actual mechanism or label the capability roadmap.",
  },
] as const;

export const CLAIM_STATUS_GUIDANCE: Readonly<Record<ClaimStatus, string>> = {
  verified: "Supported by code, a reproducible workflow, or an approved operational record.",
  "supported-design":
    "Supported by an implemented contract or design system but not yet proven in production behavior.",
  roadmap:
    "Intentionally future-facing and must be labeled roadmap, planned, or under consideration.",
  unknown: "Not publishable until an owner supplies evidence or changes the claim.",
  prohibited: "Must not be published, even as implied social proof or comparative language.",
};

export type LeadField = {
  id: LeadFieldId;
  label: string;
  required: boolean;
  purpose: string;
  sensitive: boolean;
};

export const LEAD_TAXONOMY: readonly LeadField[] = [
  {
    id: "name",
    label: "Name",
    required: true,
    purpose: "Address the person respectfully.",
    sensitive: true,
  },
  {
    id: "work-email",
    label: "Work email",
    required: true,
    purpose: "Route and respond to the request.",
    sensitive: true,
  },
  {
    id: "role",
    label: "Role",
    required: true,
    purpose: "Choose the appropriate product or implementation context.",
    sensitive: false,
  },
  {
    id: "company-type",
    label: "Company type",
    required: true,
    purpose: "Map the request to a supported operating context.",
    sensitive: false,
  },
  {
    id: "team-size",
    label: "Team size",
    required: false,
    purpose: "Estimate operational complexity without asking for unnecessary personal data.",
    sensitive: false,
  },
  {
    id: "current-system",
    label: "Current scheduling system",
    required: false,
    purpose: "Understand migration and integration constraints.",
    sensitive: false,
  },
  {
    id: "primary-workflow",
    label: "Primary workflow",
    required: true,
    purpose: "Identify the job the person wants to improve.",
    sensitive: false,
  },
  {
    id: "timeline",
    label: "Timeline",
    required: false,
    purpose: "Prioritize response without manufactured urgency.",
    sensitive: false,
  },
  {
    id: "self-hosting",
    label: "Self-hosting requirement",
    required: true,
    purpose: "Route infrastructure and deployment questions correctly.",
    sensitive: false,
  },
  {
    id: "request-type",
    label: "Request type",
    required: true,
    purpose: "Separate sales, support, security, partnership, and privacy paths.",
    sensitive: false,
  },
  {
    id: "message",
    label: "Message",
    required: false,
    purpose: "Capture bounded context for a useful response.",
    sensitive: true,
  },
  {
    id: "consent",
    label: "Contact consent",
    required: true,
    purpose: "Record the person’s permission for the requested response.",
    sensitive: false,
  },
] as const;

export type PageSchemaRule = {
  pageId: MarketingPageId;
  allowed: readonly MarketingSchemaCandidate[];
  required: readonly MarketingSchemaCandidate[];
  forbidden: readonly MarketingSchemaCandidate[];
};

export const PAGE_SCHEMA_RULES: readonly PageSchemaRule[] = MARKETING_PAGE_CONTRACTS.map(
  (page) => ({
    pageId: page.id,
    allowed: page.schemaCandidates,
    required: page.schemaCandidates.slice(0, 1),
    forbidden: page.id === "blog" ? (["Product", "Offer"] as const) : (["BlogPosting"] as const),
  }),
);

export const CONTENT_REVIEW_STAGES: readonly {
  stage: ContentReviewStage;
  owner: string;
  exit: string;
}[] = [
  {
    stage: "brief",
    owner: "product-marketing",
    exit: "Audience, intent, CTA, proof, legal, and word target are explicit.",
  },
  {
    stage: "draft",
    owner: "content",
    exit: "Copy follows voice rules and contains no unresolved placeholders.",
  },
  {
    stage: "evidence-review",
    owner: "product + security",
    exit: "Current claims map to approved evidence or are labeled roadmap.",
  },
  {
    stage: "legal-review",
    owner: "legal",
    exit: "Policy, privacy, pricing, refund, and consent language is approved where required.",
  },
  {
    stage: "editorial-review",
    owner: "editorial",
    exit: "Structure, readability, links, metadata, and accessibility copy pass review.",
  },
  {
    stage: "approved",
    owner: "content-owner",
    exit: "Named owner accepts the page and records a refresh date.",
  },
  {
    stage: "published",
    owner: "release",
    exit: "Canonical route, sitemap, structured data, and deployed render are verified.",
  },
  {
    stage: "refresh-required",
    owner: "content-owner",
    exit: "Page is blocked from silent drift until reviewed and republished.",
  },
] as const;

const NAVIGATION_LABELS =
  /\b(home|features|why que|solutions|pricing|documentation|resources|blog|contact|legal|refund policy|security|sign in|sign up|learn more|read more|get started)\b/gi;
const CTA_LABELS =
  /\b(get started|request a demo|contact sales|talk to us|read the docs|learn more|sign up|start now)\b/gi;
const HTML_TAGS = /<[^>]*>/g;
const SCRIPT_OR_STYLE = /<(script|style)[^>]*>[\s\S]*?<\/\1>/gi;

export function countMeaningfulWords(input: string): number {
  const prose = input
    .replace(SCRIPT_OR_STYLE, " ")
    .replace(HTML_TAGS, " ")
    .replace(NAVIGATION_LABELS, " ")
    .replace(CTA_LABELS, " ")
    .replace(/https?:\/\/\S+|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, " ")
    .replace(/[^\p{L}\p{N}'’-]+/gu, " ")
    .trim();
  return prose ? prose.split(/\s+/u).filter((word) => word.length > 1).length : 0;
}

export function pageMeetsMeaningfulWordTarget(
  input: string,
  target = MARKETING_PAGE_WORD_TARGET,
): boolean {
  return countMeaningfulWords(input) >= target;
}

export function findForbiddenCopy(
  input: string,
): Array<{ id: string; reason: string; match: string }> {
  return FORBIDDEN_COPY_RULES.flatMap((rule) => {
    const match = input.match(rule.pattern);
    return match ? [{ id: rule.id, reason: rule.reason, match: match[0] }] : [];
  });
}

export function validateLeadTaxonomy(): string[] {
  const findings: string[] = [];
  const ids = new Set<string>();
  for (const field of LEAD_TAXONOMY) {
    if (ids.has(field.id)) findings.push(`duplicate lead field: ${field.id}`);
    ids.add(field.id);
    if (!field.label.trim()) findings.push(`${field.id}: missing label`);
    if (!field.purpose.trim()) findings.push(`${field.id}: missing purpose`);
  }
  for (const required of ["work-email", "request-type", "consent"] as const) {
    const field = LEAD_TAXONOMY.find((entry) => entry.id === required);
    if (!field?.required) findings.push(`${required}: must be required`);
  }
  return findings;
}

export function validatePageSchemaRules(): string[] {
  const findings: string[] = [];
  for (const rule of PAGE_SCHEMA_RULES) {
    if (rule.required.length === 0)
      findings.push(`${rule.pageId}: requires at least one schema type`);
    for (const required of rule.required) {
      if (!rule.allowed.includes(required))
        findings.push(`${rule.pageId}: required schema ${required} is not allowed`);
    }
    for (const forbidden of rule.forbidden) {
      if (rule.allowed.includes(forbidden))
        findings.push(`${rule.pageId}: forbidden schema ${forbidden} is allowed`);
    }
  }
  return findings;
}

export const PHASE_3_CONTENT_CONTRACT = {
  version: PHASE_3_CONTENT_CONTRACT_VERSION,
  wordTarget: MARKETING_PAGE_WORD_TARGET,
  voiceRules: QUE_VOICE_RULES,
  claimStatusGuidance: CLAIM_STATUS_GUIDANCE,
  leadTaxonomy: LEAD_TAXONOMY,
  pageSchemaRules: PAGE_SCHEMA_RULES,
  reviewStages: CONTENT_REVIEW_STAGES,
} as const;
