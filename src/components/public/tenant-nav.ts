/** Tenant public navigation helpers (pure functions + NavItem type). */

export interface NavItem {
  id: string;
  label: string;
  href?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  parentId?: string | null;
  position: number;
}

export function resolveHref(item: NavItem, companySlug: string): string {
  if (item.href) return item.href;
  if (item.targetType === "page" && item.targetId) {
    return item.targetId === "home"
      ? `/u/${companySlug}`
      : `/u/${companySlug}/${item.targetId.replace(/^\/+/, "")}`;
  }
  if (item.targetType === "blog") {
    return `/u/${companySlug}/blog`;
  }
  if (item.targetType === "book") {
    return `/u/${companySlug}/book`;
  }
  if (item.targetType === "url" && item.href) return item.href;
  return "#";
}

export function isPathActive(href: string, pathname: string, companySlug: string): boolean {
  if (!href || href === "#") return false;

  const cleanHref = href.split("?")[0].replace(/\/+$/, "") || "/";
  const cleanPath = pathname.split("?")[0].replace(/\/+$/, "") || "/";

  const homePath = `/u/${companySlug}`;

  // If this is the home link
  if (cleanHref === homePath || cleanHref === "/") {
    return cleanPath === homePath || cleanPath === "/";
  }

  // Exact match
  if (cleanPath === cleanHref) return true;

  // Hierarchical parent-nested match: e.g. /u/aura/services matches /u/aura/services/massage
  if (cleanPath.startsWith(cleanHref + "/")) return true;

  return false;
}
