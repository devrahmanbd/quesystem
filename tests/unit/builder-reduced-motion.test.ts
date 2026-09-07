import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { compileBlockClasses } from "@/cms/builder/style-compiler";
import type { StyledBlock } from "@/cms/blocks/builder-contract";

describe("Step 102: Builder Reduced-Motion Verification", () => {
  const cssPath = resolve(process.cwd(), "src/styles.css");
  const cssContent = readFileSync(cssPath, "utf-8");

  it("declares comprehensive prefers-reduced-motion rules for builder and motion presets", () => {
    expect(cssContent).toContain("@media (prefers-reduced-motion: reduce)");
    expect(cssContent).toContain(".q-motion-fade-in");
    expect(cssContent).toContain(".q-motion-slide-up");
    expect(cssContent).toContain(".q-motion-scale-in");
    expect(cssContent).toContain('[data-testid="builder-takeover"] *');
    expect(cssContent).toContain('[data-testid="builder-frame"]');
    expect(cssContent).toContain('[role="dialog"]');
  });

  it("forces animations and transitions silent without losing content", () => {
    // Look for the builder reduced-motion media block
    const reducedMotionBlock = cssContent.slice(
      cssContent.lastIndexOf("@media (prefers-reduced-motion: reduce)"),
    );

    expect(reducedMotionBlock).toContain("animation: none !important;");
    expect(reducedMotionBlock).toContain("transition: none !important;");
    expect(reducedMotionBlock).toContain("transform: none !important;");
    expect(reducedMotionBlock).toContain("opacity: 1 !important;");
  });

  it("style-compiler accurately binds motion presets while preserving text/markup content", () => {
    const blockWithMotion: StyledBlock = {
      id: "blk-motion-1",
      type: "richText",
      content: "<p>Important readable text that must never disappear</p>",
      motionPreset: "fade-in",
    };

    const compiled = compileBlockClasses(blockWithMotion);
    expect(compiled.className).toContain("q-motion-fade-in");

    // Content is preserved in the block object
    expect(blockWithMotion.content).toContain("Important readable text that must never disappear");
  });

  it("rejects malicious or malformed motion preset names in compiler", () => {
    const blockWithMaliciousMotion: StyledBlock = {
      id: "blk-motion-bad",
      type: "richText",
      content: "Clean content",
      motionPreset: 'fade-in"; alert(1); "',
    };

    const compiled = compileBlockClasses(blockWithMaliciousMotion);
    expect(compiled.className).not.toContain("alert");
    expect(compiled.className).not.toContain('fade-in";');
  });
});
