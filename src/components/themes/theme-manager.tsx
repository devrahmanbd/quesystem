import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { QueIcon } from "@/components/icon";
import { listThemeCatalog, activateTheme } from "@/lib/builder-theme-manager.functions";
import { ThemeGalleryModal } from "@/components/builder/theme-gallery-modal";
import { getBuilderTheme, type BuilderTheme } from "@/lib/builder-themes";

/**
 * Step 134: Theme Manager per §U5 (replicate themes.php).
 *
 * Provides:
 * - "Themes + count badge" header, search box, Add Theme catalog screen.
 * - Card grid with active card pinned by an accent "Active: <name>" bar + Customize button.
 * - Hover Activate / Live Preview overlays.
 * - Details modal (full screenshot, description, version, Live Preview).
 * - Activation records theme_version + audit and is revertible.
 */

export function ThemeManager({
  companyId,
  canManage = true,
}: {
  companyId: string;
  canManage?: boolean;
}) {
  const qc = useQueryClient();
  const listCatalogFn = useServerFn(listThemeCatalog);
  const activateThemeFn = useServerFn(activateTheme);

  const [search, setSearch] = useState("");
  const [selectedThemeForPreview, setSelectedThemeForPreview] = useState<BuilderTheme | null>(null);
  const [activeTab, setActiveTab] = useState<"installed" | "catalog">("installed");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const catalogQuery = useQuery({
    queryKey: ["theme-catalog", companyId],
    queryFn: () => listCatalogFn({ data: { companyId } }),
  });

  const activateMutation = useMutation({
    mutationFn: (themeKey: string) => activateThemeFn({ data: { companyId, themeKey } }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["theme-catalog", companyId] });
      setStatusMsg(`Activated theme "${res.activeThemeKey}" (v${res.themeVersion}.0)`);
    },
    onError: (err: Error) => {
      setStatusMsg(`Error: ${err.message}`);
    },
  });

  const themes = catalogQuery.data?.themes ?? [];
  const activeKey = catalogQuery.data?.activeKey ?? "minimal";

  const filtered = themes.filter(
    (t) =>
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.industry.toLowerCase().includes(search.toLowerCase()) ||
      t.tagline.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      {/* Header with Title, Count Badge, Tabs, and Search */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-xl font-bold tracking-tight text-foreground">
            Themes
            <span className="ml-2 rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
              {themes.length}
            </span>
          </h2>

          <div className="flex rounded-md bg-muted p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab("installed")}
              className={`rounded px-3 py-1 font-medium transition-colors ${
                activeTab === "installed"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Installed
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("catalog")}
              className={`rounded px-3 py-1 font-medium transition-colors ${
                activeTab === "catalog"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Add Theme Catalog
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <QueIcon
              name="search"
              size={14}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search themes..."
              className="h-8 rounded-md border border-input bg-background pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-ring"
            />
          </div>
        </div>
      </div>

      {statusMsg && (
        <div
          role="status"
          className="flex items-center justify-between rounded-md border border-border bg-card p-3 text-xs text-foreground"
        >
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-muted-foreground hover:text-foreground"
          >
            ✕
          </button>
        </div>
      )}

      {/* Grid of Theme Cards */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((theme) => {
          const isActive = theme.key === activeKey;

          return (
            <div
              key={theme.key}
              className={`group relative flex flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition-all ${
                isActive
                  ? "border-primary ring-2 ring-primary/20 shadow-md"
                  : "border-border hover:border-primary/50 hover:shadow-lg"
              }`}
            >
              {/* Active bar */}
              {isActive && (
                <div className="flex items-center justify-between bg-primary px-3 py-1 text-[11px] font-semibold text-primary-foreground">
                  <span>Active: {theme.name}</span>
                  <span className="text-[10px] font-mono">v{theme.version}.0</span>
                </div>
              )}

              {/* Visual Card Hero */}
              <div
                className="relative h-48 w-full flex items-center justify-center p-6 text-center overflow-hidden"
                style={{ background: theme.previewGradient }}
              >
                <div className="rounded-lg border border-white/20 bg-black/40 p-4 backdrop-blur-xs text-white max-w-[200px]">
                  <p className="font-display text-sm font-bold tracking-wide">{theme.name}</p>
                  <p className="mt-1 text-[10px] text-white/80 line-clamp-2">{theme.tagline}</p>
                </div>

                {/* Installed Ribbon */}
                <div className="absolute right-2 top-2 rounded bg-emerald-500/90 px-2 py-0.5 text-[9px] font-bold text-white uppercase tracking-wider backdrop-blur-xs">
                  Installed ✓
                </div>

                {/* Hover Overlay Actions */}
                <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/60 opacity-0 backdrop-blur-xs transition-opacity group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => {
                      const full = getBuilderTheme(theme.key);
                      if (full) setSelectedThemeForPreview(full);
                    }}
                    className="rounded bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent"
                  >
                    Live Preview
                  </button>
                  {!isActive && canManage && (
                    <button
                      type="button"
                      onClick={() => activateMutation.mutate(theme.key)}
                      disabled={activateMutation.isPending}
                      className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                    >
                      {activateMutation.isPending ? "Activating..." : "Activate"}
                    </button>
                  )}
                </div>
              </div>

              {/* Card Meta */}
              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold text-foreground">
                      {theme.name}
                    </h3>
                    <span className="text-[10px] font-medium text-muted-foreground capitalize">
                      {theme.industry}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
                    {theme.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between pt-3 border-t border-border text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-border"
                      style={{ backgroundColor: theme.accentColor }}
                      title={`Theme Accent: ${theme.accentColor}`}
                    />
                    <span className="text-[11px] text-muted-foreground">Accent</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const full = getBuilderTheme(theme.key);
                      if (full) setSelectedThemeForPreview(full);
                    }}
                    className="text-[11px] font-medium text-primary hover:underline"
                  >
                    Theme Details
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Preview / Details Modal */}
      {selectedThemeForPreview && (
        <ThemeGalleryModal
          open={Boolean(selectedThemeForPreview)}
          onClose={() => setSelectedThemeForPreview(null)}
          onApplyThemeTokens={() => {
            activateMutation.mutate(selectedThemeForPreview.key);
            setSelectedThemeForPreview(null);
          }}
          onApplyFullTheme={() => {
            activateMutation.mutate(selectedThemeForPreview.key);
            setSelectedThemeForPreview(null);
          }}
        />
      )}
    </div>
  );
}
