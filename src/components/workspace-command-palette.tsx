import { Search } from "@/components/icons";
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
 * Staged destinations are listed by name only: the contract forbids
 * internal labels such as "STAGED", so no marker is rendered here — the
 * destination pages carry their own honest state.
 */
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import type { TeamLink } from "@/components/team-shell";
import { filterPaletteEntries, type CommandPaletteEntry } from "@/lib/workspace-command-palette";

export type { CommandPaletteEntry } from "@/lib/workspace-command-palette";

export function WorkspaceCommandPalette({
  links,
  stagedLinks,
  triggerLabel = "Search…",
}: {
  links: readonly TeamLink[];
  stagedLinks: readonly TeamLink[];
  triggerLabel?: string;
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  // Keyboard selection (D5): the palette is billed as a keyboard-only
  // jump, so ArrowUp/ArrowDown + Enter must work — mouse click was the
  // only selection path. The selected entry carries a visible focus ring
  // (is-selected) and aria-selected; the input owns aria-activedescendant.
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const entries: CommandPaletteEntry[] = useMemo(
    () => [
      ...links.map((link) => ({ to: link.to, label: link.label, staged: false })),
      ...stagedLinks.map((link) => ({ to: link.to, label: link.label, staged: true })),
    ],
    [links, stagedLinks],
  );
  const matches = useMemo(() => filterPaletteEntries(entries, query), [entries, query]);

  const selectEntry = (entry: CommandPaletteEntry) => {
    setOpen(false);
    navigate({ to: entry.to as "/dashboard" });
  };

  useEffect(() => {
    // A new filter resets the selection to the first match; a shorter
    // list clamps it so Enter can never land on a stale index.
    setSelectedIndex(0);
  }, [query]);
  useEffect(() => {
    setSelectedIndex((index) => Math.min(index, Math.max(0, matches.length - 1)));
  }, [matches.length]);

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
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
      setSelectedIndex(0);
    }
  }, [open]);

  const onInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((index) => Math.min(index + 1, Math.max(0, matches.length - 1)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const entry = matches[selectedIndex];
      if (entry) selectEntry(entry);
    }
  };

  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        className="workspace-search-trigger"
        aria-label="Search workspace pages"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setQuery("");
          setOpen(true);
        }}
      >
        <Search size={16} strokeWidth={1.8} aria-hidden="true" />
        <span>{triggerLabel}</span>
        <kbd>⌘K</kbd>
      </button>
      {open && (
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
              onKeyDown={onInputKeyDown}
              placeholder="Jump to a workspace page…"
              aria-label="Jump to a workspace page"
              aria-expanded={matches.length > 0}
              aria-activedescendant={
                matches[selectedIndex] ? `palette-option-${matches[selectedIndex].to}` : undefined
              }
              role="combobox"
              aria-controls="workspace-command-palette-list"
              aria-autocomplete="list"
              className="workspace-command-palette__input"
            />
            {matches.length === 0 ? (
              <p className="workspace-command-palette__empty">
                No workspace page matches “{query.trim()}”.
              </p>
            ) : (
              <ul
                id="workspace-command-palette-list"
                className="workspace-command-palette__list"
                role="listbox"
                aria-label="Workspace pages"
              >
                {matches.map((entry, index) => (
                  <li key={entry.to} role="option" aria-selected={index === selectedIndex}>
                    <button
                      type="button"
                      id={`palette-option-${entry.to}`}
                      className={`workspace-command-palette__item${index === selectedIndex ? " is-selected" : ""}`}
                      onMouseEnter={() => setSelectedIndex(index)}
                      onClick={() => selectEntry(entry)}
                    >
                      <span>{entry.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="workspace-command-palette__hint">
              ↑↓ to choose · Enter to open · Esc to close · ⌘K / Ctrl+K to reopen
            </p>
          </div>
        </div>
      )}
    </>
  );
}
