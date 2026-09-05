import { describe, it, expect } from "vitest";
import {
  validatePageHierarchy,
  hierarchyDepth,
  MAX_PAGE_DEPTH,
  LayoutSettingsInput,
} from "../../src/lib/page-hierarchy";

const MAP: Record<string, string | null> = {
  home: null,
  about: null,
  services: "home",
  seo: "services", // home > services > seo
};

describe("page hierarchy validation (TODO.md steps 60 & 70)", () => {
  it("allows a legal parent", () => {
    expect(validatePageHierarchy(MAP, "about", "home")).toEqual({ ok: true });
    expect(validatePageHierarchy(MAP, "about", null)).toEqual({ ok: true });
  });

  it("rejects self-parent", () => {
    expect(validatePageHierarchy(MAP, "home", "home")).toEqual({
      ok: false,
      reason: "self-parent",
    });
  });

  it("rejects direct and transitive cycles", () => {
    expect(validatePageHierarchy(MAP, "home", "services")).toEqual({ ok: false, reason: "cycle" });
    expect(validatePageHierarchy(MAP, "home", "seo")).toEqual({ ok: false, reason: "cycle" });
  });

  it("rejects unknown parents", () => {
    expect(validatePageHierarchy(MAP, "home", "ghost")).toEqual({
      ok: false,
      reason: "unknown-parent",
    });
  });

  it("rejects chains deeper than the cap", () => {
    // build a chain home(1) -> c2 -> c3 ... beyond MAX_PAGE_DEPTH
    const deep: Record<string, string | null> = { root: null };
    let prev = "root";
    for (let i = 2; i <= MAX_PAGE_DEPTH + 3; i++) {
      deep[`n${i}`] = prev;
      prev = `n${i}`;
    }
    // attaching under the deepest node exceeds the cap
    expect(validatePageHierarchy(deep, "new-page", prev)).toEqual({
      ok: false,
      reason: "too-deep",
    });
  });

  it("hierarchyDepth measures root and nested pages", () => {
    expect(hierarchyDepth(MAP, "home")).toBe(1);
    expect(hierarchyDepth(MAP, "seo")).toBe(3);
  });

  it("layout input schema enforces the closed template registry and order bounds", () => {
    expect(
      LayoutSettingsInput.safeParse({
        pageId: "a".repeat(36) ? crypto.randomUUID() : "",
        parentId: null,
        menuOrder: 0,
        template: "arbitrary",
      }).success,
    ).toBe(false);
    expect(
      LayoutSettingsInput.safeParse({
        pageId: crypto.randomUUID(),
        parentId: null,
        menuOrder: 10000,
        template: "blank",
      }).success,
    ).toBe(false);
    expect(
      LayoutSettingsInput.safeParse({
        pageId: crypto.randomUUID(),
        parentId: null,
        menuOrder: 5,
        template: "landing",
      }).success,
    ).toBe(true);
  });
});
