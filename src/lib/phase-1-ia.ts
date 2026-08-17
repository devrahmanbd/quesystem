import { MARKETING_PAGE_CONTRACTS, type MarketingPageId } from "./marketing-seo";

export const PHASE_1_IA_CONTRACT_VERSION = "1.0.0" as const;

export type Phase1AudienceId =
  | "owner-operator"
  | "operations-manager"
  | "growth-marketing"
  | "technical-evaluator"
  | "buyer-procurement"
  | "appointment-attendee";

export type Phase1LinkKind = "next-step" | "evidence" | "trust" | "supporting";

export interface Phase1AudienceContract {
  id: Phase1AudienceId;
  label: string;
  jobToBeDone: string;
  decisionBarrier: string;
  primaryRoutes: readonly string[];
}

export interface Phase1PageBriefContract {
  pageId: MarketingPageId;
  readerStage: "discover" | "evaluate" | "implement" | "verify" | "act";
  coreQuestion: string;
  businessOutcome: string;
  primaryCta: string;
  secondaryCta: string;
  proofRequirement: string;
  minimumMeaningfulWords: 4000;
  legalReviewRequired: boolean;
}

export interface Phase1RouteAlias {
  alias: string;
  canonicalPath: string;
  reason: string;
  redirectStatus: 301 | 308;
}

export interface Phase1InternalLink {
  from: string;
  to: string;
  kind: Phase1LinkKind;
  anchorGuidance: string;
}

export const PHASE_1_AUDIENCES: readonly Phase1AudienceContract[] = [
  {
    id: "owner-operator",
    label: "Business owner or operator",
    jobToBeDone:
      "Understand whether QUE can make time-based work easier to run and easier to improve.",
    decisionBarrier:
      "Scattered tools make the operational cost difficult to see and the product category difficult to compare.",
    primaryRoutes: ["/", "/why-que", "/solutions", "/pricing"],
  },
  {
    id: "operations-manager",
    label: "Operations or office manager",
    jobToBeDone:
      "See how bookings, staff, services, exceptions, and follow-through move through one operating surface.",
    decisionBarrier:
      "Feature lists do not explain ownership, failure behavior, or what needs attention now.",
    primaryRoutes: ["/features", "/documentation", "/resources"],
  },
  {
    id: "growth-marketing",
    label: "Growth or marketing lead",
    jobToBeDone:
      "Evaluate whether QUE can represent the brand publicly and turn demand into a qualified conversation.",
    decisionBarrier:
      "Public booking pages and internal operations are often disconnected, so brand quality does not carry into execution.",
    primaryRoutes: ["/", "/features", "/resources", "/blog"],
  },
  {
    id: "technical-evaluator",
    label: "Technical evaluator or implementation owner",
    jobToBeDone:
      "Determine whether QUE can be deployed, secured, observed, and maintained in the team’s environment.",
    decisionBarrier:
      "Vague platform claims hide deployment dependencies, tenant boundaries, and operational responsibility.",
    primaryRoutes: ["/documentation", "/features", "/legal"],
  },
  {
    id: "buyer-procurement",
    label: "Buyer or procurement reviewer",
    jobToBeDone:
      "Understand commercial scope, responsibility boundaries, policy terms, and the safest next step.",
    decisionBarrier: "Pricing placeholders and ambiguous terms delay approval and undermine trust.",
    primaryRoutes: ["/pricing", "/contact", "/legal", "/legal/refunds"],
  },
  {
    id: "appointment-attendee",
    label: "Customer or appointment attendee",
    jobToBeDone:
      "Reach the correct service and time with clear expectations and respectful handling of information.",
    decisionBarrier:
      "A confusing public booking path makes the service team feel less reliable before the appointment begins.",
    primaryRoutes: ["/", "/features"],
  },
] as const;

const sharedProof =
  "The source document must cite the Product Truth Ledger, relevant implementation/test evidence, and a safe visual or workflow artifact.";

