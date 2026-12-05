import { useEffect, useRef, useState } from "react";
import { QueIcon } from "@/components/icon";
import { BlockRenderer, type TenantData } from "@/cms/renderer";
import type { BuilderBreakpointId } from "@/lib/builder-contract";
import type { BuilderTree, StyledBlock, GlobalStyles } from "@/cms/blocks/builder-contract";
import { BUILDER_WIDGET_LABELS } from "@/cms/builder/tree-ops";
import { InlineTextEditor } from "@/components/builder/inline-editor";
import {
  type DeviceMode,
  isElementVisibleOnDevice,
  resolveResponsiveStyle,
} from "@/cms/builder/responsive-engine";
import { compileBlockClasses } from "@/cms/builder/style-compiler";

/**
 * §U4 live canvas (TODO.md steps 81–88).
 *
 * Steps 83–88 additions:
 * - Drop indicators between blocks (blue line) for DnD (step 83/84).
 * - HTML5 drag-and-drop reorder within and across columns (step 84).
 * - Duplicate button in the floating handle bar (step 86).
 * - Inline contenteditable editing for heading/text blocks (step 88).
 *
 * Components never touch JSON: every mutation is a typed op handed up to
 * the shell via onMoveBlock, onDuplicateBlock, onUpdateBlockProp.
 */

const DEVICE_FRAME_MAX: Record<BuilderBreakpointId, string> = {
  desktop: "1280px",
  tablet: "1024px",
  mobile: "390px",
};

