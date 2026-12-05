/**
 * Phase 8 content contract — shared (client-safe) validation core.
 *
 * This module is imported by the component tree, so it must never reach
 * `node:fs` / `node:path` / `process`: validation here runs purely on the
 * markdown string the caller passes in. The disk-reading build-gate entry
 * points (validateAllPhase8Pages / assertPhase8Content and the no-content
 * fallback of validatePhase8Page) live in
 * `phase-8-content-contract.server.ts`, which statically imports the
 * node builtins — the codebase's standard server-only module pattern.
 */

export type Phase8Page = "documentation" | "resources";

export interface Phase8ValidationResult {
  page: Phase8Page;
  filePath: string;
  wordCount: number;
  errors: string[];
}
const requiredTerms: Record<Phase8Page, string[]> = {
  documentation: [
    "SEO and page contract",
    "Choose a path",
    "The QUE operating model",
    "Roles and permissions",
    "Booking and availability tasks",
    "Integrations and external providers",
    "Self-hosted responsibility",
    "Troubleshooting model",
    "Documentation conventions",
    "Versioning and release discipline",
    "Incident and recovery documentation",
    "Documentation acceptance checklist",
    "reduced-motion",
    "Start with QUE",
  ],
  resources: [
    "SEO and page contract",
    "Choose a resource path",
    "The operating-model worksheet",
    "The booking-state field guide",
    "Evaluation and procurement kit",
    "Implementation planning pack",
    "Security and self-hosted resource set",
    "Resource formats and when to use them",
    "Editorial governance for a resource library",
    "Resource quality review",
    "Accessibility and visual language",
    "Resource library FAQ for maintainers",
    "reduced-motion",
    "Start with QUE",
  ],
};

const requiredRoutes = [
  "/docs",
  "/resources",
  "/features",
  "/solutions",
  "/pricing",
  "/security",
  "/contact",
  "/blog",
];

const prohibitedPatterns = [
  /guarantee(?:s|d)?\s+(?:revenue|attendance|savings|utilization|results)/i,
  /100%\s+(?:secure|uptime|reliable)/i,
  /certified\s+compliance/i,
  /customer(?:s)?\s+(?:increased|reduced|saved)\s+\d+%/i,
  /no\s+configuration\s+required/i,
];

function words(content: string): number {
  return content
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_`|[\]()]/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
}

export function validatePhase8Page(page: Phase8Page, content?: string): Phase8ValidationResult {
  const contentText = content ?? "";
  const errors: string[] = [];
  const wordCount = words(contentText);

  if (wordCount < 4000) errors.push(`requires at least 4000 words; found ${wordCount}`);
  for (const term of requiredTerms[page]) {
    if (!contentText.toLowerCase().includes(term.toLowerCase()))
      errors.push(`missing required term: ${term}`);
  }
  for (const route of requiredRoutes) {
    if (!contentText.includes(`\`${route}\``)) errors.push(`missing internal route: ${route}`);
  }
  if (!/owner|ownership/i.test(contentText)) errors.push("must define ownership");
  if (!/review|version|current|archived/i.test(contentText))
    errors.push("must define maintenance or freshness state");
  if (!/conceptual|provenance|evidence/i.test(contentText))
    errors.push("must define visual or claim evidence boundaries");
  for (const pattern of prohibitedPatterns) {
    if (pattern.test(contentText)) errors.push(`prohibited unsupported claim: ${pattern}`);
  }
  return {
    page,
    filePath: "",
    wordCount,
    errors,
  };
}
