/**
 * QUE Phase 5 content contract — Features and Why QUE.
 *
 * These pages are long-form product surfaces. The contract protects their
 * substantive word target, information architecture, evidence boundary, CTA
 * vocabulary, and public narrative restrictions.
 */

import { PRIMARY_MARKETING_CTA, validateMarketingCtaLabels } from "@/lib/marketing-conversion";
import { scanForbiddenMarketingClaims } from "@/lib/public-narrative";

export const PHASE_5_CONTENT_MIN_WORDS = 4_000 as const;

export const PHASE_5_PAGE_PATHS = {
  features: "docs/marketing-content/features.md",
  whyQue: "docs/marketing-content/why-que.md",
} as const;

export const PHASE_5_REQUIRED_LINKS = [
  "/features",
  "/why-que",
  "/solutions",
  "/pricing",
  "/docs",
  "/security",
  "/contact",
] as const;

export const PHASE_5_REQUIRED_SECTIONS = {
  features: [
    "## SEO and page contract",
    "## Hero —",
    "## The capability map —",
    "## The failure catalogue —",
    "## Deep dive —",
    "## Feature series —",
    "## Comparison —",
    "## Adoption sequence —",
    "## Role surfaces —",
    "## Evidence and visual boundaries",
    "## FAQ —",
    "## Final CTA —",
    "## Motion and accessibility notes",
    "## Internal links",
  ],
  whyQue: [
    "## SEO and page contract",
    "## Hero —",
    "## The familiar stack is not the enemy",
    "## Principle one —",
    "## Principle two —",
    "## Principle three —",
    "## Principle four —",
    "## Principle five —",
    "## Principle six —",
    "## Why this model is useful to different teams",
    "## Comparison —",
    "## Adoption —",
    "## The Signal Atlas expression —",
    "## FAQ —",
    "## Final CTA —",
    "## Motion and accessibility notes",
    "## Internal links",
  ],
} as const;

export type Phase5PageKey = keyof typeof PHASE_5_PAGE_PATHS;

export interface Phase5PageValidation {
  page: Phase5PageKey;
  wordCount: number;
  missingSections: readonly string[];
  missingLinks: readonly string[];
  ctaFindings: readonly string[];
  evidenceFindings: readonly string[];
  narrativeFindings: readonly string[];
  ok: boolean;
}

function countWords(markdown: string): number {
  return (
    markdown
      .replace(/```[\\s\\S]*?```/g, " ")
      .replace(/`[^`]*`/g, " ")
      .match(/[A-Za-z0-9][A-Za-z0-9'’+%/-]*/g)?.length ?? 0
  );
}

function extractCtaLabels(markdown: string): string[] {
  return [
    ...markdown.matchAll(/\\*\\*(?:Primary CTA|Secondary actions):\\*\\*\\s*([^\\n]+)/g),
  ].flatMap((match) => [...match[1].matchAll(/`([^`]+)`/g)].map((label) => label[1]));
}

function validateEvidenceLanguage(markdown: string): string[] {
  const findings: string[] = [];
  if (!markdown.includes("approved evidence")) findings.push("page must explain approved evidence");
  if (!markdown.includes("conceptual"))
    findings.push("page must distinguish conceptual visuals from product proof");
  if (!markdown.includes("review status") && !markdown.includes("review-required"))
    findings.push("page must expose evidence review status");
  const normalized = markdown.toLowerCase();
  if (!normalized.includes("reduced motion") && !normalized.includes("reduced-motion"))
    findings.push("page must document reduced-motion equivalence");
  return findings;
}

function validateNarrative(markdown: string): string[] {
  return scanForbiddenMarketingClaims(markdown).map(
    (finding) => `${finding.name}: ${finding.class}`,
  );
}

export function validatePhase5Page(page: Phase5PageKey, markdown: string): Phase5PageValidation {
  const wordCount = countWords(markdown);
  const missingSections = PHASE_5_REQUIRED_SECTIONS[page].filter(
    (marker) => !markdown.includes(marker),
  );
  const missingLinks = PHASE_5_REQUIRED_LINKS.filter((link) => !markdown.includes(link));
  const ctaFindings = validateMarketingCtaLabels([...new Set(extractCtaLabels(markdown))]);
  if (!markdown.includes(PRIMARY_MARKETING_CTA))
    ctaFindings.push(`page must include ${PRIMARY_MARKETING_CTA}`);
  const evidenceFindings = validateEvidenceLanguage(markdown);
  const narrativeFindings = [
    ...(wordCount < PHASE_5_CONTENT_MIN_WORDS
      ? [`${page} has ${wordCount} words; minimum is ${PHASE_5_CONTENT_MIN_WORDS}`]
      : []),
    ...validateNarrative(markdown),
  ];
  return {
    page,
    wordCount,
    missingSections,
    missingLinks,
    ctaFindings,
    evidenceFindings,
    narrativeFindings,
    ok:
      missingSections.length === 0 &&
      missingLinks.length === 0 &&
      ctaFindings.length === 0 &&
      evidenceFindings.length === 0 &&
      narrativeFindings.length === 0,
  };
}