export function BuilderCanvas({
  tree,
  device,
  selectedId,
  editingId,
  onSelect,
  onInsertIntoColumn,
  onRemoveBlock,
  onAddSection,
  onMoveBlock,
  onDuplicateBlock,
  onCopyStyle,
  onPasteStyle,
  onUpdateBlockProp,
  tenant,
}: {
  tree: BuilderTree;
  device: BuilderBreakpointId;
  selectedId: string | null;
  /** Block ID that is currently being inline-edited (step 88). */
  editingId: string | null;
  onSelect: (id: string | null) => void;
  onInsertIntoColumn: (columnId: string) => void;
  onRemoveBlock: (blockId: string) => void;
  onAddSection: () => void;
  /** DnD drop: (blockId, targetColumnId, targetIndex) → step 84. */
  onMoveBlock: (blockId: string, toColumnId: string, toIndex: number) => void;
  /** Duplicate the block in-place (step 86). */
  onDuplicateBlock: (blockId: string) => void;
  /** Step 122: Style-only copy / paste */
  onCopyStyle?: (blockId: string) => void;
  onPasteStyle?: (blockId: string) => void;
  /** Inline prop update from contenteditable commit (step 88). */
  onUpdateBlockProp: (blockId: string, key: string, value: unknown) => void;
  tenant: TenantData;
}) {
  // §U4 selection hygiene: Esc clears selection (unless editing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !editingId) onSelect(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSelect, editingId]);

  return (
    <div
      className="flex-1 overflow-x-auto overflow-y-auto bg-muted/40 p-2 sm:p-4 md:p-6"
      data-testid="builder-canvas"
      data-device={device}
      onClick={(e) => {
        if (e.target === e.currentTarget) onSelect(null);
      }}
    >
      {tree.root.length === 0 ? (
        <EmptyCanvas onAddSection={onAddSection} />
      ) : (
        <div
          className="mx-auto w-full max-w-full bg-white text-neutral-900 shadow-sm transition-[max-width] duration-200"
          style={{ maxWidth: DEVICE_FRAME_MAX[device] }}
          data-testid="builder-frame"
        >
          {tree.root.map((section) => (
            <CanvasSection
              key={section.id}
              sectionId={section.id}
              device={device}
              selectedId={selectedId}
              editingId={editingId}
              onSelect={onSelect}
              onInsertIntoColumn={onInsertIntoColumn}
              onRemoveBlock={onRemoveBlock}
              onMoveBlock={onMoveBlock}
              onDuplicateBlock={onDuplicateBlock}
              onCopyStyle={onCopyStyle}
              onPasteStyle={onPasteStyle}
              onUpdateBlockProp={onUpdateBlockProp}
              tenant={tenant}
              columns={section.columns}
              globalStyles={tree.globalStyles}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function CanvasSection({
  sectionId,
  device,
  columns,
  selectedId,
  editingId,
  onSelect,
  onInsertIntoColumn,
  onRemoveBlock,
  onMoveBlock,
  onDuplicateBlock,
  onCopyStyle,
  onPasteStyle,
  onUpdateBlockProp,
  tenant,
  globalStyles,
}: {
  sectionId: string;
  device: DeviceMode;
  columns: BuilderTree["root"][number]["columns"];
  selectedId: string | null;
  editingId: string | null;
  onSelect: (id: string | null) => void;
  onInsertIntoColumn: (columnId: string) => void;
  onRemoveBlock: (blockId: string) => void;
  onMoveBlock: (blockId: string, toColumnId: string, toIndex: number) => void;
  onDuplicateBlock: (blockId: string) => void;
  onCopyStyle?: (blockId: string) => void;
  onPasteStyle?: (blockId: string) => void;
  onUpdateBlockProp: (blockId: string, key: string, value: unknown) => void;
  tenant: TenantData;
  globalStyles?: GlobalStyles;
}) {
  const selected = selectedId === sectionId;
  return (
    <div
      role="group"
      tabIndex={0}
      aria-label={`Section ${columns.length} column${columns.length === 1 ? "" : "s"}`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(sectionId);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.stopPropagation();
          onSelect(sectionId);
        }
      }}
      className={`relative grid gap-6 p-8 transition-colors ${
        selected
          ? "outline outline-2 -outline-offset-2 outline-primary"
          : "hover:outline hover:outline-1 hover:-outline-offset-2 hover:outline-primary/30"
      }`}
      style={{ gridTemplateColumns: columnsWidth(columns) }}
      data-element-id={sectionId}
      data-element-kind="section"
    >
      {columns.map((column) => (
        <CanvasColumn
          key={column.id}
          column={column}
          device={device}
          selectedId={selectedId}
          editingId={editingId}
          onSelect={onSelect}
          onInsertIntoColumn={onInsertIntoColumn}
          onRemoveBlock={onRemoveBlock}
          onMoveBlock={onMoveBlock}
          onDuplicateBlock={onDuplicateBlock}
          onCopyStyle={onCopyStyle}
          onPasteStyle={onPasteStyle}
          onUpdateBlockProp={onUpdateBlockProp}
          tenant={tenant}
          globalStyles={globalStyles}
        />
      ))}
    </div>
  );
}

function CanvasColumn({
  column,
  device,
  selectedId,
  editingId,
  onSelect,
  onInsertIntoColumn,
  onRemoveBlock,
  onMoveBlock,
  onDuplicateBlock,
  onCopyStyle,
  onPasteStyle,
  onUpdateBlockProp,
  tenant,
  globalStyles,
}: {
  column: BuilderTree["root"][number]["columns"][number];
  device: DeviceMode;
  selectedId: string | null;
  editingId: string | null;
  onSelect: (id: string | null) => void;
  onInsertIntoColumn: (columnId: string) => void;
  onRemoveBlock: (blockId: string) => void;
  onMoveBlock: (blockId: string, toColumnId: string, toIndex: number) => void;
  onDuplicateBlock: (blockId: string) => void;
  onCopyStyle?: (blockId: string) => void;
  onPasteStyle?: (blockId: string) => void;
  onUpdateBlockProp: (blockId: string, key: string, value: unknown) => void;
  tenant: TenantData;
  globalStyles?: GlobalStyles;
}) {
  // DnD state — which drop slot is highlighted (step 84).
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDropIndex(index);
  };

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    const blockId = e.dataTransfer.getData("text/plain");
    if (blockId) {
      onMoveBlock(blockId, column.id, index);
    }
    setDropIndex(null);
  };

  const handleDragLeave = () => setDropIndex(null);

  return (
    <div
      role="group"
      tabIndex={0}
      aria-label="Column"
      onClick={(e) => {
        e.stopPropagation();
        onSelect(column.id);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.stopPropagation();
          onSelect(column.id);
        }
      }}
      onDragOver={(e) => handleDragOver(e, column.blocks.length)}
      onDrop={(e) => handleDrop(e, column.blocks.length)}
      onDragLeave={handleDragLeave}
      className={`relative flex flex-col gap-4 rounded-sm p-1 transition-colors ${
        selectedId === column.id
          ? "outline outline-2 -outline-offset-2 outline-primary"
          : "hover:outline hover:outline-1 hover:-outline-offset-2 hover:outline-primary/30"
      }`}
      data-element-id={column.id}
      data-element-kind="column"
    >
      {column.blocks.map((block, index) => (
        <div key={block.id}>
          {/* Drop indicator above each block (step 83/84) */}
          <DropIndicator
            visible={dropIndex === index}
            onDragOver={(e) => handleDragOver(e, index)}
            onDrop={(e) => handleDrop(e, index)}
          />
          <EditableBlock
            block={block}
            columnId={column.id}
            device={device}
            selected={selectedId === block.id}
            editing={editingId === block.id}
            onSelect={onSelect}
            onInsertIntoColumn={onInsertIntoColumn}
            onRemoveBlock={onRemoveBlock}
            onDuplicateBlock={onDuplicateBlock}
            onCopyStyle={onCopyStyle}
            onPasteStyle={onPasteStyle}
            onUpdateBlockProp={onUpdateBlockProp}
            tenant={tenant}
            globalStyles={globalStyles}
          />
        </div>
      ))}
      {/* Drop indicator at the end of the column */}
      <DropIndicator
        visible={dropIndex === column.blocks.length}
        onDragOver={(e) => handleDragOver(e, column.blocks.length)}
        onDrop={(e) => handleDrop(e, column.blocks.length)}
      />
      {column.blocks.length === 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(column.id);
            onInsertIntoColumn(column.id);
          }}
          className="rounded border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-500 hover:border-primary hover:text-neutral-900"
        >
          Drag widget here
        </button>
      )}
    </div>
  );
}

