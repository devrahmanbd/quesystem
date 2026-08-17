import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PHASE_11_PUBLIC_ROUTES, validateSchemaCandidates } from "@/lib/phase-11-foundations";
import { validatePhase10Page } from "@/lib/phase-10-content-contract";
import { validatePhase12Evidence } from "@/lib/phase-12-evidence";

const PHASE_10_PAGES = [
  { id: "contact", path: "docs/marketing-content/contact.md" },
  { id: "privacy", path: "docs/marketing-content/privacy.md" },
  { id: "terms", path: "docs/marketing-content/terms.md" },
  { id: "refund-policy", path: "docs/marketing-content/refund-policy.md" },
  { id: "security", path: "docs/marketing-content/security.md" },
] as const;

export type ReleaseCheck = {
  id: string;
  category: "content" | "seo" | "schema" | "privacy" | "lead" | "legal" | "integration";
  status: "pass" | "block" | "review";
  detail: string;
};

export type ReleaseGateResult = {
  ready: boolean;
  checks: ReleaseCheck[];
  blockers: string[];
  reviewItems: string[];
};

const REQUIRED_INTEGRATIONS = [
  ["route-heads", "Route-level metadata must consume the Phase 11 page contract."],
  ["json-ld", "Rendered JSON-LD must be verified against visible page evidence."],
  ["sitemap-robots", "Sitemap and robots output must be verified against the public inventory."],
  ["consent-manager", "Optional analytics must remain consent-gated in the live surface."],
  [
    "lead-endpoint",
    "Production lead endpoint must enforce validation, rate limiting, and duplicate handling.",
  ],
  [
    "web-vitals",
    "Real Web Vitals collection must be connected to the self-hosted observability path.",
  ],
  ["a11y-e2e", "Representative public routes must pass automated accessibility checks."],
  ["security-e2e", "Security and tenant-isolation suites must pass for the release candidate."],
] as const;

function check(
  id: string,
  category: ReleaseCheck["category"],
  status: ReleaseCheck["status"],
  detail: string,
): ReleaseCheck {
  return { id, category, status, detail };
}

export function runPhase12ReleaseGate(root = process.cwd()): ReleaseGateResult {
  const checks: ReleaseCheck[] = [];
  const blockers: string[] = [];
  const reviewItems: string[] = [];

  const evidencePath = resolve(root, "docs/release-evidence/phase-12.json");
  let evidenceResult: ReturnType<typeof validatePhase12Evidence>;
  try {
    const evidence = JSON.parse(readFileSync(evidencePath, "utf8")) as unknown;
    evidenceResult = validatePhase12Evidence(evidence);
  } catch {
    evidenceResult = {
      ok: false,
      errors: ["Release evidence file is missing or invalid JSON."],
      blockers: ["Phase 12 release evidence is unavailable."],
    };
  }
  checks.push(
    check(
      "release-evidence",
      "integration",
      evidenceResult.ok ? "pass" : evidenceResult.blockers.length ? "block" : "review",
      evidenceResult.ok
        ? "Release evidence manifest is complete."
        : [...evidenceResult.errors, ...evidenceResult.blockers].join(" "),
    ),
  );
  blockers.push(...evidenceResult.blockers);
  reviewItems.push(...evidenceResult.errors);

  const missingPages = PHASE_10_PAGES.filter((page) => !existsSync(resolve(root, page.path)));
  checks.push(
    check(
      "content-artifacts",
      "content",
      missingPages.length ? "block" : "pass",
      missingPages.length
        ? `Missing: ${missingPages.map((page) => page.path).join(", ")}`
        : "All Phase 10 policy and contact artifacts exist.",
    ),
  );
  if (missingPages.length) blockers.push("Required Phase 10 content artifacts are missing.");

  const invalidPolicyPages = PHASE_10_PAGES.filter((page) => {
    const content = readFileSync(resolve(root, page.path), "utf8");
    return !validatePhase10Page(page.id, content).ok;
  });
  checks.push(
    check(
      "policy-content-contract",
      "content",
      invalidPolicyPages.length ? "block" : "pass",
      invalidPolicyPages.length
        ? `Invalid: ${invalidPolicyPages.map((page) => page.id).join(", ")}`
        : "Contact, Privacy, Terms, Refund Policy, and Security pass their content contracts.",
    ),
  );
  if (invalidPolicyPages.length) blockers.push("Policy and contact content contract failed.");

  checks.push(
    check(
      "public-route-inventory",
      "seo",
      PHASE_11_PUBLIC_ROUTES.length === 16 ? "pass" : "block",
      `${PHASE_11_PUBLIC_ROUTES.length} public routes are governed by the Phase 11 inventory.`,
    ),
  );
  if (PHASE_11_PUBLIC_ROUTES.length !== 16) blockers.push("Public route inventory is incomplete.");

  const schemaResult = validateSchemaCandidates(["WebPage", "FAQPage"]);
  checks.push(
    check(
      "schema-safety",
      "schema",
      schemaResult.ok ? "pass" : "block",
      schemaResult.ok ? "Schema candidates are allowlisted." : schemaResult.errors.join(" "),
    ),
  );
  if (!schemaResult.ok) blockers.push("Schema safety validation failed.");

  checks.push(
    check(
      "legal-publication",
      "legal",
      "review",
      "Legal, Finance, Privacy, Security, Product, Support, and Operations approvals remain required before publication.",
    ),
  );
  reviewItems.push(
    "Obtain named stakeholder approval for policy, commercial, privacy, security, and monitored-contact claims.",
  );

  for (const [id, detail] of REQUIRED_INTEGRATIONS) {
    checks.push(
      check(
        id,
        id === "consent-manager" ? "privacy" : id === "lead-endpoint" ? "lead" : "integration",
        "review",
        detail,
      ),
    );
    reviewItems.push(detail);
  }

  return {
    ready: blockers.length === 0 && reviewItems.length === 0,
    checks,
    blockers,
    reviewItems,
  };
}

export function assertPhase12ReleaseReady(root = process.cwd()): void {
  const result = runPhase12ReleaseGate(root);
  if (!result.ready) throw new Error([...result.blockers, ...result.reviewItems].join("\n"));
}
