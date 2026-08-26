import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  PHASE_10_PAGES,
  readPhase10Page,
  validateAllPhase10Pages,
  validatePhase10Page,
} from "@/lib/phase-10-content-contract";

describe("phase 10 content contract", () => {
  it("accepts Contact, Privacy, Terms, Refund, and Security pages", () => {
    const results = validateAllPhase10Pages();
    expect(
      results.every((result) => result.ok),
      results.flatMap((result) => result.errors).join("\n"),
    ).toBe(true);
    // The validator already proves each route's required review, escalation,
    // and responsibility language. Retain a substantive long-form floor
    // without pinning editorial copy to an exact word-count snapshot.
    expect(results.every((result) => result.wordCount >= 4_000)).toBe(true);
  });

  it("keeps every required canonical trust route backed by a route file", () => {
    const routes = [
      "src/routes/contact.tsx",
      "src/routes/legal.privacy.tsx",
      "src/routes/legal.terms.tsx",
      "src/routes/refund-policy.tsx",
      "src/routes/security.tsx",
    ];
    expect(routes.every((route) => existsSync(resolve(process.cwd(), route)))).toBe(true);
    expect(PHASE_10_PAGES.map((page) => page.id)).toEqual([
      "contact",
      "privacy",
      "terms",
      "refund-policy",
      "security",
    ]);
  });

  it("preserves page-specific review, escalation, and responsibility markers", () => {
    for (const page of PHASE_10_PAGES) {
      expect(validatePhase10Page(page.id, readPhase10Page(page.id)).errors).toEqual([]);
    }
  });

  it("rejects short pages and unsupported guarantees", () => {
    const result = validatePhase10Page(
      "security",
      "# QUE Security Trust Surface\n\nWe guarantee security and zero downtime.\n\n## Security FAQ\n\nContact /contact.",
    );
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toMatch(/4,000|unsupported assertion/i);
  });
});
