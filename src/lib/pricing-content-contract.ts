/**
 * QUE Phase 7 Pricing content contract.
 *
 * Pricing is a high-consequence trust surface. Until a reviewed commercial
 * source exists, the public page must explain qualification without inventing
 * numbers, discounts, terms, provider fees, or outcome commitments.
 */

import { PRIMARY_MARKETING_CTA, validateMarketingCtaLabels } from "@/lib/marketing-conversion";
import { scanForbiddenMarketingClaims } from "@/lib/public-narrative";

export const PRICING_CONTENT_MIN_WORDS = 4_000 as const;

export const PRICING_REQUIRED_SECTIONS = [
  "## SEO and page contract",
  "## Hero —",
  "## The commercial truth table",
  "## What the evaluation includes",
  "## Plan architecture —",
  "## What changes scope",
  "## Qualification path —",
  "## Lead-generation states —",
  "## What this page will not publish",
  "## Provider costs and application responsibility",
  "## Procurement questions to answer before approval",
  "## The evaluation worksheet",
  "## Lifecycle and change management",
  "## Fair comparison without competitor theater",
  "## FAQ —",
  "## Motion, accessibility, and commercial trust",
  "## Internal links and final CTA",
] as const;

export const PRICING_REQUIRED_LINKS = [
  "/features",
  "/solutions",
  "/docs",
  "/security",
  "/resources",
  "/blog",
  "/contact",
  "/refund-policy",
] as const;

export interface PricingContentValidation {
  wordCount: number;
  missingSections: readonly string[];
  missingLinks: readonly string[];
  ctaFindings: readonly string[];
  commercialFindings: readonly string[];
  consentFindings: readonly string[];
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
  return [...markdown.matchAll(/\*\*(?:Primary CTA|Final CTA):\*\*\s*([^\n]+)/g)].flatMap((match) =>
    [...match[1].matchAll(/`([^`]+)`/g)].map((label) => label[1]),
  );
}

function validateCommercialTruth(markdown: string): string[] {
  const normalized = markdown.toLowerCase();
  const findings: string[] = [];
  const required = [
    ["approved public price", "state that an approved public price source is required"],
    ["contact-for-terms", "provide a transparent contact-for-terms state"],
    ["effective date", "define the effective-date requirement"],
    ["provider", "explain provider boundaries"],
    ["self-hosted", "explain self-hosted responsibility"],
    ["commercial source", "name the commercial source and review boundary"],
  ] as const;
  for (const [term, message] of required) {
    if (!normalized.includes(term)) findings.push(message);
  }
  if (
    normalized.includes("published price") &&
    !normalized.includes("does not contain an approved public price")
  ) {
    findings.push("Pricing page must not imply that an unapproved published price is current");
  }
  return findings;
}

function validateConsent(markdown: string): string[] {
  const normalized = markdown.toLowerCase();
  const findings: string[] = [];
  for (const [term, message] of [
    ["consent", "define consent boundaries"],
    ["optional marketing", "separate optional marketing consent"],
    ["rate limited", "define rate-limit behavior"],
    ["provider failure", "define provider-failure recovery"],
  ] as const) {
    if (!normalized.includes(term)) findings.push(message);
  }
  return findings;
}

export function validatePricingContent(markdown: string): PricingContentValidation {
  const normalized = markdown.toLowerCase();
  const wordCount = countWords(markdown);
  const missingSections = PRICING_REQUIRED_SECTIONS.filter(
    (section) => !markdown.includes(section),
  );
  const missingLinks = PRICING_REQUIRED_LINKS.filter((link) => !markdown.includes(link));
  const ctaFindings = validateMarketingCtaLabels([...new Set(extractCtaLabels(markdown))]);
  if (!markdown.includes(PRIMARY_MARKETING_CTA))
    ctaFindings.push(`Pricing page must include ${PRIMARY_MARKETING_CTA}`);
  const commercialFindings = [
    ...(wordCount < PRICING_CONTENT_MIN_WORDS
      ? [`Pricing page has ${wordCount} words; minimum is ${PRICING_CONTENT_MIN_WORDS}`]
      : []),
    ...validateCommercialTruth(markdown),
  ];
  const consentFindings = validateConsent(markdown);
  const narrativeFindings = scanForbiddenMarketingClaims(markdown).map(
    (finding) => `${finding.name}: ${finding.class}`,
  );
  return {
    wordCount,
    missingSections,
    missingLinks,
    ctaFindings,
    commercialFindings,
    consentFindings,
    narrativeFindings,
    ok:
      missingSections.length === 0 &&
      missingLinks.length === 0 &&
      ctaFindings.length === 0 &&
      commercialFindings.length === 0 &&
      consentFindings.length === 0 &&
      narrativeFindings.length === 0,
  };
}
