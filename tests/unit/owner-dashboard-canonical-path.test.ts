import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

describe("owner dashboard recovery", () => {
  it("uses the resilient Decision Deck rather than gating the owner home on the legacy pulse", () => {
    const dashboard = read("src/routes/_authenticated/dashboard.index.tsx");
    const home = read("src/components/business-home.tsx");

    expect(dashboard).not.toContain("getOwnerWorkspacePulse");
    expect(dashboard).not.toContain("OwnerPulseError");
    expect(dashboard).toContain("<DecisionDeck");
    expect(dashboard).toContain("<BusinessHome />");
    expect(home).toContain("getOwnerDecisionDeck");
  });

  it("keeps head-only pulse counts array-safe when the shared pulse is used elsewhere", () => {
    const pulse = read("src/lib/workspace-pulse.functions.ts");

    expect(pulse).toContain('select("id", { count: "exact", head: true })');
    expect(pulse).not.toMatch(/count:\s*"exact"[\s\S]{0,180}\.single\(\)/);
  });
});

describe("canonical platform booking address", () => {
  it("advertises the QUE platform path rather than an unrelated short domain", () => {
    const runway = read("src/components/owner-workspace-runway.tsx");

    expect(runway).toContain("que.qubickle.com/");
    expect(runway).not.toContain("que.page");
  });

  it("registers a root-slug public profile route that renders the shared tenant home", () => {
    const route = read("src/routes/$slug.tsx");

    expect(route).toContain('createFileRoute("/$slug")');
    expect(route).toContain("<TenantHomeInline slug={slug} profilePath={`/${slug}`} />");
    expect(route).not.toContain("/u/${slug}");
  });
});
