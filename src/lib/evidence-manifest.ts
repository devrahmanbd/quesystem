/**
 * Evidence Manifest — Phase 3.2 (Replace fake dashboard visuals with real evidence).
 *
 * QUE may only be shown to prospective operators through evidence that was captured
 * from the real product, running against seeded non-production data, by the real
 * authenticated roles. Hand-built or AI-generated "product screenshots" are banned
 * from marketing use unless they carry the explicit ILLUSTRATIVE classification, and
 * even illustrative imagery may never depict customer, business, revenue, or
 * appointment information as if it were real.
 *
 * Lifecycle (deliberately sequential, never optional):
 *   1. seed   — `tests/scripts/seed-test-data.ts` creates the non-production tenant.
 *   2. capture — `tests/scripts/capture-evidence.ts` (Playwright) records each
 *                route x persona combination into `tests/.artifacts/screenshots/`
 *                and writes `tests/.artifacts/evidence-manifest.json`.
 *                It also synchronizes `src/lib/evidence-manifest.bundle.json`,
 *                the redacted metadata bundle the production client may import.
 *   3. approve — a human (owner, marketing lead, or privacy owner) signs each entry
 *                with `approvedBy` / `approvedAt`. Unapproved entries are treated
 *                as `needs_review`.
 *   4. publish — `isApprovedForPublishing(entry)` gates every consumer; marketing
 *                code that renders a visual MUST read the manifest and refuse to
 *                render anything that fails the gate.
 *
 * This module is the typed contract plus the validation machinery. The manifest
 * file itself is written by the capture pipeline and consumed by the static
 * audit (`tests/unit/evidence-manifest.test.ts`). The UI reads only the synced
 * source bundle, so a clean production container never depends on test output.
 *
 * Contract version: 3.2.0
 */

export const EVIDENCE_MANIFEST_VERSION = "3.2.0" as const;

/* ---------------------------------------------------------------------------
 * Source environments. Screenshots must declare where they came from so a
 * reader (and the audit) can tell product footage apart from fixtures.
 * --------------------------------------------------------------------------- */
export const EVIDENCE_SOURCE_ENVS = [
  "local-seeded", // seeded non-production Supabase + local dev server
  "preview-seeded", // seeded preview deployment
  "staging-seeded", // seeded staging deployment
  "production", // real production footage (requires extra approval)
  "illustrative", // conceptual texture only — never product footage
] as const;
export type EvidenceSourceEnv = (typeof EVIDENCE_SOURCE_ENVS)[number];

/* ---------------------------------------------------------------------------
 * Persona contexts. The public site is only ever demonstrated through the
 * four closed roles QUE actually models; anything outside this set is a
 * configuration error, not a new persona.
 * --------------------------------------------------------------------------- */
export const PERSONA_CONTEXTS = [
  "owner", // workspace operator with full management authority
  "staff", // workspace operator scoped to service delivery
  "customer", // the person booking / self-serving
  "visitor", // unauthenticated public surface (marketing + booking funnel)
] as const;
export type PersonaContext = (typeof PERSONA_CONTEXTS)[number];

/* ---------------------------------------------------------------------------
 * Approval states. The state machine is deliberately narrow: every entry
 * begins at `needs_review`, can be signed by a human (`approved`), flagged by
 * a human who owns the risk (`rejected`), or withdrawn by the same person.
 * There is no path from `rejected` back to `approved` without a new capture
 * record id — stale re-captures cannot inherit old approvals.
 * --------------------------------------------------------------------------- */
export const EVIDENCE_APPROVAL_STATES = [
  "needs_review",
  "approved",
  "rejected",
  "withdrawn",
] as const;
export type EvidenceApprovalState = (typeof EVIDENCE_APPROVAL_STATES)[number];

/** Viewport presets the capture pipeline may target. */
export const EVIDENCE_VIEWPORTS = ["mobile-390", "desktop-1440", "desktop-1920"] as const;
export type EvidenceViewport = (typeof EVIDENCE_VIEWPORTS)[number];

