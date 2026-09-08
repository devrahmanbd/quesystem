import { describe, it, expect } from "vitest";
import { SpacingTokenSchema, BlockStyleSchema } from "@/cms/blocks/registry";
import { tokenToScopedClass, compileBlockClasses } from "@/cms/builder/style-compiler";
import type { StyledBlock } from "@/cms/blocks/builder-contract";

describe("Step 114: Spacing System (Linked/Unlinked 4-sided & Snapped Tokens)", () => {
  describe("SpacingTokenSchema Scale Snapping", () => {
    it("validates standard snapped spacing tokens", () => {
      const validTokens = ["none", "xs", "sm", "md", "lg", "xl", "2xl", "3xl"] as const;
      for (const token of validTokens) {
        expect(SpacingTokenSchema.parse(token)).toBe(token);
      }
    });

    it("strictly rejects unsnapped arbitrary pixel or rem values", () => {
      expect(() => SpacingTokenSchema.parse("15px")).toThrow();
      expect(() => SpacingTokenSchema.parse("2.5rem")).toThrow();
      expect(() => SpacingTokenSchema.parse("100%")).toThrow();
      expect(() => SpacingTokenSchema.parse("auto")).toThrow();
    });
  });

  describe("4-Sided Padding & Margin in BlockStyleSchema", () => {
    it("validates independent individual side padding and margin tokens", () => {
      const unlinkedStyle = BlockStyleSchema.parse({
        paddingTop: "lg",
        paddingRight: "md",
        paddingBottom: "xl",
        paddingLeft: "sm",
        marginTop: "none",
        marginRight: "xs",
        marginBottom: "2xl",
        marginLeft: "xs",
      });

      expect(unlinkedStyle.paddingTop).toBe("lg");
      expect(unlinkedStyle.paddingRight).toBe("md");
      expect(unlinkedStyle.paddingBottom).toBe("xl");
      expect(unlinkedStyle.paddingLeft).toBe("sm");
      expect(unlinkedStyle.marginTop).toBe("none");
      expect(unlinkedStyle.marginBottom).toBe("2xl");
    });

    it("validates uniform linked padding and margin tokens", () => {
      const linkedStyle = BlockStyleSchema.parse({
        padding: "lg",
        margin: "md",
      });

      expect(linkedStyle.padding).toBe("lg");
      expect(linkedStyle.margin).toBe("md");
    });
  });

  describe("Scoped Class Compilation for 4-Sided Spacing", () => {
    it("emits directional utility classes for padding sides", () => {
      expect(tokenToScopedClass("paddingTop", "lg")).toBe("q-pt-lg");
      expect(tokenToScopedClass("paddingRight", "sm")).toBe("q-pr-sm");
      expect(tokenToScopedClass("paddingBottom", "xl")).toBe("q-pb-xl");
      expect(tokenToScopedClass("paddingLeft", "none")).toBe("q-pl-none");
    });

    it("emits directional utility classes for margin sides", () => {
      expect(tokenToScopedClass("marginTop", "2xl")).toBe("q-mt-2xl");
      expect(tokenToScopedClass("marginRight", "md")).toBe("q-mr-md");
      expect(tokenToScopedClass("marginBottom", "none")).toBe("q-mb-none");
      expect(tokenToScopedClass("marginLeft", "xs")).toBe("q-ml-xs");
    });

    it("compiles a block with unlinked padding and responsive override", () => {
      const block: StyledBlock = {
        id: "section-content-block",
        type: "richText",
        props: { content: "<p>Hello</p>" },
        style: {
          paddingTop: "2xl",
          paddingBottom: "2xl",
          paddingLeft: "lg",
          paddingRight: "lg",
        },
        responsive: {
          mobile: {
            paddingTop: "md",
            paddingBottom: "md",
            paddingLeft: "sm",
            paddingRight: "sm",
          },
        },
      };

      const desktopClasses = compileBlockClasses(block, "desktop").className;
      expect(desktopClasses).toContain("q-pt-2xl");
      expect(desktopClasses).toContain("q-pb-2xl");
      expect(desktopClasses).toContain("q-pl-lg");
      expect(desktopClasses).toContain("q-pr-lg");

      const mobileClasses = compileBlockClasses(block, "mobile").className;
      expect(mobileClasses).toContain("q-pt-md");
      expect(mobileClasses).toContain("q-pb-md");
      expect(mobileClasses).toContain("q-pl-sm");
      expect(mobileClasses).toContain("q-pr-sm");
      expect(mobileClasses).not.toContain("q-pt-2xl");
    });
  });
});
