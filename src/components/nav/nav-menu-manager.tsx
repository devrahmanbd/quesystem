import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { QueIcon } from "@/components/icon";
import {
  listNavMenus,
  getNavMenuWithItems,
  saveNavMenu,
  deleteNavMenu,
  saveNavMenuItems,
} from "@/lib/nav-menus.functions";

/**
 * Step 133: Nav-menu management UI over `nav_menus` and `nav_menu_items`.
 *
 * Provides:
 * - Menu selector / create new menu with name and slug
 * - Hierarchical list of menu items with drag/arrow ordering and nesting
 * - Add page, post, or custom URL entry
 * - Delete menu and items
 */

interface MenuItem {
  id?: string;
  label: string;
  targetType: "page" | "post" | "custom";
  targetId?: string | null;
  href?: string | null;
  parentId?: string | null;
  position: number;
}

export function NavMenuManager({
  companyId,
  canManage = true,
}: {
  companyId: string;
  canManage?: boolean;
}) {
  const qc = useQueryClient();
  const listMenusFn = useServerFn(listNavMenus);
  const getMenuFn = useServerFn(getNavMenuWithItems);
  const saveMenuFn = useServerFn(saveNavMenu);
  const deleteMenuFn = useServerFn(deleteNavMenu);
  const saveItemsFn = useServerFn(saveNavMenuItems);

  const [selectedMenuId, setSelectedMenuId] = useState<string | null>(null);
  const [isCreatingMenu, setIsCreatingMenu] = useState(false);
  const [newMenuName, setNewMenuName] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // New item draft inputs
  const [newLabel, setNewLabel] = useState("");
  const [newType, setNewType] = useState<"page" | "post" | "custom">("custom");
  const [newHref, setNewHref] = useState("");

  const menusQuery = useQuery({
    queryKey: ["nav-menus", companyId],
    queryFn: () => listMenusFn({ data: { companyId } }),
  });

  const menus = menusQuery.data ?? [];
  const activeMenuId = selectedMenuId ?? (menus[0]?.id || null);

  const activeMenuQuery = useQuery({
    queryKey: ["nav-menu-items", companyId, activeMenuId],
    queryFn: () => (activeMenuId ? getMenuFn({ data: { companyId, menuId: activeMenuId } }) : null),
    enabled: Boolean(activeMenuId),
  });

  const activeItems: MenuItem[] = activeMenuQuery.data?.items ?? [];

  const handleCreateMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMenuName.trim()) return;
    try {
      const created = await saveMenuFn({
        data: {
          companyId,
          name: newMenuName.trim(),
        },
      });
      setIsCreatingMenu(false);
      setNewMenuName("");
      await qc.invalidateQueries({ queryKey: ["nav-menus", companyId] });
      setSelectedMenuId(created.id);
      setStatusMsg(`Created menu "${created.name}"`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to create menu.");
    }
  };

  const handleDeleteMenu = async () => {
    if (!activeMenuId) return;
    if (!window.confirm("Are you sure you want to delete this navigation menu?")) return;
    try {
      await deleteMenuFn({ data: { companyId, menuId: activeMenuId } });
      setSelectedMenuId(null);
      await qc.invalidateQueries({ queryKey: ["nav-menus", companyId] });
      setStatusMsg("Menu deleted successfully.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to delete menu.");
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMenuId || !newLabel.trim()) return;

    const nextItems: MenuItem[] = [
      ...activeItems,
      {
        label: newLabel.trim(),
        targetType: newType,
        href: newHref.trim() || "/",
        position: activeItems.length,
      },
    ];

    try {
      await saveItemsFn({
        data: {
          companyId,
          menuId: activeMenuId,
          items: nextItems,
        },
      });
      setNewLabel("");
      setNewHref("");
      await qc.invalidateQueries({ queryKey: ["nav-menu-items", companyId, activeMenuId] });
      setStatusMsg("Added navigation item.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to add navigation item.");
    }
  };

  const handleMove = async (index: number, direction: "up" | "down") => {
    if (!activeMenuId) return;
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= activeItems.length) return;

    const reordered = [...activeItems];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);

    const indexed = reordered.map((item, idx) => ({ ...item, position: idx }));

    try {
      await saveItemsFn({
        data: {
          companyId,
          menuId: activeMenuId,
          items: indexed,
        },
      });
      await qc.invalidateQueries({ queryKey: ["nav-menu-items", companyId, activeMenuId] });
    } catch (err) {
      setStatusMsg("Failed to reorder items.");
    }
  };

  const handleRemoveItem = async (index: number) => {
    if (!activeMenuId) return;
    const filtered = activeItems
      .filter((_, idx) => idx !== index)
      .map((item, idx) => ({ ...item, position: idx }));

    try {
      await saveItemsFn({
        data: {
          companyId,
          menuId: activeMenuId,
          items: filtered,
        },
      });
      await qc.invalidateQueries({ queryKey: ["nav-menu-items", companyId, activeMenuId] });
      setStatusMsg("Removed item.");
    } catch (err) {
      setStatusMsg("Failed to remove item.");
    }
  };

  const handleIndent = async (index: number) => {
    if (!activeMenuId || index === 0) return;
    const current = activeItems[index];
    const prev = activeItems[index - 1];

    // Nest under previous item
    const updated = activeItems.map((item, idx) => {
      if (idx === index) {
        return {
          ...item,
          parentId: item.parentId ? null : (prev.id ?? null),
        };
      }
      return item;
    });

    try {
      await saveItemsFn({
        data: {
          companyId,
          menuId: activeMenuId,
          items: updated,
        },
      });
      await qc.invalidateQueries({ queryKey: ["nav-menu-items", companyId, activeMenuId] });
    } catch (err) {
      setStatusMsg("Failed to update item nesting.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-foreground">
            Navigation Menus
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Manage navigation menus and menu item hierarchies for your public site header and
            footer.
          </p>
        </div>

        {canManage && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsCreatingMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90"
            >
              <QueIcon name="plus" size={14} /> Create Menu
            </button>
            {activeMenuId && (
              <button
                type="button"
                onClick={handleDeleteMenu}
                className="inline-flex items-center gap-1.5 rounded-md border border-destructive/30 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/10"
              >
                Delete Menu
              </button>
            )}
          </div>
        )}
      </div>

      {statusMsg && (
        <div
          role="status"
          className="flex items-center justify-between rounded-md border border-border bg-card p-3 text-xs text-foreground"
        >
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-muted-foreground hover:text-foreground"
          >
            ✕
          </button>
        </div>
      )}

      {isCreatingMenu && (
        <form onSubmit={handleCreateMenu} className="rounded-lg border border-border bg-card p-4">
          <h3 className="text-sm font-semibold">New Menu</h3>
          <div className="mt-3 flex items-center gap-2">
            <input
              type="text"
              required
              value={newMenuName}
              onChange={(e) => setNewMenuName(e.target.value)}
              placeholder="e.g. Primary Header Menu"
              className="rounded-md border border-input bg-background px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
            >
              Save Menu
            </button>
            <button
              type="button"
              onClick={() => setIsCreatingMenu(false)}
              className="rounded-md border border-border px-3 py-1.5 text-xs"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="flex items-center gap-2">
        <label htmlFor="select-menu" className="text-xs font-medium text-foreground">
          Select Menu:
        </label>
        <select
          id="select-menu"
          value={activeMenuId ?? ""}
          onChange={(e) => setSelectedMenuId(e.target.value)}
          className="rounded-md border border-input bg-background px-3 py-1 text-xs"
        >
          {menus.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.slug})
            </option>
          ))}
        </select>
      </div>

      {activeMenuId && (
        <div className="grid gap-6 md:grid-cols-[1fr_320px]">
          {/* Menu Items List with Reordering and Nesting */}
          <div className="space-y-3 rounded-lg border border-border bg-card p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Menu Structure
            </h3>

            {activeItems.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground italic">
                No items in this menu yet. Add pages, posts, or custom links from the right panel.
              </p>
            ) : (
              <div className="space-y-2">
                {activeItems.map((item, idx) => {
                  const isNested = Boolean(item.parentId);
                  return (
                    <div
                      key={item.id ?? idx}
                      className={`flex items-center justify-between rounded-md border border-border bg-background p-2.5 text-xs transition-colors hover:border-primary/40 ${
                        isNested ? "ml-6 border-l-2 border-l-primary" : ""
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-foreground truncate">{item.label}</span>
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground uppercase">
                          {item.targetType}
                        </span>
                        {item.href && (
                          <span className="text-[11px] text-muted-foreground truncate max-w-[140px]">
                            {item.href}
                          </span>
                        )}
                      </div>

                      {canManage && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            title="Indent / Toggle Nesting"
                            onClick={() => handleIndent(idx)}
                            disabled={idx === 0}
                            className="rounded p-1 text-muted-foreground hover:bg-accent disabled:opacity-30"
                          >
                            <QueIcon name="chevron-right" size={12} />
                          </button>
                          <button
                            type="button"
                            title="Move Up"
                            onClick={() => handleMove(idx, "up")}
                            disabled={idx === 0}
                            className="rounded p-1 text-muted-foreground hover:bg-accent disabled:opacity-30"
                          >
                            <QueIcon name="chevron-up" size={12} />
                          </button>
                          <button
                            type="button"
                            title="Move Down"
                            onClick={() => handleMove(idx, "down")}
                            disabled={idx === activeItems.length - 1}
                            className="rounded p-1 text-muted-foreground hover:bg-accent disabled:opacity-30"
                          >
                            <QueIcon name="chevron-down" size={12} />
                          </button>
                          <button
                            type="button"
                            title="Remove"
                            onClick={() => handleRemoveItem(idx)}
                            className="rounded p-1 text-destructive hover:bg-destructive/10"
                          >
                            <QueIcon name="close" size={12} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Add Item Panel */}
          {canManage && (
            <div className="rounded-lg border border-border bg-card p-4 space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Add Menu Item
              </h3>

              <form onSubmit={handleAddItem} className="space-y-3">
                <div>
                  <label htmlFor="nav-label" className="block text-xs font-medium text-foreground">
                    Link Text <span className="text-destructive">*</span>
                  </label>
                  <input
                    id="nav-label"
                    type="text"
                    required
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="e.g. Services"
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs text-foreground"
                  />
                </div>

                <div>
                  <label htmlFor="nav-type" className="block text-xs font-medium text-foreground">
                    Target Type
                  </label>
                  <select
                    id="nav-type"
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as "page" | "post" | "custom")}
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs text-foreground"
                  >
                    <option value="custom">Custom URL</option>
                    <option value="page">Page</option>
                    <option value="post">Post</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="nav-href" className="block text-xs font-medium text-foreground">
                    URL / Path
                  </label>
                  <input
                    id="nav-href"
                    type="text"
                    value={newHref}
                    onChange={(e) => setNewHref(e.target.value)}
                    placeholder="/services or https://..."
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs text-foreground font-mono"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!newLabel.trim()}
                  className="w-full rounded-md bg-primary py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  Add to Menu
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