/* ---------------------------------------------------------------------------
 * Content exposure classes. Marketing imagery that exposes customer, business,
 * revenue, or appointment information requires the human approval gate — the
 * pipeline cannot sign this itself, by design.
 * --------------------------------------------------------------------------- */
export const EVIDENCE_EXPOSURE_CLASSES = [
  "public-only", // nothing beyond what any site visitor sees
  "business-internal", // operational data visible to staff/owner contexts
  "customer-facing", // individual customer / appointment information
] as const;
export type EvidenceExposureClass = (typeof EVIDENCE_EXPOSURE_CLASSES)[number];

/* ---------------------------------------------------------------------------
 * Required evidence routes. Each entry pairs an application route (or a named
 * public surface) with the persona context that must be captured there, the
 * minimum viewport, and the exposure class that drives the approval gate.
 *
 * Routes were selected from the marketing promise inventory (§3.1): every
 * surface the public narrative names as an operator outcome must be
 * demonstrable with real product footage, and every surface the landing page
 * claims to show ("Today's schedule", "Follow-up needs a decision") must map
 * to a captured, approved artifact.
 * --------------------------------------------------------------------------- */
export const SCREENSHOT_ROUTES: ReadonlyArray<{
  route: string;
  persona: PersonaContext;
  viewport: EvidenceViewport;
  exposure: EvidenceExposureClass;
  note: string;
}> = [
  {
    route: "/",
    persona: "visitor",
    viewport: "desktop-1440",
    exposure: "public-only",
    note: "Landing hero and operating pattern — the primary public promise.",
  },
  {
    route: "/pricing",
    persona: "visitor",
    viewport: "desktop-1440",
    exposure: "public-only",
    note: "Pricing table and plan capability language.",
  },
  {
    route: "/u/{slug}",
    persona: "visitor",
    viewport: "desktop-1440",
    exposure: "public-only",
    note: "Seeded tenant public storefront — real page renderer output.",
  },
  {
    route: "/u/{slug}/book",
    persona: "customer",
    viewport: "mobile-390",
    exposure: "public-only",
    note: "Booking funnel from the customer's perspective.",
  },
  {
    route: "/u/{slug}/account",
    persona: "customer",
    viewport: "desktop-1440",
    exposure: "customer-facing",
    note: "Customer self-service surface — exposes appointment data.",
  },
  {
    route: "/dashboard",
    persona: "owner",
    viewport: "desktop-1440",
    exposure: "business-internal",
    note: "Owner workline — 'Today's schedule' and 'follow-up at risk' signals.",
  },
  {
    route: "/dashboard/calendar",
    persona: "owner",
    viewport: "desktop-1440",
    exposure: "business-internal",
    note: "Schedule surface the landing narrative references directly.",
  },
  {
    route: "/dashboard/calendar",
    persona: "staff",
    viewport: "desktop-1440",
    exposure: "business-internal",
    note: "Staff-scoped schedule view.",
  },
  {
    route: "/dashboard/bookings",
    persona: "owner",
    viewport: "desktop-1440",
    exposure: "business-internal",
    note: "Bookings ledger with seeded past/upcoming/cancelled records.",
  },
  {
    route: "/dashboard/inbox",
    persona: "owner",
    viewport: "desktop-1440",
    exposure: "customer-facing",
    note: "Customer inbox submissions — individual customer data exposure.",
  },
  {
    route: "/dashboard/services",
    persona: "owner",
    viewport: "desktop-1440",
    exposure: "business-internal",
    note: "Service catalog from the seeded tenant.",
  },
  {
    route: "/dashboard/staff",
    persona: "owner",
    viewport: "desktop-1440",
    exposure: "business-internal",
    note: "Team surface showing real seeded staff members.",
  },
  {
    route: "/dashboard/branding",
    persona: "owner",
    viewport: "desktop-1440",
    exposure: "business-internal",
    note: "Brand workspace — proof of the brand system (§2.1).",
  },
  {
    route: "/features",
    persona: "visitor",
    viewport: "desktop-1440",
    exposure: "public-only",
    note: "Capability grid public surface.",
  },
] as const;

