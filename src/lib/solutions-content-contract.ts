/**
 * QUE Phase 6 Solutions content contract.
 *
 * The Solutions page is an intent-routing surface. It must name supported
 * operating patterns without turning illustrative use cases into unsupported
 * product, industry, compliance, or outcome claims.
 */

import { PRIMARY_MARKETING_CTA, validateMarketingCtaLabels } from "@/lib/marketing-conversion";
import { scanForbiddenMarketingClaims } from "@/lib/public-narrative";

export const SOLUTIONS_CONTENT_PATH = "docs/marketing-content/solutions.md" as const;
export const SOLUTIONS_CONTENT_MIN_WORDS = 4_000 as const;

export const SOLUTIONS_REQUIRED_SECTIONS = [
  "## SEO and page contract",
  "## Hero —",
  "## Choose the situation before choosing the feature",
  "## The shared operating model —",
  "## Solution path one — clinics and medspas",
  "## Solution path two — studios and salons",
  "## Solution path three — coaching, classes, and recurring programs",
  "## Solution path four — enterprise and multi-location service operations",
  "## Solution path five — services that do not fit a label",
  "## The solution architecture —",
  "## Implementation sequence —",
  "## Evidence and diagram contract",
  "## Comparison —",
  "## FAQ —",
  "## Final CTA —",
  "## Motion and accessibility notes",
  "## Internal links",
] as const;

export const SOLUTIONS_REQUIRED_LINKS = [
  "/solutions/clinics-medspas",
  "/solutions/studios-salons",
  "/solutions/enterprise",
  "/features",
  "/docs",
  "/security",
  "/pricing",
  "/resources",
  "/blog",
  "/contact",
] as const;

export const SOLUTIONS_REQUIRED_USE_CASE_TERMS = [
  "rooms",
  "practitioners",
  "devices",
  "protocol",
  "chairs",
  "stylists",
  "coaches",
  "classes",
  "locations",
  "roles",
  "capacity",
] as const;

export interface SolutionsContentValidation {
  wordCount: number;
  missingSections: readonly string[];
  missingLinks: readonly string[];
  missingUseCaseTerms: readonly string[];
  ctaFindings: readonly string[];
  evidenceFindings: readonly string[];
  narrativeFindings: readonly string[];
  ok: boolean;
}

function countWords(markdown: string): number {
  return (
    markdown
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/`[^`]*`/g, " ")
      .match(/[A-Za-z0-9][A-Za-z0-9'’+%/-]*/g)?.length ?? 0
  );
}

function extractCtaLabels(markdown: string): string[] {
  return [...markdown.matchAll(/\*\*(?:Primary CTA|Secondary actions):\*\*\s*([^\n]+)/g)].flatMap(
    (match) => [...match[1].matchAll(/`([^`]+)`/g)].map((label) => label[1]),
  );
}

function validateEvidenceLanguage(markdown: string): string[] {
  const normalized = markdown.toLowerCase();
  const findings: string[] = [];
  if (
    !normalized.includes("approved evidence") &&
    !normalized.includes("approved current evidence")
  )
    findings.push("Solutions page must explain approved evidence");
  if (!normalized.includes("conceptual"))
    findings.push("Solutions page must distinguish conceptual visuals from product proof");
  if (!normalized.includes("provenance"))
    findings.push("Solutions page must document evidence provenance");
  if (!normalized.includes("reduced-motion") && !normalized.includes("reduced motion"))
    findings.push("Solutions page must document reduced-motion equivalence");
  if (!normalized.includes("text equivalent"))
    findings.push("Solutions page must document diagram text equivalents");
  return findings;
}

export function validateSolutionsContent(markdown: string): SolutionsContentValidation {
  const normalized = markdown.toLowerCase();
  const wordCount = countWords(markdown);
  const missingSections = SOLUTIONS_REQUIRED_SECTIONS.filter(
    (marker) => !markdown.includes(marker),
  );
  const missingLinks = SOLUTIONS_REQUIRED_LINKS.filter((link) => !markdown.includes(link));
  const missingUseCaseTerms = SOLUTIONS_REQUIRED_USE_CASE_TERMS.filter(
    (term) => !normalized.includes(term),
  );
  const ctaFindings = validateMarketingCtaLabels([...new Set(extractCtaLabels(markdown))]);
  if (!markdown.includes(PRIMARY_MARKETING_CTA))
    ctaFindings.push(`Solutions page must include ${PRIMARY_MARKETING_CTA}`);
  const evidenceFindings = validateEvidenceLanguage(markdown);
  const narrativeFindings = [
    ...(wordCount < SOLUTIONS_CONTENT_MIN_WORDS
      ? [`Solutions page has ${wordCount} words; minimum is ${SOLUTIONS_CONTENT_MIN_WORDS}`]
      : []),
    ...scanForbiddenMarketingClaims(markdown).map((finding) => `${finding.name}: ${finding.class}`),
  ];
  return {
    wordCount,
    missingSections,
    missingLinks,
    missingUseCaseTerms,
    ctaFindings,
    evidenceFindings,
    narrativeFindings,
    ok:
      missingSections.length === 0 &&
      missingLinks.length === 0 &&
      missingUseCaseTerms.length === 0 &&
      ctaFindings.length === 0 &&
      evidenceFindings.length === 0 &&
      narrativeFindings.length === 0,
  };
}
