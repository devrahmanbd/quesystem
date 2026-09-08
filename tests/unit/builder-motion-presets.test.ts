import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  BuilderMotionPresetSchema,
  type StyledBlock,
} from "@/cms/blocks/builder-contract";
import { compileBlockClasses } from "@/cms/builder/style-compiler";
import { KEPT_UNDER_REDUCED_MOTION } from "@/lib/accessibility-trust";

describe("Step 118: Motion Presets Contract & Reduced-Motion Enforcement", () => {
  const cssPath = resolve(process.cwd(), "src/styles.css");
  const cssContent = readFileSync(cssPath, "utf-8");

  describe("BuilderMotionPresetSchema", () => {
    it("validates closed set of entrance motion presets", () => {
      const validPresets = ["none", "fade-in", "slide-up", "scale-in"] as const;
      for (const preset of validPresets) {
        expect(BuilderMotionPresetSchema.parse(preset)).toBe(preset);
      }
    });

    it("strictly rejects unsanctioned or arbitrary animation names", () => {
      expect(() => BuilderMotionPresetSchema.parse("bounce")).toThrow();
      expect(() => BuilderMotionPresetSchema.parse("flip")).toThrow();
      expect(() => BuilderMotionPresetSchema.parse("rotate-90")).toThrow();
      expect(() => BuilderMotionPresetSchema.parse("spin-continuous")).toThrow();
    });
  });

  describe("Compiler Scoped Class Emission", () => {
    it("emits scoped q-motion utility classes for sanctioned presets", () => {
      const blockFade: StyledBlock = {
        id: "blk-fade",
        type: "heading",
        props: { text: "Hello" },
        motionPreset: "fade-in",
      };
      expect(compileBlockClasses(blockFade).className).toContain("q-motion-fade-in");

      const blockSlide: StyledBlock = {
        id: "blk-slide",
        type: "heading",
        props: { text: "Hello" },
        motionPreset: "slide-up",
      };
      expect(compileBlockClasses(blockSlide).className).toContain("q-motion-slide-up");

      const blockScale: StyledBlock = {
        id: "blk-scale",
        type: "heading",
        props: { text: "Hello" },
        motionPreset: "scale-in",
      };
      expect(compileBlockClasses(blockScale).className).toContain("q-motion-scale-in");
    });

    it("does not emit any motion class when motionPreset is 'none'", () => {
      const blockNone: StyledBlock = {
        id: "blk-none",
        type: "heading",
        props: { text: "Hello" },
        motionPreset: "none",
      };
      expect(compileBlockClasses(blockNone).className).not.toContain("q-motion");
    });
  });

  describe("Reduced Motion Silence & Sanctioned Spins", () => {
    it("nullifies all decorative motion presets under prefers-reduced-motion without losing opacity", () => {
      expect(cssContent).toContain("@media (prefers-reduced-motion: reduce)");
      expect(cssContent).toContain(".q-motion-fade-in");
      expect(cssContent).toContain(".q-motion-slide-up");
      expect(cssContent).toContain(".q-motion-scale-in");

      // Verify animation, transition, and transform are silenced to none !important
      const reducedIdx = cssContent.lastIndexOf("@media (prefers-reduced-motion: reduce)");
      const reducedBlock = cssContent.slice(reducedIdx);
      expect(reducedBlock).toContain("animation: none !important;");
      expect(reducedBlock).toContain("transform: none !important;");
      expect(reducedBlock).toContain("opacity: 1 !important;");
    });

    it("nullifies motion under programmatic [data-motion='reduced'] attribute", () => {
      expect(cssContent).toContain('[data-motion="reduced"] .q-motion-fade-in');
      expect(cssContent).toContain('[data-motion="reduced"] .q-motion-slide-up');
      expect(cssContent).toContain('[data-motion="reduced"] .q-motion-scale-in');
    });

    it("verifies only the two sanctioned spins survive per SYSTEM.md contract", () => {
      expect(KEPT_UNDER_REDUCED_MOTION).toContain("workspace-spin");
      expect(KEPT_UNDER_REDUCED_MOTION).toContain("workspace-workline-spin");
      expect(KEPT_UNDER_REDUCED_MOTION).toHaveLength(2);
    });
  });
});
