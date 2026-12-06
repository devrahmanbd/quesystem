import { useMemo, useState } from "react";
import { QueIcon } from "@/components/icon";
import {
  BLOCK_CATEGORY_ORDER,
  blockRegistry,
  type BlockCategory,
  type BlockKind,
} from "@/cms/blocks/registry";
import { BUILDER_WIDGET_LABELS } from "@/cms/builder/tree-ops";

/**
 * §U4 Add-Element panel (TODO.md steps 77 + 81).
 * Searchable, collapsible categorized sections (Layout / Basic / Media /
 * Content / Booking) rendered as two-column icon-over-label tiles with
 * instant filter-as-you-type. The vocabulary is the closed block registry.
 */
export function WidgetsPanel({
  onInsert,
  className,
}: {
  /** Click-to-append into the selected container (full §U4 insertion is step 83). */
  onInsert: (kind: BlockKind) => void;
  className?: string;
}) {
  const [filter, setFilter] = useState("");
  const [collapsed, setCollapsed] = useState<Set<BlockCategory>>(new Set());

  const grouped = useMemo(() => {
    const term = filter.trim().toLowerCase();
    const groups = new Map<BlockCategory, Array<{ kind: BlockKind; label: string }>>();
    for (const category of BLOCK_CATEGORY_ORDER) groups.set(category, []);
    for (const [kind, entry] of Object.entries(blockRegistry) as Array<
      [BlockKind, (typeof blockRegistry)[BlockKind]]
    >) {
      const label = BUILDER_WIDGET_LABELS[kind];
      if (
        term &&
        !label.toLowerCase().includes(term) &&
        !entry.description.toLowerCase().includes(term)
      )
        continue;
      groups.get(entry.category)?.push({ kind, label });
    }
    return groups;
  }, [filter]);
  return (
    <div className={`flex h-full flex-col bg-card ${className ?? ""}`} aria-label="Add element">
      <div className="border-b border-border p-3">
        <label htmlFor="builder-widget-filter" className="sr-only">
          Filter widgets
        </label>
        <div className="relative">
          <QueIcon
            name="search"
            size={16}
            className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            id="builder-widget-filter"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search elements…"
            autoComplete="off"
            className="w-full rounded border border-border bg-background py-1.5 pl-8 pr-2 text-sm"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {BLOCK_CATEGORY_ORDER.map((category) => {
          const tiles = grouped.get(category) ?? [];
          if (tiles.length === 0) return null;
          const isCollapsed = collapsed.has(category);
          return (
            <section key={category} className="mb-4">
              <button
                type="button"
                onClick={() =>
                  setCollapsed((prev) => {
                    const next = new Set(prev);
                    if (next.has(category)) next.delete(category);
                    else next.add(category);
                    return next;
                  })
                }
                aria-expanded={!isCollapsed}
                className="mb-2 flex w-full items-center justify-between text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground"
              >
                {category}
                <QueIcon name={isCollapsed ? "chevron-down" : "chevron-up"} size={14} />
              </button>
              {!isCollapsed && (
                <div className="grid grid-cols-2 gap-2">
                  {tiles.map(({ kind, label }) => (
                    <button
                      key={kind}
                      type="button"
                      data-widget-kind={kind}
                      onClick={() => onInsert(kind)}
                      title={blockRegistry[kind].description}
                      className="flex flex-col items-center gap-1.5 rounded-md border border-border bg-background px-2 py-3 text-center transition-colors hover:border-accent hover:bg-accent/30"
                    >
                      <QueIcon name={blockRegistry[kind].icon} size={20} />
                      <span className="text-xs font-medium leading-tight">{label}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          );
        })}
        {BLOCK_CATEGORY_ORDER.every((c) => (grouped.get(c) ?? []).length === 0) && (
          <p className="p-4 text-center text-sm text-muted-foreground">
            No elements match “{filter}”.
          </p>
        )}
      </div>
    </div>
  );
}
