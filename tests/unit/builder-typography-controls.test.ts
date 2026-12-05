import { describe, it, expect } from "vitest";
import {
  FontRoleTokenSchema,
  FontSizeTokenSchema,
  FontWeightTokenSchema,
  LineHeightTokenSchema,
  LetterSpacingTokenSchema,
  ColorTokenSchema,
} from "@/cms/blocks/registry";
import { tokenToScopedClass, compileBlockClasses } from "@/cms/builder/style-compiler";
import type { StyledBlock } from "@/cms/blocks/builder-contract";

describe("Step 112: Typography Controls & Brand Palette Constraint", () => {
  describe("FontRoleTokenSchema (Sora/Manrope/JetBrains)", () => {
    it("accepts canonical brand font roles", () => {
      expect(FontRoleTokenSchema.parse("display")).toBe("display");
      expect(FontRoleTokenSchema.parse("body")).toBe("body");
      expect(FontRoleTokenSchema.parse("mono")).toBe("mono");
    });

    it("rejects unauthorized arbitrary font families", () => {
      expect(() => FontRoleTokenSchema.parse("comic-sans")).toThrow();
      expect(() => FontRoleTokenSchema.parse("arial")).toThrow();
      expect(() => FontRoleTokenSchema.parse("times-new-roman")).toThrow();
    });
  });

  describe("Clamp Scale Font Size Tokens", () => {
    it("validates standard clamp scales xs through 5xl", () => {
      const validSizes = ["xs", "sm", "base", "lg", "xl", "2xl", "3xl", "4xl", "5xl"] as const;
      for (const size of validSizes) {
        expect(FontSizeTokenSchema.parse(size)).toBe(size);
      }
    });

    it("rejects raw pixel sizes or invalid tokens", () => {
      expect(() => FontSizeTokenSchema.parse("16px")).toThrow();
      expect(() => FontSizeTokenSchema.parse("huge")).toThrow();
      expect(() => FontSizeTokenSchema.parse("100rem")).toThrow();
    });
  });

  describe("Weights, Line-Heights, and Letter-Spacings", () => {
    it("validates numeric and semantic font weights", () => {
      const weights = [
        "300",
        "400",
        "500",
        "600",
        "700",
        "800",
        "normal",
        "medium",
        "semibold",
        "bold",
      ] as const;
      for (const w of weights) {
        expect(FontWeightTokenSchema.parse(w)).toBe(w);
      }
      expect(() => FontWeightTokenSchema.parse("extra-super-bold")).toThrow();
    });

    it("validates line height tokens", () => {
      const heights = ["none", "tight", "snug", "normal", "relaxed", "loose"] as const;
      for (const lh of heights) {
        expect(LineHeightTokenSchema.parse(lh)).toBe(lh);
      }
      expect(() => LineHeightTokenSchema.parse("1.5")).toThrow();
    });

    it("validates letter spacing tokens", () => {
      const trackings = ["tighter", "tight", "normal", "wide", "wider", "widest"] as const;
      for (const ls of trackings) {
        expect(LetterSpacingTokenSchema.parse(ls)).toBe(ls);
      }
      expect(() => LetterSpacingTokenSchema.parse("0.05em")).toThrow();
    });
  });

  describe("Color Token Constraint to Brand Palette", () => {
    it("accepts all Signal Atlas palette color tokens", () => {
      const palette = [
        "fg",
        "fg-muted",
        "fg-subtle",
        "bg",
        "bg-muted",
        "bg-subtle",
        "bg-elevated",
        "bg-overlay",
        "ink",
        "muted",
        "subtle",
        "accent",
        "accent-soft",
        "accent-strong",
        "aqua",
        "violet",
        "coral",
        "border",
        "border-strong",
        "transparent",
      ] as const;
      for (const token of palette) {
        expect(ColorTokenSchema.parse(token)).toBe(token);
      }
    });

    it("strictly rejects arbitrary hex strings and rgb colors", () => {
      expect(() => ColorTokenSchema.parse("#ff0000")).toThrow();
      expect(() => ColorTokenSchema.parse("#123456")).toThrow();
      expect(() => ColorTokenSchema.parse("rgb(255, 0, 0)")).toThrow();
      expect(() => ColorTokenSchema.parse("red")).toThrow();
    });
  });

  describe("Compiler scoped class emission for typography", () => {
    it("compiles typography tokens into scoped q- utility classes", () => {
      expect(tokenToScopedClass("fontRole", "display")).toBe("q-font-role-display");
      expect(tokenToScopedClass("fontRole", "mono")).toBe("q-font-role-mono");
      expect(tokenToScopedClass("fontSize", "4xl")).toBe("q-text-4xl");
      expect(tokenToScopedClass("fontWeight", "bold")).toBe("q-font-bold");
      expect(tokenToScopedClass("lineHeight", "tight")).toBe("q-leading-tight");
      expect(tokenToScopedClass("letterSpacing", "wide")).toBe("q-tracking-wide");
      expect(tokenToScopedClass("textAlign", "center")).toBe("q-text-center");
      expect(tokenToScopedClass("fg", "violet")).toBe("q-fg-violet");
    });

    it("compiles a styled heading block with full typography controls", () => {
      const block: StyledBlock = {
        id: "heading-test-1",
        type: "heading",
        props: { text: "Signal Atlas Architecture", level: 1 },
        style: {
          fontRole: "display",
          fontSize: "4xl",
          fontWeight: "800",
          lineHeight: "tight",
          letterSpacing: "tighter",
          textAlign: "left",
          fg: "accent",
        },
      };

      const { className } = compileBlockClasses(block);
      expect(className).toContain("q-block-heading");
      expect(className).toContain("q-font-role-display");
      expect(className).toContain("q-text-4xl");
      expect(className).toContain("q-font-800");
      expect(className).toContain("q-leading-tight");
      expect(className).toContain("q-tracking-tighter");
      expect(className).toContain("q-text-left");
      expect(className).toContain("q-fg-accent");
    });
  });
});
