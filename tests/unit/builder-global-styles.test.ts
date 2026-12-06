import { describe, it, expect } from "vitest";
import {
  GlobalStylesSchema,
  createDefaultGlobalStyles,
  BuilderTreeSchema,
  type BuilderTree,
  type StyledBlock,
} from "@/cms/blocks/builder-contract";
import { resolveEffectiveBlockStyle, compileBlockClasses } from "@/cms/builder/style-compiler";

describe("Step 116: Global Styles Defaults & Widget Inheritance", () => {
  describe("GlobalStylesSchema and Factory Defaults", () => {
    it("creates standard default global styles with Signal Atlas tokens", () => {
      const defaults = createDefaultGlobalStyles();
      expect(defaults.typography?.headingRole).toBe("display");
      expect(defaults.typography?.headingColor).toBe("fg");
      expect(defaults.typography?.bodyRole).toBe("body");
      expect(defaults.typography?.bodyColor).toBe("fg-muted");
      expect(defaults.buttons?.bg).toBe("accent");
      expect(defaults.buttons?.fg).toBe("bg");
      expect(defaults.buttons?.radius).toBe("md");
      expect(defaults.layout?.containerWidth).toBe("boxed");
    });

    it("parses customized global styles accurately", () => {
      const custom = GlobalStylesSchema.parse({
        typography: {
          headingRole: "mono",
          headingColor: "violet",
          bodyRole: "body",
          bodyColor: "subtle",
        },
        buttons: {
          bg: "coral",
          fg: "ink",
          radius: "pill",
          fontWeight: "800",
        },
        layout: {
          containerWidth: "narrow",
          sectionGap: "xl",
        },
      });

      expect(custom.typography?.headingRole).toBe("mono");
      expect(custom.typography?.headingColor).toBe("violet");
      expect(custom.buttons?.bg).toBe("coral");
      expect(custom.buttons?.radius).toBe("pill");
      expect(custom.layout?.containerWidth).toBe("narrow");
    });

    it("integrates into BuilderTreeSchema and round-trips safely", () => {
      const tree: BuilderTree = {
        schema_version: 1,
        root: [],
        globalStyles: createDefaultGlobalStyles(),
      };

      const parsed = BuilderTreeSchema.parse(tree);
      expect(parsed.globalStyles).toBeDefined();
      expect(parsed.globalStyles?.typography?.headingRole).toBe("display");
    });
  });

  describe("Widget Inheritance Cascading in resolveEffectiveBlockStyle", () => {
    const globalStyles = createDefaultGlobalStyles();

    it("inherits global typography heading role & color when unstyled", () => {
      const unstyledHeading: StyledBlock = {
        id: "h1",
        type: "heading",
        props: { text: "Unstyled Title" },
      };

      const resolved = resolveEffectiveBlockStyle(unstyledHeading, globalStyles);
      expect(resolved.fontRole).toBe("display");
      expect(resolved.fg).toBe("fg");
    });

    it("inherits global button defaults (bg, fg, radius, fontWeight) when unstyled", () => {
      const unstyledButton: StyledBlock = {
        id: "btn1",
        type: "button",
        props: { label: "Click Me" },
      };

      const resolved = resolveEffectiveBlockStyle(unstyledButton, globalStyles);
      expect(resolved.bg).toBe("accent");
      expect(resolved.fg).toBe("bg");
      expect(resolved.radius).toBe("md");
      expect(resolved.fontWeight).toBe("semibold");
    });

    it("inherits global body typography for text and richText blocks", () => {
      const unstyledText: StyledBlock = {
        id: "txt1",
        type: "text",
        props: { content: "Sample paragraph" },
      };

      const resolved = resolveEffectiveBlockStyle(unstyledText, globalStyles);
      expect(resolved.fontRole).toBe("body");
      expect(resolved.fg).toBe("fg-muted");
    });

    it("allows local block styles to override global defaults", () => {
      const customizedHeading: StyledBlock = {
        id: "h2",
        type: "heading",
        props: { text: "Customized Title" },
        style: {
          fontRole: "mono",
          fg: "coral",
        },
      };

      const resolved = resolveEffectiveBlockStyle(customizedHeading, globalStyles);
      expect(resolved.fontRole).toBe("mono"); // overridden
      expect(resolved.fg).toBe("coral"); // overridden
    });

    it("allows responsive overrides to supersede global defaults on mobile", () => {
      const responsiveHeading: StyledBlock = {
        id: "h3",
        type: "heading",
        props: { text: "Responsive Title" },
        responsive: {
          mobile: {
            fontRole: "mono",
            fg: "aqua",
          },
        },
      };

      const desktopResolved = resolveEffectiveBlockStyle(
        responsiveHeading,
        globalStyles,
        "desktop",
      );
      expect(desktopResolved.fontRole).toBe("display"); // global fallback

      const mobileResolved = resolveEffectiveBlockStyle(responsiveHeading, globalStyles, "mobile");
      expect(mobileResolved.fontRole).toBe("mono"); // mobile override
      expect(mobileResolved.fg).toBe("aqua"); // mobile override
    });
  });

  describe("compileBlockClasses with GlobalStyles", () => {
    it("compiles button with global styles into proper q- classes", () => {
      const buttonBlock: StyledBlock = {
        id: "btn-global-test",
        type: "button",
        props: { label: "Sign Up" },
      };

      const globalStyles = createDefaultGlobalStyles();
      const { className } = compileBlockClasses(buttonBlock, "desktop", globalStyles);

      expect(className).toContain("q-block-button");
      expect(className).toContain("q-bg-accent");
      expect(className).toContain("q-fg-bg");
      expect(className).toContain("q-rounded-md");
      expect(className).toContain("q-font-semibold");
    });
  });
});
