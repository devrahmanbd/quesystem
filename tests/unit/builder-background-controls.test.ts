import { describe, it, expect } from "vitest";
import {
  BgGradientTokenSchema,
  BgFocalPointSchema,
  BgSizeSchema,
  BlockStyleSchema,
} from "@/cms/blocks/registry";
import { tokenToScopedClass, compileBlockClasses } from "@/cms/builder/style-compiler";
import type { StyledBlock } from "@/cms/blocks/builder-contract";

describe("Step 113: Background Controls (Gradients, Images, Focal Points, Overlay)", () => {
  describe("Gradient Preset Tokens", () => {
    it("validates all sanctioned gradient presets", () => {
      const presets = [
        "none",
        "aurora-drift",
        "aurora-glow",
        "mineral-dark",
        "signal-fade",
        "subtle-surface",
      ] as const;
      for (const p of presets) {
        expect(BgGradientTokenSchema.parse(p)).toBe(p);
      }
    });

    it("rejects unsanctioned or arbitrary raw CSS gradients", () => {
      expect(() => BgGradientTokenSchema.parse("linear-gradient(red, blue)")).toThrow();
      expect(() => BgGradientTokenSchema.parse("conic-gradient(#fff, #000)")).toThrow();
    });
  });

  describe("Focal Points and Background Sizing", () => {
    it("validates 9-point focal point grid tokens", () => {
      const focalPoints = [
        "center",
        "top",
        "bottom",
        "left",
        "right",
        "top-left",
        "top-right",
        "bottom-left",
        "bottom-right",
      ] as const;
      for (const fp of focalPoints) {
        expect(BgFocalPointSchema.parse(fp)).toBe(fp);
      }
      expect(() => BgFocalPointSchema.parse("50% 50%")).toThrow();
    });

    it("validates bg-size tokens", () => {
      expect(BgSizeSchema.parse("cover")).toBe("cover");
      expect(BgSizeSchema.parse("contain")).toBe("contain");
      expect(BgSizeSchema.parse("auto")).toBe("auto");
      expect(() => BgSizeSchema.parse("100% 200px")).toThrow();
    });
  });

  describe("Background Image URL & Overlay Opacity in BlockStyleSchema", () => {
    it("validates safe image URLs and overlays in style schema", () => {
      const validStyle = BlockStyleSchema.parse({
        bgImageUrl: "https://images.unsplash.com/photo-example.jpg",
        bgFocalPoint: "top-right",
        bgSize: "cover",
        bgOverlayOpacity: 40,
        bgOverlayColor: "ink",
      });
      expect(validStyle.bgImageUrl).toBe("https://images.unsplash.com/photo-example.jpg");
      expect(validStyle.bgFocalPoint).toBe("top-right");
      expect(validStyle.bgOverlayOpacity).toBe(40);
      expect(validStyle.bgOverlayColor).toBe("ink");
    });

    it("rejects non-URL background image sources to avoid injection", () => {
      expect(() => BlockStyleSchema.parse({ bgImageUrl: "javascript:alert(1)" })).toThrow();
      expect(() => BlockStyleSchema.parse({ bgImageUrl: "data:text/html;base64,..." })).toThrow();
    });
  });

  describe("Scoped Class & Style Compilation", () => {
    it("compiles gradient presets to scoped classes", () => {
      expect(tokenToScopedClass("bgGradient", "aurora-drift")).toBe("q-gradient-aurora-drift");
      expect(tokenToScopedClass("bgGradient", "mineral-dark")).toBe("q-gradient-mineral-dark");
      expect(tokenToScopedClass("bgGradient", "none")).toBe("q-gradient-none");
    });

    it("compiles focal point and size to scoped classes", () => {
      expect(tokenToScopedClass("bgFocalPoint", "top-left")).toBe("q-bg-focal-top-left");
      expect(tokenToScopedClass("bgSize", "cover")).toBe("q-bg-size-cover");
    });

    it("emits backgroundImage and opacity in styleObject safely", () => {
      const block: StyledBlock = {
        id: "hero-bg-block",
        type: "hero",
        props: { title: "Welcome" },
        style: {
          bg: "ink",
          bgImageUrl: "https://cdn.qubickle.com/assets/hero.webp",
          bgFocalPoint: "center",
          bgSize: "cover",
          opacity: 95,
        },
      };

      const { className, styleObject } = compileBlockClasses(block);
      expect(className).toContain("q-bg-ink");
      expect(className).toContain("q-bg-focal-center");
      expect(className).toContain("q-bg-size-cover");
      expect(styleObject).toBeDefined();
      expect(styleObject?.backgroundImage).toBe('url("https://cdn.qubickle.com/assets/hero.webp")');
      expect(styleObject?.opacity).toBe(0.95);
    });

    it("supports responsive background overrides (e.g. gradient on desktop, solid on mobile)", () => {
      const block: StyledBlock = {
        id: "banner-responsive-bg",
        type: "cta",
        props: { headline: "Get Started" },
        style: {
          bgGradient: "aurora-drift",
        },
        responsive: {
          mobile: {
            bgGradient: "none",
            bg: "bg-muted",
          },
        },
      };

      const desktopResult = compileBlockClasses(block, "desktop");
      expect(desktopResult.className).toContain("q-gradient-aurora-drift");

      const mobileResult = compileBlockClasses(block, "mobile");
      expect(mobileResult.className).toContain("q-gradient-none");
      expect(mobileResult.className).toContain("q-bg-bg-muted");
    });
  });
});
