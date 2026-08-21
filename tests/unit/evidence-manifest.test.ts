/**
 * Phase 3.2 — Evidence manifest static audit.
 *
 * Mirrors the Phase 2.1 / 3.1 audit pattern: pure, no browser, no build.
 * It mechanically verifies that the evidence contract declared in
 * `src/lib/evidence-manifest.ts` (version 3.2.0) is honored by:
 *
 *   1. the manifest file the capture pipeline writes
 *      (`tests/.artifacts/evidence-manifest.json`);
 *   2. the seed script that creates the non-production evidence tenant
 *      (`tests/scripts/seed-test-data.ts`);
 *   3. the marketing surfaces that may render product visuals
 *      (no hand-built or generated "fake screenshots" referenced as evidence);
 *   4. the approval gate (nothing unapproved is publishable; nothing can be
 *      published without a human signer).
 *
 * The audit rejects the exact behaviors §3.2 bans:
 *   - fake / mock / hand-built / generated screenshots presented as product
 *     capability evidence;
 *   - unapproved business, customer, or appointment data in marketing
 *     imagery;
 *   - a manifest that does not cover every required route x persona
 *     combination;
 *   - a seed script that does not cover every required entity type.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  EVIDENCE_APPROVAL_STATES,
  EVIDENCE_MANIFEST_VERSION,
  PERSONA_CONTEXTS,
  SCREENSHOT_ROUTES,
  SEED_ENTITY_TYPES,
  isApprovedForPublishing,
  makeEvidenceId,
  scanManifestCompleteness,
  scanMarketingSourcesForFakeEvidence,
  validateEvidenceEntry,
  type EvidenceCapture,
} from "../../src/lib/evidence-manifest";
import {
  classifyEvidence as classifyBadge,
  findEvidenceEntry,
  type BadgeRender,
} from "../../src/lib/evidence-badge.helpers";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const MANIFEST_PATH = resolve(ROOT, "tests/.artifacts/evidence-manifest.json");
const BUNDLED_MANIFEST_PATH = resolve(ROOT, "src/lib/evidence-manifest.bundle.json");
const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) as {
  version: string;
  generatedAt: string;
  seedRevision: string;
  entries: EvidenceCapture[];
};
const bundledManifest = JSON.parse(readFileSync(BUNDLED_MANIFEST_PATH, "utf8")) as typeof manifest;
const SEED_SOURCE = readFileSync(resolve(ROOT, "tests/scripts/seed-test-data.ts"), "utf8");

function readMarketingSources(): { path: string; source: string }[] {
  const files = [
    "src/routes/index.tsx",
    "src/routes/features.tsx",
    "src/routes/pricing.tsx",
    "src/components/marketing-page.tsx",
    "src/components/evidence-badge.tsx",
  ];
  const out: { path: string; source: string }[] = [];
  for (const f of files) {
    out.push({ path: f, source: readFileSync(resolve(ROOT, f), "utf8") });
  }
  return out;
}

/* ---------------------------------------------------------------------------
 * Contract integrity.
 * --------------------------------------------------------------------------- */
