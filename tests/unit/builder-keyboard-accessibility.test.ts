import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  KeyboardShortcutsDialog,
  KEYBOARD_SHORTCUTS,
} from "@/components/builder/keyboard-shortcuts-dialog";
import { BuilderCanvas } from "@/components/builder/canvas";
import type { BuilderTree } from "@/cms/blocks/builder-contract";
import type { TenantData } from "@/cms/renderer";

const mockTenant: TenantData = {
  id: "tenant-test",
  name: "Test Org",
  slug: "test-org",
};

const mockTree: BuilderTree = {
  version: 2,
  root: [
    {
      id: "sec-1",
      columns: [
        {
          id: "col-1",
          width: "12",
          blocks: [
            {
              id: "blk-1",
              type: "hero",
              headline: "Test Heading",
              subheadline: "Subtitle",
              ctaText: "Click me",
              ctaLink: "#",
            },
          ],
        },
      ],
    },
  ],
};

describe("Step 101: Builder Keyboard Accessibility & Shortcuts Keymap", () => {
  it("exports documented keymap with complete coverage of builder actions", () => {
    expect(KEYBOARD_SHORTCUTS.length).toBeGreaterThanOrEqual(10);
    const categories = new Set(KEYBOARD_SHORTCUTS.map((s) => s.category));
    expect(categories.has("Navigation & Selection")).toBe(true);
    expect(categories.has("Editing & History")).toBe(true);
    expect(categories.has("Arrangement")).toBe(true);
    expect(categories.has("System & Help")).toBe(true);

    const keys = KEYBOARD_SHORTCUTS.map((s) => s.key);
    expect(keys.some((k) => k.includes("Z"))).toBe(true); // Undo
    expect(keys.some((k) => k.includes("S"))).toBe(true); // Save
    expect(keys.some((k) => k.includes("D"))).toBe(true); // Duplicate
    expect(keys.some((k) => k.includes("Del") || k.includes("⌫"))).toBe(true); // Remove
    expect(keys.some((k) => k.includes("?"))).toBe(true); // Shortcuts cheat sheet
    expect(keys.some((k) => k.includes("Esc"))).toBe(true); // Escape
  });

  it("renders accessible keyboard shortcuts dialog with ARIA attributes and focus trap contract", () => {
    const html = renderToStaticMarkup(
      React.createElement(KeyboardShortcutsDialog, {
        open: true,
        onClose: () => {},
      }),
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="shortcuts-dialog-title"');
    expect(html).toContain('id="shortcuts-dialog-title"');
    expect(html).toContain("Keyboard Shortcuts");
    expect(html).toContain("Navigation &amp; Selection");
    expect(html).toContain("Editing &amp; History");
    expect(html).toContain("Close shortcuts dialog");
  });

  it("returns null when shortcuts dialog is closed", () => {
    const html = renderToStaticMarkup(
      React.createElement(KeyboardShortcutsDialog, {
        open: false,
        onClose: () => {},
      }),
    );

    expect(html).toBe("");
  });

  it("enables pointer-free keyboard traversal across canvas sections, columns, and blocks", () => {
    const html = renderToStaticMarkup(
      React.createElement(BuilderCanvas, {
        tree: mockTree,
        device: "desktop",
        selectedId: "blk-1",
        editingId: null,
        onSelect: () => {},
        onInsertIntoColumn: () => {},
        onRemoveBlock: () => {},
        onAddSection: () => {},
        onMoveBlock: () => {},
        onDuplicateBlock: () => {},
        onUpdateBlockProp: () => {},
        tenant: mockTenant,
      }),
    );

    // Section accessibility
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="Section 1 column"');

    // Column accessibility
    expect(html).toContain('aria-label="Column"');

    // Block accessibility
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Hero block"');
  });
});
