import { describe, expect, it } from "vitest";
import { runPhase12ReleaseGate } from "@/lib/phase-12-release-gate";

describe("phase 12 release gate", () => {
  it("passes content, route, and schema checks", () => {
    const result = runPhase12ReleaseGate();
    expect(result.checks.find((check) => check.id === "content-artifacts")?.status).toBe("pass");
    expect(result.checks.find((check) => check.id === "policy-content-contract")?.status).toBe(
      "pass",
    );
    expect(result.checks.find((check) => check.id === "public-route-inventory")?.status).toBe(
      "pass",
    );
    expect(result.checks.find((check) => check.id === "schema-safety")?.status).toBe("pass");
  });

  it("fails closed until legal and live integration evidence are approved", () => {
    const result = runPhase12ReleaseGate();
    expect(result.ready).toBe(false);
    expect(result.blockers.length).toBeGreaterThanOrEqual(1);
    expect(result.reviewItems.length).toBeGreaterThanOrEqual(8);
    expect(result.checks.find((check) => check.id === "release-evidence")?.status).toBe("block");
    expect(result.checks.find((check) => check.id === "legal-publication")?.status).toBe("review");
    expect(result.checks.find((check) => check.id === "lead-endpoint")?.status).toBe("review");
  });

  it("exposes a check for every required integration category", () => {
    const ids = runPhase12ReleaseGate().checks.map((check) => check.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "route-heads",
        "json-ld",
        "sitemap-robots",
        "consent-manager",
        "lead-endpoint",
        "web-vitals",
        "a11y-e2e",
        "security-e2e",
      ]),
    );
  });
});