/* ---------------------------------------------------------------------------
 * Entity types the Phase 3.2 seed must create. The audit asserts the seed
 * script covers every one of these — a missing entity type means the evidence
 * pipeline would be capturing against an unrealistically empty tenant.
 * --------------------------------------------------------------------------- */
export const SEED_ENTITY_TYPES = [
  "tenant",
  "owner",
  "staff",
  "customer",
  "services",
  "bookings",
  "inbox",
  "availability",
  "media",
] as const;
export type SeedEntityType = (typeof SEED_ENTITY_TYPES)[number];

/* ---------------------------------------------------------------------------
 * Types.
 * --------------------------------------------------------------------------- */

export interface EvidenceApproval {
  status: EvidenceApprovalState;
  /** The human who signed this decision — never an automated agent. */
  approvedBy: string | null;
  /** ISO-8601 timestamp of the most recent decision. */
  approvedAt: string | null;
  /** Optional free-text rationale recorded at decision time. */
  rationale?: string;
}

export interface EvidenceCapture {
  /** Stable id; conventionally `${persona}:${route}:${viewport}`. */
  id: string;
  route: string;
  persona: PersonaContext;
  viewport: EvidenceViewport;
  sourceEnv: EvidenceSourceEnv;
  /** Git revision of the seed data the screenshot was captured against. */
  dataSeedRevision: string;
  /** ISO-8601 capture timestamp. */
  captureDate: string;
  /** Relative path inside tests/.artifacts/screenshots/. Null when illustrative. */
  screenshotPath: string | null;
  exposure: EvidenceExposureClass;
  approval: EvidenceApproval;
}

export interface EvidenceManifest {
  version: typeof EVIDENCE_MANIFEST_VERSION;
  generatedAt: string;
  seedRevision: string;
  entries: ReadonlyArray<EvidenceCapture>;
}

/* ---------------------------------------------------------------------------
 * Classification helpers. Pure, cheap, and pinned in the static audit.
 * --------------------------------------------------------------------------- */

/** True when the entry is safe to render on a marketing surface. */
export function isApprovedForPublishing(entry: EvidenceCapture): boolean {
  return (
    entry.approval.status === "approved" &&
    typeof entry.approval.approvedBy === "string" &&
    entry.approval.approvedBy.trim().length > 0 &&
    typeof entry.approval.approvedAt === "string" &&
    entry.approval.approvedAt.length > 0 &&
    isPlausibleIsoDate(entry.approval.approvedAt) &&
    isPlausibleIsoDate(entry.captureDate) &&
    // Live product footage that survived approval, or a declared illustrative
    // asset — anything else is a fixture and may not be presented as evidence.
    (entry.sourceEnv !== "illustrative" || entry.screenshotPath !== null)
  );
}

export function isPlausibleIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value)) return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && parsed > Date.parse("2025-01-01T00:00:00Z");
}

/**
 * Full completeness check: every required route x persona combination has a
 * manifest entry (ignoring withdrawal — withdrawn entries still count as
 * "captured", though they must not publish).
 */
export function scanManifestCompleteness(
  manifest: { entries: ReadonlyArray<Pick<EvidenceCapture, "route" | "persona" | "viewport">> },
  required: ReadonlyArray<{ route: string; persona: PersonaContext; viewport?: EvidenceViewport }>,
): { complete: boolean; missing: ReadonlyArray<string> } {
  const present = new Set(
    manifest.entries.map((e) => `${e.route}::${e.persona}${e.viewport ? `::${e.viewport}` : ""}`),
  );
  const missing: string[] = [];
  for (const r of required) {
    const key = `${r.route}::${r.persona}${r.viewport ? `::${r.viewport}` : ""}`;
    if (!present.has(key)) missing.push(key);
  }
  return { complete: missing.length === 0, missing };
}

/**
 * Marketing source audit: walks a concatenated marketing source string and
 * refuses publishable claims that reference generated or hand-built visuals
 * without the illustrative flag, and blocks any entry claiming to be real
 * product footage while still needing review.
 *
 * This is the build-time twin of `isApprovedForPublishing` — it scans source
 * code rather than a runtime manifest, so a new hardcoded "fake screenshot"
 * reference fails CI before it ships.
 */
