import { useState } from "react";
import { QueIcon } from "@/components/icon";
import { STARTER_TEMPLATES, type StarterTemplate } from "@/lib/builder-templates";
import type { BuilderTree } from "@/cms/blocks/builder-contract";
import { BlockRendererV2 } from "@/cms/renderer-v2";

/**
 * Step 129 & 131: Template Picker Modal per §U3 Pattern-Chooser.
 *
 * Provides:
 * - Starter template library (Home, About, Services, Contact, Pricing, Coming-Soon).
 * - Preview card with gradient hero, name, description, and category.
 * - Live Preview mode before applying.
 * - Two-step confirmation (insert at end vs replace entire page) with undo reassurance.
 */

export function TemplatePickerModal({
  open,
  companyName = "Aura Studio",
  onClose,
  onApplyTemplate,
}: {
  open: boolean;
  companyName?: string;
  onClose: () => void;
  onApplyTemplate: (tree: BuilderTree, mode: "replace" | "append") => void;
}) {
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [previewTemplate, setPreviewTemplate] = useState<StarterTemplate | null>(null);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [confirmMode, setConfirmMode] = useState<"replace" | "append" | null>(null);

  if (!open) return null;

  const categories = [
    { id: "all", label: "All Templates" },
    { id: "home", label: "Home" },
    { id: "about", label: "About" },
    { id: "services", label: "Services" },
    { id: "contact", label: "Contact" },
    { id: "pricing", label: "Pricing" },
    { id: "coming-soon", label: "Coming Soon" },
  ];

  const filtered =
    selectedCategory === "all"
      ? STARTER_TEMPLATES
      : STARTER_TEMPLATES.filter((t) => t.category === selectedCategory);

  const handleConfirmApply = () => {
    if (!previewTemplate || !confirmMode) return;
    const tree = previewTemplate.buildTree(companyName);
    onApplyTemplate(tree, confirmMode);
    setConfirmMode(null);
    setPreviewTemplate(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Template Library"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
    >
      <div className="relative flex h-[85vh] w-full max-w-5xl flex-col rounded-xl border border-border bg-background shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-foreground">Starter Template Library</h2>
            <p className="text-xs text-muted-foreground">
              Choose a curated, versioned starting pattern for your page. Preview before applying.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <QueIcon name="close" size={18} />
          </button>
        </div>

        {/* Live Preview View */}
        {previewTemplate ? (
          <div className="flex flex-1 flex-col overflow-hidden bg-muted/40">
            {/* Toolbar */}
            <div className="flex items-center justify-between border-b border-border bg-background px-6 py-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewTemplate(null);
                    setConfirmMode(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  <QueIcon name="chevron-left" size={14} /> Back to Library
                </button>
                <span className="text-muted-foreground">|</span>
                <span className="text-xs font-semibold">
                  {previewTemplate.name} (v{previewTemplate.version}.0)
                </span>
              </div>

              {/* Device Selector */}
              <div className="flex items-center gap-1 rounded-md bg-muted p-0.5">
                {(["desktop", "tablet", "mobile"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setPreviewDevice(d)}
                    className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${
                      previewDevice === d
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>

              {/* Action Buttons with 2-Step Confirmation */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmMode("append")}
                  className="rounded border border-border bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent"
                >
                  Insert at End
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmMode("replace")}
                  className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
                >
                  Replace Page
                </button>
              </div>
            </div>

            {/* Confirmation Overlay Alert */}
            {confirmMode && (
              <div className="border-b border-warning/40 bg-warning/15 px-6 py-3 text-xs flex items-center justify-between text-warning-foreground">
                <div className="flex items-center gap-2 font-medium">
                  <QueIcon name="alert" size={16} />
                  <span>
                    {confirmMode === "replace"
                      ? "Are you sure you want to replace existing sections? You can undo this action via Undo (⌘Z) or History."
                      : "Append template sections to the end of your page?"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmMode(null)}
                    className="rounded px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmApply}
                    className="rounded bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:opacity-90"
                  >
                    Confirm &amp; Apply
                  </button>
                </div>
              </div>
            )}

            {/* Canvas Preview Frame */}
            <div className="flex-1 overflow-auto p-6">
              <div
                className="mx-auto bg-white text-neutral-900 shadow-md transition-all duration-200"
                style={{
                  maxWidth:
                    previewDevice === "desktop"
                      ? "1024px"
                      : previewDevice === "tablet"
                        ? "768px"
                        : "390px",
                }}
              >
                {previewTemplate.buildTree(companyName).root.map((sec) => (
                  <div key={sec.id} className="border-b border-border/20 p-4">
                    {sec.columns.map((col) => (
                      <div key={col.id} className="space-y-4">
                        {col.blocks.map((blk) => (
                          <BlockRendererV2 key={blk.id} block={blk as any} device={previewDevice} />
                        ))}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col overflow-hidden">
            {/* Category Filter Tabs */}
            <div className="flex items-center gap-2 border-b border-border bg-card px-6 py-2 overflow-x-auto">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    selectedCategory === cat.id
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Grid of Templates */}
            <div className="flex-1 overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((tpl) => (
                  <div
                    key={tpl.key}
                    className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs transition-all hover:border-primary/50 hover:shadow-lg"
                  >
                    {/* Visual Card Header */}
                    <div
                      className="relative h-44 w-full flex items-center justify-center p-4 text-center overflow-hidden"
                      style={{ background: tpl.previewGradient }}
                    >
                      <div className="rounded-md border border-white/20 bg-black/40 px-3 py-1.5 backdrop-blur-xs">
                        <p className="font-display text-xs font-bold text-white tracking-wide">
                          {tpl.name}
                        </p>
                        <span className="text-[10px] text-white/75 capitalize">{tpl.category}</span>
                      </div>
                    </div>

                    {/* Meta info */}
                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-sm font-semibold text-foreground">
                            {tpl.name}
                          </h3>
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[9px] font-mono text-muted-foreground">
                            v{tpl.version}.0
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                          {tpl.description}
                        </p>
                      </div>

                      {/* Action buttons */}
                      <div className="mt-4 flex items-center gap-2 pt-2 border-t border-border">
                        <button
                          type="button"
                          onClick={() => setPreviewTemplate(tpl)}
                          className="flex-1 rounded border border-border bg-background py-1.5 text-xs font-medium hover:bg-accent text-foreground"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewTemplate(tpl);
                            setConfirmMode("replace");
                          }}
                          className="flex-1 rounded bg-primary py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
                        >
                          Use Template
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