/** Blue drop indicator line shown between blocks during DnD (step 84). */
function DropIndicator({
  visible,
  onDragOver,
  onDrop,
}: {
  visible: boolean;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
}) {
  return (
    <div
      className={`h-1 rounded-full transition-colors ${visible ? "bg-primary" : "bg-transparent"}`}
      aria-hidden
      onDragOver={onDragOver}
      onDrop={onDrop}
    />
  );
}

function EditableBlock({
  block,
  columnId,
  device,
  selected,
  editing,
  onSelect,
  onInsertIntoColumn,
  onRemoveBlock,
  onDuplicateBlock,
  onCopyStyle,
  onPasteStyle,
  onUpdateBlockProp,
  tenant,
  globalStyles,
}: {
  block: StyledBlock;
  columnId: string;
  device: DeviceMode;
  selected: boolean;
  /** True when this block is in inline-edit mode (step 88). */
  editing: boolean;
  onSelect: (id: string | null) => void;
  onInsertIntoColumn: (columnId: string) => void;
  onRemoveBlock: (blockId: string) => void;
  onDuplicateBlock: (blockId: string) => void;
  onCopyStyle?: (blockId: string) => void;
  onPasteStyle?: (blockId: string) => void;
  onUpdateBlockProp: (blockId: string, key: string, value: unknown) => void;
  tenant: TenantData;
  globalStyles?: GlobalStyles;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Keep the selected element in view when selection moves via the navigator.
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  // HTML5 DnD drag start (step 84).
  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData("text/plain", block.id);
    e.dataTransfer.effectAllowed = "move";
  };

  // Inline edit commit (step 88) — determine which prop to update by block type.
  const handleInlineCommit = (value: string) => {
    const propKey = inlinePropKey(block.type);
    if (propKey) onUpdateBlockProp(block.id, propKey, value);
  };

  const supportsInlineEdit = ["hero", "richText", "cta"].includes(block.type);
  const isVisible = isElementVisibleOnDevice(block.responsive, device);
  const effectiveStyle = resolveResponsiveStyle(block.style, block.responsive, device);
  const { className: compiledClasses, styleObject } = compileBlockClasses(
    block,
    device,
    globalStyles,
  );
  const combinedStyle = { ...(effectiveStyle as React.CSSProperties), ...(styleObject ?? {}) };

  return (
    <div
      ref={ref}
      id={block.anchor || undefined}
      tabIndex={0}
      role="region"
      aria-label={`${BUILDER_WIDGET_LABELS[block.type] ?? block.type} block`}
      draggable
      onDragStart={handleDragStart}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(block.id);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.stopPropagation();
          onSelect(block.id);
        }
      }}
      onDoubleClick={(e) => {
        // Step 88: double-click activates inline editing.
        e.stopPropagation();
        if (supportsInlineEdit) {
          onSelect(block.id);
          onUpdateBlockProp(block.id, "__startEdit", true);
        }
      }}
      style={combinedStyle}
      className={`relative cursor-default transition-colors ${compiledClasses} ${
        !isVisible ? "opacity-40 ring-1 ring-dashed ring-warning/60" : ""
      } ${
        selected
          ? "outline outline-2 -outline-offset-2 outline-primary"
          : "hover:outline hover:outline-1 hover:-outline-offset-2 hover:outline-primary/40"
      }`}
      data-element-id={block.id}
      data-element-kind="block"
      data-widget-kind={block.type}
    >
      {!isVisible && (
        <span className="absolute -top-3 right-2 z-10 rounded bg-warning px-1.5 py-0.5 text-[8px] font-semibold text-warning-foreground uppercase tracking-wide">
          Hidden on {device}
        </span>
      )}
      {selected && (
        <div
          className="absolute -top-8 left-0 z-20 flex items-center gap-0.5 rounded-md bg-primary px-1 py-1 text-primary-foreground shadow-md"
          data-testid="builder-handle-bar"
          role="toolbar"
          aria-label={`Element actions: ${BUILDER_WIDGET_LABELS[block.type]}`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* + Add below */}
          <button
            type="button"
            onClick={() => onInsertIntoColumn(columnId)}
            aria-label="Add element below"
            title="Add element below"
            className="rounded p-1 hover:bg-primary-foreground/20"
          >
            <QueIcon name="plus" size={14} />
          </button>
          {/* Drag handle (step 84 — enabled) */}
          <div
            draggable
            onDragStart={handleDragStart}
            title="Drag to reorder"
            aria-label="Drag to reorder"
            className="cursor-grab rounded p-1 hover:bg-primary-foreground/20"
            data-handle="drag"
          >
            <QueIcon name="grip-vertical" size={14} />
          </div>
          {/* Duplicate (step 86) */}
          <button
            type="button"
            onClick={() => onDuplicateBlock(block.id)}
            aria-label={`Duplicate ${BUILDER_WIDGET_LABELS[block.type]}`}
            title="Duplicate element"
            className="rounded p-1 hover:bg-primary-foreground/20"
          >
            <QueIcon name="clipboard-list" size={14} />
          </button>
          {/* Step 122: Copy Style */}
          {onCopyStyle && (
            <button
              type="button"
              onClick={() => onCopyStyle(block.id)}
              aria-label="Copy block style (⌥⌘C)"
              title="Copy style only (⌥⌘C)"
              className="rounded p-1 hover:bg-primary-foreground/20"
            >
              <QueIcon name="palette" size={14} />
            </button>
          )}
          {/* Step 122: Paste Style */}
          {onPasteStyle && (
            <button
              type="button"
              onClick={() => onPasteStyle(block.id)}
              aria-label="Paste block style (⌥⌘V)"
              title="Paste style only (⌥⌘V)"
              className="rounded p-1 hover:bg-primary-foreground/20"
            >
              <QueIcon name="check" size={14} />
            </button>
          )}
          {/* Remove */}
          <button
            type="button"
            onClick={() => {
              onRemoveBlock(block.id);
              onSelect(null);
            }}
            aria-label={`Remove ${BUILDER_WIDGET_LABELS[block.type]}`}
            title="Remove element"
            className="rounded p-1 hover:bg-primary-foreground/20"
          >
            <QueIcon name="close" size={14} />
          </button>
        </div>
      )}

      {/* Step 88: inline editor overlay for supported block types */}
      {editing && supportsInlineEdit ? (
        <div className="p-4">
          <InlineTextEditor
            value={String(
              (block.props as Record<string, unknown>)[inlinePropKey(block.type) ?? "title"] ?? "",
            )}
            singleLine={block.type !== "richText"}
            onCommit={handleInlineCommit}
            className="w-full text-inherit"
            placeholder="Type here…"
          />
        </div>
      ) : (
        <div aria-hidden className="pointer-events-none select-none">
          <BlockRenderer
            blocks={[{ id: block.id, type: block.type, props: block.props }]}
            tenant={tenant}
          />
        </div>
      )}
    </div>
  );
}

