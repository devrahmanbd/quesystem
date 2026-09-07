import { useState } from "react";
import { QueIcon } from "@/components/icon";
import { WidgetsPanel } from "@/components/builder/widgets-panel";
import type { BuilderTree, StyledBlock } from "@/cms/blocks/builder-contract";
import type { BlockKind } from "@/cms/blocks/registry";
import { BUILDER_WIDGET_LABELS, elementTrail } from "@/cms/builder/tree-ops";
import {
  type DeviceMode,
  getOverrideOrigin,
  resolveResponsiveStyle,
  validateAnchor,
  validateLink,
  validateVideoUrl,
} from "@/cms/builder/responsive-engine";

/**
 * §U4 Inspector panel (TODO.md steps 89, 90, 91, 94).
 *
 * Left panel switches between widget picker and "Edit <Element>" with 3 tabs:
 *   - General: widget content props (h1-h6, rich text, image alt, button links, video URL)
 *   - Style: 10 collapsible accordions with responsive inheritance indicators & override clearance
 *   - Advanced: element id/anchor, class allowlist, per-device visibility, motion presets
 */

type InspectorTab = "general" | "style" | "advanced";

export function Inspector({
  tree,
  selectedId,
  device = "desktop",
  onInsert,
  onUpdateBlockProp,
  onUpdateBlockStyle,
  onUpdateResponsiveStyle,
  onClearResponsiveOverride,
  onUpdateBlockAdvanced,
  onUpdateBlockVisibility,
  onClearSelection,
}: {
  tree: BuilderTree;
  selectedId: string | null;
  device?: DeviceMode;
  onInsert: (kind: BlockKind) => void;
  onUpdateBlockProp: (blockId: string, key: string, value: unknown) => void;
  onUpdateBlockStyle: (blockId: string, styleKey: string, value: string) => void;
  onUpdateResponsiveStyle?: (
    blockId: string,
    device: DeviceMode,
    styleKey: string,
    value: string,
  ) => void;
  onClearResponsiveOverride?: (
    blockId: string,
    device: DeviceMode,
    styleKey: string,
  ) => void;
  onUpdateBlockAdvanced?: (
    blockId: string,
    patch: { anchor?: string; customClasses?: string[]; motionPreset?: string },
  ) => void;
  onUpdateBlockVisibility?: (
    blockId: string,
    device: DeviceMode,
    hidden: boolean,
  ) => void;
  onClearSelection: () => void;
}) {
  const [tab, setTab] = useState<InspectorTab>("general");

  if (!selectedId) {
    return <WidgetsPanel onInsert={onInsert} />;
  }

  // Find the selected element.
  let selectedBlock: StyledBlock | null = null;
  let selectedKind: "section" | "column" | "block" | null = null;
  for (const section of tree.root) {
    if (section.id === selectedId) {
      selectedKind = "section";
      break;
    }
    for (const column of section.columns) {
      if (column.id === selectedId) {
        selectedKind = "column";
        break;
      }
      const block = column.blocks.find((b) => b.id === selectedId);
      if (block) {
        selectedBlock = block;
        selectedKind = "block";
        break;
      }
    }
    if (selectedKind) break;
  }

  const breadcrumb = elementTrail(tree, selectedId);
  const breadcrumbLabel = breadcrumb.map((b) => b.label).join(" › ");

  const elementLabel =
    selectedKind === "block" && selectedBlock
      ? BUILDER_WIDGET_LABELS[selectedBlock.type] ?? selectedBlock.type
      : selectedKind === "section"
        ? "Section"
        : selectedKind === "column"
          ? "Column"
          : "Element";

  return (
    <div className="flex h-full flex-col" data-testid="builder-inspector">
      {/* Inspector header */}
      <div className="border-b border-border px-3 py-2.5">
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold" title={`Edit ${elementLabel}`}>
              Edit {elementLabel}
            </p>
            {breadcrumbLabel && (
              <p className="mt-0.5 truncate text-[10px] text-muted-foreground" title={breadcrumbLabel}>
                {breadcrumbLabel}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClearSelection}
            aria-label="Close inspector"
            className="ml-2 shrink-0 rounded p-1 hover:bg-accent"
          >
            <QueIcon name="close" size={14} />
          </button>
        </div>
        {/* Tabs — only for block elements */}
        {selectedKind === "block" && (
          <div
            className="mt-2.5 flex gap-0.5 rounded-md bg-muted p-0.5"
            role="tablist"
            aria-label="Inspector tabs"
          >
            {(["general", "style", "advanced"] as InspectorTab[]).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`flex-1 rounded px-2 py-1 text-[11px] font-medium capitalize transition-colors ${
                  tab === t
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Inspector body */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {selectedKind === "block" && selectedBlock && (
          <>
            {tab === "general" && (
              <GeneralTab
                block={selectedBlock}
                onUpdateProp={(key, value) => onUpdateBlockProp(selectedBlock!.id, key, value)}
              />
            )}
            {tab === "style" && (
              <StyleTab
                block={selectedBlock}
                device={device}
                onUpdateStyle={(styleKey, value) => {
                  if (device === "desktop" || !onUpdateResponsiveStyle) {
                    onUpdateBlockStyle(selectedBlock!.id, styleKey, value);
                  } else {
                    onUpdateResponsiveStyle(selectedBlock!.id, device, styleKey, value);
                  }
                }}
                onClearOverride={(styleKey) => {
                  if (onClearResponsiveOverride) {
                    onClearResponsiveOverride(selectedBlock!.id, device, styleKey);
                  }
                }}
              />
            )}
            {tab === "advanced" && (
              <AdvancedTab
                block={selectedBlock}
                device={device}
                onUpdateAdvanced={(patch) => {
                  if (onUpdateBlockAdvanced) onUpdateBlockAdvanced(selectedBlock!.id, patch);
                }}
                onUpdateVisibility={(dev, hidden) => {
                  if (onUpdateBlockVisibility) onUpdateBlockVisibility(selectedBlock!.id, dev, hidden);
                }}
              />
            )}
          </>
        )}
        {selectedKind === "section" && (
          <ContainerSettings
            label="Section"
            elementId={selectedId}
            onUpdateStyle={onUpdateBlockStyle}
          />
        )}
        {selectedKind === "column" && (
          <ContainerSettings
            label="Column"
            elementId={selectedId}
            onUpdateStyle={onUpdateBlockStyle}
          />
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// General tab — widget-specific content props (Step 90)
// ─────────────────────────────────────────────────────────────────────────────

function GeneralTab({
  block,
  onUpdateProp,
}: {
  block: StyledBlock;
  onUpdateProp: (key: string, value: unknown) => void;
}) {
  const props = block.props as Record<string, unknown>;

  // Step 90: link and video validation states
  const linkValidation = props.ctaHref ? validateLink(String(props.ctaHref)) : null;
  const videoValidation = props.videoUrl ? validateVideoUrl(String(props.videoUrl)) : null;

  return (
    <div className="space-y-3 p-3">
      {/* Eyebrow field */}
      {("eyebrow" in props || block.type === "hero") && (
        <PropField label="Eyebrow">
          <input
            type="text"
            value={(props.eyebrow as string) ?? ""}
            onChange={(e) => onUpdateProp("eyebrow", e.target.value)}
            placeholder="Small text above title"
            className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
          />
        </PropField>
      )}

      {/* Heading Level Selector (Step 90) */}
      {("title" in props || block.type === "hero" || block.type === "cta") && (
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <PropField label="Title">
              <input
                type="text"
                value={(props.title as string) ?? ""}
                onChange={(e) => onUpdateProp("title", e.target.value)}
                placeholder="Title text"
                className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
              />
            </PropField>
          </div>
          <div>
            <PropField label="HTML Tag">
              <select
                value={(props.headingLevel as string) ?? (block.type === "hero" ? "h1" : "h2")}
                onChange={(e) => onUpdateProp("headingLevel", e.target.value)}
                className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
              >
                <option value="h1">H1</option>
                <option value="h2">H2</option>
                <option value="h3">H3</option>
                <option value="h4">H4</option>
                <option value="h5">H5</option>
                <option value="h6">H6</option>
              </select>
            </PropField>
          </div>
        </div>
      )}

      {/* Subtitle / Description */}
      {("subtitle" in props) && (
        <PropField label="Subtitle">
          <input
            type="text"
            value={(props.subtitle as string) ?? ""}
            onChange={(e) => onUpdateProp("subtitle", e.target.value)}
            placeholder="Subtitle text"
            className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
          />
        </PropField>
      )}

      {/* Body / Rich text field (Step 90) */}
      {("body" in props) && (
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-[10px] font-medium text-muted-foreground">Body Content</label>
            {"format" in props && (
              <select
                value={(props.format as string) ?? "plain"}
                onChange={(e) => onUpdateProp("format", e.target.value)}
                className="rounded border border-border bg-background px-1 py-0.5 text-[9px]"
              >
                <option value="plain">Plain</option>
                <option value="markdown">Markdown</option>
                <option value="rich">Rich Text</option>
              </select>
            )}
          </div>
          <textarea
            value={(props.body as string) ?? ""}
            onChange={(e) => onUpdateProp("body", e.target.value)}
            placeholder="Enter paragraphs or markdown..."
            rows={5}
            className="w-full resize-none rounded border border-border bg-background p-2 text-xs focus:border-primary focus:outline-none"
          />
          <p className="mt-1 text-right text-[9px] text-muted-foreground">
            {((props.body as string) ?? "").length} chars
          </p>
        </div>
      )}

      {/* Image URL + Alt text (Step 90) */}
      {("imageUrl" in props || block.type === "hero" || block.type === "cta") && (
        <div className="space-y-2 rounded-md border border-border p-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-foreground">Image Media</span>
            {Boolean(props.imageUrl) && (
              <span className="rounded bg-primary/10 px-1 py-0.5 text-[9px] text-primary">Attached</span>
            )}
          </div>
          <PropField label="Image URL">
            <input
              type="url"
              value={(props.imageUrl as string) ?? ""}
              onChange={(e) => onUpdateProp("imageUrl", e.target.value)}
              placeholder="https://..."
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
            />
          </PropField>
          <PropField label="Alt Text (Accessibility & SEO)">
            <input
              type="text"
              value={(props.imageAlt as string) ?? ""}
              onChange={(e) => onUpdateProp("imageAlt", e.target.value)}
              placeholder="Describe image for screen readers"
              className={`w-full rounded border px-2 py-1 text-xs focus:outline-none ${
                props.imageUrl && !props.imageAlt
                  ? "border-warning bg-warning/5"
                  : "border-border bg-background focus:border-primary"
              }`}
            />
          </PropField>
          {Boolean(props.imageUrl && !props.imageAlt) && (
            <p className="text-[10px] text-warning">
              Alt text is strongly recommended for accessibility.
            </p>
          )}
        </div>
      )}

      {/* Button / CTA Link with validation (Step 90) */}
      {("ctaLabel" in props || "ctaHref" in props || block.type === "hero" || block.type === "cta") && (
        <div className="space-y-2 rounded-md border border-border p-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-foreground">Action Button</span>
            {linkValidation && (
              <span
                className={`rounded px-1 py-0.5 text-[9px] ${
                  linkValidation.ok
                    ? linkValidation.type === "internal"
                      ? "bg-muted text-muted-foreground"
                      : "bg-primary/10 text-primary"
                    : "bg-destructive/10 text-destructive"
                }`}
              >
                {linkValidation.ok ? (linkValidation.type === "internal" ? "Internal" : "External") : "Invalid"}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <PropField label="Button Text">
              <input
                type="text"
                value={(props.ctaLabel as string) ?? ""}
                onChange={(e) => onUpdateProp("ctaLabel", e.target.value)}
                placeholder="e.g. Book Now"
                className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
              />
            </PropField>
            <PropField label="Target Window">
              <select
                value={(props.linkTarget as string) ?? "_self"}
                onChange={(e) => onUpdateProp("linkTarget", e.target.value)}
                className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
              >
                <option value="_self">Same tab (_self)</option>
                <option value="_blank">New tab (_blank)</option>
              </select>
            </PropField>
          </div>
          <PropField label="Destination Link">
            <input
              type="text"
              value={(props.ctaHref as string) ?? ""}
              onChange={(e) => onUpdateProp("ctaHref", e.target.value)}
              placeholder="/services or https://..."
              className={`w-full rounded border px-2 py-1 text-xs focus:outline-none ${
                linkValidation && !linkValidation.ok
                  ? "border-destructive bg-destructive/5"
                  : "border-border bg-background focus:border-primary"
              }`}
            />
          </PropField>
          {linkValidation && !linkValidation.ok && (
            <p className="text-[10px] text-destructive">{linkValidation.error}</p>
          )}
        </div>
      )}

      {/* Video URL (Step 90) */}
      {("videoUrl" in props || block.type === "hero") && (
        <div className="space-y-1 rounded-md border border-border p-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-foreground">Video Embed</span>
            {videoValidation?.ok && videoValidation.provider !== "unknown" && (
              <span className="rounded bg-primary/10 px-1 py-0.5 text-[9px] uppercase text-primary">
                {videoValidation.provider}
              </span>
            )}
          </div>
          <PropField label="Video URL (YouTube, Vimeo, MP4)">
            <input
              type="url"
              value={(props.videoUrl as string) ?? ""}
              onChange={(e) => onUpdateProp("videoUrl", e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
            />
          </PropField>
          {videoValidation && !videoValidation.ok && (
            <p className="text-[10px] text-destructive">{videoValidation.error}</p>
          )}
        </div>
      )}

      {/* Alignment — hero */}
      {("align" in props) && (
        <PropField label="Alignment">
          <select
            value={(props.align as string) ?? "center"}
            onChange={(e) => onUpdateProp("align", e.target.value)}
            className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
          >
            <option value="center">Center</option>
            <option value="left">Left</option>
          </select>
        </PropField>
      )}

      {/* FAQ items summary */}
      {block.type === "faq" && Array.isArray(props.items) && (
        <PropField label={`FAQ Items (${(props.items as unknown[]).length})`}>
          <p className="text-xs text-muted-foreground">
            FAQ question/answer pairs configured ({props.items.length} items).
          </p>
        </PropField>
      )}

      {/* Feature grid summary */}
      {block.type === "featureGrid" && Array.isArray(props.features) && (
        <PropField label={`Features (${(props.features as unknown[]).length})`}>
          <p className="text-xs text-muted-foreground">
            Feature list configured ({props.features.length} cards).
          </p>
        </PropField>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Advanced tab (Step 91)
// ─────────────────────────────────────────────────────────────────────────────

function AdvancedTab({
  block,
  device,
  onUpdateAdvanced,
  onUpdateVisibility,
}: {
  block: StyledBlock;
  device: DeviceMode;
  onUpdateAdvanced: (patch: { anchor?: string; customClasses?: string[]; motionPreset?: string }) => void;
  onUpdateVisibility: (device: DeviceMode, hidden: boolean) => void;
}) {
  const [newClass, setNewClass] = useState("");
  const classes = block.customClasses ?? [];
  const anchorValidation = validateAnchor(block.anchor ?? "");

  const handleAddClass = () => {
    const trimmed = newClass.trim().toLowerCase().replace(/[^a-z0-9-_]/g, "");
    if (!trimmed || classes.includes(trimmed)) return;
    onUpdateAdvanced({ customClasses: [...classes, trimmed] });
    setNewClass("");
  };

  const handleRemoveClass = (cls: string) => {
    onUpdateAdvanced({ customClasses: classes.filter((c) => c !== cls) });
  };

  const isHidden = (dev: DeviceMode) => {
    const vis = block.responsive?.visibility;
    if (dev === "desktop") return !!vis?.hideOnDesktop;
    if (dev === "tablet") return !!vis?.hideOnTablet;
    if (dev === "mobile") return !!vis?.hideOnMobile;
    return false;
  };

  return (
    <div className="space-y-4 p-3 text-xs">
      {/* Element Anchor / ID */}
      <div className="space-y-1">
        <label className="block text-[10px] font-semibold text-foreground">
          Element ID / Anchor
        </label>
        <div className="flex items-center rounded border border-border bg-background px-2 py-1">
          <span className="text-muted-foreground">#</span>
          <input
            type="text"
            value={block.anchor ?? ""}
            onChange={(e) => onUpdateAdvanced({ anchor: e.target.value })}
            placeholder="about-section"
            className="ml-1 w-full bg-transparent text-xs focus:outline-none"
          />
        </div>
        {!anchorValidation.ok && (
          <p className="text-[10px] text-destructive">{anchorValidation.error}</p>
        )}
        <p className="text-[9px] text-muted-foreground">
          Enables direct jump links like <code className="font-mono">#{block.anchor || "id"}</code>
        </p>
      </div>

      {/* Custom CSS Classes allowlist */}
      <div className="space-y-1">
        <label className="block text-[10px] font-semibold text-foreground">
          CSS Classes ({classes.length}/10)
        </label>
        <div className="flex gap-1">
          <input
            type="text"
            value={newClass}
            onChange={(e) => setNewClass(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddClass();
              }
            }}
            placeholder="e.g. glass-panel"
            className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddClass}
            disabled={!newClass.trim() || classes.length >= 10}
            className="rounded bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground disabled:opacity-40"
          >
            Add
          </button>
        </div>
        {classes.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {classes.map((c) => (
              <span
                key={c}
                className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px] text-foreground"
              >
                .{c}
                <button
                  type="button"
                  onClick={() => handleRemoveClass(c)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Per-device visibility */}
      <div className="space-y-2 rounded-md border border-border p-2">
        <label className="block text-[10px] font-semibold text-foreground">
          Device Visibility
        </label>
        <div className="space-y-1.5">
          {(["desktop", "tablet", "mobile"] as const).map((dev) => (
            <label key={dev} className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={isHidden(dev)}
                onChange={(e) => onUpdateVisibility(dev, e.target.checked)}
                className="rounded border-border"
              />
              <span className="capitalize">Hide on {dev}</span>
              {device === dev && isHidden(dev) && (
                <span className="ml-auto text-[9px] font-medium text-warning">
                  (Currently hidden)
                </span>
              )}
            </label>
          ))}
        </div>
        <p className="text-[9px] text-muted-foreground">
          Hidden elements appear semi-transparent in the builder with a badge.
        </p>
      </div>

      {/* Entrance Motion Preset */}
      <div className="space-y-1">
        <label className="block text-[10px] font-semibold text-foreground">
          Entrance Motion Preset
        </label>
        <select
          value={block.motionPreset ?? "none"}
          onChange={(e) => onUpdateAdvanced({ motionPreset: e.target.value === "none" ? "" : e.target.value })}
          className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
        >
          <option value="none">None (Static)</option>
          <option value="workspace-route-enter">Route Enter (Soft Fade)</option>
          <option value="workspace-aurora-drift">Aurora Drift (Subtle Glow)</option>
          <option value="workspace-panel-enter">Panel Enter (Slide Up)</option>
          <option value="workspace-context-enter">Context Enter (Scale In)</option>
          <option value="workspace-orient-in">Orient In (Fade Scale)</option>
          <option value="workspace-settle-fade">Settle Fade</option>
        </select>
        <p className="text-[9px] text-muted-foreground">
          Silenced automatically when user system prefers reduced motion per accessibility policy.
        </p>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Style tab — 10 collapsible accordions with Responsive Inheritance (Step 94)
// ─────────────────────────────────────────────────────────────────────────────

const STYLE_ACCORDIONS = [
  { id: "classes", label: "Classes" },
  { id: "layout", label: "Layout" },
  { id: "spacing", label: "Spacing" },
  { id: "size", label: "Size" },
  { id: "position", label: "Position" },
  { id: "typography", label: "Typography" },
  { id: "background", label: "Background" },
  { id: "border", label: "Border" },
  { id: "effects", label: "Effects" },
  { id: "custom-css", label: "Custom CSS" },
] as const;

type StyleAccordionId = (typeof STYLE_ACCORDIONS)[number]["id"];

function StyleTab({
  block,
  device = "desktop",
  onUpdateStyle,
  onClearOverride,
}: {
  block: StyledBlock;
  device?: DeviceMode;
  onUpdateStyle: (key: string, value: string) => void;
  onClearOverride?: (key: string) => void;
}) {
  const [open, setOpen] = useState<Set<StyleAccordionId>>(new Set(["layout", "spacing"]));

  // Resolve effective style cascading through Desktop -> Tablet -> Mobile
  const effectiveStyle = resolveResponsiveStyle(block.style, block.responsive, device);

  const toggle = (id: StyleAccordionId) => {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Detect whether a section has non-default values or local overrides
  const hasValues = (keys: string[]) =>
    keys.some((k) => effectiveStyle[k] && effectiveStyle[k].trim() !== "");

  const hasLocalOverride = (keys: string[]) =>
    device !== "desktop" &&
    keys.some((k) => getOverrideOrigin(k, block.responsive, device) === "local");

  return (
    <div className="divide-y divide-border">
      {/* Device tier banner when previewing tablet/mobile */}
      {device !== "desktop" && (
        <div className="bg-primary/5 px-3 py-1.5 text-[10px] text-primary flex items-center justify-between">
          <span>Editing {device.toUpperCase()} breakpoint overrides</span>
          <span className="text-[9px] text-muted-foreground">Inherits from {device === "mobile" ? "Tablet" : "Desktop"}</span>
        </div>
      )}

      {STYLE_ACCORDIONS.map((acc) => {
        const isOpen = open.has(acc.id);
        const keys = accordionStyleKeys(acc.id);
        const modified = hasValues(keys);
        const overridden = hasLocalOverride(keys);

        return (
          <div key={acc.id}>
            <button
              type="button"
              onClick={() => toggle(acc.id)}
              aria-expanded={isOpen}
              aria-controls={`style-section-${acc.id}`}
              className="flex w-full items-center justify-between px-3 py-2 text-xs font-medium hover:bg-accent"
            >
              <span className="flex items-center gap-1.5">
                {modified && (
                  <span
                    aria-label="Modified"
                    className={`h-1.5 w-1.5 rounded-full ${
                      overridden ? "bg-primary" : "bg-muted-foreground"
                    }`}
                  />
                )}
                {acc.label}
              </span>
              <div className="flex items-center gap-1">
                {overridden && (
                  <span className="rounded bg-primary/10 px-1 py-0.2 text-[8px] text-primary">
                    Override
                  </span>
                )}
                <QueIcon
                  name={isOpen ? "chevron-up" : "chevron-down"}
                  size={12}
                  className="text-muted-foreground"
                />
              </div>
            </button>
            {isOpen && (
              <div id={`style-section-${acc.id}`} className="px-3 pb-3 pt-1">
                <StyleAccordionContent
                  accordionId={acc.id}
                  style={effectiveStyle}
                  device={device}
                  responsive={block.responsive}
                  onUpdateStyle={onUpdateStyle}
                  onClearOverride={onClearOverride}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function StyleAccordionContent({
  accordionId,
  style,
  device = "desktop",
  responsive,
  onUpdateStyle,
  onClearOverride,
}: {
  accordionId: StyleAccordionId;
  style: Record<string, string>;
  device?: DeviceMode;
  responsive?: StyledBlock["responsive"];
  onUpdateStyle: (key: string, value: string) => void;
  onClearOverride?: (key: string) => void;
}) {
  const originBadge = (key: string) => {
    if (device === "desktop") return null;
    const origin = getOverrideOrigin(key, responsive, device);
    if (origin === "local") {
      return (
        <span className="ml-auto inline-flex items-center gap-1">
          <span className="rounded bg-primary/15 px-1 py-0.2 text-[8px] font-semibold text-primary">
            Override
          </span>
          {onClearOverride && (
            <button
              type="button"
              onClick={() => onClearOverride(key)}
              title="Revert to inherited value"
              className="text-[9px] text-muted-foreground hover:text-foreground"
            >
              ✕
            </button>
          )}
        </span>
      );
    }
    if (origin === "inherited-tablet") {
      return <span className="ml-auto text-[8px] text-muted-foreground">(from tablet)</span>;
    }
    if (origin === "inherited-desktop") {
      return <span className="ml-auto text-[8px] text-muted-foreground">(from desktop)</span>;
    }
    return null;
  };

  switch (accordionId) {
    case "classes":
      return (
        <div className="space-y-2">
          <p className="text-[10px] text-muted-foreground">
            Configure CSS classes on the Advanced tab.
          </p>
        </div>
      );

    case "layout":
      return (
        <div className="space-y-2 text-xs">
          <PropField label="Display" badge={originBadge("display")}>
            <select
              value={style.display ?? "block"}
              onChange={(e) => onUpdateStyle("display", e.target.value)}
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
            >
              <option value="block">Block</option>
              <option value="flex">Flex</option>
              <option value="grid">Grid</option>
              <option value="inline-block">Inline Block</option>
              <option value="none">None</option>
            </select>
          </PropField>
          {style.display === "flex" && (
            <>
              <PropField label="Flex Direction" badge={originBadge("flexDirection")}>
                <select
                  value={style.flexDirection ?? "row"}
                  onChange={(e) => onUpdateStyle("flexDirection", e.target.value)}
                  className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
                >
                  <option value="row">Row</option>
                  <option value="column">Column</option>
                  <option value="row-reverse">Row Reverse</option>
                  <option value="column-reverse">Column Reverse</option>
                </select>
              </PropField>
              <PropField label="Justify Content" badge={originBadge("justifyContent")}>
                <select
                  value={style.justifyContent ?? "flex-start"}
                  onChange={(e) => onUpdateStyle("justifyContent", e.target.value)}
                  className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
                >
                  <option value="flex-start">Start</option>
                  <option value="center">Center</option>
                  <option value="flex-end">End</option>
                  <option value="space-between">Space Between</option>
                  <option value="space-around">Space Around</option>
                </select>
              </PropField>
            </>
          )}
        </div>
      );

    case "spacing":
      return (
        <div className="space-y-3">
          <FourSidedDimensionInput
            label="Padding"
            keys={["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"]}
            style={style}
            onUpdate={onUpdateStyle}
          />
          <FourSidedDimensionInput
            label="Margin"
            keys={["marginTop", "marginRight", "marginBottom", "marginLeft"]}
            style={style}
            onUpdate={onUpdateStyle}
          />
        </div>
      );

    case "size":
      return (
        <div className="grid grid-cols-2 gap-2 text-xs">
          <DimensionWithUnitInput
            label="Width"
            styleKey="width"
            style={style}
            onUpdate={onUpdateStyle}
          />
          <DimensionWithUnitInput
            label="Height"
            styleKey="height"
            style={style}
            onUpdate={onUpdateStyle}
          />
          <DimensionWithUnitInput
            label="Min Width"
            styleKey="minWidth"
            style={style}
            onUpdate={onUpdateStyle}
          />
          <DimensionWithUnitInput
            label="Max Width"
            styleKey="maxWidth"
            style={style}
            onUpdate={onUpdateStyle}
          />
        </div>
      );

    case "position":
      return (
        <div className="space-y-2 text-xs">
          <PropField label="Position" badge={originBadge("position")}>
            <select
              value={style.position ?? "static"}
              onChange={(e) => onUpdateStyle("position", e.target.value)}
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
            >
              <option value="static">Static</option>
              <option value="relative">Relative</option>
              <option value="absolute">Absolute</option>
              <option value="sticky">Sticky</option>
            </select>
          </PropField>
          <PropField label="Z-Index" badge={originBadge("zIndex")}>
            <input
              type="number"
              value={style.zIndex ?? ""}
              onChange={(e) => onUpdateStyle("zIndex", e.target.value)}
              placeholder="auto"
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
            />
          </PropField>
        </div>
      );

    case "typography":
      return (
        <div className="space-y-2 text-xs">
          <DimensionWithUnitInput
            label="Font Size"
            styleKey="fontSize"
            style={style}
            onUpdate={onUpdateStyle}
          />
          <PropField label="Font Weight" badge={originBadge("fontWeight")}>
            <select
              value={style.fontWeight ?? "400"}
              onChange={(e) => onUpdateStyle("fontWeight", e.target.value)}
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
            >
              <option value="300">Light (300)</option>
              <option value="400">Regular (400)</option>
              <option value="500">Medium (500)</option>
              <option value="600">Semibold (600)</option>
              <option value="700">Bold (700)</option>
            </select>
          </PropField>
          <PropField label="Text Align" badge={originBadge("textAlign")}>
            <select
              value={style.textAlign ?? "left"}
              onChange={(e) => onUpdateStyle("textAlign", e.target.value)}
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
              <option value="justify">Justify</option>
            </select>
          </PropField>
          <DimensionWithUnitInput
            label="Line Height"
            styleKey="lineHeight"
            style={style}
            onUpdate={onUpdateStyle}
          />
        </div>
      );

    case "background":
      return (
        <div className="space-y-2 text-xs">
          <PropField label="Background Color" badge={originBadge("backgroundColor")}>
            <div className="flex gap-2">
              <input
                type="color"
                value={style.backgroundColor ?? "#000000"}
                onChange={(e) => onUpdateStyle("backgroundColor", e.target.value)}
                className="h-7 w-8 cursor-pointer rounded border border-border bg-background p-0.5"
              />
              <input
                type="text"
                value={style.backgroundColor ?? ""}
                onChange={(e) => onUpdateStyle("backgroundColor", e.target.value)}
                placeholder="#ffffff or transparent"
                className="flex-1 rounded border border-border bg-background px-2 py-1 text-xs"
              />
            </div>
          </PropField>
        </div>
      );

    case "border":
      return (
        <div className="space-y-2 text-xs">
          <DimensionWithUnitInput
            label="Border Radius"
            styleKey="borderRadius"
            style={style}
            onUpdate={onUpdateStyle}
          />
          <DimensionWithUnitInput
            label="Border Width"
            styleKey="borderWidth"
            style={style}
            onUpdate={onUpdateStyle}
          />
          <PropField label="Border Color" badge={originBadge("borderColor")}>
            <input
              type="text"
              value={style.borderColor ?? ""}
              onChange={(e) => onUpdateStyle("borderColor", e.target.value)}
              placeholder="#e2e8f0"
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
            />
          </PropField>
        </div>
      );

    case "effects":
      return (
        <div className="space-y-2 text-xs">
          <PropField label="Opacity" badge={originBadge("opacity")}>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={style.opacity ?? "1"}
              onChange={(e) => onUpdateStyle("opacity", e.target.value)}
              className="w-full"
            />
          </PropField>
        </div>
      );

    case "custom-css":
      return (
        <div className="space-y-1 text-xs">
          <p className="text-[10px] text-muted-foreground">
            Custom scoped styles are generated through the design system token vocabulary.
          </p>
        </div>
      );
  }
}

function accordionStyleKeys(id: StyleAccordionId): string[] {
  switch (id) {
    case "classes": return [];
    case "layout": return ["display", "flexDirection", "justifyContent", "alignItems"];
    case "spacing": return ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "marginTop", "marginRight", "marginBottom", "marginLeft"];
    case "size": return ["width", "height", "minWidth", "maxWidth"];
    case "position": return ["position", "zIndex", "top", "left", "right", "bottom"];
    case "typography": return ["fontSize", "fontWeight", "textAlign", "lineHeight", "color"];
    case "background": return ["backgroundColor", "backgroundImage"];
    case "border": return ["borderRadius", "borderWidth", "borderColor", "borderStyle"];
    case "effects": return ["opacity", "boxShadow"];
    case "custom-css": return [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Input primitives
// ─────────────────────────────────────────────────────────────────────────────

function PropField({
  label,
  badge,
  children,
}: {
  label: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <label className="text-[10px] font-medium text-muted-foreground">{label}</label>
        {badge}
      </div>
      {children}
    </div>
  );
}

function DimensionWithUnitInput({
  label,
  styleKey,
  style,
  onUpdate,
}: {
  label: string;
  styleKey: string;
  style: Record<string, string>;
  onUpdate: (key: string, value: string) => void;
}) {
  const current = style[styleKey] ?? "";
  const match = current.match(/^([\d.-]+)(px|rem|%|vw|vh|em)?$/);
  const numVal = match ? match[1] : current;
  const unitVal = match && match[2] ? match[2] : "px";

  return (
    <div>
      <label className="block text-[10px] text-muted-foreground">{label}</label>
      <div className="mt-0.5 flex">
        <input
          type="text"
          value={numVal}
          onChange={(e) => {
            const val = e.target.value.trim();
            onUpdate(styleKey, val ? `${val}${unitVal}` : "");
          }}
          placeholder="auto"
          className="w-full rounded-l border border-r-0 border-border bg-background px-2 py-1 text-xs"
        />
        <select
          value={unitVal}
          onChange={(e) => {
            if (numVal) onUpdate(styleKey, `${numVal}${e.target.value}`);
          }}
          className="rounded-r border border-border bg-muted px-1 text-[10px]"
        >
          <option value="px">px</option>
          <option value="rem">rem</option>
          <option value="%">%</option>
          <option value="vw">vw</option>
          <option value="vh">vh</option>
        </select>
      </div>
    </div>
  );
}

function FourSidedDimensionInput({
  label,
  keys,
  style,
  onUpdate,
}: {
  label: string;
  keys: [string, string, string, string];
  style: Record<string, string>;
  onUpdate: (key: string, value: string) => void;
}) {
  const [linked, setLinked] = useState(true);
  const sides = ["Top", "Right", "Bottom", "Left"] as const;

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[10px] text-muted-foreground">{label}</span>
        <button
          type="button"
          onClick={() => setLinked((v) => !v)}
          title={linked ? "Unlink sides" : "Link all sides"}
          aria-pressed={linked}
          className="rounded p-0.5 hover:bg-accent"
        >
          <QueIcon name="lock" size={12} className={linked ? "text-primary" : "opacity-30"} />
        </button>
      </div>
      {linked ? (
        <input
          type="text"
          value={style[keys[0]] ?? ""}
          onChange={(e) => {
            keys.forEach((k) => onUpdate(k, e.target.value));
          }}
          placeholder="0px"
          className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
        />
      ) : (
        <div className="grid grid-cols-4 gap-1">
          {sides.map((side, i) => (
            <div key={side}>
              <label className="block text-center text-[9px] text-muted-foreground">{side}</label>
              <input
                type="text"
                value={style[keys[i]] ?? ""}
                onChange={(e) => onUpdate(keys[i], e.target.value)}
                placeholder="0"
                className="w-full rounded border border-border bg-background px-1 py-1 text-center text-xs"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ContainerSettings({
  label,
  elementId,
  onUpdateStyle,
}: {
  label: string;
  elementId: string;
  onUpdateStyle: (id: string, key: string, value: string) => void;
}) {
  return (
    <div className="space-y-3 p-3 text-xs">
      <p className="text-muted-foreground">
        Configure {label} layout properties.
      </p>
      <PropField label="Background Color">
        <input
          type="text"
          placeholder="transparent"
          onChange={(e) => onUpdateStyle(elementId, "backgroundColor", e.target.value)}
          className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
        />
      </PropField>
      <PropField label="Padding">
        <input
          type="text"
          placeholder="e.g. 24px"
          onChange={(e) => onUpdateStyle(elementId, "padding", e.target.value)}
          className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
        />
      </PropField>
    </div>
  );
}
