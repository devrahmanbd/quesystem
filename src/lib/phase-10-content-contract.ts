import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export const PHASE_10_PAGES = [
  { id: "contact", path: "docs/marketing-content/contact.md", minimumWords: 4000 },
  { id: "privacy", path: "docs/marketing-content/privacy.md", minimumWords: 4000 },
  { id: "terms", path: "docs/marketing-content/terms.md", minimumWords: 4000 },
  { id: "refund-policy", path: "docs/marketing-content/refund-policy.md", minimumWords: 4000 },
  { id: "security", path: "docs/marketing-content/security.md", minimumWords: 4000 },
] as const;

const REQUIRED_MARKERS: Record<(typeof PHASE_10_PAGES)[number]["id"], string[]> = {
  contact: [
    "# Contact QUE",
    "Contact FAQ",
    "consent",
    "rate-limit",
    "/legal/privacy",
    "/refund-policy",
    "/security",
    "reduced-motion",
    "effective date",
  ],
  privacy: [
    "# QUE Privacy Notice",
    "Privacy FAQ",
    "consent",
    "retention",
    "providers",
    "self-hosting",
    "/contact",
    "/security",
  ],
  terms: [
    "# QUE Terms of Service",
    "Terms FAQ",
    "acceptable use",
    "tenant",
    "availability",
    "intellectual property",
    "suspension",
    "/refund-policy",
  ],
  "refund-policy": [
    "# QUE Refund Policy",
    "Refund FAQ",
    "legal-review",
    "operative agreement",
    "payment-provider",
    "cancellation",
    "/contact",
  ],
  security: [
    "# QUE Security Trust Surface",
    "Security FAQ",
    "responsible disclosure",
    "credential",
    "tenant",
    "self-hosting",
    "incident",
    "/contact",
  ],
};

const UNSUPPORTED = [
  /we guarantee/i,
  /guaranteed (?:refund|response|security|outcome)/i,
  /zero downtime/i,
  /never miss/i,
  /save \d+%/i,
  /certified compliant/i,
];

export type Phase10PageId = (typeof PHASE_10_PAGES)[number]["id"];
export type Phase10Result = { id: string; wordCount: number; ok: boolean; errors: string[] };

export function validatePhase10Page(id: Phase10PageId, content: string): Phase10Result {
  const page = PHASE_10_PAGES.find((candidate) => candidate.id === id);
  if (!page) return { id, wordCount: 0, ok: false, errors: [`Unknown Phase 10 page: ${id}`] };
  const errors: string[] = [];
  const wordCount = content.trim().split(/\s+/).filter(Boolean).length;
  if (wordCount < page.minimumWords)
    errors.push(`${id} requires at least ${page.minimumWords} words; found ${wordCount}.`);
  for (const marker of REQUIRED_MARKERS[id]) {
    if (!content.toLowerCase().includes(marker.toLowerCase()))
      errors.push(`${id} is missing required marker: ${marker}.`);
  }
  for (const pattern of UNSUPPORTED) {
    if (pattern.test(content)) errors.push(`${id} contains unsupported assertion: ${pattern}.`);
  }
  if (!/## .*FAQ/i.test(content)) errors.push(`${id} must contain an FAQ section.`);
  if (!/review|approval|effective date|legal-review/i.test(content))
    errors.push(`${id} must describe review or approval state.`);
  if (!/effective date/i.test(content)) errors.push(`${id} must publish an effective date marker.`);
  return { id, wordCount, ok: errors.length === 0, errors };
}

export function readPhase10Page(id: Phase10PageId): string {
  const page = PHASE_10_PAGES.find((candidate) => candidate.id === id);
  if (!page) throw new Error(`Unknown Phase 10 page: ${id}`);
  return readFileSync(resolve(process.cwd(), page.path), "utf8");
}

export function validateAllPhase10Pages(): Phase10Result[] {
  return PHASE_10_PAGES.map((page) => validatePhase10Page(page.id, readPhase10Page(page.id)));
}

export function assertValidPhase10Pages(): void {
  const failures = validateAllPhase10Pages().filter((result) => !result.ok);
  if (failures.length > 0) throw new Error(failures.flatMap((result) => result.errors).join("\n"));
}
