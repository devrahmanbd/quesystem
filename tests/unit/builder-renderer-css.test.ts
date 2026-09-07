import { describe, it, expect } from "vitest";
import {
  compileBlockClasses,
  compileColumnClasses,
  compileSectionClasses,
  tokenToScopedClass,
} from "@/cms/builder/style-compiler";
import type { StyledBlock } from "@/cms/blocks/builder-contract";

describe("Step 98: Scoped Renderer CSS Engine", () => {
  it("maps style tokens to scoped q- classes deterministically", () => {
    expect(tokenToScopedClass("bg", "accent")).toBe("q-bg-accent");
    expect(tokenToScopedClass("fg", "fg-muted")).toBe("q-fg-fg-muted");
    expect(tokenToScopedClass("padding", "lg")).toBe("q-p-lg");
    expect(tokenToScopedClass("margin", "md")).toBe("q-m-md");
    expect(tokenToScopedClass("radius", "pill")).toBe("q-rounded-full");
    expect(tokenToScopedClass("radius", "md")).toBe("q-rounded-md");
    expect(tokenToScopedClass("shadow", "lg")).toBe("q-shadow-lg");
    expect(tokenToScopedClass("align", "center")).toBe("q-align-center");
  });

  it("compiles block with base styles and custom classes", () => {
    const block: StyledBlock = {
      id: "blk-1",
      type: "hero",
      props: { title: "Test" },
      style: {
        bg: "bg-elevated",
        padding: "xl",
        radius: "lg",
        align: "center",
      },
      customClasses: ["my-custom-badge", "promo_banner"],
      motionPreset: "fade-in",
    };

    const compiled = compileBlockClasses(block, "desktop");
    expect(compiled.className).toContain("q-block");
    expect(compiled.className).toContain("q-block-hero");
    expect(compiled.className).toContain("q-bg-bg-elevated");
    expect(compiled.className).toContain("q-p-xl");
    expect(compiled.className).toContain("q-rounded-lg");
    expect(compiled.className).toContain("q-align-center");
    expect(compiled.className).toContain("my-custom-badge");
    expect(compiled.className).toContain("promo_banner");
    expect(compiled.className).toContain("q-motion-fade-in");
    expect(compiled.isHiddenOnDevice).toBe(false);
  });

  it("strictly filters out dangerous or malformed custom classes", () => {
    const block: StyledBlock = {
      id: "blk-2",
      type: "richText",
      props: { body: "Text" },
      customClasses: [
        "safe-class",
        "<style>alert(1)</style>",
        'foo"; background: red;',
        "foo bar", // contains space
      ],
    };

    const compiled = compileBlockClasses(block, "desktop");
    expect(compiled.className).toContain("safe-class");
    expect(compiled.className).not.toContain("<style>");
    expect(compiled.className).not.toContain("background:");
    expect(compiled.className).not.toContain("foo bar");
  });

  it("respects responsive style inheritance (Desktop -> Tablet -> Mobile)", () => {
    const block: StyledBlock = {
      id: "blk-resp",
      type: "cta",
      props: { title: "Call to Action", ctaLabel: "Join", ctaHref: "/join" },
      style: {
        padding: "lg", // base (desktop)
        align: "start",
      },
      responsive: {
        mobile: {
          padding: "sm", // mobile override
          align: "center",
        },
      },
    };

    // Desktop
    const desktop = compileBlockClasses(block, "desktop");
    expect(desktop.className).toContain("q-p-lg");
    expect(desktop.className).toContain("q-align-start");

    // Tablet (inherits Desktop)
    const tablet = compileBlockClasses(block, "tablet");
    expect(tablet.className).toContain("q-p-lg");
    expect(tablet.className).toContain("q-align-start");

    // Mobile (has overrides)
    const mobile = compileBlockClasses(block, "mobile");
    expect(mobile.className).toContain("q-p-sm");
    expect(mobile.className).toContain("q-align-center");
    expect(mobile.className).not.toContain("q-p-lg");
  });

  it("applies visibility classes correctly per device", () => {
    const block: StyledBlock = {
      id: "blk-vis",
      type: "featureGrid",
      props: { features: [] },
      responsive: {
        visibility: {
          hideOnMobile: true,
        },
      },
    };

    const desktop = compileBlockClasses(block, "desktop");
    expect(desktop.isHiddenOnDevice).toBe(false);
    expect(desktop.className).toContain("q-hidden-mobile");
    expect(desktop.className.split(" ")).not.toContain("q-hidden");

    const mobile = compileBlockClasses(block, "mobile");
    expect(mobile.isHiddenOnDevice).toBe(true);
    expect(mobile.className.split(" ")).toContain("q-hidden");
  });

  it("compiles column and section structural classes safely", () => {
    expect(compileColumnClasses(24, 1)).toBe("q-column q-col-24 q-depth-1");
    expect(compileColumnClasses(12, 2)).toBe("q-column q-col-12 q-depth-2");
    expect(compileColumnClasses(100, 10)).toBe("q-column q-col-24 q-depth-4"); // clamped

    expect(compileSectionClasses("landing")).toBe("q-section q-section-landing");
    expect(compileSectionClasses("invalid; inject")).toBe("q-section q-section-blank");
  });
});
