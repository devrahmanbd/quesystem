import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  addSectionWithLayout,
  createBlock,
  insertBlock,
  updateBlockProp,
  updateBlockStyle,
  updateBlockAdvanced,
  STRUCTURE_PRESETS,
} from "@/cms/builder/tree-ops";
import type { TreeOpResult } from "@/cms/builder/tree-ops";
import { emptyBuilderTree, serializeForSave } from "@/lib/builder-normalize";
import { validatePublishPayload } from "@/lib/builder-publish.server";
import { PublicRendererV2 } from "@/cms/renderer-v2";
import type { TenantData } from "@/cms/renderer";

const mockTenant: TenantData = {
  id: "tenant-enterprise-1",
  name: "Apex Health Clinics",
  slug: "apex-health",
};

function unwrap(res: TreeOpResult) {
  expect(res.ok).toBe(true);
  if (!res.ok) throw new Error(res.detail);
  return res.tree;
}

describe("Step 104: Phase E Exit — End-to-End Fixture Build-and-Publish Test", () => {
  it("builds a complex multi-section page in builder, validates publish, and renders via PublicRendererV2", () => {
    // 1. Start from canonical empty document
    let tree = emptyBuilderTree();
    expect(tree.root.length).toBe(0);

    // 2. Add a 2-column section using structure preset (step 85)
    const preset = STRUCTURE_PRESETS[1]; // 2col-eq
    tree = unwrap(addSectionWithLayout(tree, "sec-1", ["col-1", "col-2"], preset));
    expect(tree.root[0].columns.length).toBe(2);

    // 3. Insert Hero block in left column
    const heroBlock = createBlock("hero", "blk-hero-1");
    expect(heroBlock).not.toBeNull();
    if (!heroBlock) return;

    tree = unwrap(insertBlock(tree, "col-1", heroBlock, 0));

    // Configure Hero props and styles
    tree = unwrap(updateBlockProp(tree, "blk-hero-1", "title", "Precision Care for Modern Life"));
    tree = unwrap(
      updateBlockProp(
        tree,
        "blk-hero-1",
        "subtitle",
        "Book your consultation with board-certified practitioners.",
      ),
    );
    tree = unwrap(updateBlockProp(tree, "blk-hero-1", "ctaLabel", "Schedule Now"));
    tree = unwrap(
      updateBlockProp(tree, "blk-hero-1", "ctaHref", "https://apex.que.qubickle.com/book"),
    );
    tree = unwrap(updateBlockStyle(tree, "blk-hero-1", "padding", "lg"));
    tree = unwrap(
      updateBlockAdvanced(tree, "blk-hero-1", {
        anchor: "hero-intro",
        customClasses: ["clinic-hero-vip"],
        motionPreset: "fade-in",
      }),
    );

    // 4. Insert CTA block in right column
    const ctaBlock = createBlock("cta", "blk-cta-1");
    expect(ctaBlock).not.toBeNull();
    if (!ctaBlock) return;

    tree = unwrap(insertBlock(tree, "col-2", ctaBlock, 0));

    tree = unwrap(updateBlockProp(tree, "blk-cta-1", "title", "Direct Telehealth Access"));
    tree = unwrap(updateBlockProp(tree, "blk-cta-1", "body", "Instant triage within 5 minutes."));
    tree = unwrap(updateBlockProp(tree, "blk-cta-1", "ctaLabel", "Start Visit"));
    tree = unwrap(
      updateBlockProp(tree, "blk-cta-1", "ctaHref", "https://apex.que.qubickle.com/telehealth"),
    );

    // 5. Attach SEO and Serialize for Save
    tree.seo = {
      title: "Precision Care — Apex Health",
      description: "Consultation booking and live capacity waitlist for Apex Health.",
    };

    const serialized = serializeForSave(tree);
    expect(serialized.ok).toBe(true);
    if (!serialized.ok) return;

    expect(serialized.payload.blocks.length).toBe(2);
    expect(serialized.payload.seo.title).toBe("Precision Care — Apex Health");

    // 6. Execute Enterprise Publish Validation Pipeline (Step 96/100)
    const publishCheck = validatePublishPayload(tree);
    expect(publishCheck.ok).toBe(true);
    if (!publishCheck.ok) return;

    expect(publishCheck.flatBlocks.length).toBe(2);
    expect(publishCheck.tree.root.length).toBe(1);

    // 7. Render published tree via PublicRendererV2 SSR
    const html = renderToStaticMarkup(
      React.createElement(PublicRendererV2, {
        tree: publishCheck.tree,
        tenant: mockTenant,
      }),
    );

    // Verify HTML integrity and design tokens
    expect(html).toContain("Precision Care for Modern Life");
    expect(html).toContain("Book your consultation with board-certified practitioners.");
    expect(html).toContain("Schedule Now");
    expect(html).toContain("Direct Telehealth Access");
    expect(html).toContain("Instant triage within 5 minutes.");
    expect(html).toContain("Start Visit");

    // Verify styling, custom classes, anchors, and motion classes
    expect(html).toContain('id="hero-intro"');
    expect(html).toContain("clinic-hero-vip");
    expect(html).toContain("q-motion-fade-in");
    expect(html).toContain("q-section");
    expect(html).toContain("q-column");

    // Verify safe link sanitization
    expect(html).toContain('href="https://apex.que.qubickle.com/book"');
    expect(html).toContain('href="https://apex.que.qubickle.com/telehealth"');
  });
});
