import { describe, it, expect } from "vitest";
import { copyBlockStyle, pasteBlockStyle } from "@/cms/builder/tree-ops";
import type { BuilderTree, StyledBlock } from "@/cms/blocks/builder-contract";
import { createDefaultGlobalStyles } from "@/cms/blocks/builder-contract";

describe("Builder Style-Only Clipboard (Step 122 & 125)", () => {
  const sampleTree: BuilderTree = {
    schemaVersion: 2,
    globalStyles: createDefaultGlobalStyles(),
    root: [
      {
        id: "sec-1",
        columns: [
          {
            id: "col-1",
            blocks: [
              {
                id: "blk-hero",
                type: "hero",
                props: {
                  eyebrow: "Exclusive",
                  title: "Original Hero Title",
                  subtitle: "Hero Subtitle",
                },
                style: {
                  bg: "accent",
                  color: "accent",
                  paddingTop: "2xl",
                  paddingBottom: "2xl",
                  radius: "lg",
                  shadow: "xl",
                },
                responsive: {
                  mobile: {
                    paddingTop: "md",
                    paddingBottom: "md",
                  },
                },
                customClasses: ["glass-effect", "hero-glow"],
                motionPreset: "slide-up",
              } as StyledBlock,
              {
                id: "blk-cta",
                type: "cta",
                props: {
                  title: "Target CTA Title",
                  description: "Keep this description unchanged",
                  primaryLabel: "Book Now",
                  primaryHref: "/book",
                },
                style: {
                  bg: "bg",
                  color: "fg",
                },
              } as StyledBlock,
            ],
          },
        ],
      },
    ],
  };

  it("copies styling, responsive overrides, custom classes, and motion preset without content props", () => {
    const payload = copyBlockStyle(sampleTree, "blk-hero");
    expect(payload).not.toBeNull();
    expect(payload?.style).toEqual({
      bg: "accent",
      color: "accent",
      paddingTop: "2xl",
      paddingBottom: "2xl",
      radius: "lg",
      shadow: "xl",
    });
    expect(payload?.responsive).toEqual({
      mobile: {
        paddingTop: "md",
        paddingBottom: "md",
      },
    });
    expect(payload?.customClasses).toEqual(["glass-effect", "hero-glow"]);
    expect(payload?.motionPreset).toBe("slide-up");

    // Must NOT contain any block props or block identity
    expect((payload as unknown as Record<string, unknown>).props).toBeUndefined();
    expect((payload as unknown as Record<string, unknown>).id).toBeUndefined();
    expect((payload as unknown as Record<string, unknown>).type).toBeUndefined();
  });

  it("pastes styles onto target block while strictly preserving target props, type, and id", () => {
    const payload = copyBlockStyle(sampleTree, "blk-hero");
    expect(payload).not.toBeNull();

    const result = pasteBlockStyle(sampleTree, "blk-cta", payload!);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const targetBlock = result.tree.root[0].columns[0].blocks[1] as StyledBlock;
    expect(targetBlock.id).toBe("blk-cta");
    expect(targetBlock.type).toBe("cta");

    // Props must remain completely untouched!
    expect(targetBlock.props).toEqual({
      title: "Target CTA Title",
      description: "Keep this description unchanged",
      primaryLabel: "Book Now",
      primaryHref: "/book",
    });

    // Style, responsive overrides, customClasses, and motionPreset must be updated
    expect(targetBlock.style).toEqual(payload?.style);
    expect(targetBlock.responsive).toEqual(payload?.responsive);
    expect(targetBlock.customClasses).toEqual(payload?.customClasses);
    expect(targetBlock.motionPreset).toBe("slide-up");
  });

  it("handles non-existent source and target gracefully", () => {
    const copyMissing = copyBlockStyle(sampleTree, "non-existent-block");
    expect(copyMissing).toBeNull();

    const pasteMissing = pasteBlockStyle(sampleTree, "non-existent-block", {
      style: { bg: "accent" },
    });
    expect(pasteMissing.ok).toBe(false);
  });

  it("ensures deep cloned style copies do not mutate original source block", () => {
    const payload = copyBlockStyle(sampleTree, "blk-hero")!;
    const result = pasteBlockStyle(sampleTree, "blk-cta", payload);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    // Mutate the target block's style object
    (result.tree.root[0].columns[0].blocks[1] as StyledBlock).style.bg = "muted";

    // Original block must be unaffected
    const originalHero = sampleTree.root[0].columns[0].blocks[0] as StyledBlock;
    expect(originalHero.style.bg).toBe("accent");
  });
});
