import { useState } from "react";
import { QueIcon } from "@/components/icon";
import { WidgetsPanel } from "@/components/builder/widgets-panel";
import type { BuilderTree, StyledBlock } from "@/cms/blocks/builder-contract";
import type { BlockKind } from "@/cms/blocks/registry";
import { BUILDER_WIDGET_LABELS, elementTrail } from "@/cms/builder/tree-ops";

/**
 * §U4 Inspector panel (TODO.md step 89).
 *
 * When a block is selected, the left panel switches from the widget picker to
 * "Edit <Kind>" with three tabs: General | Style | Interactions.
 *
 * General tab: widget-specific content prop controls (heading level, body text,
 * alt text, CTA label, etc.).
 *
 * Style tab: 10 collapsible accordions — Classes · Layout · Spacing · Size ·
 * Position · Typography · Background · Border · Effects · Custom CSS — each
 * showing a modified-dot indicator when non-default values are present.
 *
 * Interactions tab: stub (Phase F+ — landing with step 91).
 *
 * When no element is selected: shows the WidgetsPanel (back to insert mode).
 * When section/column selected: shows container settings (background, padding).
 */

type InspectorTab = "general" | "style" | "interactions";

export function Inspector({
  tree,
  selectedId,
  onInsert,
  onUpdateBlockProp,
  onUpdateBlockStyle,
  onClearSelection,
}: {
  tree: BuilderTree;
  selectedId: string | null;
  onInsert: (kind: BlockKind) => void;
  onUpdateBlockProp: (blockId: string, key: string, value: unknown) => void;
  onUpdateBlockStyle: (blockId: string, styleKey: string, value: string) => void;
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
    if (section.id === selectedId) { selectedKind = "section"; break; }
    for (const column of section.columns) {
      if (column.id === selectedId) { selectedKind = "column"; break; }
      const block = column.blocks.find((b) => b.id === selectedId);
      if (block) { selectedBlock = block; selectedKind = "block"; break; }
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
            {(["general", "style", "interactions"] as InspectorTab[]).map((t) => (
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
                onUpdateStyle={(styleKey, value) =>
                  onUpdateBlockStyle(selectedBlock!.id, styleKey, value)
                }
              />
            )}
            {tab === "interactions" && (
              <div className="p-4 text-center text-xs text-muted-foreground">
                <QueIcon name="zap" size={20} className="mx-auto mb-2 opacity-40" />
                <p>Interaction controls land in TODO.md step 91.</p>
              </div>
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
// General tab — widget-specific content props
// ─────────────────────────────────────────────────────────────────────────────

function GeneralTab({
  block,
  onUpdateProp,
}: {
  block: StyledBlock;
  onUpdateProp: (key: string, value: unknown) => void;
}) {
  const props = block.props as Record<string, unknown>;

  return (
    <div className="space-y-1 p-3">
      {/* Heading level selector — shown for hero blocks */}
      {block.type === "hero" && (
        <PropField label="Eyebrow">
          <input
            type="text"
            value={(props.eyebrow as string) ?? ""}
            onChange={(e) => onUpdateProp("eyebrow", e.target.value)}
            placeholder="Above the title"
            className="w-full rounded border border-border bg-background px-2 py-1 text-sm focus:border-primary focus:outline-none"
          />
        </PropField>
      )}

      {/* Title field */}
      {("title" in props) && (
        <PropField label="Title">
          <input
            type="text"
            value={(props.title as string) ?? ""}
            onChange={(e) => onUpdateProp("title", e.target.value)}
            placeholder="Title text"
            className="w-full rounded border border-border bg-background px-2 py-1 text-sm focus:border-primary focus:outline-none"
          />
        </PropField>
      )}

      {/* Body / text field */}
      {("body" in props) && (
        <PropField label="Body">
          <textarea
            value={(props.body as string) ?? ""}
            onChange={(e) => onUpdateProp("body", e.target.value)}
            placeholder="Body text (double-click in canvas to inline edit)"
            rows={4}
            className="w-full resize-none rounded border border-border bg-background px-2 py-1 text-sm focus:border-primary focus:outline-none"
          />
        </PropField>
      )}

      {/* CTA label + href */}
      {("ctaLabel" in props) && (
        <PropField label="CTA label">
          <input
            type="text"
            value={(props.ctaLabel as string) ?? ""}
            onChange={(e) => onUpdateProp("ctaLabel", e.target.value)}
            placeholder="Button text"
            className="w-full rounded border border-border bg-background px-2 py-1 text-sm focus:border-primary focus:outline-none"
          />
        </PropField>
      )}
      {("ctaHref" in props) && (
        <PropField label="CTA link">
          <input
            type="url"
            value={(props.ctaHref as string) ?? ""}
            onChange={(e) => onUpdateProp("ctaHref", e.target.value)}
            placeholder="https:// or /page-slug"
            className="w-full rounded border border-border bg-background px-2 py-1 text-sm focus:border-primary focus:outline-none"
          />
        </PropField>
      )}

      {/* Alignment — hero */}
      {("align" in props) && (
        <PropField label="Alignment">
          <select
            value={(props.align as string) ?? "center"}
            onChange={(e) => onUpdateProp("align", e.target.value)}
            className="w-full rounded border border-border bg-background px-2 py-1 text-sm focus:border-primary focus:outline-none"
          >
            <option value="center">Center</option>
            <option value="left">Left</option>
          </select>
        </PropField>
      )}

      {/* FAQ items preview */}
      {block.type === "faq" && Array.isArray(props.items) && (
        <PropField label={`FAQ items (${(props.items as unknown[]).length})`}>
          <p className="text-xs text-muted-foreground">
            Edit FAQ items via the full FAQ editor (Phase H).
          </p>
        </PropField>
      )}

      {/* Feature grid */}
      {block.type === "featureGrid" && Array.isArray(props.features) && (
        <PropField label={`Features (${(props.features as unknown[]).length})`}>
          <p className="text-xs text-muted-foreground">
            Edit feature entries via the grid editor (Phase F).
          </p>
        </PropField>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Style tab — 10 collapsible accordions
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
  onUpdateStyle,
}: {
  block: StyledBlock;
  onUpdateStyle: (key: string, value: string) => void;
}) {
  const [open, setOpen] = useState<Set<StyleAccordionId>>(new Set(["layout", "spacing"]));
  const style = (block.style ?? {}) as Record<string, string>;

  const toggle = (id: StyleAccordionId) => {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Detect whether a section has non-default values (modified-dot indicator).
  const hasValues = (keys: string[]) => keys.some((k) => style[k] && style[k].trim() !== "");

  return (
    <div className="divide-y divide-border">
      {STYLE_ACCORDIONS.map((acc) => {
        const isOpen = open.has(acc.id);
        const modified = hasValues(accordionStyleKeys(acc.id));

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
                    className="h-1.5 w-1.5 rounded-full bg-primary"
                  />
                )}
                {acc.label}
              </span>
              <QueIcon
                name={isOpen ? "chevron-up" : "chevron-down"}
                size={12}
                className="text-muted-foreground"
              />
            </button>
            {isOpen && (
              <div
                id={`style-section-${acc.id}`}
                className="px-3 pb-3 pt-1"
              >
                <StyleAccordionContent
                  accordionId={acc.id}
                  style={style}
                  onUpdateStyle={onUpdateStyle}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function accordionStyleKeys(id: StyleAccordionId): string[] {
  switch (id) {
    case "layout": return ["display", "flexDirection", "justifyContent", "alignItems", "gap"];
    case "spacing": return ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "marginTop", "marginBottom"];
    case "size": return ["width", "minWidth", "maxWidth", "height", "minHeight", "maxHeight"];
    case "position": return ["position", "top", "right", "bottom", "left", "zIndex"];
    case "typography": return ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "textAlign", "color"];
    case "background": return ["backgroundColor", "backgroundImage", "backgroundSize", "backgroundPosition"];
    case "border": return ["borderWidth", "borderStyle", "borderColor", "borderRadius"];
    case "effects": return ["opacity", "boxShadow", "filter", "backdropFilter", "transition"];
    case "classes": return ["cssClasses"];
    case "custom-css": return ["customCss"];
    default: return [];
  }
}

function StyleAccordionContent({
  accordionId,
  style,
  onUpdateStyle,
}: {
  accordionId: StyleAccordionId;
  style: Record<string, string>;
  onUpdateStyle: (key: string, value: string) => void;
}) {
  if (accordionId === "spacing") {
    return (
      <div className="space-y-2">
        <SpacingControls
          label="Padding"
          keys={["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"]}
          style={style}
          onUpdate={onUpdateStyle}
        />
        <SpacingControls
          label="Margin"
          keys={["marginTop", "marginRight", "marginBottom", "marginLeft"]}
          style={style}
          onUpdate={onUpdateStyle}
        />
      </div>
    );
  }

  if (accordionId === "typography") {
    return (
      <div className="space-y-2">
        <StyleInputRow
          label="Font size"
          styleKey="fontSize"
          style={style}
          onUpdate={onUpdateStyle}
          placeholder="16px"
          units={["px", "rem", "em", "%"]}
        />
        <StyleInputRow
          label="Font weight"
          styleKey="fontWeight"
          style={style}
          onUpdate={onUpdateStyle}
          placeholder="400"
        />
        <StyleInputRow
          label="Line height"
          styleKey="lineHeight"
          style={style}
          onUpdate={onUpdateStyle}
          placeholder="1.5"
        />
        <div>
          <label className="mb-1 block text-[10px] text-muted-foreground">Text align</label>
          <select
            value={style.textAlign ?? ""}
            onChange={(e) => onUpdateStyle("textAlign", e.target.value)}
            className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
          >
            <option value="">Inherit</option>
            <option value="left">Left</option>
            <option value="center">Center</option>
            <option value="right">Right</option>
            <option value="justify">Justify</option>
          </select>
        </div>
        <StyleInputRow
          label="Color"
          styleKey="color"
          style={style}
          onUpdate={onUpdateStyle}
          placeholder="#000000"
        />
      </div>
    );
  }

  if (accordionId === "background") {
    return (
      <div className="space-y-2">
        <StyleInputRow
          label="Color"
          styleKey="backgroundColor"
          style={style}
          onUpdate={onUpdateStyle}
          placeholder="transparent"
        />
        <StyleInputRow
          label="Image URL"
          styleKey="backgroundImage"
          style={style}
          onUpdate={onUpdateStyle}
          placeholder="url(...)"
        />
      </div>
    );
  }

  if (accordionId === "border") {
    return (
      <div className="space-y-2">
        <StyleInputRow
          label="Width"
          styleKey="borderWidth"
          style={style}
          onUpdate={onUpdateStyle}
          placeholder="0px"
          units={["px", "rem"]}
        />
        <div>
          <label className="mb-1 block text-[10px] text-muted-foreground">Style</label>
          <select
            value={style.borderStyle ?? ""}
            onChange={(e) => onUpdateStyle("borderStyle", e.target.value)}
            className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
          >
            <option value="">None</option>
            <option value="solid">Solid</option>
            <option value="dashed">Dashed</option>
            <option value="dotted">Dotted</option>
          </select>
        </div>
        <StyleInputRow
          label="Color"
          styleKey="borderColor"
          style={style}
          onUpdate={onUpdateStyle}
          placeholder="#cccccc"
        />
        <StyleInputRow
          label="Radius"
          styleKey="borderRadius"
          style={style}
          onUpdate={onUpdateStyle}
          placeholder="0px"
          units={["px", "%", "rem"]}
        />
      </div>
    );
  }

  if (accordionId === "effects") {
    return (
      <div className="space-y-2">
        <StyleInputRow
          label="Opacity"
          styleKey="opacity"
          style={style}
          onUpdate={onUpdateStyle}
          placeholder="1"
        />
        <StyleInputRow
          label="Box shadow"
          styleKey="boxShadow"
          style={style}
          onUpdate={onUpdateStyle}
          placeholder="none"
        />
      </div>
    );
  }

  if (accordionId === "classes") {
    return (
      <div>
        <label className="mb-1 block text-[10px] text-muted-foreground">
          CSS classes (allowlist — Phase F validates)
        </label>
        <input
          type="text"
          value={style.cssClasses ?? ""}
          onChange={(e) => onUpdateStyle("cssClasses", e.target.value)}
          placeholder="my-class another-class"
          className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
        />
      </div>
    );
  }

  if (accordionId === "custom-css") {
    return (
      <div>
        <label className="mb-1 block text-[10px] text-muted-foreground">
          Custom CSS (sanitized · Phase F validates declarations)
        </label>
        <textarea
          value={style.customCss ?? ""}
          onChange={(e) => onUpdateStyle("customCss", e.target.value)}
          rows={4}
          placeholder="color: red;"
          className="w-full resize-none rounded border border-border bg-background px-2 py-1 font-mono text-xs"
        />
      </div>
    );
  }

  // Generic key–value fallback for layout, size, position.
  return (
    <div className="space-y-2">
      {accordionStyleKeys(accordionId).map((key) => (
        <StyleInputRow
          key={key}
          label={camelToLabel(key)}
          styleKey={key}
          style={style}
          onUpdate={onUpdateStyle}
          placeholder=""
        />
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Container settings (section / column level)
// ─────────────────────────────────────────────────────────────────────────────

function ContainerSettings({
  label,
  onUpdateStyle,
}: {
  label: string;
  elementId: string;
  onUpdateStyle: (blockId: string, key: string, value: string) => void;
}) {
  return (
    <div className="p-3">
      <p className="mb-3 text-xs text-muted-foreground">
        {label} layout settings land with the responsive controls in TODO.md step 93.
      </p>
      <button
        type="button"
        disabled
        className="w-full rounded border border-dashed border-border py-2 text-xs text-muted-foreground"
      >
        Background · Padding · Min height
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared sub-components
// ─────────────────────────────────────────────────────────────────────────────

function PropField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}

function StyleInputRow({
  label,
  styleKey,
  style,
  onUpdate,
  placeholder,
  units,
}: {
  label: string;
  styleKey: string;
  style: Record<string, string>;
  onUpdate: (key: string, value: string) => void;
  placeholder: string;
  units?: string[];
}) {
  return (
    <div>
      <label className="mb-1 block text-[10px] text-muted-foreground">{label}</label>
      <div className="flex gap-1">
        <input
          type="text"
          value={style[styleKey] ?? ""}
          onChange={(e) => onUpdate(styleKey, e.target.value)}
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
        />
        {units && (
          <select
            className="rounded border border-border bg-background px-1 py-1 text-xs"
            onChange={(e) => {
              // Append/replace unit suffix when unit dropdown changes.
              const raw = (style[styleKey] ?? "").replace(/[a-z%]+$/, "");
              onUpdate(styleKey, raw + e.target.value);
            }}
          >
            {units.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}

/** Linked/unlinked padding/margin control for 4-side dimension inputs. */
function SpacingControls({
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

function camelToLabel(str: string): string {
  return str
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}
