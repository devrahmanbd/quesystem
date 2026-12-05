import { QueIcon } from "@/components/icon";
import { elementTrail, flattenStructure, type ElementRef } from "@/cms/builder/tree-ops";
import type { BuilderTree } from "@/cms/blocks/builder-contract";

/**
 * §U4 Structure navigator (TODO.md steps 81–82).
 * Toggleable right panel: the selected element's breadcrumb trail
 * (Section › Column › Heading) mirrored above the full structure tree.
 * Click a row to select it on the canvas.
 */
export function StructureNavigator({
  tree,
  selectedId,
  onSelect,
  onClose,
}: {
  tree: BuilderTree;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const nodes = flattenStructure(tree);
  const trail: ElementRef[] = selectedId ? elementTrail(tree, selectedId) : [];

  return (
    <aside
      className="flex h-full w-64 flex-col border-l border-border bg-card"
      aria-label="Structure navigator"
    >
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Structure
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close structure navigator"
          className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <QueIcon name="close" size={14} />
        </button>
      </div>

      {/* §U4 breadcrumb trail mirrored from the canvas selection */}
      <nav aria-label="Selected element trail" className="border-b border-border px-3 py-2">
        {trail.length === 0 ? (
          <span className="text-xs text-muted-foreground">Nothing selected</span>
        ) : (
          <ol className="flex flex-wrap items-center gap-1 text-xs">
            {trail.map((ref, i) => (
              <li key={ref.id} className="flex items-center gap-1">
                {i > 0 && (
                  <QueIcon name="chevron-right" size={12} className="text-muted-foreground" />
                )}
                <button
                  type="button"
                  onClick={() => onSelect(ref.id)}
                  className={`rounded px-1 py-0.5 hover:bg-accent hover:text-foreground ${
                    i === trail.length - 1 ? "font-semibold" : "text-muted-foreground"
                  }`}
                  aria-current={i === trail.length - 1 ? "location" : undefined}
                >
                  {ref.label}
                </button>
              </li>
            ))}
          </ol>
        )}
      </nav>

      <ul className="flex-1 overflow-y-auto p-2 text-sm" data-testid="builder-structure-tree">
        {nodes.map(({ ref, depth }) => (
          <li key={ref.id}>
            <button
              type="button"
              onClick={() => onSelect(ref.id)}
              aria-current={selectedId === ref.id ? "true" : undefined}
              style={{ paddingLeft: `${8 + depth * 16}px` }}
              className={`flex w-full items-center gap-2 rounded py-1.5 pr-2 text-left hover:bg-accent/40 ${
                selectedId === ref.id ? "bg-accent/60 font-medium" : ""
              }`}
            >
              <QueIcon
                name={
                  ref.kind === "section"
                    ? "layers"
                    : ref.kind === "column"
                      ? "layout-grid"
                      : "corner-down-right"
                }
                size={14}
                className="shrink-0 text-muted-foreground"
              />
              <span className="truncate">{ref.label}</span>
            </button>
          </li>
        ))}
        {nodes.length === 0 && (
          <li className="p-3 text-xs text-muted-foreground">
            The canvas is empty. Add a container to begin.
          </li>
        )}
      </ul>
    </aside>
  );
}
