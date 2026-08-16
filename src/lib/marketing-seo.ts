/**
 * QUE marketing content and SEO contract — Phase 1.
 *
 * This module is intentionally data-first. Page content, metadata, internal
 * links, and structured data must agree on one canonical inventory. It does
 * not promise rankings, conversion rates, or product capabilities; those
 * claims remain governed by docs/content/evidence-and-claim-ledger.md.
 */

export const MARKETING_SEO_CONTRACT_VERSION = "1.0.0" as const;
export const MARKETING_PAGE_WORD_TARGET = 4_000 as const;

export type MarketingPageId =
  | "home"
  | "features"
  | "why-que"
  | "solutions"
  | "pricing"
  | "documentation"
  | "resources"
  | "blog"
  | "contact"
  | "legal"
  | "refund-policy";

export type MarketingOwner =
  | "product-marketing"
  | "product"
  | "documentation"
  | "content"
  | "editorial"
  | "growth-support"
  | "legal";

export type MarketingSchemaCandidate =
  | "Organization"
  | "WebSite"
  | "SoftwareApplication"
  | "ItemList"
  | "CollectionPage"
  | "BreadcrumbList"
  | "FAQPage"
  | "Product"
  | "Offer"
  | "TechArticle"
  | "Blog"
  | "BlogPosting"
  | "ContactPage"
  | "WebPage";

export interface MarketingPageContract {
  id: MarketingPageId;
  path: string;
  title: string;
  description: string;
  intent: string;
  audience: string;
  owner: MarketingOwner;
  indexable: boolean;
  wordTarget: number;
  schemaCandidates: readonly MarketingSchemaCandidate[];
  evidenceRequired: boolean;
  legalReviewRequired: boolean;
  supportingRoutes: readonly string[];
}

export const MARKETING_PAGE_CONTRACTS: readonly MarketingPageContract[] = [
  {
    id: "home",
    path: "/",
    title: "QUE — The operating system for time-based teams",
    description:
      "Run booking-led work with clearer customer paths, role-aware operations, and an evidence-backed system for time-based teams.",
    intent: "Category discovery and product evaluation",
    audience: "Business owner or operator",
    owner: "product-marketing",
    indexable: true,
    wordTarget: MARKETING_PAGE_WORD_TARGET,
    schemaCandidates: ["Organization", "WebSite", "SoftwareApplication"],
    evidenceRequired: true,
    legalReviewRequired: false,
    supportingRoutes: ["/security", "/about"],
  },
  {
    id: "features",
    path: "/features",
    title: "QUE features — Run bookings and time-based work in one system",
    description:
      "Explore the supported booking, operations, role, calendar, branded-public, and observability workflows in QUE.",
    intent: "Capability and workflow evaluation",
    audience: "Operator and technical evaluator",
    owner: "product-marketing",
    indexable: true,
    wordTarget: MARKETING_PAGE_WORD_TARGET,
    schemaCandidates: ["SoftwareApplication", "ItemList", "BreadcrumbList"],
    evidenceRequired: true,
    legalReviewRequired: false,
    supportingRoutes: ["/docs", "/security"],
  },
  {
    id: "why-que",
    path: "/why-que",
    title: "Why QUE — A clearer operating system for time-based teams",
    description:
      "Understand how QUE reduces scattered booking work through a clearer operating model, supported workflows, and explicit boundaries.",
    intent: "Differentiation and alternative research",
    audience: "Owner, operator, or buyer",
    owner: "product-marketing",
    indexable: true,
    wordTarget: MARKETING_PAGE_WORD_TARGET,
    schemaCandidates: ["WebPage", "FAQPage", "BreadcrumbList"],
    evidenceRequired: true,
    legalReviewRequired: true,
    supportingRoutes: ["/features", "/security"],
  },
  {
    id: "solutions",
    path: "/solutions",
    title: "QUE solutions — Booking operations for time-based teams",
    description:
      "See how QUE maps supported booking and operations workflows to different time-based team contexts.",
    intent: "Use-case and context discovery",
    audience: "Operator by business context",
    owner: "product-marketing",
    indexable: true,
    wordTarget: MARKETING_PAGE_WORD_TARGET,
    schemaCandidates: ["CollectionPage", "BreadcrumbList"],
    evidenceRequired: true,
    legalReviewRequired: false,
    supportingRoutes: ["/solutions/:slug", "/features"],
  },
  {
    id: "pricing",
    path: "/pricing",
    title: "QUE pricing — Plans and commercial clarity",
    description:
      "Review QUE plan scope, commercial terms, implementation boundaries, and the next step for your booking operation.",
    intent: "Commercial evaluation",
    audience: "Buyer or procurement reviewer",
    owner: "product",
    indexable: true,
    wordTarget: MARKETING_PAGE_WORD_TARGET,
    schemaCandidates: ["Product", "Offer", "BreadcrumbList"],
    evidenceRequired: true,
    legalReviewRequired: true,
    supportingRoutes: ["/legal", "/legal/refunds", "/contact"],
  },
  {
    id: "documentation",
    path: "/docs",
    title: "QUE documentation — Deploy, configure, and operate QUE",
    description:
      "Find task-oriented guidance for deploying, configuring, securing, observing, and operating a self-hosted QUE installation.",
    intent: "Product, deployment, and integration research",
    audience: "Technical evaluator or operator",
    owner: "documentation",
    indexable: true,
    wordTarget: MARKETING_PAGE_WORD_TARGET,
    schemaCandidates: ["TechArticle", "BreadcrumbList", "CollectionPage"],
    evidenceRequired: true,
    legalReviewRequired: false,
    supportingRoutes: ["/docs/:slug", "/security"],
  },
  {
    id: "resources",
    path: "/resources",
    title: "QUE resources — Practical guides for booking operations",
    description:
      "Use practical guides, checklists, and operating resources to make booking-led work clearer and more reliable.",
    intent: "Practical education and consideration",
    audience: "Problem-aware operator or marketer",
    owner: "content",
    indexable: true,
    wordTarget: MARKETING_PAGE_WORD_TARGET,
    schemaCandidates: ["CollectionPage", "BreadcrumbList"],
    evidenceRequired: true,
    legalReviewRequired: false,
    supportingRoutes: ["/blog", "/docs", "/features"],
  },
  {
    id: "blog",
    path: "/blog",
    title: "QUE blog — Ideas for better booking operations",
    description:
      "Read practical thinking about booking operations, service-team systems, customer experience, security, and responsible automation.",
    intent: "Informational discovery and editorial authority",
    audience: "Broad problem-aware audience",
    owner: "editorial",
    indexable: true,
    wordTarget: MARKETING_PAGE_WORD_TARGET,
    schemaCandidates: ["Blog", "BlogPosting", "BreadcrumbList"],
    evidenceRequired: true,
    legalReviewRequired: false,
    supportingRoutes: ["/blog/:slug", "/resources"],
  },
  {
    id: "contact",
    path: "/contact",
    title: "Contact QUE — Talk about your booking operation",
    description:
      "Tell QUE what you are trying to improve and choose the right path for product, deployment, support, or partnership questions.",
    intent: "High-intent conversation and support routing",
    audience: "Qualified buyer, partner, or evaluator",
    owner: "growth-support",
    indexable: true,
    wordTarget: MARKETING_PAGE_WORD_TARGET,
    schemaCandidates: ["ContactPage", "BreadcrumbList"],
    evidenceRequired: true,
    legalReviewRequired: true,
    supportingRoutes: ["/docs", "/help", "/legal"],
  },
  {
    id: "legal",
    path: "/legal",
    title: "QUE legal — Policies and terms",
    description:
      "Find the current QUE policies, terms, privacy information, and commercial documents with their effective dates.",
    intent: "Policy and trust verification",
    audience: "Customer, buyer, or legal reviewer",
    owner: "legal",
    indexable: true,
    wordTarget: MARKETING_PAGE_WORD_TARGET,
    schemaCandidates: ["WebPage", "BreadcrumbList"],
    evidenceRequired: false,
    legalReviewRequired: true,
    supportingRoutes: ["/security", "/contact"],
  },
  {
    id: "refund-policy",
    path: "/legal/refunds",
    title: "QUE refund policy — Eligibility and process",
    description:
      "Review the approved QUE refund process, eligibility conditions, exclusions, and support route.",
    intent: "Commercial risk and eligibility research",
    audience: "Buyer or customer",
    owner: "legal",
    indexable: true,
    wordTarget: MARKETING_PAGE_WORD_TARGET,
    schemaCandidates: ["WebPage", "BreadcrumbList"],
    evidenceRequired: false,
    legalReviewRequired: true,
    supportingRoutes: ["/pricing", "/legal", "/contact"],
  },
] as const;

