/**
 * WS30 — compliance-legal suite (launch gate: compliance-legal).
 *
 * The legal surface as implemented, checked mechanically:
 *
 *  1. Presence: /legal/privacy and /legal/terms are real routes rendering
 *     governed pages from docs/marketing-content/{privacy,terms}.md with
 *     named owner + effective date (not placeholder shells).
 *  2. Coverage: the privacy notice carries the sections a booking
 *     business's customers are promised (categories, purposes, cookies,
 *     providers, retention, rights, security); the terms carry parties,
 *     scope, acceptable use, availability, fees, IP, exit.
 *  3. Claim discipline: the legal/security markdown makes NO unqualified
 *     certification claims (SOC 2 / HIPAA / ISO 27001 / GDPR / PCI DSS).
 *     QUE holds none of these certifications; the pages must never imply
 *     otherwise. Narrative claim-by-claim reconciliation against the
 *     claim ledger is WS31's round — this suite pins only what can be
 *     checked mechanically, and composes with frozen-content-claims
 *     .test.ts in the runner's gate mapping.
 */
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

describe("compliance-legal: the legal routes are real governed pages", () => {
  it("/legal/privacy renders the privacy markdown under a governed page", () => {
    const route = read("src/routes/legal.privacy.tsx");
    expect(route).toContain("privacy.md?raw");
    expect(route).toContain("GovernedPhase10TrustPage");
    expect(route).toContain('route="/legal/privacy"');
    expect(route).toContain("effectiveDate=");
    expect(route).toContain("owner=");
  });

  it("/legal/terms renders the terms markdown under a governed page", () => {
    const route = read("src/routes/legal.terms.tsx");
    expect(route).toContain("terms.md?raw");
    expect(route).toContain("GovernedPhase10TrustPage");
    expect(route).toContain('route="/legal/terms"');
    expect(route).toContain("effectiveDate=");
    expect(route).toContain("owner=");
  });

  it("the governed legal slug route and source documents exist", () => {
    expect(existsSync(join(ROOT, "src/routes/legal.$slug.tsx"))).toBe(true);
    expect(existsSync(join(ROOT, "docs/marketing-content/legal.md"))).toBe(true);
  });
});

describe("compliance-legal: promised section coverage", () => {
  const privacy = read("docs/marketing-content/privacy.md");
  const terms = read("docs/marketing-content/terms.md");

  it("privacy notice covers categories, purposes, cookies, providers, retention, rights, security", () => {
    for (const section of [
      "## Information categories",
      "## Purposes and boundaries",
      "## Cookies, analytics, and consent",
      "## Providers and self-hosting",
      "## Retention and deletion",
      "## Rights and requests",
      "## Security and incidents",
    ]) {
      expect(privacy).toContain(section);
    }
  });

  it("privacy rights requests route to the monitored /contact path", () => {
    expect(privacy).toContain("### How do I submit a privacy request?");
    expect(privacy).toContain("/contact");
  });

  it("terms cover parties, scope, acceptable use, availability, fees, IP, suspension and exit", () => {
    for (const section of [
      "## Parties, account, and tenant responsibility",
      "## Service scope",
      "## Acceptable use",
      "## Availability, support, and changes",
      "## Fees, cancellation, and refunds",
      "## Intellectual property and customer content",
      "## Suspension, termination, and exit",
    ]) {
      expect(terms).toContain(section);
    }
  });

  it("terms address the guarantee question explicitly instead of implying one", () => {
    expect(terms).toContain("### Does QUE guarantee uptime or outcomes?");
  });
});

describe("compliance-legal: no unqualified certification claims", () => {
  const banned: [string, RegExp][] = [
    ["SOC 2 certification", /SOC\s?2 Type (I|II) certified/i],
    ["HIPAA compliance", /HIPAA (compliant|certified)/i],
    ["ISO 27001 certification", /ISO\/IEC 27001 certified/i],
    ["GDPR certification", /GDPR certified/i],
    ["PCI DSS certification", /PCI\s?DSS (certified|compliant)/i],
  ];

  for (const file of [
    "docs/marketing-content/privacy.md",
    "docs/marketing-content/terms.md",
    "docs/marketing-content/security.md",
  ]) {
    it(`${file} claims no certification QUE does not hold`, () => {
      const text = read(file);
      for (const [label, pattern] of banned) {
        expect(pattern.test(text), `${label} in ${file}`).toBe(false);
      }
    });
  }
});
