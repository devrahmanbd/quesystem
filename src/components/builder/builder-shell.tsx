import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { QueIcon, type QueIconName } from "@/components/icon";
import { KeyboardShortcutsDialog } from "@/components/builder/keyboard-shortcuts-dialog";
import { Inspector } from "@/components/builder/inspector";
import { StructureNavigator } from "@/components/builder/structure-navigator";
import { BuilderCanvas } from "@/components/builder/canvas";
import { ContainerPicker } from "@/components/builder/container-picker";
import { BUILDER_BREAKPOINTS, type BuilderBreakpointId } from "@/lib/builder-contract";
import type { BuilderTree, GlobalStyles } from "@/cms/blocks/builder-contract";
import { createDefaultGlobalStyles } from "@/cms/blocks/builder-contract";
import type { Block, BlockKind, Seo } from "@/cms/blocks/registry";
import type { TenantData } from "@/cms/renderer";
import {
  addSection as opAddSection,
  addSectionWithLayout,
  createBlock,
  duplicateBlock as opDuplicateBlock,
  findElement,
  insertBlock,
  moveBlock as opMoveBlock,
  moveBlockKeyboard,
  removeBlock,
  updateBlockProp as opUpdateBlockProp,
  updateBlockStyle as opUpdateBlockStyle,
  copyElement,
  pasteElement,
  copyBlockStyle,
  pasteBlockStyle,
  type StyleClipboardPayload,
  updateBlockAdvanced as opUpdateBlockAdvanced,
  updateBlockVisibility as opUpdateBlockVisibility,
  updateBlockResponsiveStyle as opUpdateBlockResponsiveStyle,
  clearBlockResponsiveOverride as opClearBlockResponsiveOverride,
  type ClipboardPayload,
  type StructurePreset,
} from "@/cms/builder/tree-ops";
import type { DeviceMode } from "@/cms/builder/responsive-engine";
import { newElementId, normalizeForEditor, serializeForSave } from "@/lib/builder-normalize";
import { useBuilderHistory } from "@/lib/builder-history";
import { ThemeGalleryModal } from "@/components/builder/theme-gallery-modal";
import { applyThemeTokensToTree, type BuilderTheme } from "@/lib/builder-themes";
import { SeoPanel } from "@/components/seo/SeoPanel";
import { TemplatePickerModal } from "@/components/builder/template-picker-modal";
import { SaveAsTemplateModal } from "@/components/builder/save-as-template-modal";
import { saveAsCompanyTemplate } from "@/lib/builder-templates.functions";

/**
 * §U4 builder shell (TODO.md steps 80–89).
 *
 * Steps 83–89 additions:
 * - useBuilderHistory for undo/redo (Cmd+Z/Y/Shift+Z, 50-step, coalesce).
 * - ContainerPicker modal for the layout-picker flow (step 85).
 * - DnD block reorder + Alt+Arrow keyboard reorder (step 84).
 * - Duplicate block (Cmd+D) + internal copy/paste (Cmd+C/V, step 86).
 * - Inline canvas editing (double-click, editingId state, step 88).
 * - Inspector panel replaces WidgetsPanel when element selected (step 89).
 * - Ctrl/Cmd+E opens widget panel; History button enabled with undo/redo.
 */

export type BuilderPageInfo = {
  id: string;
  title: string;
  slug: string;
  status: string;
  operationVersion: number;
};

type SaveState = "saved" | "dirty" | "saving" | "error";

