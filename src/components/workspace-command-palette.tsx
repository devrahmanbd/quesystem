/**
 * Workspace command palette — keyboard-only jump (Cmd/Ctrl+K).
 *
 * Contract 5.0.0 (2026-11-22 workspace redesign): the shell carries no
 * search box and no notifications bell in the header — the header cluster
 * stays the three governed members, and the product has no notification
 * source to show. This palette is the search/command access: it lists only
 * the destinations the shell already proved this session can open
 * (`visibleLinks` + owner-only `stagedLinks`), plus sign-out, filtered by
 * typed text. It never invents a destination, never lists a withheld one,
 * and never performs an action — selecting an entry navigates, nothing more.
 *
 * Staged entries carry their "Staged" marker here exactly as in the rail,
 * so a jump target cannot look more live than its page.
 */
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import type { TeamLink } from "@/components/team-shell";
import {
  filterPaletteEntries,
  type CommandPaletteEntry,
} from "@/lib/workspace-command-palette";

export type { CommandPaletteEntry } from "@/lib/workspace-command-palette";

export function WorkspaceCommandPalette({
  links,
  stagedLinks,
}: {
  links: readonly TeamLink[];
  stagedLinks: readonly TeamLink[];
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const entries: CommandPaletteEntry[] = useMemo(
    () => [
      ...links.map((link) => ({ to: link.to, label: link.label, staged: false })),
      ...stagedLinks.map((link) => ({ to: link.to, label: link.label, staged: true })),
    ],
    [links, stagedLinks],
  );
  const matches = useMemo(() => filterPaletteEntries(entries, query), [entries, query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const modifier = event.metaKey || event.ctrlKey;
      if (modifier && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((wasOpen) => !wasOpen);
        setQuery("");
        return;
      }
      if (event.key === "Escape" && open) {
        event.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open ]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open ]);

  if (!open) return null;

  return (
    <div
      className="workspace-command-palette__overlay"
      role="presentation"
      onClick={() => setOpen(false)}
    >
      <div
        className="workspace-command-palette"
        role="dialog"
        aria-modal="true"
        aria-label="Jump to a workspace page"
        onClick={(event) => event.stopPropagation()}
      >
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Jump to a workspace page…"
          aria-label="Jump to a workspace page"
          className="workspace-command-palette__input"
        />
        {matches.length === 0 ? (
          <p className="workspace-command-palette__empty">
            No workspace page matches “{query.trim()}”.
          </p>
        ) : (
          <ul className="workspace-command-palette__list">
            {matches.map((entry) => (
              <li key={entry.to}>
                <button
                  type="button"
                  className="workspace-command-palette__item"
                  onClick={() => {
                    setOpen(false);
                    navigate({ to: entry.to as "/dashboard" });
                  }}
                >
                  <span>{entry.label}</span>
                  {entry.staged ? (
                    <span className="workspace-sidebar-v2__staged-tag">Staged</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="workspace-command-palette__hint">Esc to close · ⌘K / Ctrl+K to reopen</p>
      </div>
    </div>
  );
}