export const NON_INDEXABLE_MARKETING_PATH_PREFIXES = [
  "/api/",
  "/auth",
  "/dashboard",
  "/root",
  "/account",
  "/u/",
  "/m/",
  "/embed/",
] as const;

export function marketingPageByPath(path: string): MarketingPageContract | undefined {
  return MARKETING_PAGE_CONTRACTS.find((page) => page.path === path);
}

export function validateMarketingPageContract(page: MarketingPageContract): string[] {
  const findings: string[] = [];
  if (!page.path.startsWith("/")) findings.push(`${page.id}: path must be absolute`);
  if (page.wordTarget < MARKETING_PAGE_WORD_TARGET)
    findings.push(`${page.id}: word target is below ${MARKETING_PAGE_WORD_TARGET}`);
  if (!page.title.includes("QUE")) findings.push(`${page.id}: title must include QUE`);
  if (page.description.length < 20 || page.description.length > 160) {
    findings.push(`${page.id}: description must be between 20 and 160 characters`);
  }
  if (
    page.indexable &&
    NON_INDEXABLE_MARKETING_PATH_PREFIXES.some((prefix) => page.path.startsWith(prefix))
  ) {
    findings.push(`${page.id}: indexable page uses a non-indexable path prefix`);
  }
  // Legal review is a gate, not an ownership restriction. Product marketing
  // and growth/support may own copy that still requires legal approval.
  if (page.legalReviewRequired && page.owner === "documentation") {
    findings.push(`${page.id}: policy-sensitive page cannot be owned by documentation`);
  }
  return findings;
}

export function validateMarketingInventory(): string[] {
  const findings: string[] = [];
  const ids = new Set<string>();
  const paths = new Set<string>();
  for (const page of MARKETING_PAGE_CONTRACTS) {
    if (ids.has(page.id)) findings.push(`duplicate page id: ${page.id}`);
    if (paths.has(page.path)) findings.push(`duplicate canonical path: ${page.path}`);
    ids.add(page.id);
    paths.add(page.path);
    findings.push(...validateMarketingPageContract(page));
  }
  if (MARKETING_PAGE_CONTRACTS.length !== 11) {
    findings.push(`expected 11 primary marketing pages, found ${MARKETING_PAGE_CONTRACTS.length}`);
  }
  return findings;
}