export function BuilderShell({
  page,
  initialTree,
  previewHref,
  canEdit,
  canPublish,
  tenant,
  onSaveDraft,
  onTransition,
}: {
  page: BuilderPageInfo;
  initialTree: BuilderTree;
  /** Where the eye icon routes: the governed draft preview. */
  previewHref: string;
  canEdit: boolean;
  canPublish: boolean;
  tenant: TenantData;
  /** Validated save pipeline — the shell hands over a typed payload only. */
  onSaveDraft: (payload: { blocks: Block[]; seo: Seo; title: string }) => Promise<void>;
  onTransition: (command: "submit_for_review" | "publish_reviewed") => Promise<void>;
}) {
  // ── Step 87: undo/redo history ────────────────────────────────────────────
  const history = useBuilderHistory(initialTree);
  const tree = history.tree;

  const [title, setTitle] = useState(page.title);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null); // step 88
  const [device, setDevice] = useState<BuilderBreakpointId>("desktop");
  const [widgetsOpen, setWidgetsOpen] = useState(true);
  const [structureOpen, setStructureOpen] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveMenuOpen, setSaveMenuOpen] = useState(false);
  const [historyMenuOpen, setHistoryMenuOpen] = useState(false);
  // Step 85: container picker modal state.
  const [pickerOpen, setPickerOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [themesOpen, setThemesOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [pageSettingsOpen, setPageSettingsOpen] = useState(false);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [templateToast, setTemplateToast] = useState<string | null>(null);
  const [conflictBanner, setConflictBanner] = useState(false);
  const clipboardRef = useRef<ClipboardPayload | null>(null);
  const styleClipboardRef = useRef<StyleClipboardPayload | null>(null);
  const [styleCopiedToast, setStyleCopiedToast] = useState<string | null>(null);
  // The container the next insert targets (handle-bar `+`, panel click).
  const insertTargetRef = useRef<string | null>(null);

  // Push to history and mark dirty.
  const markDirty = useCallback(
    (next: BuilderTree, opts?: { coalesce?: boolean }) => {
      history.push(next, opts);
      setSaveState("dirty");
    },
    [history],
  );

  // ─────────────────────────────────────────────────────────────────────────
  // Typed element ops (no JSON string editing anywhere)
  // ─────────────────────────────────────────────────────────────────────────

  const insertWidget = useCallback(
    (kind: BlockKind) => {
      if (!canEdit) return;
      let columnId = insertTargetRef.current;
      if (!columnId || !findElement(tree, columnId).found) {
        const firstColumn = tree.root[0]?.columns[0];
        columnId = firstColumn?.id ?? null;
      }
      if (!columnId) {
        // Empty canvas: open container picker to create first section.
        setPickerOpen(true);
        return;
      }
      const block = createBlock(kind, newElementId("el"));
      if (!block) return;
      const result = insertBlock(tree, columnId, block);
      if (result.ok) markDirty(result.tree);
      else setSaveError(result.detail);
    },
    [canEdit, markDirty, tree],
  );

  const handleInsertIntoColumn = useCallback((columnId: string) => {
    insertTargetRef.current = columnId;
    setWidgetsOpen(true);
    setSelectedId(columnId);
  }, []);

  const handleRemoveBlock = useCallback(
    (blockId: string) => {
      const result = removeBlock(tree, blockId);
      if (result.ok) markDirty(result.tree);
    },
    [markDirty, tree],
  );

  // Step 85: container picker confirmation.
  const handlePickerConfirm = useCallback(
    (preset: StructurePreset) => {
      setPickerOpen(false);
      const sectionId = newElementId("sec");
      const columnIds = preset.widths.map(() => newElementId("col"));
      const result = addSectionWithLayout(tree, sectionId, columnIds, preset);
      if (result.ok) markDirty(result.tree);
      else setSaveError(result.detail);
    },
    [markDirty, tree],
  );

  const handleAddSection = useCallback(() => {
    setPickerOpen(true);
  }, []);

  // Step 84: DnD reorder.
  const handleMoveBlock = useCallback(
    (blockId: string, toColumnId: string, toIndex: number) => {
      const result = opMoveBlock(tree, blockId, toColumnId, toIndex);
      if (result.ok) markDirty(result.tree);
    },
    [markDirty, tree],
  );

  // Step 86: duplicate block.
  const handleDuplicateBlock = useCallback(
    (blockId: string) => {
      const result = opDuplicateBlock(tree, blockId, newElementId("el"));
      if (result.ok) markDirty(result.tree);
    },
    [markDirty, tree],
  );

  // Step 88: inline prop update.
  const handleUpdateBlockProp = useCallback(
    (blockId: string, key: string, value: unknown) => {
      // Special sentinel for "start editing" signal from canvas double-click.
      if (key === "__startEdit") {
        setEditingId(blockId);
        return;
      }
      // Actual prop update — coalesce typing bursts.
      const result = opUpdateBlockProp(tree, blockId, key, value);
      if (result.ok) markDirty(result.tree, { coalesce: true });
      setEditingId(null);
    },
    [markDirty, tree],
  );

  // Step 89: style update.
  const handleUpdateBlockStyle = useCallback(
    (blockId: string, styleKey: string, value: string) => {
      const result = opUpdateBlockStyle(tree, blockId, styleKey, value);
      if (result.ok) markDirty(result.tree, { coalesce: true });
    },
    [markDirty, tree],
  );

  // Step 91: advanced settings update.
  const handleUpdateBlockAdvanced = useCallback(
    (
      blockId: string,
      patch: { anchor?: string; customClasses?: string[]; motionPreset?: string },
    ) => {
      const result = opUpdateBlockAdvanced(tree, blockId, patch);
      if (result.ok) markDirty(result.tree);
    },
    [markDirty, tree],
  );

  // Step 91: visibility update.
  const handleUpdateBlockVisibility = useCallback(
    (blockId: string, dev: DeviceMode, hidden: boolean) => {
      const result = opUpdateBlockVisibility(tree, blockId, dev, hidden);
      if (result.ok) markDirty(result.tree);
    },
    [markDirty, tree],
  );

  // Step 94: responsive style update.
  const handleUpdateResponsiveStyle = useCallback(
    (blockId: string, dev: DeviceMode, styleKey: string, value: string) => {
      const result = opUpdateBlockResponsiveStyle(tree, blockId, dev, styleKey, value);
      if (result.ok) markDirty(result.tree, { coalesce: true });
    },
    [markDirty, tree],
  );

  // Step 94: clear responsive override.
  const handleClearResponsiveOverride = useCallback(
    (blockId: string, dev: DeviceMode, styleKey: string) => {
      const result = opClearBlockResponsiveOverride(tree, blockId, dev, styleKey);
      if (result.ok) markDirty(result.tree);
    },
    [markDirty, tree],
  );

  // Step 116: global styles update.
  const handleUpdateGlobalStyles = useCallback(
    (patch: Partial<GlobalStyles>) => {
      const nextGlobal = {
        ...(tree.globalStyles ?? createDefaultGlobalStyles()),
        ...patch,
      };
      markDirty({
        ...tree,
        globalStyles: nextGlobal,
      });
    },
    [markDirty, tree],
  );

  // Step 122: style-only clipboard handlers.
  const handleCopyStyle = useCallback(
    (blockId: string) => {
      const payload = copyBlockStyle(tree, blockId);
      if (payload) {
        styleClipboardRef.current = payload;
        setStyleCopiedToast("Block style copied to clipboard");
        setTimeout(() => setStyleCopiedToast(null), 2500);
      }
    },
    [tree],
  );

  const handlePasteStyle = useCallback(
    (blockId: string) => {
      if (!styleClipboardRef.current) return;
      const result = pasteBlockStyle(tree, blockId, styleClipboardRef.current);
      if (result.ok) {
        markDirty(result.tree);
        setStyleCopiedToast("Block style pasted successfully");
        setTimeout(() => setStyleCopiedToast(null), 2500);
      }
    },
    [markDirty, tree],
  );

  // Step 117: theme presets application.
  const handleApplyThemeTokens = useCallback(
    (theme: BuilderTheme) => {
      markDirty(applyThemeTokensToTree(tree, theme));
    },
    [markDirty, tree],
  );

  const handleApplyFullTheme = useCallback(
    (theme: BuilderTheme) => {
      markDirty(theme.buildTree(title));
    },
    [markDirty, title],
  );

  // Step 131: Apply starter template (replace or append with undo support).
  const handleApplyTemplate = useCallback(
    (tplTree: BuilderTree, mode: "replace" | "append") => {
      if (mode === "replace") {
        markDirty(tplTree);
        setTemplateToast("Template applied — replaced page. Undo with ⌘Z");
        setTimeout(() => setTemplateToast(null), 3000);
      } else {
        // Append mode: generate fresh IDs for appended sections to prevent collisions
        const appendedSections = tplTree.root.map((sec) => ({
          ...sec,
          id: newElementId("sec"),
          columns: sec.columns.map((col) => ({
            ...col,
            id: newElementId("col"),
            blocks: col.blocks.map((blk) => ({
              ...blk,
              id: newElementId("blk"),
            })),
          })),
        }));
        const nextTree: BuilderTree = {
          ...tree,
          root: [...tree.root, ...appendedSections],
        };
        markDirty(nextTree);
        setTemplateToast("Template sections inserted at end. Undo with ⌘Z");
        setTimeout(() => setTemplateToast(null), 3000);
      }
    },
    [markDirty, tree],
  );

  // Step 130: Save current page as company template.
  const handleSaveAsTemplate = useCallback(
    async (data: { name: string; category: string; description: string }) => {
      setIsSavingTemplate(true);
      try {
        await saveAsCompanyTemplate({
          data: {
            companyId: tenant.companyId,
            name: data.name,
            category: data.category,
            description: data.description,
            tree,
          },
        });
        setTemplateToast(`Saved "${data.name}" to Company Templates.`);
        setTimeout(() => setTemplateToast(null), 3000);
      } finally {
        setIsSavingTemplate(false);
      }
    },
    [tenant.companyId, tree],
  );

  // ─────────────────────────────────────────────────────────────────────────
  // Save pipeline (step 80): validate → typed payload → server
  // ─────────────────────────────────────────────────────────────────────────

  const save = useCallback(async (): Promise<boolean> => {
    if (!canEdit) return false;
    setSaveState("saving");
    setSaveError(null);
    const result = serializeForSave(tree);
    if (!result.ok) {
      setSaveState("error");
      setSaveError(result.detail);
      return false;
    }
    try {
      await onSaveDraft({
        blocks: result.payload.blocks,
        seo: result.payload.seo,
        title,
      });
      setSaveState("saved");
      setConflictBanner(false);
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "The draft could not be saved.";
      if (
        msg.includes("version_conflict") ||
        msg.includes("page_save_version_conflict") ||
        msg.includes("concurrency")
      ) {
        setConflictBanner(true);
      }
      setSaveState("error");
      setSaveError(msg);
      return false;
    }
  }, [canEdit, onSaveDraft, tree, title]);

  // Step 92: 3-second debounced autosave.
  useEffect(() => {
    if (saveState !== "dirty" || !canEdit || conflictBanner) return;
    const timer = setTimeout(() => {
      void save();
    }, 3000);
    return () => clearTimeout(timer);
  }, [saveState, canEdit, conflictBanner, save]);

  const publish = useCallback(async () => {
    if (!canEdit) {
      try {
        await onTransition("publish_reviewed");
      } catch (e) {
        setSaveState("error");
        setSaveError(e instanceof Error ? e.message : "The transition was rejected.");
      }
      return;
    }
    const saved = await save();
    if (!saved) return;
    try {
      await onTransition(canPublish ? "publish_reviewed" : "submit_for_review");
    } catch (e) {
      setSaveState("error");
      setSaveError(e instanceof Error ? e.message : "The transition was rejected.");
    }
  }, [canEdit, canPublish, onTransition, save]);

  // ─────────────────────────────────────────────────────────────────────────
  // Global keyboard shortcuts (steps 83, 84, 86, 87)
  // ─────────────────────────────────────────────────────────────────────────

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;

      // Step 87: Undo/Redo.
      if (meta && !e.shiftKey && e.key === "z") {
        e.preventDefault();
        const prev = history.undo();
        if (prev) setSaveState("dirty");
        return;
      }
      if (meta && (e.key === "y" || (e.shiftKey && e.key === "z"))) {
        e.preventDefault();
        const next = history.redo();
        if (next) setSaveState("dirty");
        return;
      }

      // Step 83: Ctrl/Cmd+E opens widget panel.
      if (meta && e.key === "e") {
        e.preventDefault();
        setWidgetsOpen(true);
        return;
      }

      // Step 122: Style-only copy (Alt+Cmd+C) and paste (Alt+Cmd+V).
      if (meta && e.altKey && e.key.toLowerCase() === "c" && selectedId) {
        e.preventDefault();
        const stylePayload = copyBlockStyle(tree, selectedId);
        if (stylePayload) {
          styleClipboardRef.current = stylePayload;
          setStyleCopiedToast("Block style copied to clipboard");
          setTimeout(() => setStyleCopiedToast(null), 2500);
        }
        return;
      }
      if (
        meta &&
        e.altKey &&
        e.key.toLowerCase() === "v" &&
        selectedId &&
        styleClipboardRef.current
      ) {
        e.preventDefault();
        const result = pasteBlockStyle(tree, selectedId, styleClipboardRef.current);
        if (result.ok) {
          markDirty(result.tree);
          setStyleCopiedToast("Block style pasted successfully");
          setTimeout(() => setStyleCopiedToast(null), 2500);
        }
        return;
      }

      // Step 86: Copy (Cmd+C) / Paste (Cmd+V) / Duplicate (Cmd+D).
      if (meta && !e.altKey && e.key === "c" && selectedId) {
        e.preventDefault();
        clipboardRef.current = copyElement(tree, selectedId);
        return;
      }
      if (meta && !e.altKey && e.key === "v" && clipboardRef.current) {
        e.preventDefault();
        const newId = newElementId("el");
        const lookup = selectedId ? findElement(tree, selectedId) : null;
        const targetCol = lookup?.found && lookup.kind === "column" ? selectedId : null;
        const result = pasteElement(tree, clipboardRef.current, targetCol, newId);
        if (result.ok) markDirty(result.tree);
        return;
      }
      if (meta && e.key === "d" && selectedId) {
        e.preventDefault();
        const lookup = findElement(tree, selectedId);
        if (lookup.found && lookup.kind === "block") {
          handleDuplicateBlock(selectedId);
        }
        return;
      }

      // Step 101: Save (Cmd+S / Ctrl+S)
      if (meta && e.key === "s") {
        e.preventDefault();
        void save();
        return;
      }

      // Step 101: Keyboard Shortcuts modal (? or Cmd+/)
      if ((e.key === "?" && !meta) || (meta && e.key === "/")) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }

      // Step 101: Escape to deselect or close overlays
      if (e.key === "Escape") {
        e.preventDefault();
        if (editingId) {
          setEditingId(null);
        } else if (selectedId) {
          setSelectedId(null);
        } else {
          setPickerOpen(false);
          setStructureOpen(false);
          setShortcutsOpen(false);
        }
        return;
      }

      // Step 101: Delete / Backspace removes selected block (when not in text input)
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId && !editingId) {
        const active = document.activeElement;
        const isInput =
          active instanceof HTMLInputElement ||
          active instanceof HTMLTextAreaElement ||
          active?.getAttribute("contenteditable") === "true";
        if (!isInput) {
          e.preventDefault();
          handleRemoveBlock(selectedId);
          setSelectedId(null);
          return;
        }
      }

      // Step 84: Alt+Arrow keyboard reorder.
      if (e.altKey && selectedId) {
        const dirMap: Record<string, "up" | "down" | "left" | "right"> = {
          ArrowUp: "up",
          ArrowDown: "down",
          ArrowLeft: "left",
          ArrowRight: "right",
        };
        const dir = dirMap[e.key];
        if (dir) {
          e.preventDefault();
          const lookup = findElement(tree, selectedId);
          if (lookup.found && lookup.kind === "block") {
            const result = moveBlockKeyboard(tree, selectedId, dir);
            if (result.ok) markDirty(result.tree);
          }
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    history,
    markDirty,
    selectedId,
    editingId,
    tree,
    handleDuplicateBlock,
    handleRemoveBlock,
    save,
  ]);

  // Dirty-state guard (mirrors the Phase D editor contract).
  useEffect(() => {
    if (saveState !== "dirty") return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [saveState]);

  const selectedLabel = useMemo(() => {
    if (!selectedId) return null;
    const lookup = findElement(tree, selectedId);
    return lookup.found ? lookup.breadcrumbs[lookup.breadcrumbs.length - 1].label : null;
  }, [selectedId, tree]);

  const statusChipClass =
    page.status === "published"
      ? "bg-emerald-500/15 text-emerald-300"
      : page.status === "in_review"
        ? "bg-amber-500/15 text-amber-700"
        : "bg-muted text-muted-foreground";

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-background"
      data-testid="builder-takeover"
      role="application"
      aria-label={`Builder — ${title}`}
    >
      {/* ══════════ §U4 top bar (Responsive for mobile 390px chrome per Step 124) ══════════ */}
      <header className="flex h-12 shrink-0 items-center gap-1 border-b border-border bg-card px-2 overflow-x-auto overflow-y-hidden max-w-full">
        {/* Group 1 — tools */}
        <div className="flex shrink-0 items-center gap-1" aria-label="Builder tools">
          <Link
            to="/dashboard/pages"
            aria-label="Back to pages"
            title="Back to pages"
            className="rounded px-2 py-1.5 font-display text-sm font-bold tracking-tight hover:bg-accent"
          >
            QUE
          </Link>
          <TopBarButton
            active={widgetsOpen}
            onClick={() => setWidgetsOpen((v) => !v)}
            icon="plus"
            label="Add Element"
          />
          <span className="hidden sm:inline-flex">
            <TopBarButton disabled label="AI assist" icon="sparkles" landingStep="ROADMAP D4" />
          </span>
          <span className="hidden md:inline-flex">
            <TopBarButton
              active={pageSettingsOpen}
              onClick={() => setPageSettingsOpen((v) => !v)}
              label="Page Settings & SEO"
              icon="settings"
            />
          </span>
          {/* History button — step 87: enabled with undo/redo dropdown */}
          <div className="relative">
            <TopBarButton
              active={historyMenuOpen}
              onClick={() => setHistoryMenuOpen((v) => !v)}
              icon="clock"
              label="History"
            />
            {historyMenuOpen && (
              <div
                role="menu"
                aria-label="History"
                className="absolute left-0 top-full z-30 mt-1 w-48 rounded-md border border-border bg-card p-1 shadow-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHistoryMenuOpen(false);
                    const prev = history.undo();
                    if (prev) setSaveState("dirty");
                  }}
                  disabled={!history.canUndo}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-accent disabled:opacity-40"
                >
                  <QueIcon name="arrow-left" size={14} /> Undo
                  <kbd className="ml-auto text-[10px] text-muted-foreground">⌘Z</kbd>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHistoryMenuOpen(false);
                    const next = history.redo();
                    if (next) setSaveState("dirty");
                  }}
                  disabled={!history.canRedo}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-accent disabled:opacity-40"
                >
                  <QueIcon name="arrow-right" size={14} /> Redo
                  <kbd className="ml-auto text-[10px] text-muted-foreground">⌘⇧Z</kbd>
                </button>
              </div>
            )}
          </div>
          <TopBarButton
            disabled
            label="Design System"
            icon="layout-panel-top"
            landingStep="TODO.md Phase G"
          />
        </div>

        <BarSeparator />

        {/* Group 2 — document name + status dropdown */}
        <div className="flex min-w-0 items-center gap-2" aria-label="Document">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={!canEdit}
            aria-label="Document name"
            className="min-w-0 max-w-52 rounded border border-transparent bg-transparent px-2 py-1 text-sm font-medium hover:border-border focus:border-border focus:outline-none"
          />
          <select
            value={page.status}
            disabled
            aria-label="Page status"
            title="Lifecycle transitions live in the pages list (governed publication)"
            className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider ${statusChipClass}`}
          >
            <option value={page.status}>{page.status.replace("_", " ")}</option>
          </select>
          <span
            role="status"
            className={`text-xs ${saveState === "dirty" ? "font-medium text-foreground" : "text-muted-foreground"}`}
            data-testid="builder-save-state"
          >
            {saveState === "saving"
              ? "Saving…"
              : saveState === "dirty"
                ? "Unsaved changes"
                : saveState === "error"
                  ? "Save failed"
                  : "Saved"}
          </span>
        </div>

        <BarSeparator />

        {/* Group 3 — device tabs */}
        <div
          className="flex items-center gap-0.5 rounded-md bg-muted p-0.5"
          role="group"
          aria-label="Device preview"
        >
          {BUILDER_BREAKPOINTS.map((bp) => (
            <button
              key={bp.id}
              type="button"
              onClick={() => setDevice(bp.id)}
              aria-pressed={device === bp.id}
              title={bp.maxPx ? `${bp.label} (≤ ${bp.maxPx}px)` : bp.label}
              className={`rounded px-2.5 py-1 text-xs font-medium ${
                device === bp.id
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {bp.label}
              {bp.maxPx ? ` ≤${bp.maxPx}` : ""}
            </button>
          ))}
        </div>

        <div className="ml-auto" />

        {/* Group 4 — review + publish */}
        <div className="flex items-center gap-1" aria-label="Review and publish">
          <TopBarButton
            disabled
            label="Checklist"
            icon="list-checks"
            landingStep="TODO.md step 104"
          />
          <TopBarButton disabled label="Finder ⌘K" icon="search" landingStep="TODO.md step 104" />
          <TopBarButton onClick={() => setThemesOpen(true)} icon="palette" label="Themes" />
          <TopBarButton
            onClick={() => setTemplatesOpen(true)}
            icon="layout-panel-top"
            label="Templates"
          />
          <TopBarButton
            active={shortcutsOpen}
            onClick={() => setShortcutsOpen((v) => !v)}
            icon="help-circle"
            label="Shortcuts"
          />
          <TopBarButton
            active={structureOpen}
            onClick={() => setStructureOpen((v) => !v)}
            icon="layers"
            label="Structure"
          />
          <a
            href={previewHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded px-2 py-1.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Draft preview — not indexed, not public"
          >
            <QueIcon name="external-link" size={14} />
            Preview
          </a>
          <button
            type="button"
            onClick={() => void publish()}
            disabled={saveState === "saving" || (!canEdit && !canPublish)}
            data-testid="builder-publish"
            className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            title={
              canPublish ? "Save and publish the reviewed version" : "Save and submit for review"
            }
          >
            Publish
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setSaveMenuOpen((v) => !v)}
              aria-expanded={saveMenuOpen}
              aria-haspopup="menu"
              className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <QueIcon name="save" size={14} />
              Save Options
              <QueIcon name="chevron-down" size={12} />
            </button>
            {saveMenuOpen && (
              <div
                role="menu"
                aria-label="Save options"
                className="absolute right-0 top-full z-30 mt-1 w-44 rounded-md border border-border bg-card p-1 shadow-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSaveMenuOpen(false);
                    void save();
                  }}
                  disabled={!canEdit || saveState === "saving"}
                  className="w-full rounded px-2 py-1.5 text-left text-sm hover:bg-accent disabled:opacity-50"
                >
                  Save draft
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSaveMenuOpen(false);
                    setSaveTemplateOpen(true);
                  }}
                  disabled={!canPublish}
                  title={
                    canPublish
                      ? "Promote page into company template library"
                      : "Requires publish capability"
                  }
                  className="w-full rounded px-2 py-1.5 text-left text-sm hover:bg-accent disabled:opacity-50"
                >
                  Save as template
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled
                  title="Autosave lands in TODO.md step 92"
                  className="w-full rounded px-2 py-1.5 text-left text-sm text-muted-foreground"
                >
                  Autosave (3 s)
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {conflictBanner && (
        <div
          role="alert"
          data-testid="builder-conflict-banner"
          className="flex shrink-0 items-center justify-between border-b border-warning/40 bg-warning/15 px-4 py-2 text-xs text-warning-foreground"
        >
          <div className="flex items-center gap-2 font-medium">
            <QueIcon name="alert" size={14} />
            <span>
              Page version changed in another session. Reload to adopt latest changes or keep
              editing local draft.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                history.clearOnConflict();
                window.location.reload();
              }}
              className="rounded bg-warning px-2 py-1 text-xs font-semibold text-warning-foreground hover:bg-warning/90"
            >
              Reload &amp; Adopt
            </button>
            <button
              type="button"
              onClick={() => setConflictBanner(false)}
              className="rounded p-1 hover:bg-warning/20"
              aria-label="Dismiss banner"
            >
              <QueIcon name="close" size={12} />
            </button>
          </div>
        </div>
      )}

      {saveError && (
        <div
          role="alert"
          className="shrink-0 border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-sm text-destructive"
        >
          {saveError}
        </div>
      )}

      {/* ══════════ §U4 workspace: left panel + canvas + navigator ══════════ */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {widgetsOpen && (
          <div className="w-72 shrink-0 overflow-y-auto border-r border-border bg-card max-md:absolute max-md:inset-y-0 max-md:left-0 max-md:z-30 max-md:w-80 max-md:max-w-[85vw] max-md:shadow-2xl">
            {/* Step 89: Inspector replaces WidgetsPanel when block selected */}
            <Inspector
              tree={tree}
              selectedId={selectedId}
              device={device}
              onInsert={insertWidget}
              onUpdateBlockProp={handleUpdateBlockProp}
              onUpdateBlockStyle={handleUpdateBlockStyle}
              onUpdateResponsiveStyle={handleUpdateResponsiveStyle}
              onClearResponsiveOverride={handleClearResponsiveOverride}
              onUpdateBlockAdvanced={handleUpdateBlockAdvanced}
              onUpdateBlockVisibility={handleUpdateBlockVisibility}
              onClearSelection={() => setSelectedId(null)}
              onUpdateGlobalStyles={handleUpdateGlobalStyles}
              onSwitchDevice={(dev) => setDevice(dev as BuilderBreakpointId)}
              onCopyStyle={handleCopyStyle}
              onPasteStyle={handlePasteStyle}
            />
          </div>
        )}
        <BuilderCanvas
          tree={tree}
          device={device}
          selectedId={selectedId}
          editingId={editingId}
          onSelect={(id) => {
            setSelectedId(id);
            if (id !== editingId) setEditingId(null);
          }}
          onInsertIntoColumn={handleInsertIntoColumn}
          onRemoveBlock={handleRemoveBlock}
          onAddSection={handleAddSection}
          onMoveBlock={handleMoveBlock}
          onDuplicateBlock={handleDuplicateBlock}
          onCopyStyle={handleCopyStyle}
          onPasteStyle={handlePasteStyle}
          onUpdateBlockProp={handleUpdateBlockProp}
          tenant={tenant}
        />
        {structureOpen && (
          <StructureNavigator
            tree={tree}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onClose={() => setStructureOpen(false)}
          />
        )}
      </div>

      {/* Step 85: Container picker modal */}
      {pickerOpen && (
        <ContainerPicker onConfirm={handlePickerConfirm} onClose={() => setPickerOpen(false)} />
      )}

      {/* Step 101: Keyboard shortcuts cheat sheet */}
      <KeyboardShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      {/* Step 117: Theme presets gallery modal */}
      <ThemeGalleryModal
        open={themesOpen}
        onClose={() => setThemesOpen(false)}
        onApplyThemeTokens={handleApplyThemeTokens}
        onApplyFullTheme={handleApplyFullTheme}
      />

      {/* Step 129 & 131: Template picker modal */}
      <TemplatePickerModal
        open={templatesOpen}
        companyName={tenant.companyName}
        onClose={() => setTemplatesOpen(false)}
        onApplyTemplate={handleApplyTemplate}
      />

      {/* Step 130: Save as template modal */}
      <SaveAsTemplateModal
        open={saveTemplateOpen}
        defaultName={title}
        onClose={() => setSaveTemplateOpen(false)}
        onSave={handleSaveAsTemplate}
        isSaving={isSavingTemplate}
      />

      {/* Step 171 & 174: Page Settings & SEO Suite modal */}
      {pageSettingsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Page Settings & SEO"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in duration-150"
        >
          <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border/80 px-5 py-3.5 bg-muted/20">
              <div className="flex items-center gap-2">
                <QueIcon name="settings" size={16} className="text-primary" />
                <h3 className="font-display text-sm font-bold">Page Settings &amp; SEO Suite</h3>
              </div>
              <button
                type="button"
                onClick={() => setPageSettingsOpen(false)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                aria-label="Close modal"
              >
                <QueIcon name="close" size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <SeoPanel
                entityType="page"
                entityId={page.id}
                liveTitle={title}
                liveSlug={page.slug}
                siteName={tenant.companyName}
              />
            </div>
          </div>
        </div>
      )}

      {/* Step 122: Style Copied/Pasted Toast */}
      {styleCopiedToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-md bg-foreground px-3.5 py-2 text-xs font-medium text-background shadow-lg transition-opacity animate-in fade-in slide-in-from-bottom-2"
        >
          <QueIcon name="check" size={14} className="text-primary" />
          <span>{styleCopiedToast}</span>
        </div>
      )}

      {/* Step 130 & 131: Template Toast */}
      {templateToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-md bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground shadow-lg transition-opacity animate-in fade-in slide-in-from-bottom-2"
        >
          <QueIcon name="check" size={14} />
          <span>{templateToast}</span>
        </div>
      )}

      {/* Selection status for assistive tech (the handle bar is visual-only) */}
      <p className="sr-only" role="status" aria-live="polite">
        {selectedLabel ? `${selectedLabel} selected` : "Nothing selected"}
      </p>
    </div>
  );
}