export const PHASE_1_PAGE_BRIEFS: readonly Phase1PageBriefContract[] = [
  [
    "home",
    "discover",
    "Can QUE make time-based work easier to run without hiding the actual work behind generic SaaS language?",
    "A clear path from customer intent to operational ownership.",
    "Start with QUE",
    "Explore features",
    sharedProof,
  ],
  [
    "features",
    "evaluate",
    "What can QUE help a team do, and what does each capability depend on?",
    "Understand supported workflows, boundaries, and next implementation steps.",
    "See the workflow in action",
    "Read documentation",
    sharedProof,
  ],
  [
    "why-que",
    "evaluate",
    "Why choose a booking-led operating system instead of disconnected tools?",
    "Reduce context reconstruction and clarify responsibility without unsupported superiority claims.",
    "Explore how QUE works",
    "Review security and deployment",
    sharedProof,
  ],
  [
    "solutions",
    "evaluate",
    "Does QUE fit the way this kind of time-based team works?",
    "Map a supported operating context to a qualified adoption path.",
    "Find your operating context",
    "Talk through fit",
    sharedProof,
  ],
  [
    "pricing",
    "act",
    "What is included, what does it cost, and what should be confirmed before starting?",
    "Make a commercially clear next decision without invented terms or urgency.",
    "Start with QUE",
    "Review refund policy",
    "An approved, versioned commercial source and legal review are mandatory before publishing terms.",
  ],
  [
    "documentation",
    "implement",
    "Can we understand, deploy, configure, secure, and operate QUE responsibly?",
    "Give evaluators and operators task-oriented guidance with safe failure paths.",
    "Start the deployment path",
    "Review security",
    "Current runbooks, version notes, self-hosted architecture references, and tested examples.",
  ],
  [
    "resources",
    "discover",
    "What useful operating knowledge can we apply before or during evaluation?",
    "Provide practical checklists, templates, and explainers that fulfill their stated promise.",
    "Use a practical resource",
    "Explore the product",
    sharedProof,
  ],
  [
    "blog",
    "discover",
    "Can QUE help me think more clearly about booking operations and time-based work?",
    "Build durable editorial trust without turning every article into a sales page.",
    "Read a relevant article",
    "Explore documentation",
    "Named editorial ownership, factual references where needed, update dates, and article metadata.",
  ],
  [
    "contact",
    "act",
    "What happens if I contact QUE, and what information is actually needed?",
    "Route a qualified request safely with consent, bounded collection, and recovery states.",
    "Send a qualified question",
    "Read documentation",
    "A live validated form contract, privacy review, delivery evidence, and redacted logs.",
  ],
  [
    "legal",
    "verify",
    "Where are the governing terms, privacy commitments, and operating boundaries?",
    "Make current policy documents findable, versioned, and accurately scoped.",
    "Read the relevant policy",
    "Contact the appropriate team",
    "Approved policy documents, effective dates, version history, and responsible owner.",
  ],
  [
    "refund-policy",
    "verify",
    "If the service is not a fit, what is the approved refund process and what conditions apply?",
    "Explain eligibility and escalation without promising an outcome that has not been approved.",
    "Review eligibility",
    "Review pricing and terms",
    "Signed commercial source, legal review, support route, and effective date.",
  ],
].map(
  ([
    pageId,
    readerStage,
    coreQuestion,
    businessOutcome,
    primaryCta,
    secondaryCta,
    proofRequirement,
  ]) => ({
    pageId: pageId as MarketingPageId,
    readerStage: readerStage as Phase1PageBriefContract["readerStage"],
    coreQuestion,
    businessOutcome,
    primaryCta,
    secondaryCta,
    proofRequirement,
    minimumMeaningfulWords: 4000,
    legalReviewRequired:
      MARKETING_PAGE_CONTRACTS.find((page) => page.id === pageId)?.legalReviewRequired ?? false,
  }),
);

export const PHASE_1_ROUTE_ALIASES: readonly Phase1RouteAlias[] = [
  {
    alias: "/documentation",
    canonicalPath: "/docs",
    reason: "The established docs route owns the documentation index.",
    redirectStatus: 308,
  },
  {
    alias: "/refund-policy",
    canonicalPath: "/legal/refunds",
    reason: "Refund policy remains under the legal policy namespace.",
    redirectStatus: 308,
  },
] as const;

