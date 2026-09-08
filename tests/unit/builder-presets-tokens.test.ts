import { describe, it, expect } from "vitest";
import {
  BorderWidthTokenSchema,
  BorderStyleTokenSchema,
  RadiusTokenSchema,
  ShadowTokenSchema,
  ColorTokenSchema,
  BlockStyleSchema,
} from "@/cms/blocks/registry";
import { tokenToScopedClass, compileBlockClasses } from "@/cms/builder/style-compiler";
import type { StyledBlock } from "@/cms/blocks/builder-contract";

describe("Step 115: Border, Radius, and Shadow Presets Bound to Tokens", () => {
  describe("Preset Token Schemas vs Numeric Soup", () => {
    it("validates border width tokens", () => {
      const widths = ["none", "sm", "md", "lg"] as const;
      for (const w of widths) {
        expect(BorderWidthTokenSchema.parse(w)).toBe(w);
      }
      expect(() => BorderWidthTokenSchema.parse("3px")).toThrow();
      expect(() => BorderWidthTokenSchema.parse("10px")).toThrow();
    });

    it("validates border style tokens", () => {
      const styles = ["solid", "dashed", "dotted"] as const;
      for (const s of styles) {
        expect(BorderStyleTokenSchema.parse(s)).toBe(s);
      }
      expect(() => BorderStyleTokenSchema.parse("double")).toThrow();
      expect(() => BorderStyleTokenSchema.parse("groove")).toThrow();
    });

    it("validates radius preset tokens", () => {
      const radii = ["none", "sm", "md", "lg", "full", "pill"] as const;
      for (const r of radii) {
        expect(RadiusTokenSchema.parse(r)).toBe(r);
      }
      expect(() => RadiusTokenSchema.parse("12px")).toThrow();
      expect(() => RadiusTokenSchema.parse("50%")).toThrow();
    });

    it("validates shadow preset tokens", () => {
      const shadows = ["none", "sm", "md", "lg", "xl"] as const;
      for (const s of shadows) {
        expect(ShadowTokenSchema.parse(s)).toBe(s);
      }
      expect(() => ShadowTokenSchema.parse("0 10px 15px -3px rgba(0,0,0,0.1)")).toThrow();
    });
  });

  describe("BlockStyleSchema Integration", () => {
    it("parses block style with complete preset combination", () => {
      const style = BlockStyleSchema.parse({
        borderWidth: "md",
        borderStyle: "dashed",
        borderColor: "border-strong",
        radius: "lg",
        shadow: "xl",
      });

      expect(style.borderWidth).toBe("md");
      expect(style.borderStyle).toBe("dashed");
      expect(style.borderColor).toBe("border-strong");
      expect(style.radius).toBe("lg");
      expect(style.shadow).toBe("xl");
    });
  });

  describe("Scoped Class Compilation for Presets", () => {
    it("compiles border classes deterministically", () => {
      expect(tokenToScopedClass("borderWidth", "sm")).toBe("q-border-sm");
      expect(tokenToScopedClass("borderStyle", "dashed")).toBe("q-border-dashed");
      expect(tokenToScopedClass("borderColor", "border")).toBe("q-border-border");
      expect(tokenToScopedClass("borderColor", "accent")).toBe("q-border-accent");
    });

    it("compiles radius classes with pill normalized to full", () => {
      expect(tokenToScopedClass("radius", "sm")).toBe("q-rounded-sm");
      expect(tokenToScopedClass("radius", "lg")).toBe("q-rounded-lg");
      expect(tokenToScopedClass("radius", "pill")).toBe("q-rounded-full");
      expect(tokenToScopedClass("radius", "full")).toBe("q-rounded-full");
    });

    it("compiles shadow preset classes", () => {
      expect(tokenToScopedClass("shadow", "sm")).toBe("q-shadow-sm");
      expect(tokenToScopedClass("shadow", "xl")).toBe("q-shadow-xl");
    });

    it("compiles a styled card widget with border, radius, and shadow tokens", () => {
      const cardBlock: StyledBlock = {
        id: "pricing-card-1",
        type: "card",
        props: { title: "Enterprise" },
        style: {
          borderWidth: "sm",
          borderStyle: "solid",
          borderColor: "border",
          radius: "lg",
          shadow: "md",
        },
      };

      const { className } = compileBlockClasses(cardBlock);
      expect(className).toContain("q-border-sm");
      expect(className).toContain("q-border-solid");
      expect(className).toContain("q-border-border");
      expect(className).toContain("q-rounded-lg");
      expect(className).toContain("q-shadow-md");
    });
  });
});