describe("Evidence manifest contract integrity (3.2.0)", () => {
  it("declares contract version 3.2.0", () => {
    expect(EVIDENCE_MANIFEST_VERSION).toBe("3.2.0");
  });

  it("exposes a non-empty closed route inventory", () => {
    expect(SCREENSHOT_ROUTES.length).toBeGreaterThan(0);
    for (const r of SCREENSHOT_ROUTES) {
      expect(r.route.length).toBeGreaterThan(0);
      expect(PERSONA_CONTEXTS).toContain(r.persona);
    }
  });

  it("keeps persona contexts a closed set of exactly four roles", () => {
    expect(PERSONA_CONTEXTS).toEqual(["owner", "staff", "customer", "visitor"]);
  });

  it("keeps approval states a closed set of four states", () => {
    expect(EVIDENCE_APPROVAL_STATES).toEqual(["needs_review", "approved", "rejected", "withdrawn"]);
  });

  it("covers every required entity type in the seed script source", () => {
    for (const entity of SEED_ENTITY_TYPES) {
      // Each entity type must appear as a targeted table/operation in the
      // seed script — a bare comment mention is not enough.
      const patterns: Record<string, RegExp> = {
        tenant: /companies/,
        owner: /owner_id|ensureRole\(owner/,
        staff: /company_members|staffId/,
        customer: /customerEmail|customerId/,
        services: /from\("services"\)/,
        bookings: /from\("bookings"\)/,
        inbox: /from\("inbox"\)/,
        availability: /from\("availability"\)/,
        media: /from\("media"\)/,
      };
      expect(SEED_SOURCE).toMatch(
        patterns[entity] ?? new RegExp(entity),
        `seed script must exercise entity type "${entity}"`,
      );
    }
  });

  it("creates the dedicated que-demo evidence tenant", () => {
    expect(SEED_SOURCE).toContain(`slug: "que-demo"`);
    expect(SEED_SOURCE).toContain(`name: "Que Demo Studio"`);
  });
});

/* ---------------------------------------------------------------------------
 * Manifest completeness.
 * --------------------------------------------------------------------------- */
describe("Evidence manifest completeness", () => {
  it("matches the declared contract version", () => {
    expect(manifest.version).toBe(EVIDENCE_MANIFEST_VERSION);
  });

  it("covers every required route x persona combination", () => {
    const check = scanManifestCompleteness(manifest, SCREENSHOT_ROUTES);
    expect(check.complete, `missing: ${check.missing.join(", ")}`).toBe(true);
    expect(check.missing.length).toBe(0);
  });

  it("has a plausible manifest timestamp", () => {
    expect(new Date(manifest.generatedAt).getTime()).toBeGreaterThan(
      Date.parse("2025-01-01T00:00:00Z"),
    );
  });

  it("records a seed revision for provenance", () => {
    expect(typeof manifest.seedRevision).toBe("string");
    expect(manifest.seedRevision.length).toBeGreaterThan(0);
  });

  it("validates every entry structurally", () => {
    for (const entry of manifest.entries) {
      expect(validateEvidenceEntry(entry), `entry failed: ${entry.id}`).toBe(true);
    }
  });

  it("assigns stable conventional ids (persona:route:viewport)", () => {
    for (const entry of manifest.entries) {
      expect(entry.id).toBe(makeEvidenceId(entry.route, entry.persona, entry.viewport));
    }
  });
});

/* ---------------------------------------------------------------------------
 * Approval gate.
 * --------------------------------------------------------------------------- */
describe("Evidence approval gate", () => {
  it("emits every entry as needs_review by default", () => {
    for (const entry of manifest.entries) {
      expect(entry.approval.status).toBe("needs_review");
    }
  });

  it("refuses publish for every needs_review entry", () => {
    for (const entry of manifest.entries) {
      expect(isApprovedForPublishing(entry), `should not publish: ${entry.id}`).toBe(false);
    }
  });

  it("publishes a fully approved entry", () => {
    const approved: EvidenceCapture = {
      id: "owner:dashboard:desktop-1440",
      route: "/dashboard",
      persona: "owner",
      viewport: "desktop-1440",
      sourceEnv: "local-seeded",
      dataSeedRevision: "seed:que-demo",
      captureDate: "2026-08-15T10:00:00.000Z",
      screenshotPath: "screenshots/owner/owner--dashboard--desktop-1440.png",
      exposure: "business-internal",
      approval: {
        status: "approved",
        approvedBy: "marketing-lead@que.dev",
        approvedAt: "2026-08-15T12:00:00.000Z",
      },
    };
    expect(isApprovedForPublishing(approved)).toBe(true);
  });

  it("refuses publish when the approval lacks a human signer", () => {
    const autoApproved: EvidenceCapture = {
      id: "owner:dashboard:desktop-1440",
      route: "/dashboard",
      persona: "owner",
      viewport: "desktop-1440",
      sourceEnv: "local-seeded",
      dataSeedRevision: "seed:que-demo",
      captureDate: "2026-08-15T10:00:00.000Z",
      screenshotPath: "screenshots/owner/owner--dashboard--desktop-1440.png",
      exposure: "business-internal",
      approval: { status: "approved", approvedBy: null, approvedAt: "2026-08-15T12:00:00.000Z" },
    };
    expect(isApprovedForPublishing(autoApproved)).toBe(false);
  });

  it("refuses publish for rejected and withdrawn entries", () => {
    for (const state of ["rejected", "withdrawn"] as const) {
      const entry: EvidenceCapture = {
        id: "owner:dashboard:desktop-1440",
        route: "/dashboard",
        persona: "owner",
        viewport: "desktop-1440",
        sourceEnv: "local-seeded",
        dataSeedRevision: "seed:que-demo",
        captureDate: "2026-08-15T10:00:00.000Z",
        screenshotPath: "screenshots/owner/owner--dashboard--desktop-1440.png",
        exposure: "business-internal",
        approval: {
          status: state,
          approvedBy: "marketing-lead@que.dev",
          approvedAt: "2026-08-15T12:00:00.000Z",
        },
      };
      expect(isApprovedForPublishing(entry), `state ${state} must not publish`).toBe(false);
    }
  });

  it("requires customer-facing exposures to carry explicit approval", () => {
    const customerFacing = manifest.entries.filter((e) => e.exposure === "customer-facing");
    expect(customerFacing.length).toBeGreaterThan(0);
    for (const entry of customerFacing) {
      expect(isApprovedForPublishing(entry)).toBe(false);
    }
  });
});

/* ---------------------------------------------------------------------------
 * Fake-screenshot ban — scanning marketing sources.
 * --------------------------------------------------------------------------- */
describe("Marketing source scan rejects fake evidence", () => {
  it("rejects fake-dashboard literals as evidence references", () => {
    const source = 'const img = "/assets/fake-dashboard.png";';
    const result = scanMarketingSourcesForFakeEvidence(source);
    expect(result.violations.length).toBeGreaterThan(0);
    expect(result.violations[0]).toContain("fake-* literal");
  });

  it("rejects mock-dashboard literals", () => {
    const result = scanMarketingSourcesForFakeEvidence("show(<MockDashboard />)");
    expect(result.violations.some((v) => v.includes("mock-dashboard"))).toBe(true);
  });

  it("rejects generated-screenshot literals", () => {
    const result = scanMarketingSourcesForFakeEvidence('img src="generated-screenshot.png"');
    expect(result.violations.some((v) => v.includes("generated-screenshot"))).toBe(true);
  });

  it("rejects hand-built-screenshot literals", () => {
    const result = scanMarketingSourcesForFakeEvidence('evidence="hand-built-screenshot"');
    expect(result.violations.some((v) => v.includes("hand-built-screenshot"))).toBe(true);
  });

  it("rejects hardcoded marketing screenshot assets without manifest routing", () => {
    const source = '// Hero evidence image\nconst heroShot = "public/shots/dashboard-hero.png";';
    const result = scanMarketingSourcesForFakeEvidence(source);
    expect(result.violations.some((v) => v.includes("hardcoded screenshot asset"))).toBe(true);
  });

  it("allows illustrative assets to be declared", () => {
    // An illustrative declaration alone is not a violation — the ban targets
    // fake evidence presented as capability.
    const source = '// Illustrative aurora texture\nconst aurora = "public/images/aurora.png";';
    const result = scanMarketingSourcesForFakeEvidence(source);
    const fakeRelated = result.violations.filter((v) =>
      /fake|mock|generated|hand-built|hardcoded/.test(v),
    );
    expect(fakeRelated.length).toBe(0);
  });

  it("finds no fake-evidence violations in the current marketing sources", () => {
    for (const { path, source } of readMarketingSources()) {
      const result = scanMarketingSourcesForFakeEvidence(source);
      const fakeRelated = result.violations.filter((v) =>
        /fake|mock dashboard|generated|hand-built|hardcoded/.test(v),
      );
      expect(
        fakeRelated.length,
        `${path} contains fake-evidence references: ${fakeRelated.join("; ")}`,
      ).toBe(0);
    }
  });
});

/* ---------------------------------------------------------------------------
 * Badge classification policy (component unit-level, pure derivation).
 * --------------------------------------------------------------------------- */
describe("EvidenceBadge classification policy", () => {
  it("refuses a visual with no manifest entry", () => {
    const badge: BadgeRender = classifyBadge(null);
    expect(badge.state).toBe("no_record");
    expect(badge.tone).toBe("refused");
  });

  it("marks illustrative source env as illustrative", () => {
    const entry: EvidenceCapture = {
      id: "visitor:index:desktop-1440",
      route: "/",
      persona: "visitor",
      viewport: "desktop-1440",
      sourceEnv: "illustrative",
      dataSeedRevision: "seed:que-demo",
      captureDate: "2026-08-15T10:00:00.000Z",
      screenshotPath: "screenshots/illustrative-aurora.png",
      exposure: "public-only",
      approval: {
        status: "approved",
        approvedBy: "marketing-lead@que.dev",
        approvedAt: "2026-08-15T12:00:00.000Z",
      },
    };
    const badge = classifyBadge(entry);
    expect(badge.state).toBe("illustrative");
    // Illustrative assets must never impersonate approved captures.
    expect(isApprovedForPublishing(entry)).toBe(true);
    expect(badge.label).not.toBe("Authentic product capture");
  });

  it("marks approved captures as authentic", () => {
    const entry: EvidenceCapture = {
      id: "owner:dashboard:desktop-1440",
      route: "/dashboard",
      persona: "owner",
      viewport: "desktop-1440",
      sourceEnv: "local-seeded",
      dataSeedRevision: "seed:que-demo",
      captureDate: "2026-08-15T10:00:00.000Z",
      screenshotPath: "screenshots/owner/owner--dashboard--desktop-1440.png",
      exposure: "business-internal",
      approval: {
        status: "approved",
        approvedBy: "marketing-lead@que.dev",
        approvedAt: "2026-08-15T12:00:00.000Z",
      },
    };
    const badge = classifyBadge(entry);
    expect(badge.state).toBe("authentic");
    expect(badge.tone).toBe("positive");
  });

  it("marks needs_review captures as under review", () => {
    const entry = manifest.entries[0];
    const badge = classifyBadge(entry);
    expect(badge.state).toBe("under_review");
    expect(badge.tone).toBe("caution");
  });

  it("refuses rejected entries through the badge", () => {
    const entry: EvidenceCapture = {
      ...manifest.entries[0],
      approval: {
        status: "rejected",
        approvedBy: "marketing-lead@que.dev",
        approvedAt: "2026-08-15T12:00:00.000Z",
      },
    };
    const badge = classifyBadge(entry);
    expect(badge.state).toBe("no_record");
    expect(badge.tone).toBe("refused");
  });

  it("the bundled manifest lookup finds seeded routes", () => {
    const entry = findEvidenceEntry("/dashboard", "owner");
    expect(entry).not.toBeNull();
    expect(entry!.route).toBe("/dashboard");
    expect(entry!.persona).toBe("owner");
  });

  it("keeps the deployment-safe bundle synchronized with the capture artifact", () => {
    expect(bundledManifest).toEqual(manifest);
  });

  it("returns null for an unknown route/persona pair", () => {
    expect(findEvidenceEntry("/dashboard/payments", "visitor")).toBeNull();
  });
});