export const PHASE_1_INTERNAL_LINKS: readonly Phase1InternalLink[] = [
  { from: "/", to: "/features", kind: "next-step", anchorGuidance: "Explore the booking workflow" },
  { from: "/", to: "/solutions", kind: "next-step", anchorGuidance: "Find your operating context" },
  { from: "/", to: "/pricing", kind: "next-step", anchorGuidance: "Review commercial fit" },
  { from: "/", to: "/docs", kind: "evidence", anchorGuidance: "Read the deployment guide" },
  {
    from: "/features",
    to: "/docs",
    kind: "evidence",
    anchorGuidance: "Read feature and integration documentation",
  },
  {
    from: "/features",
    to: "/security",
    kind: "trust",
    anchorGuidance: "Review the security posture",
  },
  {
    from: "/why-que",
    to: "/features",
    kind: "next-step",
    anchorGuidance: "See how the system works",
  },
  {
    from: "/why-que",
    to: "/security",
    kind: "trust",
    anchorGuidance: "Review deployment and security boundaries",
  },
  {
    from: "/solutions",
    to: "/features",
    kind: "evidence",
    anchorGuidance: "Explore supported capabilities",
  },
  {
    from: "/pricing",
    to: "/contact",
    kind: "next-step",
    anchorGuidance: "Talk through commercial fit",
  },
  {
    from: "/pricing",
    to: "/legal/refunds",
    kind: "trust",
    anchorGuidance: "Review refund eligibility",
  },
  { from: "/docs", to: "/security", kind: "trust", anchorGuidance: "Read the security guide" },
  {
    from: "/resources",
    to: "/blog",
    kind: "supporting",
    anchorGuidance: "Read related operating ideas",
  },
  {
    from: "/blog",
    to: "/resources",
    kind: "supporting",
    anchorGuidance: "Use practical resources",
  },
  { from: "/contact", to: "/docs", kind: "evidence", anchorGuidance: "Review documentation first" },
  {
    from: "/legal",
    to: "/contact",
    kind: "next-step",
    anchorGuidance: "Contact the appropriate team",
  },
  {
    from: "/legal/refunds",
    to: "/pricing",
    kind: "evidence",
    anchorGuidance: "Review pricing and terms",
  },
] as const;

const NON_PUBLIC_PREFIXES = [
  "/api/",
  "/auth",
  "/dashboard",
  "/account",
  "/embed/",
  "/u/",
  "/m/",
] as const;

export function validatePhase1IA(): string[] {
  const findings: string[] = [];
  const pageIds = new Set(MARKETING_PAGE_CONTRACTS.map((page) => page.id));
  const paths = new Set(MARKETING_PAGE_CONTRACTS.map((page) => page.path));
  const briefIds = new Set(PHASE_1_PAGE_BRIEFS.map((brief) => brief.pageId));

  if (MARKETING_PAGE_CONTRACTS.length !== 11)
    findings.push("marketing inventory must contain exactly 11 primary pages");
  if (PHASE_1_PAGE_BRIEFS.length !== 11)
    findings.push("Phase 1 must contain one brief for each primary page");
  if (PHASE_1_AUDIENCES.length !== 6) findings.push("Phase 1 must define six audience contracts");

  for (const page of MARKETING_PAGE_CONTRACTS) {
    if (!briefIds.has(page.id)) findings.push(`missing brief for ${page.id}`);
    if (page.wordTarget < 4000) findings.push(`${page.id} is below the 4,000-word target`);
  }

  for (const brief of PHASE_1_PAGE_BRIEFS) {
    if (!pageIds.has(brief.pageId)) findings.push(`brief references unknown page ${brief.pageId}`);
    if (brief.minimumMeaningfulWords !== 4000)
      findings.push(`${brief.pageId} must retain a 4,000-word minimum`);
  }

  for (const alias of PHASE_1_ROUTE_ALIASES) {
    if (!alias.alias.startsWith("/")) findings.push(`alias must be absolute: ${alias.alias}`);
    if (!paths.has(alias.canonicalPath))
      findings.push(`alias target is not a canonical primary path: ${alias.canonicalPath}`);
    if (alias.alias === alias.canonicalPath)
      findings.push(`alias cannot equal canonical path: ${alias.alias}`);
  }

  const linkedFrom = new Set(PHASE_1_INTERNAL_LINKS.map((link) => link.from));
  for (const page of MARKETING_PAGE_CONTRACTS) {
    if (!linkedFrom.has(page.path)) findings.push(`orphan primary page: ${page.path}`);
  }

  for (const link of PHASE_1_INTERNAL_LINKS) {
    if ([...NON_PUBLIC_PREFIXES].some((prefix) => link.to.startsWith(prefix))) {
      findings.push(`internal link points to non-public path: ${link.from} -> ${link.to}`);
    }
  }

  return findings;
}
