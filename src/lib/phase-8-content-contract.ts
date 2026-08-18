import type { readFileSync } from "node:fs";
import type { join } from "node:path";

/**
 * Lazy requires keep `node:fs` / `node:path` / `process` out of the
 * client bundle entirely. They are only invoked on the server, where the
 * module graph is allowed to reach the filesystem.
 */
function nodeFs() {
  return typeof process !== "undefined" && process.versions?.node
    ? (require("node:fs") as { readFileSync: typeof readFileSync })
    : null;
}
function nodePath() {
  return typeof process !== "undefined" && process.versions?.node
    ? (require("node:path") as { join: typeof join })
    : null;
}

let _ROOT: string | null = null;
function root(): string {
  if (_ROOT) return _ROOT;
  _ROOT = typeof process !== "undefined" && process.versions?.node
    ? process.cwd()
    : "";
  return _ROOT;
}

export type Phase8Page = "documentation" | "resources";

export interface Phase8ValidationResult {
  page: Phase8Page;
  filePath: string;
  wordCount: number;
  errors: string[];
}

/**
 * Resolved lazily so the module scope stays free of `process`/`node:path`
 * in client bundles. File paths are only needed by the server-side build
 * gate (validateAllPhase8Pages / assertPhase8Content) and by the server
 * fallback inside validatePhase8Page; the component tree passes the
 * inlined markdown string directly and never touches this map.
 */
const files: Record<Phase8Page, string> = {
  documentation: "",
  resources: "",
};
function resolveFiles(): void {
  if (files.documentation) return;
  const p = nodePath();
  const r = root();
  if (!p || !r) return;
  files.documentation = p.join(r, "docs/marketing-content/documentation.md");
  files.resources = p.join(r, "docs/marketing-content/resources.md");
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

/**
 * Validate a Phase 8 page from its markdown source directly.
 *
 * The component tree runs on both server and client, so validation is
 * performed on the inlined markdown string rather than reading the file
 * from disk — this keeps `fs` and `process` out of the client bundle.
 */
export function validatePhase8Page(
  page: Phase8Page,
  content?: string,
): Phase8ValidationResult {
  const contentText = (() => {
    if (content !== undefined) return content;
    if (typeof process === "undefined" || !process.versions?.node) return "";
    resolveFiles();
    const f = nodeFs();
    return f && files[page] ? f.readFileSync(files[page], "utf8") : "";
  })();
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
    filePath: files[page],
    wordCount,
    errors,
  };
}

export function validateAllPhase8Pages(): Phase8ValidationResult[] {
  // Build-gate path: reads each file from disk via the server-only
  // contentText fallback inside validatePhase8Page.
  return (Object.keys(files) as Phase8Page[]).map((page) => validatePhase8Page(page));
}

export function assertPhase8Content(): void {
  const results = validateAllPhase8Pages();
  const failures = results.flatMap((result) =>
    result.errors.map((error) => `${result.page}: ${error}`),
  );
  if (failures.length > 0)
    throw new Error(`Phase 8 content validation failed:\n${failures.join("\n")}`);
}
