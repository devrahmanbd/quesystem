import type { Database } from "@/integrations/supabase/types";

/**
 * Typed row mappers (TODO.md step 49, 2026-09-04).
 *
 * The boundary between database rows and domain objects: components and server
 * functions consume the mapped types, never raw `Row` shapes. Mappers are
 * total — they tolerate missing/null fields so a schema drift degrades to a
 * domain-safe default instead of a runtime crash (builder-normalize pattern).
 */

type PostRow = Database["public"]["Tables"]["posts"]["Row"];
type PageRow = Database["public"]["Tables"]["pages"]["Row"];
type PageVersionRow = Database["public"]["Tables"]["page_versions"]["Row"];
type CategoryRow = Database["public"]["Tables"]["categories"]["Row"];
type TagRow = Database["public"]["Tables"]["tags"]["Row"];
type MediaAssetRow = Database["public"]["Tables"]["media_assets"]["Row"];
type NavMenuRow = Database["public"]["Tables"]["nav_menus"]["Row"];
type NavMenuItemRow = Database["public"]["Tables"]["nav_menu_items"]["Row"];

export type PostStatus = "draft" | "in_review" | "published" | "scheduled" | "trashed";

export interface PostTaxonomyItem {
  id: string;
  name: string;
  slug: string;
}

export interface PostSummary {
  id: string;
  companyId: string;
  slug: string;
  title: string;
  status: PostStatus;
  excerpt: string | null;
  publishedAt: string | null;
  updatedAt: string;
  categories?: PostTaxonomyItem[];
  tags?: PostTaxonomyItem[];
  commentCount?: number;
  relativeDate?: string;
  authorName?: string;
}

export function formatRelativeTime(dateString: string | null | undefined): string {
  if (!dateString) return "—";
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return "—";
  const now = Date.now();
  const diffSec = Math.floor((now - date.getTime()) / 1000);
  if (diffSec < 0) {
    // Scheduled in future
    const futureSec = Math.abs(diffSec);
    if (futureSec < 3600) return `in ${Math.floor(futureSec / 60)}m`;
    if (futureSec < 86400) return `in ${Math.floor(futureSec / 3600)}h`;
    return `in ${Math.floor(futureSec / 86400)}d`;
  }
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  const diffMonth = Math.floor(diffDay / 30);
  if (diffMonth < 12) return `${diffMonth}mo ago`;
  const diffYear = Math.floor(diffMonth / 12);
  return `${diffYear}y ago`;
}

export interface PageSummary {
  id: string;
  companyId: string;
  slug: string;
  title: string;
  status: "draft" | "in_review" | "published" | "scheduled" | "trashed";
  parentId: string | null;
  menuOrder: number;
  template: string;
  updatedAt: string;
  trashedAt: string | null;
}

export interface PageVersionSummary {
  id: string;
  versionNo: number;
  note: string | null;
  isAutosave: boolean;
  createdAt: string;
}

export interface CategoryNode {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  isDefault: boolean;
}

export interface TagSummary {
  id: string;
  name: string;
  slug: string;
}

export interface MediaSummary {
  id: string;
  companyId: string;
  storagePath: string;
  mimeType: string | null;
  alt: string | null;
  caption: string | null;
  width: number | null;
  height: number | null;
  folderId: string | null;
  focalPoint: { x: number; y: number } | null;
}

export interface NavMenuSummary {
  id: string;
  companyId: string;
  name: string;
  slug: string;
}

const asString = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const asNumber = (v: unknown, fallback = 0): number =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;
const asStringOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);

export function mapPostSummary(
  row: Partial<PostRow> & {
    categories?: PostTaxonomyItem[];
    tags?: PostTaxonomyItem[];
    comment_count?: number;
    author_name?: string;
  },
): PostSummary {
  const publishedAt = asStringOrNull(row.published_at);
  const updatedAt = asString(row.updated_at);
  return {
    id: asString(row.id),
    companyId: asString(row.company_id),
    slug: asString(row.slug),
    title: asString(row.title),
    status: (asString(row.status, "draft") as PostStatus) ?? "draft",
    excerpt: asStringOrNull(row.excerpt),
    publishedAt,
    updatedAt,
    categories: row.categories ?? [],
    tags: row.tags ?? [],
    commentCount: asNumber(row.comment_count, 0),
    relativeDate: formatRelativeTime(publishedAt || updatedAt),
    authorName: row.author_name,
  };
}

export function mapPageSummary(row: Partial<PageRow>): PageSummary {
  return {
    id: asString(row.id),
    companyId: asString(row.company_id),
    slug: asString(row.slug),
    title: asString(row.title),
    status: asString(row.status, "draft") as PageSummary["status"],
    parentId: asStringOrNull(row.parent_id),
    menuOrder: asNumber(row.menu_order),
    template: asString(row.template, "blank"),
    updatedAt: asString(row.updated_at),
    trashedAt: asStringOrNull(row.trashed_at),
  };
}

export function mapPageVersionSummary(row: Partial<PageVersionRow>): PageVersionSummary {
  return {
    id: asString(row.id),
    versionNo: asNumber(row.version_no),
    note: asStringOrNull(row.note),
    isAutosave: row.is_autosave === true,
    createdAt: asString(row.created_at),
  };
}

export function mapCategory(row: Partial<CategoryRow>): CategoryNode {
  return {
    id: asString(row.id),
    name: asString(row.name),
    slug: asString(row.slug),
    parentId: asStringOrNull(row.parent_id),
    isDefault: row.is_default === true,
  };
}

export function mapTag(row: Partial<TagRow>): TagSummary {
  return { id: asString(row.id), name: asString(row.name), slug: asString(row.slug) };
}

export function mapMediaAsset(row: Partial<MediaAssetRow>): MediaSummary {
  const fp = row.focal_point as Record<string, unknown> | null | undefined;
  const x = fp && typeof fp.x === "number" ? fp.x : null;
  const y = fp && typeof fp.y === "number" ? fp.y : null;
  return {
    id: asString(row.id),
    companyId: asString(row.company_id),
    storagePath: asString(row.storage_path),
    mimeType: asStringOrNull(row.mime_type),
    alt: asStringOrNull(row.alt),
    caption: asStringOrNull(row.caption),
    width: row.width == null ? null : asNumber(row.width, 0) || null,
    height: row.height == null ? null : asNumber(row.height, 0) || null,
    folderId: asStringOrNull(row.folder_id),
    focalPoint: x !== null && y !== null ? { x, y } : null,
  };
}

export function mapNavMenu(row: Partial<NavMenuRow>): NavMenuSummary {
  return {
    id: asString(row.id),
    companyId: asString(row.company_id),
    name: asString(row.name),
    slug: asString(row.slug),
  };
}

export function mapNavMenuItem(row: Partial<NavMenuItemRow>): {
  id: string;
  menuId: string;
  label: string;
  targetType: "page" | "post" | "custom";
  targetId: string | null;
  href: string | null;
  parentId: string | null;
  position: number;
} {
  return {
    id: asString(row.id),
    menuId: asString(row.menu_id),
    label: asString(row.label),
    targetType: (asString(row.target_type, "custom") as "page" | "post" | "custom") ?? "custom",
    targetId: asStringOrNull(row.target_id),
    href: asStringOrNull(row.href),
    parentId: asStringOrNull(row.parent_id),
    position: asNumber(row.position),
  };
}
