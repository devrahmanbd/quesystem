import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const BLOG_PATH = resolve(process.cwd(), "docs/marketing-content/blog.md");
const REQUIRED_MARKERS = [
  "Booking operations",
  "Availability is a policy",
  "Self-hosted operations",
  "Designing calm operational software",
  "author",
  "reviewer",
  "update date",
  "provenance",
  "archived",
  "withdrawn",
  "reduced-motion",
  "/features",
  "/solutions",
  "/docs",
  "/security",
  "/pricing",
  "/resources",
  "/contact",
];

const UNSUPPORTED_ASSERTIONS = [
  /we guarantee/i,
  /guaranteed (?:results|attendance|delivery|revenue)/i,
  /increase revenue by/i,
  /save \d+%/i,
  /never miss an appointment/i,
  /zero downtime/i,
];

export type BlogValidation = {
  ok: boolean;
  wordCount: number;
  errors: string[];
};

export function readBlogContent(): string {
  return readFileSync(BLOG_PATH, "utf8");
}

export function validateBlogContent(content = readBlogContent()): BlogValidation {
  const errors: string[] = [];
  const wordCount = content.trim().split(/\s+/).filter(Boolean).length;
  if (wordCount < 4000) errors.push(`Blog requires at least 4,000 words; found ${wordCount}.`);

  for (const marker of REQUIRED_MARKERS) {
    if (!content.toLowerCase().includes(marker.toLowerCase())) {
      errors.push(`Blog is missing required editorial marker: ${marker}.`);
    }
  }

  for (const pattern of UNSUPPORTED_ASSERTIONS) {
    if (pattern.test(content)) errors.push(`Blog contains unsupported assertion: ${pattern}.`);
  }

  if (!/^# QUE Blog/m.test(content)) errors.push("Blog must have the canonical H1.");
  if (!/## Blog FAQ/m.test(content)) errors.push("Blog must include a FAQ section.");
  if (!/## Publishing and review/m.test(content))
    errors.push("Blog must include publishing governance.");
  if (!/## Internal links as a learning path/m.test(content))
    errors.push("Blog must include contextual internal-link guidance.");

  return { ok: errors.length === 0, wordCount, errors };
}

export function assertValidBlogContent(content = readBlogContent()): void {
  const result = validateBlogContent(content);
  if (!result.ok) throw new Error(result.errors.join("\n"));
}