function TopBarButton({
  label,
  icon,
  onClick,
  active,
  disabled,
  landingStep,
}: {
  label: string;
  icon: QueIconName;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  landingStep?: string;
}) {
  if (disabled) {
    return (
      <button
        type="button"
        disabled
        title={`${label} — lands with ${landingStep}`}
        className="inline-flex items-center gap-1.5 rounded px-2 py-1.5 text-xs font-medium text-muted-foreground opacity-50"
      >
        <QueIcon name={icon} size={14} />
        {label}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex items-center gap-1.5 rounded px-2 py-1.5 text-xs font-medium hover:bg-accent hover:text-foreground ${
        active ? "bg-accent text-foreground" : "text-muted-foreground"
      }`}
    >
      <QueIcon name={icon} size={14} />
      {label}
    </button>
  );
}

function BarSeparator() {
  return <span aria-hidden className="mx-1 h-5 w-px bg-border" />;
}

/** Load-side adapter: stored JSON → typed editor state (step 80 data flow). */
export function buildInitialTree(stored: unknown):
  | {
      ok: true;
      tree: BuilderTree;
    }
  | {
      ok: false;
      detail: string;
    } {
  const result = normalizeForEditor(stored);
  return result.ok ? { ok: true, tree: result.tree } : { ok: false, detail: result.detail };
}
