import { describe, it, expect } from "vitest";
import { STARTER_TEMPLATES, getStarterTemplate } from "@/lib/builder-templates";
import { BuilderTreeSchema } from "@/cms/blocks/builder-contract";
import { normalizeForEditor, serializeForSave } from "@/lib/builder-normalize";

describe("Step 129: Starter Template Library", () => {
  it("defines all 6 canonical starter templates with versioning and preview gradients", () => {
    expect(STARTER_TEMPLATES.length).toBe(6);
    const keys = STARTER_TEMPLATES.map((t) => t.key);
    expect(keys).toContain("starter_home");
    expect(keys).toContain("starter_about");
    expect(keys).toContain("starter_services");
    expect(keys).toContain("starter_contact");
    expect(keys).toContain("starter_pricing");
    expect(keys).toContain("starter_coming_soon");

    for (const tpl of STARTER_TEMPLATES) {
      expect(tpl.version).toBe(1);
      expect(tpl.name.length).toBeGreaterThan(0);
      expect(tpl.description.length).toBeGreaterThan(10);
      expect(tpl.previewGradient).toMatch(/linear-gradient/);
    }
  });

  it("can lookup template by key or category", () => {
    const home = getStarterTemplate("starter_home");
    expect(home).toBeDefined();
    expect(home?.category).toBe("home");

    const pricing = getStarterTemplate("pricing");
    expect(pricing).toBeDefined();
    expect(pricing?.key).toBe("starter_pricing");
  });

  it("every starter template produces a valid, non-empty BuilderTree that passes Zod schema", () => {
    for (const tpl of STARTER_TEMPLATES) {
      const tree = tpl.buildTree("Radiance MedSpa");

      // Verify schema conformance
      const parseResult = BuilderTreeSchema.safeParse(tree);
      expect(
        parseResult.success,
        `Template ${tpl.key} failed Zod validation: ${JSON.stringify(parseResult.error)}`,
      ).toBe(true);

      // Verify root sections and columns exist
      expect(tree.root.length).toBeGreaterThanOrEqual(1);
      for (const sec of tree.root) {
        expect(sec.columns.length).toBeGreaterThanOrEqual(1);
        for (const col of sec.columns) {
          expect(col.blocks.length).toBeGreaterThanOrEqual(1);
          for (const blk of col.blocks) {
            expect(blk.type).toBeDefined();
            expect(blk.props).toBeDefined();
          }
        }
      }

      // Verify globalStyles contract
      expect(tree.globalStyles.colors.canvasBg).toBe("bg");
      expect(tree.globalStyles.buttons.radius).toBe("md");
      expect(tree.globalStyles.typography.headingRole).toBe("display");
      expect(tree.globalStyles.layout.containerWidth).toBe("boxed");

      // Verify editor normalize and save serialization roundtrips
      const editorResult = normalizeForEditor(tree);
      expect(editorResult.ok).toBe(true);

      const saveResult = serializeForSave(tree);
      expect(saveResult.ok).toBe(true);
    }
  });

  it("interpolates company name into template headlines and content", () => {
    const home = getStarterTemplate("starter_home")!;
    const tree = home.buildTree("Aura Sanctuary");
    const jsonStr = JSON.stringify(tree);
    expect(jsonStr).toContain("Aura Sanctuary");
  });
});
