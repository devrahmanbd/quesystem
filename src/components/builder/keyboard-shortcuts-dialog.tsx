import React, { useEffect } from "react";
import { QueIcon } from "@/components/icon";

export interface KeyboardShortcut {
  keys: string[];
  description: string;
}

export interface ShortcutGroup {
  name: string;
  shortcuts: KeyboardShortcut[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    name: "Navigation & Selection",
    shortcuts: [
      { keys: ["Tab"], description: "Navigate focus between elements on canvas" },
      { keys: ["↑", "↓"], description: "Select previous or next block in column" },
      { keys: ["Esc"], description: "Deselect active element / close open dialog" },
    ],
  },
  {
    name: "Editing & History",
    shortcuts: [
      { keys: ["Del", "⌫"], description: "Delete selected block" },
      { keys: ["⌘", "D"], description: "Duplicate selected block" },
      { keys: ["⌘", "C"], description: "Copy block to clipboard" },
      { keys: ["⌘", "V"], description: "Paste block into target column" },
      { keys: ["⌥", "⌘", "C"], description: "Copy block style only" },
      { keys: ["⌥", "⌘", "V"], description: "Paste block style onto selected block" },
      { keys: ["⌘", "Z"], description: "Undo last edit" },
      { keys: ["⌘", "⇧", "Z"], description: "Redo last undone edit" },
    ],
  },
  {
    name: "Arrangement",
    shortcuts: [
      { keys: ["⌥", "↑ / ↓"], description: "Reorder block vertically" },
      { keys: ["⌥", "← / →"], description: "Move block across adjacent columns" },
    ],
  },
  {
    name: "System & Help",
    shortcuts: [
      { keys: ["⌘", "S"], description: "Save draft immediately" },
      { keys: ["⌘", "E"], description: "Toggle widget insertion panel" },
      { keys: ["?"], description: "Open keyboard shortcuts reference" },
    ],
  },
];

export const KEYBOARD_SHORTCUTS = SHORTCUT_GROUPS.flatMap((group) =>
  group.shortcuts.map((s) => ({
    category: group.name,
    key: s.keys.join("+"),
    keys: s.keys,
    description: s.description,
  })),
);

export function KeyboardShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-border bg-card p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <QueIcon name="command" size={16} />
            </div>
            <div>
              <h3
                id="shortcuts-dialog-title"
                className="font-display text-base font-semibold text-foreground"
              >
                Keyboard Shortcuts
              </h3>
              <p className="text-xs text-muted-foreground">
                Full pointer-free control for page construction
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts dialog"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <QueIcon name="x" size={16} />
          </button>
        </div>

        <div className="mt-4 max-h-[65vh] overflow-y-auto space-y-6 pr-1">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.name} className="space-y-2">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.name}
              </h4>
              <div className="grid gap-2">
                {group.shortcuts.map((sc, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between py-1 px-2 rounded-md hover:bg-muted/50 text-xs"
                  >
                    <span className="text-foreground">{sc.description}</span>
                    <div className="flex items-center gap-1">
                      {sc.keys.map((k, kIdx) => (
                        <kbd
                          key={kIdx}
                          className="min-w-[20px] px-1.5 py-0.5 text-center text-[11px] font-mono font-medium rounded border border-border bg-muted text-foreground shadow-xs"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Press{" "}
            <kbd className="font-mono font-medium px-1 border border-border rounded bg-muted">
              Esc
            </kbd>{" "}
            anytime to close
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