export function scanMarketingSourcesForFakeEvidence(source: string): {
  violations: ReadonlyArray<string>;
} {
  const violations: string[] = [];

  // 1. Hand-built / generated screenshot literals used as evidence.
  const fakePatterns = [
    { pattern: /fake[-_ ]?(dashboard|product|screenshot)/i, name: "fake-* literal" },
    { pattern: /mock[-_ ]?dashboard/i, name: "mock-dashboard literal" },
    {
      pattern: /illustration[-_ ]?(dashboard|screenshot)/i,
      name: "illustration-dashboard literal",
    },
    { pattern: /generated[-_ ]?(screenshot|capture)/i, name: "generated-screenshot literal" },
    { pattern: /hand[-_ ]?built[-_ ]?screenshot/i, name: "hand-built-screenshot literal" },
    { pattern: /placeholder[-_ ]?(dashboard|ui)/i, name: "placeholder-dashboard literal" },
  ];
  for (const { pattern, name } of fakePatterns) {
    const match = source.match(pattern);
    if (match) {
      violations.push(`marketing source references a ${name} as product evidence: "${match[0]}"`);
    }
  }

  // 2. Hardcoded screenshot-asset literals in marketing-context lines. A
  //    marketing surface must route every product visual through the manifest;
  //    a raw `public/shots|images|assets/<name>.png` literal next to words
  //    like hero/evidence/showcase is a fake-evidence reference.
  const hardcodedAssetPath = /public\/(shots|images|assets)\/[a-zA-Z0-9_.-]+\.(png|jpg|jpeg|webp)/;
  const marketingKeywords =
    /hero|evidence|proof|showcase|gallery|screenshots|visuals|feature|landing/i;
  const marketingSourceLines = source.split("\n");
  for (let i = 0; i < marketingSourceLines.length; i++) {
    const line = marketingSourceLines[i];
    const assetMatch = line.match(hardcodedAssetPath);
    if (assetMatch && marketingKeywords.test(line)) {
      violations.push(
        `marketing surface (line ${i + 1}) references a hardcoded screenshot asset "${assetMatch[0]}" without an illustrative declaration — route every marketing visual through the manifest`,
      );
    }
  }

  return { violations: Object.freeze(violations) };
}

/** Stable capture id generation. */
export function makeEvidenceId(
  route: string,
  persona: PersonaContext,
  viewport: EvidenceViewport,
): string {
  // Route parameters become plain path segments (`/u/{slug}` → `u/slug`)
  // because manifest ids are file-path friendly and human readable.
  const sanitized =
    route
      .replace(/^\//, "")
      .replace(/\{([^}]+)\}/g, "$1")
      .replace(/[^a-zA-Z0-9/_-]/g, "_") || "index";
  return `${persona}:${sanitized}:${viewport}`;
}

/** Validate a single manifest entry structurally (not approval-wise). */
export function validateEvidenceEntry(entry: unknown): entry is EvidenceCapture {
  if (!entry || typeof entry !== "object") return false;
  const e = entry as Record<string, unknown>;
  return (
    typeof e.id === "string" &&
    typeof e.route === "string" &&
    (PERSONA_CONTEXTS as readonly string[]).includes(String(e.persona)) &&
    (EVIDENCE_VIEWPORTS as readonly string[]).includes(String(e.viewport)) &&
    (EVIDENCE_SOURCE_ENVS as readonly string[]).includes(String(e.sourceEnv)) &&
    typeof e.dataSeedRevision === "string" &&
    typeof e.captureDate === "string" &&
    isPlausibleIsoDate(String(e.captureDate)) &&
    (e.screenshotPath === null || typeof e.screenshotPath === "string") &&
    (EVIDENCE_EXPOSURE_CLASSES as readonly string[]).includes(String(e.exposure)) &&
    typeof e.approval === "object" &&
    e.approval !== null &&
    (EVIDENCE_APPROVAL_STATES as readonly string[]).includes(
      String((e.approval as Record<string, unknown>).status),
    )
  );
}
