import { useState } from "react";
import { QueIcon } from "@/components/icon";
import { BUILDER_THEMES, type BuilderTheme } from "@/lib/builder-themes";
import type { BuilderTree } from "@/cms/blocks/builder-contract";
import { BlockRendererV2 } from "@/cms/renderer-v2";

/**
 * Step 117: Theme Presets v2 Modal per §U5 Card Grammar.
 *
 * Provides:
 * - Card gallery with large visual gradient/page previews.
 * - Tier & version badges.
 * - "Apply Tokens" (non-destructive style adoption) vs "Use Full Template".
 * - "Live Preview" mode with device frame toggles before applying.
 */

export function ThemeGalleryModal({
  open,
  onClose,
  onApplyThemeTokens,
  onApplyFullTheme,
}: {
  open: boolean;
  onClose: () => void;
  onApplyThemeTokens: (theme: BuilderTheme) => void;
  onApplyFullTheme: (theme: BuilderTheme) => void;
}) {
  const [selectedTheme, setSelectedTheme] = useState<BuilderTheme | null>(null);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [previewTheme, setPreviewTheme] = useState<BuilderTheme | null>(null);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Theme Gallery"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
    >
      <div className="relative flex h-[85vh] w-full max-w-5xl flex-col rounded-xl border border-border bg-background shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-foreground">Design Themes & Presets</h2>
            <p className="text-xs text-muted-foreground">
              Select an industry-tailored theme. Adopt global design tokens or instantiate full
              landing templates.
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

        {/* Gallery Content */}
        {previewTheme ? (
          <div className="flex flex-1 flex-col overflow-hidden bg-muted/40">
            {/* Live Preview Toolbar */}
            <div className="flex items-center justify-between border-b border-border bg-background px-6 py-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewTheme(null)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  <QueIcon name="chevron-left" size={14} /> Back to Gallery
                </button>
                <span className="text-muted-foreground">|</span>
                <span className="text-xs font-semibold">
                  {previewTheme.name} (v{previewTheme.version}.0)
                </span>
              </div>

              <div className="flex items-center gap-1 rounded bg-muted p-1">
                {(["desktop", "tablet", "mobile"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setPreviewDevice(d)}
                    className={`rounded px-2 py-0.5 text-xs font-medium capitalize transition-colors ${
                      previewDevice === d
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onApplyThemeTokens(previewTheme);
                    onClose();
                  }}
                  className="rounded border border-border px-3 py-1 text-xs font-medium hover:bg-accent"
                >
                  Adopt Tokens Only
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onApplyFullTheme(previewTheme);
                    onClose();
                  }}
                  className="rounded bg-primary px-3 py-1 text-xs font-medium text-primary-foreground hover:opacity-90"
                >
                  Apply Full Page
                </button>
              </div>
            </div>

            {/* Preview Frame */}
            <div className="flex-1 overflow-auto p-6 flex justify-center">
              <div
                className="w-full bg-background shadow-lg transition-[max-width] duration-200 border border-border rounded"
                style={{
                  maxWidth:
                    previewDevice === "mobile"
                      ? "390px"
                      : previewDevice === "tablet"
                        ? "820px"
                        : "1180px",
                }}
              >
                {previewTheme
                  .buildTree()
                  .root.map((sec) =>
                    sec.columns.map((col) =>
                      col.blocks.map((blk) => (
                        <BlockRendererV2
                          key={blk.id}
                          block={blk}
                          device={previewDevice}
                          globalStyles={previewTheme.globalStyles}
                        />
                      )),
                    ),
                  )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {BUILDER_THEMES.map((theme) => {
                const isSelected = selectedTheme?.key === theme.key;
                return (
                  <div
                    key={theme.key}
                    onClick={() => setSelectedTheme(theme)}
                    className={`group relative flex flex-col rounded-xl border transition-all cursor-pointer overflow-hidden ${
                      isSelected
                        ? "border-primary ring-2 ring-primary/20 shadow-md"
                        : "border-border bg-card hover:border-primary/50 hover:shadow-sm"
                    }`}
                  >
                    {/* Visual Card Header */}
                    <div
                      className="h-36 w-full p-4 flex flex-col justify-between text-white relative"
                      style={{ background: theme.previewGradient }}
                    >
                      <div className="flex items-center justify-between z-10">
                        <span className="rounded bg-black/40 px-2 py-0.5 text-[10px] font-semibold backdrop-blur-xs uppercase tracking-wider">
                          {theme.industry}
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="rounded bg-black/40 px-1.5 py-0.5 text-[9px] font-mono backdrop-blur-xs">
                            v{theme.version}.0
                          </span>
                          {theme.tier === "pro" && (
                            <span className="rounded bg-amber-500/80 px-1.5 py-0.5 text-[9px] font-bold">
                              PRO
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="z-10">
                        <div className="text-base font-bold tracking-tight">{theme.name}</div>
                        <div className="text-[11px] text-white/80 line-clamp-1">
                          {theme.tagline}
                        </div>
                      </div>

                      {/* Hover Action Overlay */}
                      <div className="absolute inset-0 bg-neutral-950/70 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-4 z-20">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewTheme(theme);
                          }}
                          className="rounded bg-white/20 backdrop-blur-xs px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/30"
                        >
                          Live Preview
                        </button>
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {theme.description}
                      </p>

                      {/* Token Summary Pills */}
                      <div className="flex flex-wrap gap-1.5 text-[10px]">
                        <span className="rounded bg-muted px-2 py-0.5 text-foreground font-mono">
                          {theme.globalStyles.typography?.headingRole}
                        </span>
                        <span className="rounded bg-muted px-2 py-0.5 text-foreground">
                          Btn: {theme.globalStyles.buttons?.radius}
                        </span>
                        <span className="rounded bg-muted px-2 py-0.5 text-foreground">
                          Layout: {theme.globalStyles.layout?.containerWidth}
                        </span>
                      </div>

                      {/* Action Bar */}
                      <div className="pt-2 border-t border-border flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onApplyThemeTokens(theme);
                            onClose();
                          }}
                          title="Adopt typography and button styles without overwriting blocks"
                          className="flex-1 rounded border border-border py-1 text-center text-xs font-medium text-foreground hover:bg-accent"
                        >
                          Adopt Tokens
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onApplyFullTheme(theme);
                            onClose();
                          }}
                          title="Replace canvas with this theme template"
                          className="flex-1 rounded bg-primary py-1 text-center text-xs font-medium text-primary-foreground hover:opacity-90"
                        >
                          Use Full Page
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
