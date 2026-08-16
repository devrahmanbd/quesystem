/**
 * QUE Home page content contract — Phase 4.
 *
 * The Home page is a long-form product surface. This contract keeps the
 * document substantive, traceable to evidence, and aligned with the public
 * narrative and conversion policies.
 */

import { PRIMARY_MARKETING_CTA, validateMarketingCtaLabels } from "@/lib/marketing-conversion";
import {
  heroCarriesLossAnchor,
  heroCarriesPublicMessage,
  scanForbiddenMarketingClaims,
} from "@/lib/public-narrative";

export const HOME_CONTENT_PATH = "docs/marketing-content/home.md" as const;
export const HOME_CONTENT_MIN_WORDS = 4_000 as const;

export const HOME_REQUIRED_SECTION_MARKERS = [
  "## SEO and page contract",
  "## Hero —",
  "## The first signal —",
  "## Proof strip —",
  "## The operating model —",
  "## Product surface —",
  "## What QUE replaces —",
  "## Adoption path —",
  "## Who QUE is for",
  "## Architecture trust block —",
  "## Evidence gallery —",
  "## FAQ —",
  "## Final CTA —",
  "## Motion and accessibility notes",
  "## Internal links",
] as const;

export const HOME_REQUIRED_LINKS = [
  "/features",
  "/solutions",
  "/pricing",
  "/docs",
  "/security",
  "/resources",
  "/blog",
  "/contact",
] as const;

export interface HomeContentValidation {
  wordCount: number;
  missingSections: readonly string[];
  missingLinks: readonly string[];
  narrativeFindings: readonly string[];
  ctaFindings: readonly string[];
  evidenceFindings: readonly string[];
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

function extractHero(markdown: string): string {
  const start = markdown.indexOf("## Hero —");
  if (start < 0) return "";
  const next = markdown.indexOf("\n---", start);
  return markdown.slice(start, next < 0 ? markdown.length : next);
}

function extractCtaLabels(markdown: string): string[] {
  return [...markdown.matchAll(/\*\*(?:Primary CTA|Secondary actions):\*\*\s*([^\n]+)/g)].flatMap(
    (match) => [...match[1].matchAll(/`([^`]+)`/g)].map((label) => label[1]),
  );
}

function validateEvidenceLanguage(markdown: string): string[] {
  const findings: string[] = [];
  if (!markdown.includes("approved evidence record"))
    findings.push("Home page must explain the approved evidence-record rule");
  if (!markdown.includes("conceptual illustration"))
    findings.push("Home page must distinguish conceptual illustration from product proof");
  if (!markdown.includes("review-required"))
    findings.push("Home page must expose review-required evidence status");
  return findings;
}

export function validateHomeContent(markdown: string): HomeContentValidation {
  const wordCount = countWords(markdown);
  const missingSections = HOME_REQUIRED_SECTION_MARKERS.filter(
    (marker) => !markdown.includes(marker),
  );
  const missingLinks = HOME_REQUIRED_LINKS.filter((link) => !markdown.includes(link));
  const hero = extractHero(markdown);
  const message = heroCarriesPublicMessage(hero);
  const loss = heroCarriesLossAnchor(hero);
  const narrativeFindings = [
    ...(wordCount < HOME_CONTENT_MIN_WORDS
      ? [`Home page has ${wordCount} words; minimum is ${HOME_CONTENT_MIN_WORDS}`]
      : []),
    ...(message.missing.length > 0
      ? [`hero is missing public message terms: ${message.missing.join(", ")}`]
      : []),
    ...(loss.found.length === 0 ? ["hero must carry a sanctioned loss anchor"] : []),
    ...scanForbiddenMarketingClaims(markdown).map((finding) => `${finding.name}: ${finding.class}`),
  ];
  const ctaFindings = validateMarketingCtaLabels([...new Set(extractCtaLabels(markdown))]);
  if (!markdown.includes(PRIMARY_MARKETING_CTA))
    ctaFindings.push(`Home page must include ${PRIMARY_MARKETING_CTA}`);
  const evidenceFindings = validateEvidenceLanguage(markdown);
  return {
    wordCount,
    missingSections,
    missingLinks,
    narrativeFindings,
    ctaFindings,
    evidenceFindings,
    ok:
      missingSections.length === 0 &&
      missingLinks.length === 0 &&
      narrativeFindings.length === 0 &&
      ctaFindings.length === 0 &&
      evidenceFindings.length === 0,
  };
}
