import reducingSchedulingContextSwitching from "../../docs/marketing-content/blog/reducing-scheduling-context-switching.md?raw";
import reliableBookingOperations from "../../docs/marketing-content/blog/reliable-booking-operations.md?raw";
import selfHostingASeriousSaas from "../../docs/marketing-content/blog/self-hosting-a-serious-saas.md?raw";
import tenantIsolationAndOperationalTrust from "../../docs/marketing-content/blog/tenant-isolation-and-operational-trust.md?raw";

export type EditorialPillar =
  "booking-operations" | "availability-capacity" | "self-hosted-operations" | "operational-trust";

export type EditorialArticle = {
  slug: string;
  title: string;
  excerpt: string;
  pillar: EditorialPillar;
  label: string;
  author: string;
  reviewer: string;
  publishedAt: string;
  updatedAt: string;
  readingMinutes: number;
  featured?: boolean;
  markdown: string;
  relatedSlugs: string[];
  primaryIntent: string;
};

export const editorialArticles: readonly EditorialArticle[] = [
  {
    slug: "reducing-scheduling-context-switching",
    title: "Reducing scheduling context switching without hiding the work",
    excerpt:
      "A practical operating model for keeping the promise around a booking visible from request through resolution.",
    pillar: "booking-operations",
    label: "Booking operations",
    author: "QUE Product Editorial",
    reviewer: "QUE Product and Engineering",
    publishedAt: "2026-08-17",
    updatedAt: "2026-08-17",
    readingMinutes: 18,
    featured: true,
    markdown: reducingSchedulingContextSwitching,
    relatedSlugs: ["reliable-booking-operations", "tenant-isolation-and-operational-trust"],
    primaryIntent: "Understand and map scheduling context switching.",
  },
  {
    slug: "reliable-booking-operations",
    title: "Designing reliable booking operations beyond the calendar",
    excerpt:
      "Why states, ownership, availability policy, and recovery matter more than a green grid alone.",
    pillar: "availability-capacity",
    label: "Availability and capacity",
    author: "QUE Product Editorial",
    reviewer: "QUE Product and Engineering",
    publishedAt: "2026-08-17",
    updatedAt: "2026-08-17",
    readingMinutes: 28,
    featured: true,
    markdown: reliableBookingOperations,
    relatedSlugs: ["reducing-scheduling-context-switching", "self-hosting-a-serious-saas"],
    primaryIntent: "Evaluate the reliability of a booking operating model.",
  },
  {
    slug: "self-hosting-a-serious-saas",
    title: "What it means to self-host a serious booking SaaS",
    excerpt:
      "A responsibility-led guide to deployment control, backups, upgrades, observability, secrets, and recovery.",
    pillar: "self-hosted-operations",
    label: "Self-hosted operations",
    author: "QUE Product Editorial",
    reviewer: "QUE Engineering and Operations",
    publishedAt: "2026-08-17",
    updatedAt: "2026-08-17",
    readingMinutes: 31,
    featured: true,
    markdown: selfHostingASeriousSaas,
    relatedSlugs: ["tenant-isolation-and-operational-trust", "reliable-booking-operations"],
    primaryIntent: "Assess self-hosting responsibilities before implementation.",
  },
  {
    slug: "tenant-isolation-and-operational-trust",
    title: "Tenant isolation is an operating practice, not a slogan",
    excerpt:
      "How to evaluate tenant binding, authorization, redaction, recovery evidence, and failure containment.",
    pillar: "operational-trust",
    label: "Operational trust",
    author: "QUE Product Editorial",
    reviewer: "QUE Engineering and Security",
    publishedAt: "2026-08-17",
    updatedAt: "2026-08-17",
    readingMinutes: 34,
    featured: true,
    markdown: tenantIsolationAndOperationalTrust,
    relatedSlugs: ["self-hosting-a-serious-saas", "reducing-scheduling-context-switching"],
    primaryIntent: "Prepare a tenant-isolation and operational-trust review.",
  },
];

export const editorialPillars = [
  { value: "all", label: "All perspectives" },
  { value: "booking-operations", label: "Booking operations" },
  { value: "availability-capacity", label: "Availability and capacity" },
  { value: "self-hosted-operations", label: "Self-hosted operations" },
  { value: "operational-trust", label: "Operational trust" },
] as const;

const requiredRoutes = [
  "/features",
  "/why-que",
  "/solutions",
  "/pricing",
  "/docs",
  "/security",
  "/contact",
  "/resources",
  "/blog",
] as const;

const prohibitedPatterns = [
  /\b(?:this|que|the system|it)\s+guarantee(?:s|d)?\s+(?:revenue|attendance|savings|utilization|results)/i,
  /100%\s+(?:secure|uptime|reliable)/i,
  /certified\s+compliance/i,
  /customer(?:s)?\s+(?:increased|reduced|saved)\s+\d+%/i,
  /no\s+configuration\s+required/i,
];

export function meaningfulEditorialWordCount(markdown: string): number {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_`|[\]()]/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
}

export function validateEditorialArticle(article: EditorialArticle) {
  const errors: string[] = [];
  const wordCount = meaningfulEditorialWordCount(article.markdown);
  if (wordCount < 4000) errors.push(`requires at least 4000 words; found ${wordCount}`);
  if (!article.author || !article.reviewer) errors.push("must identify author and reviewer");
  if (!article.publishedAt || !article.updatedAt)
    errors.push("must identify publication and update dates");
  if (!/scenario|evidence|provenance|conceptual/i.test(article.markdown)) {
    errors.push("must define evidence boundaries and scenario labeling");
  }
  for (const route of requiredRoutes) {
    if (!article.markdown.includes(`\`${route}\``)) errors.push(`missing internal route: ${route}`);
  }
  for (const pattern of prohibitedPatterns) {
    if (pattern.test(article.markdown)) errors.push(`prohibited unsupported claim: ${pattern}`);
  }
  return { slug: article.slug, wordCount, errors, ok: errors.length === 0 };
}

export function validateEditorialCatalog(
  articles: readonly EditorialArticle[] = editorialArticles,
) {
  const errors: string[] = [];
  const slugs = new Set(articles.map((article) => article.slug));
  if (articles.length < 4) errors.push("requires at least four initial articles");
  for (const article of articles) {
    const result = validateEditorialArticle(article);
    errors.push(...result.errors.map((error) => `${article.slug}: ${error}`));
    for (const related of article.relatedSlugs) {
      if (!slugs.has(related)) errors.push(`${article.slug}: missing related article ${related}`);
    }
  }
  return { errors, ok: errors.length === 0 };
}
