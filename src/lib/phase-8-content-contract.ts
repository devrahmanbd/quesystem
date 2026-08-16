import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

export type Phase8Page = "documentation" | "resources";

export interface Phase8ValidationResult {
  page: Phase8Page;
  filePath: string;
  wordCount: number;
  errors: string[];
}

const files: Record<Phase8Page, string> = {
  documentation: path.join(ROOT, "docs/marketing-content/documentation.md"),
  resources: path.join(ROOT, "docs/marketing-content/resources.md"),
};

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

export function validatePhase8Page(page: Phase8Page): Phase8ValidationResult {
  const filePath = files[page];
  const content = fs.readFileSync(filePath, "utf8");
  const errors: string[] = [];
  const wordCount = words(content);

  if (wordCount < 4000) errors.push(`requires at least 4000 words; found ${wordCount}`);
  for (const term of requiredTerms[page]) {
    if (!content.toLowerCase().includes(term.toLowerCase()))
      errors.push(`missing required term: ${term}`);
  }
  for (const route of requiredRoutes) {
    if (!content.includes(`\`${route}\``)) errors.push(`missing internal route: ${route}`);
  }
  if (!/owner|ownership/i.test(content)) errors.push("must define ownership");
  if (!/review|version|current|archived/i.test(content))
    errors.push("must define maintenance or freshness state");
  if (!/conceptual|provenance|evidence/i.test(content))
    errors.push("must define visual or claim evidence boundaries");
  for (const pattern of prohibitedPatterns) {
    if (pattern.test(content)) errors.push(`prohibited unsupported claim: ${pattern}`);
  }

  return { page, filePath, wordCount, errors };
}

export function validateAllPhase8Pages(): Phase8ValidationResult[] {
  return (Object.keys(files) as Phase8Page[]).map(validatePhase8Page);
}

export function assertPhase8Content(): void {
  const results = validateAllPhase8Pages();
  const failures = results.flatMap((result) =>
    result.errors.map((error) => `${result.page}: ${error}`),
  );
  if (failures.length > 0)
    throw new Error(`Phase 8 content validation failed:\n${failures.join("\n")}`);
}
