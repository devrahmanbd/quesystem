import { useState, useMemo } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, ChevronRight } from "@/components/icons";
import { FolderTree } from "./editor-glyphs";
import { createPostCategory } from "@/lib/posts.functions";

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  parent_id: string | null;
  is_default: boolean;
}

export interface CategoriesBoxProps {
  companyId: string;
  categories: CategoryItem[];
  selectedCategoryIds: string[];
  onChange: (ids: string[]) => void;
  canEdit?: boolean;
}

export interface CategoryTreeNode extends CategoryItem {
  children: CategoryTreeNode[];
}

export function buildCategoryTree(categories: CategoryItem[]): CategoryTreeNode[] {
  const map = new Map<string, CategoryTreeNode>();
  const roots: CategoryTreeNode[] = [];

  // First pass: create node objects
  for (const cat of categories) {
    map.set(cat.id, { ...cat, children: [] });
  }

  // Second pass: link parent-child
  for (const cat of categories) {
    const node = map.get(cat.id)!;
    if (cat.parent_id && map.has(cat.parent_id)) {
      map.get(cat.parent_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

export function CategoriesBox({
  companyId,
  categories,
  selectedCategoryIds,
  onChange,
  canEdit = true,
}: CategoriesBoxProps) {
  const qc = useQueryClient();
  const createCatFn = useServerFn(createPostCategory);

  const [isAddingNew, setIsAddingNew] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatParentId, setNewCatParentId] = useState<string>("");
  const [localCategories, setLocalCategories] = useState<CategoryItem[]>(categories);

  // Keep localCategories updated with props
  useMemo(() => {
    setLocalCategories(categories);
  }, [categories]);

  // Build hierarchical category tree
  const tree = useMemo(() => buildCategoryTree(localCategories), [localCategories]);

  // Add category mutation
  const addCategoryMutation = useMutation({
    mutationFn: async () => {
      const trimmed = newCatName.trim();
      if (!trimmed) throw new Error("Category name is required.");
      return createCatFn({
        data: {
          companyId,
          name: trimmed,
          parentId: newCatParentId || null,
        },
      });
    },
    onSuccess: (newCat: any) => {
      toast.success(`Category "${newCat.name}" created`);
      setLocalCategories((prev) => [...prev, newCat]);
      onChange([...selectedCategoryIds, newCat.id]);
      setNewCatName("");
      setNewCatParentId("");
      setIsAddingNew(false);
      void qc.invalidateQueries({ queryKey: ["posts-list-v2"] });
      void qc.invalidateQueries({ queryKey: ["post-categories", companyId] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to create category");
    },
  });

  const toggleSelect = (id: string) => {
    if (selectedCategoryIds.includes(id)) {
      onChange(selectedCategoryIds.filter((catId) => catId !== id));
    } else {
      onChange([...selectedCategoryIds, id]);
    }
  };

  // Recursive tree renderer
  const renderCategoryNode = (node: CategoryTreeNode, depth = 0) => {
    const isChecked = selectedCategoryIds.includes(node.id);

    return (
      <div key={node.id} className="space-y-1">
        <label
          className="group flex items-center gap-2 py-0.5 rounded px-1 hover:bg-muted/40 cursor-pointer transition-colors"
          style={{ paddingLeft: `${depth * 14 + 4}px` }}
        >
          <input
            type="checkbox"
            checked={isChecked}
            onChange={() => toggleSelect(node.id)}
            disabled={!canEdit}
            className="rounded border-border text-primary focus:ring-primary h-3.5 w-3.5"
          />
          <span className="text-foreground text-xs select-none flex-1 truncate">{node.name}</span>
          {node.is_default && (
            <span className="text-[10px] bg-muted px-1.5 py-0.2 rounded text-muted-foreground border border-border">
              Default
            </span>
          )}
        </label>
        {node.children.length > 0 && (
          <div className="border-l border-border/50 ml-2.5">
            {node.children.map((child) => renderCategoryNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <FolderTree className="h-3.5 w-3.5 text-primary" />
          <h3 className="font-display font-bold uppercase tracking-wider text-[11px] text-muted-foreground">
            Categories
          </h3>
        </div>
        <span className="text-[10px] text-muted-foreground">
          {selectedCategoryIds.length} selected
        </span>
      </div>

      {/* Hierarchical tree container */}
      <div className="max-h-48 overflow-y-auto space-y-0.5 rounded-lg border border-border bg-background p-2.5 shadow-inner">
        {tree.length === 0 ? (
          <p className="text-[11px] text-muted-foreground py-2 text-center">
            No categories found. Add one below.
          </p>
        ) : (
          tree.map((root) => renderCategoryNode(root, 0))
        )}
      </div>

      {/* Inline "+ Add New Category" (Step 151) */}
      {canEdit && (
        <div className="pt-1">
          {!isAddingNew ? (
            <button
              type="button"
              onClick={() => setIsAddingNew(true)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
            >
              <Plus className="h-3 w-3" />
              + Add New Category
            </button>
          ) : (
            <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-2.5 text-xs animate-in fade-in duration-150">
              <div className="font-semibold text-foreground text-[11px]">New Category</div>
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Category name"
                className="w-full rounded border border-border bg-background px-2 py-1 text-xs text-foreground focus:ring-1 focus:ring-primary"
                autoFocus
              />

              <div>
                <label className="block text-[10px] text-muted-foreground mb-0.5">
                  Parent Category
                </label>
                <select
                  value={newCatParentId}
                  onChange={(e) => setNewCatParentId(e.target.value)}
                  className="w-full rounded border border-border bg-background px-2 py-1 text-xs text-foreground"
                >
                  <option value="">— None (Top Level) —</option>
                  {localCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingNew(false);
                    setNewCatName("");
                    setNewCatParentId("");
                  }}
                  className="rounded px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => addCategoryMutation.mutate()}
                  disabled={!newCatName.trim() || addCategoryMutation.isPending}
                  className="rounded bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {addCategoryMutation.isPending ? "Adding…" : "Add Category"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
