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

import type { GlobalStyles } from "@/cms/blocks/builder-contract";
import { createDefaultGlobalStyles } from "@/cms/blocks/builder-contract";
import { evaluateBlockContrast } from "@/cms/builder/contrast-guard";

type InspectorTab = "general" | "style" | "advanced" | "global";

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
  onUpdateGlobalStyles,
  onSwitchDevice,
  onCopyStyle,
  onPasteStyle,
}: {
  tree: BuilderTree;
  selectedId: string | null;
  device?: DeviceMode;
  onSwitchDevice?: (device: DeviceMode) => void;
  onInsert: (kind: BlockKind) => void;
  onCopyStyle?: (blockId: string) => void;
  onPasteStyle?: (blockId: string) => void;
  onUpdateBlockProp: (blockId: string, key: string, value: unknown) => void;
  onUpdateBlockStyle: (blockId: string, styleKey: string, value: string) => void;
  onUpdateResponsiveStyle?: (
    blockId: string,
    device: DeviceMode,
    styleKey: string,
    value: string,
  ) => void;
  onClearResponsiveOverride?: (blockId: string, device: DeviceMode, styleKey: string) => void;
  onUpdateBlockAdvanced?: (
    blockId: string,
    patch: { anchor?: string; customClasses?: string[]; motionPreset?: string },
  ) => void;
  onUpdateBlockVisibility?: (blockId: string, device: DeviceMode, hidden: boolean) => void;
  onClearSelection: () => void;
  onUpdateGlobalStyles?: (patch: Partial<GlobalStyles>) => void;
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
      ? (BUILDER_WIDGET_LABELS[selectedBlock.type] ?? selectedBlock.type)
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
              <p
                className="mt-0.5 truncate text-[10px] text-muted-foreground"
                title={breadcrumbLabel}
              >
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
            {(["general", "style", "advanced", "global"] as InspectorTab[]).map((t) => (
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
                globalStyles={tree.globalStyles}
                onSwitchDevice={onSwitchDevice}
                onCopyStyle={onCopyStyle}
                onPasteStyle={onPasteStyle}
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
                  if (onUpdateBlockVisibility)
                    onUpdateBlockVisibility(selectedBlock!.id, dev, hidden);
                }}
              />
            )}
            {tab === "global" && (
              <GlobalTab tree={tree} onUpdateGlobalStyles={onUpdateGlobalStyles} />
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
        <PropField label="Eyebrow" htmlFor={`prop-eyebrow-${block.id}`}>
          <input
            id={`prop-eyebrow-${block.id}`}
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
            <PropField label="Title" htmlFor={`prop-title-${block.id}`}>
              <input
                id={`prop-title-${block.id}`}
                type="text"
                value={(props.title as string) ?? ""}
                onChange={(e) => onUpdateProp("title", e.target.value)}
                placeholder="Title text"
                className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
              />
            </PropField>
          </div>
          <div>
            <PropField label="HTML Tag" htmlFor={`prop-heading-level-${block.id}`}>
              <select
                id={`prop-heading-level-${block.id}`}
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
      {"subtitle" in props && (
        <PropField label="Subtitle" htmlFor={`prop-subtitle-${block.id}`}>
          <input
            id={`prop-subtitle-${block.id}`}
            type="text"
            value={(props.subtitle as string) ?? ""}
            onChange={(e) => onUpdateProp("subtitle", e.target.value)}
            placeholder="Subtitle text"
            className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
          />
        </PropField>
      )}

      {/* Body / Rich text field (Step 90) */}
      {"body" in props && (
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label
              htmlFor={`prop-body-${block.id}`}
              className="text-[10px] font-medium text-muted-foreground"
            >
              Body Content
            </label>
            {"format" in props && (
              <select
                id={`prop-format-${block.id}`}
                aria-label="Content format"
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
            id={`prop-body-${block.id}`}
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
              <span className="rounded bg-primary/10 px-1 py-0.5 text-[9px] text-primary">
                Attached
              </span>
            )}
          </div>
          <PropField label="Image URL" htmlFor={`prop-image-url-${block.id}`}>
            <input
              id={`prop-image-url-${block.id}`}
              type="url"
              value={(props.imageUrl as string) ?? ""}
              onChange={(e) => onUpdateProp("imageUrl", e.target.value)}
              placeholder="https://..."
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
            />
          </PropField>
          <PropField label="Alt Text (Accessibility & SEO)" htmlFor={`prop-image-alt-${block.id}`}>
            <input
              id={`prop-image-alt-${block.id}`}
              type="text"
              value={(props.imageAlt as string) ?? ""}
              onChange={(e) => onUpdateProp("imageAlt", e.target.value)}
              placeholder="Describe image for screen readers"
              aria-describedby={
                props.imageUrl && !props.imageAlt ? `image-alt-warning-${block.id}` : undefined
              }
              className={`w-full rounded border px-2 py-1 text-xs focus:outline-none ${
                props.imageUrl && !props.imageAlt
                  ? "border-warning bg-warning/5"
                  : "border-border bg-background focus:border-primary"
              }`}
            />
          </PropField>
          {Boolean(props.imageUrl && !props.imageAlt) && (
            <p
              id={`image-alt-warning-${block.id}`}
              role="status"
              className="text-[10px] text-warning"
            >
              Alt text is strongly recommended for accessibility.
            </p>
          )}
        </div>
      )}

      {/* Button / CTA Link with validation (Step 90) */}
      {("ctaLabel" in props ||
        "ctaHref" in props ||
        block.type === "hero" ||
        block.type === "cta") && (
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
                {linkValidation.ok
                  ? linkValidation.type === "internal"
                    ? "Internal"
                    : "External"
                  : "Invalid"}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <PropField label="Button Text" htmlFor={`prop-cta-label-${block.id}`}>
              <input
                id={`prop-cta-label-${block.id}`}
                type="text"
                value={(props.ctaLabel as string) ?? ""}
                onChange={(e) => onUpdateProp("ctaLabel", e.target.value)}
                placeholder="e.g. Book Now"
                className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
              />
            </PropField>
            <PropField label="Target Window" htmlFor={`prop-link-target-${block.id}`}>
              <select
                id={`prop-link-target-${block.id}`}
                value={(props.linkTarget as string) ?? "_self"}
                onChange={(e) => onUpdateProp("linkTarget", e.target.value)}
                className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
              >
                <option value="_self">Same tab (_self)</option>
                <option value="_blank">New tab (_blank)</option>
              </select>
            </PropField>
          </div>
          <PropField label="Destination Link" htmlFor={`prop-cta-href-${block.id}`}>
            <input
              id={`prop-cta-href-${block.id}`}
              type="text"
              value={(props.ctaHref as string) ?? ""}
              onChange={(e) => onUpdateProp("ctaHref", e.target.value)}
              placeholder="/services or https://..."
              aria-invalid={linkValidation && !linkValidation.ok ? "true" : undefined}
              aria-describedby={
                linkValidation && !linkValidation.ok ? `cta-link-error-${block.id}` : undefined
              }
              className={`w-full rounded border px-2 py-1 text-xs focus:outline-none ${
                linkValidation && !linkValidation.ok
                  ? "border-destructive bg-destructive/5"
                  : "border-border bg-background focus:border-primary"
              }`}
            />
          </PropField>
          {linkValidation && !linkValidation.ok && (
            <p
              id={`cta-link-error-${block.id}`}
              role="alert"
              className="text-[10px] text-destructive"
            >
              {linkValidation.error}
            </p>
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
      {"align" in props && (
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
  onUpdateAdvanced: (patch: {
    anchor?: string;
    customClasses?: string[];
    motionPreset?: string;
  }) => void;
  onUpdateVisibility: (device: DeviceMode, hidden: boolean) => void;
}) {
  const [newClass, setNewClass] = useState("");
  const classes = block.customClasses ?? [];
  const anchorValidation = validateAnchor(block.anchor ?? "");

  const handleAddClass = () => {
    const trimmed = newClass
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, "");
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
        <label
          htmlFor={`adv-anchor-${block.id}`}
          className="block text-[10px] font-semibold text-foreground"
        >
          Element ID / Anchor
        </label>
        <div className="flex items-center rounded border border-border bg-background px-2 py-1">
          <span className="text-muted-foreground">#</span>
          <input
            id={`adv-anchor-${block.id}`}
            type="text"
            value={block.anchor ?? ""}
            onChange={(e) => onUpdateAdvanced({ anchor: e.target.value })}
            placeholder="about-section"
            aria-invalid={!anchorValidation.ok ? "true" : undefined}
            aria-describedby={!anchorValidation.ok ? `anchor-error-${block.id}` : undefined}
            className="ml-1 w-full bg-transparent text-xs focus:outline-none"
          />
        </div>
        {!anchorValidation.ok && (
          <p id={`anchor-error-${block.id}`} role="alert" className="text-[10px] text-destructive">
            {anchorValidation.error}
          </p>
        )}
        <p className="text-[9px] text-muted-foreground">
          Allows deep-linking to this element from nav links and buttons (e.g. #about-section).
        </p>
      </div>

      {/* Custom CSS Classes allowlist */}
      <div className="space-y-1">
        <label
          htmlFor={`adv-class-${block.id}`}
          className="block text-[10px] font-semibold text-foreground"
        >
          CSS Classes ({classes.length}/10)
        </label>
        <div className="flex gap-1">
          <input
            id={`adv-class-${block.id}`}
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
        <label className="block text-[10px] font-semibold text-foreground">Device Visibility</label>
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
        <label
          htmlFor={`adv-motion-${block.id}`}
          className="block text-[10px] font-semibold text-foreground"
        >
          Entrance Motion Preset
        </label>
        <select
          id={`adv-motion-${block.id}`}
          value={block.motionPreset ?? "none"}
          onChange={(e) =>
            onUpdateAdvanced({ motionPreset: e.target.value === "none" ? "" : e.target.value })
          }
          className="w-full rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
        >
          <option value="none">None (Static)</option>
          <option value="fade-in">Fade In (Soft Entrance)</option>
          <option value="slide-up">Slide Up (Vertical Rise)</option>
          <option value="scale-in">Scale In (Zoom Entrance)</option>
        </select>
        <p className="text-[9px] text-muted-foreground">
          Honors REDUCED_MOTION_TOKENS: entrance animations go completely silent under
          prefers-reduced-motion without layout shift.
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
  globalStyles,
  onSwitchDevice,
  onCopyStyle,
  onPasteStyle,
  onUpdateStyle,
  onClearOverride,
}: {
  block: StyledBlock;
  device?: DeviceMode;
  globalStyles?: GlobalStyles;
  onSwitchDevice?: (device: DeviceMode) => void;
  onCopyStyle?: (blockId: string) => void;
  onPasteStyle?: (blockId: string) => void;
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
      {/* Step 122: Quick Style Actions (Copy / Paste Style) */}
      {(onCopyStyle || onPasteStyle) && (
        <div className="flex items-center justify-between border-b border-border bg-card/60 px-3 py-1.5 text-[11px]">
          <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[9px]">
            Style Clipboard
          </span>
          <div className="flex items-center gap-1.5">
            {onCopyStyle && (
              <button
                type="button"
                onClick={() => onCopyStyle(block.id)}
                title="Copy block style (⌥⌘C)"
                className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 font-medium hover:bg-accent hover:text-foreground"
              >
                <QueIcon name="palette" size={11} />
                Copy
              </button>
            )}
            {onPasteStyle && (
              <button
                type="button"
                onClick={() => onPasteStyle(block.id)}
                title="Paste block style (⌥⌘V)"
                className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 font-medium hover:bg-accent hover:text-foreground"
              >
                <QueIcon name="check" size={11} />
                Paste
              </button>
            )}
          </div>
        </div>
      )}

      {/* Step 119: Responsive Device Tabs */}
      <div className="flex border-b border-border bg-muted/20 p-1.5 gap-1">
        {(["desktop", "tablet", "mobile"] as const).map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => onSwitchDevice?.(d)}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded py-1 text-[11px] font-medium transition-colors ${
              device === d
                ? "bg-background text-foreground shadow-xs border border-border/60"
                : "text-muted-foreground hover:bg-background/50 hover:text-foreground"
            }`}
          >
            <QueIcon
              name={d === "desktop" ? "laptop" : d === "tablet" ? "tablet" : "smartphone"}
              size={12}
            />
            <span className="capitalize">{d}</span>
          </button>
        ))}
      </div>

      {/* Device tier banner when previewing tablet/mobile */}
      {device !== "desktop" && (
        <div className="bg-primary/5 px-3 py-1.5 text-[10px] text-primary flex items-center justify-between">
          <span>Editing {device.toUpperCase()} breakpoint overrides</span>
          <span className="text-[9px] text-muted-foreground">
            Inherits from {device === "mobile" ? "Tablet" : "Desktop"}
          </span>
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
                  block={block}
                  globalStyles={globalStyles}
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
  block,
  globalStyles,
  device = "desktop",
  responsive,
  onUpdateStyle,
  onClearOverride,
}: {
  accordionId: StyleAccordionId;
  style: Record<string, string>;
  block: StyledBlock;
  globalStyles?: GlobalStyles;
  device?: DeviceMode;
  responsive?: StyledBlock["responsive"];
  onUpdateStyle: (key: string, value: string) => void;
  onClearOverride?: (key: string) => void;
}) {
  const contrast = evaluateBlockContrast(block, globalStyles, device);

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
          <SnappedFourSidedSpacing
            label="Padding (Step 114)"
            baseKey="padding"
            sideKeys={["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"]}
            style={style}
            originBadge={originBadge}
            onUpdate={onUpdateStyle}
          />
          <SnappedFourSidedSpacing
            label="Margin (Step 114)"
            baseKey="margin"
            sideKeys={["marginTop", "marginRight", "marginBottom", "marginLeft"]}
            style={style}
            originBadge={originBadge}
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
        <div className="space-y-2.5 text-xs">
          {/* Font Role Selector (Step 112) */}
          <PropField label="Font Role (Step 112)" badge={originBadge("fontRole")}>
            <div className="grid grid-cols-3 gap-1">
              {[
                { role: "display", label: "Display", desc: "Sora" },
                { role: "body", label: "Body", desc: "Manrope" },
                { role: "mono", label: "Mono", desc: "JetBrains" },
              ].map((f) => (
                <button
                  key={f.role}
                  type="button"
                  onClick={() => onUpdateStyle("fontRole", f.role)}
                  className={`rounded border px-2 py-1.5 text-center transition-colors ${
                    style.fontRole === f.role
                      ? "border-primary bg-primary/10 text-primary font-semibold"
                      : "border-border bg-background hover:bg-accent text-foreground"
                  }`}
                >
                  <div className="text-[11px] leading-none">{f.label}</div>
                  <div className="text-[9px] text-muted-foreground mt-0.5">{f.desc}</div>
                </button>
              ))}
            </div>
          </PropField>

          {/* Clamp-based Size Scale (Step 112) */}
          <PropField label="Size Scale (Responsive Clamp)" badge={originBadge("fontSize")}>
            <select
              value={style.fontSize ?? "base"}
              onChange={(e) => onUpdateStyle("fontSize", e.target.value)}
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
            >
              <option value="xs">XS — clamp(0.7rem, 0.75rem)</option>
              <option value="sm">SM — clamp(0.8rem, 0.875rem)</option>
              <option value="base">Base — clamp(0.95rem, 1rem)</option>
              <option value="lg">LG — clamp(1.05rem, 1.125rem)</option>
              <option value="xl">XL — clamp(1.15rem, 1.25rem)</option>
              <option value="2xl">2XL — clamp(1.35rem, 1.5rem)</option>
              <option value="3xl">3XL — clamp(1.65rem, 1.875rem)</option>
              <option value="4xl">4XL — clamp(2rem, 2.25rem)</option>
              <option value="5xl">5XL — clamp(2.5rem, 3rem)</option>
            </select>
          </PropField>

          {/* Font Weight & Line Height */}
          <div className="grid grid-cols-2 gap-2">
            <PropField label="Weight" badge={originBadge("fontWeight")}>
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
                <option value="800">Extra Bold (800)</option>
              </select>
            </PropField>

            <PropField label="Line Height" badge={originBadge("lineHeight")}>
              <select
                value={style.lineHeight ?? "normal"}
                onChange={(e) => onUpdateStyle("lineHeight", e.target.value)}
                className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
              >
                <option value="tight">Tight (1.15)</option>
                <option value="snug">Snug (1.25)</option>
                <option value="normal">Normal (1.5)</option>
                <option value="relaxed">Relaxed (1.75)</option>
                <option value="loose">Loose (2.0)</option>
              </select>
            </PropField>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <PropField label="Letter Spacing" badge={originBadge("letterSpacing")}>
              <select
                value={style.letterSpacing ?? "normal"}
                onChange={(e) => onUpdateStyle("letterSpacing", e.target.value)}
                className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
              >
                <option value="tighter">Tighter (-0.05em)</option>
                <option value="tight">Tight (-0.025em)</option>
                <option value="normal">Normal (0em)</option>
                <option value="wide">Wide (+0.025em)</option>
                <option value="widest">Widest (+0.05em)</option>
              </select>
            </PropField>

            <PropField label="Text Align" badge={originBadge("textAlign")}>
              <select
                value={style.textAlign ?? style.align ?? "left"}
                onChange={(e) => {
                  onUpdateStyle("textAlign", e.target.value);
                  onUpdateStyle(
                    "align",
                    e.target.value === "left"
                      ? "start"
                      : e.target.value === "right"
                        ? "end"
                        : e.target.value,
                  );
                }}
                className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
                <option value="justify">Justify</option>
              </select>
            </PropField>
          </div>

          {/* Color Token */}
          <PropField label="Text Color (Palette Bound)" badge={originBadge("fg")}>
            <ColorTokenSelect
              value={style.fg ?? "fg"}
              onChange={(val) => onUpdateStyle("fg", val)}
            />
          </PropField>

          {/* Step 120: Live Contrast Guard */}
          <div
            className={`mt-2 flex items-center justify-between rounded px-2 py-1.5 text-[10px] ${
              contrast.passes
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"
                : "bg-destructive/10 text-destructive border border-destructive/30"
            }`}
          >
            <div className="flex items-center gap-1 font-mono font-medium">
              <span>{contrast.passes ? "✓" : "⚠️"}</span>
              <span>
                {contrast.ratio}:1{" "}
                {contrast.passes ? (contrast.isLargeText ? "Large AA" : "AA Pass") : "Sub-AA"}
              </span>
            </div>
            <span className="text-[9px] opacity-75">
              {contrast.passes ? "WCAG 2.1 Compliant" : "Blocks Publish"}
            </span>
          </div>
        </div>
      );

    case "background":
      return (
        <div className="space-y-3 text-xs">
          <PropField label="Background Color (Step 113)" badge={originBadge("bg")}>
            <ColorTokenSelect
              value={style.bg ?? "transparent"}
              onChange={(val) => onUpdateStyle("bg", val)}
            />
          </PropField>

          {/* Step 120: Live Contrast Guard */}
          <div
            className={`flex items-center justify-between rounded px-2 py-1.5 text-[10px] ${
              contrast.passes
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"
                : "bg-destructive/10 text-destructive border border-destructive/30"
            }`}
          >
            <div className="flex items-center gap-1 font-mono font-medium">
              <span>{contrast.passes ? "✓" : "⚠️"}</span>
              <span>
                {contrast.ratio}:1{" "}
                {contrast.passes ? (contrast.isLargeText ? "Large AA" : "AA Pass") : "Sub-AA"}
              </span>
            </div>
            <span className="text-[9px] opacity-75">
              {contrast.passes ? "WCAG 2.1 Compliant" : "Blocks Publish"}
            </span>
          </div>

          {/* Gradient Presets (Step 113) */}
          <PropField label="Gradient Preset (Step 113)" badge={originBadge("bgGradient")}>
            <select
              value={style.bgGradient ?? "none"}
              onChange={(e) => onUpdateStyle("bgGradient", e.target.value)}
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
            >
              <option value="none">None (Solid Color)</option>
              <option value="aurora-drift">Aurora Drift (Aqua/Violet)</option>
              <option value="aurora-glow">Aurora Glow (Acid Radial)</option>
              <option value="mineral-dark">Mineral Dark (Navy Depth)</option>
              <option value="signal-fade">Signal Fade (Linear Shine)</option>
              <option value="subtle-surface">Subtle Surface (Frost)</option>
            </select>
          </PropField>

          {/* Background Image (Step 113) */}
          <div className="space-y-2 rounded border border-border p-2">
            <label className="text-[10px] font-semibold text-foreground">Background Image</label>
            <PropField label="Image URL" badge={originBadge("bgImageUrl")}>
              <input
                type="url"
                value={style.bgImageUrl ?? ""}
                onChange={(e) => onUpdateStyle("bgImageUrl", e.target.value)}
                placeholder="https://..."
                className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
              />
            </PropField>

            {Boolean(style.bgImageUrl) && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <PropField label="Focal Point" badge={originBadge("bgFocalPoint")}>
                    <select
                      value={style.bgFocalPoint ?? "center"}
                      onChange={(e) => onUpdateStyle("bgFocalPoint", e.target.value)}
                      className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
                    >
                      <option value="center">Center</option>
                      <option value="top">Top</option>
                      <option value="bottom">Bottom</option>
                      <option value="left">Left</option>
                      <option value="right">Right</option>
                    </select>
                  </PropField>
                  <PropField label="Size" badge={originBadge("bgSize")}>
                    <select
                      value={style.bgSize ?? "cover"}
                      onChange={(e) => onUpdateStyle("bgSize", e.target.value)}
                      className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
                    >
                      <option value="cover">Cover (Fill)</option>
                      <option value="contain">Contain (Fit)</option>
                      <option value="auto">Auto</option>
                    </select>
                  </PropField>
                </div>

                <PropField
                  label={`Overlay Opacity: ${style.bgOverlayOpacity ?? 0}%`}
                  badge={originBadge("bgOverlayOpacity")}
                >
                  <input
                    type="range"
                    min="0"
                    max="90"
                    step="5"
                    value={style.bgOverlayOpacity ?? 0}
                    onChange={(e) => onUpdateStyle("bgOverlayOpacity", e.target.value)}
                    className="w-full"
                  />
                </PropField>
              </>
            )}
          </div>
        </div>
      );

    case "border":
      return (
        <div className="space-y-2.5 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <PropField label="Border Width (Step 115)" badge={originBadge("borderWidth")}>
              <select
                value={style.borderWidth ?? "none"}
                onChange={(e) => onUpdateStyle("borderWidth", e.target.value)}
                className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
              >
                <option value="none">None (0px)</option>
                <option value="thin">Thin (1px)</option>
                <option value="medium">Medium (2px)</option>
                <option value="thick">Thick (4px)</option>
              </select>
            </PropField>

            <PropField label="Border Style" badge={originBadge("borderStyle")}>
              <select
                value={style.borderStyle ?? "solid"}
                onChange={(e) => onUpdateStyle("borderStyle", e.target.value)}
                className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
              >
                <option value="solid">Solid</option>
                <option value="dashed">Dashed</option>
                <option value="dotted">Dotted</option>
                <option value="none">None</option>
              </select>
            </PropField>
          </div>

          <PropField label="Border Color" badge={originBadge("borderColor")}>
            <ColorTokenSelect
              value={style.borderColor ?? "border"}
              onChange={(val) => onUpdateStyle("borderColor", val)}
            />
          </PropField>

          <PropField label="Corner Radius (Step 115)" badge={originBadge("radius")}>
            <select
              value={style.radius ?? "none"}
              onChange={(e) => {
                onUpdateStyle("radius", e.target.value);
                onUpdateStyle("borderRadius", e.target.value);
              }}
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
            >
              <option value="none">Square (0)</option>
              <option value="sm">Small (4px / sm)</option>
              <option value="md">Medium (8px / md)</option>
              <option value="lg">Large (12px / lg)</option>
              <option value="xl">XL (16px / xl)</option>
              <option value="pill">Pill / Full Round</option>
            </select>
          </PropField>

          <PropField label="Shadow Preset (Step 115)" badge={originBadge("shadow")}>
            <select
              value={style.shadow ?? "none"}
              onChange={(e) => onUpdateStyle("shadow", e.target.value)}
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
            >
              <option value="none">None</option>
              <option value="sm">Subtle (sm)</option>
              <option value="md">Medium (md)</option>
              <option value="lg">Elevated (lg)</option>
              <option value="xl">High Float (xl)</option>
              <option value="inner">Inner Inset</option>
            </select>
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
              max="100"
              step="5"
              value={style.opacity ?? "100"}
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
    case "classes":
      return [];
    case "layout":
      return ["display", "flexDirection", "justifyContent", "alignItems"];
    case "spacing":
      return [
        "padding",
        "paddingTop",
        "paddingRight",
        "paddingBottom",
        "paddingLeft",
        "margin",
        "marginTop",
        "marginRight",
        "marginBottom",
        "marginLeft",
      ];
    case "size":
      return ["width", "height", "minWidth", "maxWidth"];
    case "position":
      return ["position", "zIndex", "top", "left", "right", "bottom"];
    case "typography":
      return [
        "fontRole",
        "fontSize",
        "fontWeight",
        "lineHeight",
        "letterSpacing",
        "textAlign",
        "color",
        "fg",
      ];
    case "background":
      return [
        "bg",
        "backgroundColor",
        "bgGradient",
        "bgImageUrl",
        "bgFocalPoint",
        "bgSize",
        "bgOverlayOpacity",
        "bgOverlayColor",
      ];
    case "border":
      return ["borderWidth", "borderStyle", "borderColor", "radius", "borderRadius", "shadow"];
    case "effects":
      return ["opacity", "shadow"];
    case "custom-css":
      return [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Input primitives
// ─────────────────────────────────────────────────────────────────────────────

function PropField({
  label,
  htmlFor,
  badge,
  children,
}: {
  label: string;
  htmlFor?: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <label htmlFor={htmlFor} className="text-[10px] font-medium text-muted-foreground">
          {label}
        </label>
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
  const inputId = `dim-${styleKey}`;

  return (
    <div>
      <label htmlFor={inputId} className="block text-[10px] text-muted-foreground">
        {label}
      </label>
      <div className="mt-0.5 flex">
        <input
          id={inputId}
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
          aria-label={`${label} unit`}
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

const COLOR_PALETTE_SWATCHES: Array<{ token: string; label: string; bgClass: string }> = [
  { token: "fg", label: "Foreground", bgClass: "bg-foreground" },
  { token: "fg-muted", label: "Muted Text", bgClass: "bg-muted-foreground" },
  { token: "fg-subtle", label: "Subtle Text", bgClass: "bg-muted-foreground/60" },
  { token: "bg", label: "Canvas", bgClass: "bg-background border border-border" },
  { token: "bg-elevated", label: "Card / Panel", bgClass: "bg-card border border-border" },
  { token: "bg-overlay", label: "Overlay", bgClass: "bg-neutral-900" },
  { token: "accent", label: "Primary Blue", bgClass: "bg-primary" },
  { token: "accent-soft", label: "Soft Blue", bgClass: "bg-primary/20" },
  { token: "accent-strong", label: "Signal Acid", bgClass: "bg-[#d2ff3f]" },
  { token: "aqua", label: "Capacity Aqua", bgClass: "bg-[#00bfc6]" },
  { token: "violet", label: "Aurora Violet", bgClass: "bg-[#7c4dff]" },
  { token: "coral", label: "Attention Coral", bgClass: "bg-[#ff4f78]" },
  { token: "success", label: "Success Green", bgClass: "bg-green-500" },
  { token: "warning", label: "Warning Amber", bgClass: "bg-amber-500" },
  { token: "danger", label: "Destructive Red", bgClass: "bg-destructive" },
  {
    token: "transparent",
    label: "Transparent",
    bgClass: "bg-transparent border border-dashed border-border",
  },
];

function ColorTokenSelect({ value, onChange }: { value: string; onChange: (val: string) => void }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <span
          className={`h-5 w-5 rounded-full border border-border shrink-0 shadow-sm ${
            COLOR_PALETTE_SWATCHES.find((s) => s.token === value)?.bgClass ?? "bg-background"
          }`}
        />
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
        >
          {COLOR_PALETTE_SWATCHES.map((swatch) => (
            <option key={swatch.token} value={swatch.token}>
              {swatch.label} ({swatch.token})
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap gap-1 pt-1">
        {COLOR_PALETTE_SWATCHES.slice(0, 10).map((swatch) => (
          <button
            key={swatch.token}
            type="button"
            title={swatch.label}
            onClick={() => onChange(swatch.token)}
            className={`h-4 w-4 rounded-full transition-transform hover:scale-110 ${swatch.bgClass} ${
              value === swatch.token
                ? "ring-2 ring-primary ring-offset-1 ring-offset-background"
                : ""
            }`}
          />
        ))}
      </div>
    </div>
  );
}

function SnappedFourSidedSpacing({
  label,
  baseKey,
  sideKeys,
  style,
  originBadge,
  onUpdate,
}: {
  label: string;
  baseKey: string;
  sideKeys: [string, string, string, string];
  style: Record<string, string>;
  originBadge: (key: string) => React.ReactNode;
  onUpdate: (key: string, value: string) => void;
}) {
  const [linked, setLinked] = useState(() => {
    const v0 = style[sideKeys[0]];
    return sideKeys.every((k) => style[k] === v0);
  });

  const sides = [
    { name: "Top", key: sideKeys[0] },
    { name: "Right", key: sideKeys[1] },
    { name: "Bottom", key: sideKeys[2] },
    { name: "Left", key: sideKeys[3] },
  ];

  const scaleOptions = [
    { value: "", label: "Inherit" },
    { value: "none", label: "0" },
    { value: "xs", label: "4px (xs)" },
    { value: "sm", label: "8px (sm)" },
    { value: "md", label: "16px (md)" },
    { value: "lg", label: "24px (lg)" },
    { value: "xl", label: "32px (xl)" },
    { value: "2xl", label: "48px (2xl)" },
    { value: "3xl", label: "72px (3xl)" },
  ];

  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-medium text-muted-foreground">{label}</span>
        <div className="flex items-center gap-1.5">
          {originBadge(baseKey)}
          <button
            type="button"
            onClick={() => setLinked((v) => !v)}
            title={linked ? "Unlink sides for individual control" : "Link all 4 sides uniformly"}
            aria-pressed={linked}
            className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-medium transition-colors ${
              linked
                ? "bg-primary/15 text-primary"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            <QueIcon name="lock" size={10} className={linked ? "text-primary" : "opacity-40"} />
            <span>{linked ? "Linked" : "Unlinked"}</span>
          </button>
        </div>
      </div>

      {linked ? (
        <select
          value={style[baseKey] || style[sideKeys[0]] || ""}
          onChange={(e) => {
            const val = e.target.value;
            onUpdate(baseKey, val);
            sideKeys.forEach((k) => onUpdate(k, val));
          }}
          className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
        >
          {scaleOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      ) : (
        <div className="grid grid-cols-4 gap-1">
          {sides.map((side) => (
            <div key={side.key}>
              <label className="block text-center text-[9px] text-muted-foreground">
                {side.name}
              </label>
              <select
                value={style[side.key] || ""}
                onChange={(e) => onUpdate(side.key, e.target.value)}
                className="w-full rounded border border-border bg-background px-1 py-1 text-[10px]"
              >
                {scaleOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function GlobalTab({
  tree,
  onUpdateGlobalStyles,
}: {
  tree: BuilderTree;
  onUpdateGlobalStyles?: (patch: Partial<GlobalStyles>) => void;
}) {
  const globals = tree.globalStyles ?? createDefaultGlobalStyles();

  return (
    <div className="space-y-4 p-3 text-xs">
      <div className="rounded border border-primary/20 bg-primary/5 p-2 text-[11px] text-primary">
        <p className="font-semibold">Site-Wide Global Styles (Step 116)</p>
        <p className="text-[10px] text-muted-foreground">
          Widgets inherit these defaults across the entire page unless overridden locally.
        </p>
      </div>

      {/* Typography Defaults */}
      <div className="space-y-2">
        <h4 className="font-semibold text-foreground text-[11px]">Typography Defaults</h4>
        <PropField label="Heading Font Role">
          <select
            value={globals.typography?.headingRole ?? "display"}
            onChange={(e) =>
              onUpdateGlobalStyles?.({
                typography: {
                  ...globals.typography,
                  headingRole: e.target.value as GlobalStyles["typography"]["headingRole"],
                },
              })
            }
            className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
          >
            <option value="display">Display (Sora)</option>
            <option value="body">Body (Manrope)</option>
            <option value="mono">Mono (JetBrains Mono)</option>
          </select>
        </PropField>
        <PropField label="Heading Color">
          <ColorTokenSelect
            value={globals.typography?.headingColor ?? "fg"}
            onChange={(val) =>
              onUpdateGlobalStyles?.({
                typography: {
                  ...globals.typography,
                  headingColor: val as GlobalStyles["typography"]["headingColor"],
                },
              })
            }
          />
        </PropField>
        <PropField label="Body Font Role">
          <select
            value={globals.typography?.bodyRole ?? "body"}
            onChange={(e) =>
              onUpdateGlobalStyles?.({
                typography: {
                  ...globals.typography,
                  bodyRole: e.target.value as GlobalStyles["typography"]["bodyRole"],
                },
              })
            }
            className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
          >
            <option value="display">Display (Sora)</option>
            <option value="body">Body (Manrope)</option>
            <option value="mono">Mono (JetBrains Mono)</option>
          </select>
        </PropField>
        <PropField label="Body Text Color">
          <ColorTokenSelect
            value={globals.typography?.bodyColor ?? "fg-muted"}
            onChange={(val) =>
              onUpdateGlobalStyles?.({
                typography: {
                  ...globals.typography,
                  bodyColor: val as GlobalStyles["typography"]["bodyColor"],
                },
              })
            }
          />
        </PropField>
      </div>

      {/* Button Defaults */}
      <div className="space-y-2 pt-2 border-t border-border">
        <h4 className="font-semibold text-foreground text-[11px]">Button Defaults</h4>
        <PropField label="Primary Button Background">
          <ColorTokenSelect
            value={globals.buttons?.bg ?? "accent"}
            onChange={(val) =>
              onUpdateGlobalStyles?.({
                buttons: {
                  ...globals.buttons,
                  bg: val as GlobalStyles["buttons"]["bg"],
                },
              })
            }
          />
        </PropField>
        <PropField label="Button Corner Radius">
          <select
            value={globals.buttons?.radius ?? "md"}
            onChange={(e) =>
              onUpdateGlobalStyles?.({
                buttons: {
                  ...globals.buttons,
                  radius: e.target.value as GlobalStyles["buttons"]["radius"],
                },
              })
            }
            className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
          >
            <option value="none">Square (0)</option>
            <option value="sm">Subtle (sm)</option>
            <option value="md">Rounded (md)</option>
            <option value="lg">Soft (lg)</option>
            <option value="xl">Pill (xl)</option>
            <option value="pill">Full Round</option>
          </select>
        </PropField>
      </div>

      {/* Layout Defaults */}
      <div className="space-y-2 pt-2 border-t border-border">
        <h4 className="font-semibold text-foreground text-[11px]">Layout Defaults</h4>
        <PropField label="Default Container Width">
          <select
            value={globals.layout?.containerWidth ?? "boxed"}
            onChange={(e) =>
              onUpdateGlobalStyles?.({
                layout: {
                  ...globals.layout,
                  containerWidth: e.target.value as GlobalStyles["layout"]["containerWidth"],
                },
              })
            }
            className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
          >
            <option value="boxed">Boxed (Standard)</option>
            <option value="full-width">Full Width</option>
            <option value="narrow">Narrow (Editorial)</option>
          </select>
        </PropField>
      </div>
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
      <p className="text-muted-foreground">Configure {label} layout properties.</p>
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
