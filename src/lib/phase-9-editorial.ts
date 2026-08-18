import appointmentManagementProductivity from "../../docs/marketing-content/blog/appointment-management-productivity.md?raw";
import manualSchedulingProductivityCost from "../../docs/marketing-content/blog/manual-scheduling-productivity-cost.md?raw";
import appointmentManagementSalonsStudios from "../../docs/marketing-content/blog/appointment-management-salons-studios.md?raw";
import appointmentManagementClinicsMedspas from "../../docs/marketing-content/blog/appointment-management-clinics-medspas.md?raw";
import multiLocationAppointmentControl from "../../docs/marketing-content/blog/multi-location-appointment-control.md?raw";
import tenMinuteWeeklyReview from "../../docs/marketing-content/blog/ten-minute-weekly-review.md?raw";

export type EditorialPillar =
  | "productivity-systems"
  | "appointment-management-practice"
  | "studios-salons"
  | "clinics-medspas"
  | "multi-location";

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
  keywords: string[];
};

export const editorialArticles: readonly EditorialArticle[] = [
  {
    slug: "appointment-management-productivity",
    title: "How appointment management quietly decides your productivity",
    excerpt:
      "The silent failures inside a booking system and the weekly loop that turns appointment management into a productivity engine. From QUE, a product of QUBICKLE.",
    pillar: "productivity-systems",
    label: "Productivity systems",
    author: "QUE Product Editorial",
    reviewer: "QUE Product and Operations",
    publishedAt: "2026-08-18",
    updatedAt: "2026-08-18",
    readingMinutes: 19,
    featured: true,
    markdown: appointmentManagementProductivity,
    relatedSlugs: [
      "manual-scheduling-productivity-cost",
      "ten-minute-weekly-review",
      "appointment-management-salons-studios",
    ],
    primaryIntent:
      "Understand how appointment management shapes team productivity.",
    keywords: [
      "appointment management",
      "productivity",
      "scheduling productivity",
      "booking system productivity",
      "QUE",
      "QUBICKLE",
    ],
  },
  {
    slug: "manual-scheduling-productivity-cost",
    title: "The productivity cost of manual scheduling, and how to remove it",
    excerpt:
      "A toll ledger for the hours manual scheduling leaks — and the removal path that closes them. From QUE, a product of QUBICKLE.",
    pillar: "productivity-systems",
    label: "Productivity systems",
    author: "QUE Product Editorial",
    reviewer: "QUE Product and Operations",
    publishedAt: "2026-08-18",
    updatedAt: "2026-08-18",
    readingMinutes: 17,
    markdown: manualSchedulingProductivityCost,
    relatedSlugs: [
      "appointment-management-productivity",
      "ten-minute-weekly-review",
      "appointment-management-clinics-medspas",
    ],
    primaryIntent:
      "Quantify and remove the cost of running scheduling manually.",
    keywords: [
      "manual scheduling",
      "paper diary",
      "scheduling cost",
      "booking workflow",
      "QUE",
      "QUBICKLE",
    ],
  },
  {
    slug: "appointment-management-salons-studios",
    title: "Appointment management for salons and studios: a productivity playbook",
    excerpt:
      "Availability, buffers and turnovers, group bookings, and the no-show question — for the chair-and-room business. From QUE, a product of QUBICKLE.",
    pillar: "studios-salons",
    label: "Studios & salons",
    author: "QUE Product Editorial",
    reviewer: "QUE Product and Operations",
    publishedAt: "2026-08-18",
    updatedAt: "2026-08-18",
    readingMinutes: 16,
    markdown: appointmentManagementSalonsStudios,
    relatedSlugs: [
      "appointment-management-clinics-medspas",
      "multi-location-appointment-control",
      "appointment-management-productivity",
    ],
    primaryIntent:
      "Fit appointment management to a salon or studio operating model.",
    keywords: [
      "salon appointment management",
      "studio booking system",
      "salon scheduling",
      "salon no-shows",
      "QUE",
      "QUBICKLE",
    ],
  },
  {
    slug: "appointment-management-clinics-medspas",
    title: "Appointment management for clinics and med spas: less admin, more care",
    excerpt:
      "Eligibility, room and equipment constraints, prep chains, and multi-step programs — scheduling as part of the care. From QUE, a product of QUBICKLE.",
    pillar: "clinics-medspas",
    label: "Clinics & med spas",
    author: "QUE Product Editorial",
    reviewer: "QUE Product and Operations",
    publishedAt: "2026-08-18",
    updatedAt: "2026-08-18",
    readingMinutes: 16,
    markdown: appointmentManagementClinicsMedspas,
    relatedSlugs: [
      "appointment-management-salons-studios",
      "multi-location-appointment-control",
      "appointment-management-productivity",
    ],
    primaryIntent:
      "Fit appointment management to a clinic or med spa workflow.",
    keywords: [
      "clinic appointment management",
      "med spa scheduling",
      "clinic booking system",
      "med spa booking",
      "QUE",
      "QUBICKLE",
    ],
  },
  {
    slug: "multi-location-appointment-control",
    title: "Multi-location appointment control: one standard, many fronts",
    excerpt:
      "Availability, policy versus exception, mobile staff, and the rollout sequence that keeps one standard alive. From QUE, a product of QUBICKLE.",
    pillar: "multi-location",
    label: "Multi-location teams",
    author: "QUE Product Editorial",
    reviewer: "QUE Product and Operations",
    publishedAt: "2026-08-18",
    updatedAt: "2026-08-18",
    readingMinutes: 15,
    markdown: multiLocationAppointmentControl,
    relatedSlugs: [
      "appointment-management-salons-studios",
      "appointment-management-clinics-medspas",
      "appointment-management-productivity",
    ],
    primaryIntent:
      "Control appointments consistently across multiple business locations.",
    keywords: [
      "multi-location scheduling",
      "multi-location booking system",
      "centralized appointments",
      "location management",
      "QUE",
      "QUBICKLE",
    ],
  },
  {
    slug: "ten-minute-weekly-review",
    title: "The ten-minute weekly review: the smallest ritual that compounds",
    excerpt:
      "Five reads of the record, one written change, thirteen weeks. The smallest ritual a time-based business can run. From QUE, a product of QUBICKLE.",
    pillar: "productivity-systems",
    label: "Productivity systems",
    author: "QUE Product Editorial",
    reviewer: "QUE Product and Operations",
    publishedAt: "2026-08-18",
    updatedAt: "2026-08-18",
    readingMinutes: 14,
    featured: true,
    markdown: tenMinuteWeeklyReview,
    relatedSlugs: [
      "appointment-management-productivity",
      "manual-scheduling-productivity-cost",
      "multi-location-appointment-control",
    ],
    primaryIntent:
      "Run a small weekly ritual that turns appointment evidence into decisions.",
    keywords: [
      "weekly review",
      "business owner ritual",
      "appointment reporting",
      "operating rhythm",
      "QUE",
      "QUBICKLE",
    ],
  },
];

export const editorialPillars = [
  { value: "all", label: "All perspectives" },
  { value: "productivity-systems", label: "Productivity systems" },
  { value: "studios-salons", label: "Studios & salons" },
  { value: "clinics-medspas", label: "Clinics & med spas" },
  { value: "multi-location", label: "Multi-location teams" },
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
