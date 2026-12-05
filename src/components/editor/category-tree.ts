/** Category tree helpers (pure data shaping, no components). */

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  parent_id: string | null;
  is_default: boolean;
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