function EmptyCanvas({ onAddSection }: { onAddSection: () => void }) {
  return (
    <div
      className="mx-auto w-full max-w-3xl rounded-lg border border-dashed border-border bg-white/60 p-10 text-center"
      data-testid="builder-empty-canvas"
    >
      {/* §U4 empty-state affordances */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onAddSection}
          className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Add New Container
        </button>
        <button
          type="button"
          disabled
          title="Templates land with the theme system (TODO.md Phase G)"
          className="rounded border border-border px-4 py-2 text-sm opacity-60"
        >
          Add Template
        </button>
        <button
          type="button"
          disabled
          title="AI build lands with validated block-JSON generation (ROADMAP D4)"
          className="rounded border border-border px-4 py-2 text-sm opacity-60"
        >
          <span className="inline-flex items-center gap-1.5">
            <QueIcon name="sparkles" size={14} /> Build with AI
          </span>
        </button>
      </div>
      <div className="mt-6 rounded border border-dashed border-neutral-300 p-12 text-sm text-neutral-500">
        Drag widget here
      </div>
    </div>
  );
}

/** Column widths on a 24-unit grid (schema width 1..24). */
function columnsWidth(columns: BuilderTree["root"][number]["columns"]): string {
  const total = columns.reduce((sum, c) => sum + c.width, 0) || columns.length;
  return columns.map((c) => `${(c.width / total) * 100}%`).join(" ");
}

/** Which prop key is edited via inline contenteditable for a given widget type. */
function inlinePropKey(type: string): string | null {
  switch (type) {
    case "hero":
      return "title";
    case "richText":
      return "body";
    case "cta":
      return "title";
    default:
      return null;
  }
}
