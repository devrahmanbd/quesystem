import { useState, useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { quickEditPost, bulkTransitionPosts, type PostStatus } from "@/lib/posts.functions";
import type { PostSummary, CategoryNode } from "@/lib/content-row-mappers";
import {
  ChevronDown,
  ChevronUp,
  MessageSquareQuote,
  Search,
  Check,
  Plus,
} from "@/components/icons";

/**
 * Step 143: Posts list v2 mirroring Phase D per §U2 grammar.
 *
 * Requirements:
 * 1. Status switcher as linked counts (All | Published | Draft | Scheduled | Trash)
 * 2. Toolbar: Bulk actions ▾ + Apply, Date filter ▾, All Categories ▾ + Filter, Search input + Search
 * 3. Table: Select-all checkbox, sortable Title, Author, Categories, Tags, Comments, Date
 * 4. Inline hover row actions under bold title: Edit | Quick Edit | Duplicate | Trash | View
 * 5. Quick edit in-place expansion: title, slug, status, categories + Cancel/Save
 * 6. Repeated bulk bar + item count below table
 * 7. Empty state: one honest sentence + primary CTA
 */

export interface PostsListV2Props {
  companyId: string;
  companySlug?: string;
  posts: PostSummary[];
  categories: CategoryNode[];
  counts: Record<string, number>;
  canEdit: boolean;
  canPublish: boolean;
  canDelete: boolean;
  isLoading: boolean;
  onOpen: (postId: string) => void;
  onCreateNew: () => void;
  statusFilter: string;
  onStatusChange: (status: string) => void;
  categoryFilter: string;
  onCategoryChange: (categoryId: string) => void;
  searchTerm: string;
  onSearchChange: (search: string) => void;
}

export function PostsListV2({
  companyId,
  companySlug,
  posts,
  categories,
  counts,
  canEdit,
  canPublish,
  canDelete,
  isLoading,
  onOpen,
  onCreateNew,
  statusFilter,
  onStatusChange,
  categoryFilter,
  onCategoryChange,
  searchTerm,
  onSearchChange,
}: PostsListV2Props) {
  const qc = useQueryClient();
  const quickEditFn = useServerFn(quickEditPost);
  const bulkFn = useServerFn(bulkTransitionPosts);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  type BulkCommand = "move_to_trash" | "restore" | "delete_permanently" | "publish" | "draft";
  const [bulkAction, setBulkAction] = useState<"" | BulkCommand>("");
  const [quickEditId, setQuickEditId] = useState<string | null>(null);
  const [quickEditTitle, setQuickEditTitle] = useState("");
  const [quickEditSlug, setQuickEditSlug] = useState("");
  const [quickEditStatus, setQuickEditStatus] = useState<PostStatus>("draft");
  const [quickEditCatIds, setQuickEditCatIds] = useState<string[]>([]);
  const [quickEditErr, setQuickEditErr] = useState<string | null>(null);
  const [sortField, setSortField] = useState<"title" | "date">("date");
  const [sortAsc, setSortAsc] = useState(false);
  const [localSearch, setLocalSearch] = useState(searchTerm);
  const [localCat, setLocalCat] = useState(categoryFilter);

  // Invalidate query
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["posts-list-v2", companyId] });
    qc.invalidateQueries({ queryKey: ["cms-posts"] });
  };

  // Quick edit mutation
  const quickEditMutation = useMutation({
    mutationFn: async () => {
      if (!quickEditId) return;
      return quickEditFn({
        data: {
          companyId,
          postId: quickEditId,
          title: quickEditTitle.trim(),
          slug: quickEditSlug.trim(),
          status: quickEditStatus,
          categoryIds: quickEditCatIds,
          operationId: crypto.randomUUID(),
        },
      });
    },
    onSuccess: () => {
      setQuickEditId(null);
      setQuickEditErr(null);
      invalidate();
    },
    onError: (err) => {
      setQuickEditErr(
        err instanceof Error ? err.message || "Failed to save post" : "Failed to save post",
      );
    },
  });

  // Bulk action mutation
  const bulkMutation = useMutation({
    mutationFn: async (command: BulkCommand) => {
      return bulkFn({
        data: {
          companyId,
          postIds: Array.from(selectedIds),
          command,
          operationId: crypto.randomUUID(),
        },
      });
    },
    onSuccess: () => {
      setSelectedIds(new Set());
      setBulkAction("");
      invalidate();
    },
  });

  const handleApplyBulk = () => {
    if (!bulkAction || selectedIds.size === 0) return;
    bulkMutation.mutate(bulkAction);
  };

  const startQuickEdit = (post: PostSummary) => {
    setQuickEditId(post.id);
    setQuickEditTitle(post.title);
    setQuickEditSlug(post.slug);
    setQuickEditStatus(post.status);
    setQuickEditCatIds((post.categories ?? []).map((c) => c.id));
    setQuickEditErr(null);
  };

  const sortedPosts = useMemo(() => {
    return [...posts].sort((a, b) => {
      if (sortField === "title") {
        return sortAsc ? a.title.localeCompare(b.title) : b.title.localeCompare(a.title);
      }
      const timeA = new Date(a.publishedAt || a.updatedAt).getTime();
      const timeB = new Date(b.publishedAt || b.updatedAt).getTime();
      return sortAsc ? timeA - timeB : timeB - timeA;
    });
  }, [posts, sortField, sortAsc]);

  const allSelected = sortedPosts.length > 0 && selectedIds.size === sortedPosts.length;
  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(sortedPosts.map((p) => p.id)));
    }
  };

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const isTrashView = statusFilter === "trashed";

  return (
    <div className="space-y-4">
      {/* §U2 Header: title + count badge + primary action */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <h1 className="font-display text-2xl font-bold tracking-tight">Posts</h1>
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
            {counts.all ?? posts.length}
          </span>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            Add Post
          </button>
        )}
      </div>

      {/* §U2.1 Status switcher as linked counts */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        {[
          { key: "all", label: "All", count: counts.all ?? 0 },
          { key: "published", label: "Published", count: counts.published ?? 0 },
          { key: "draft", label: "Draft", count: counts.draft ?? 0 },
          { key: "scheduled", label: "Scheduled", count: counts.scheduled ?? 0 },
          { key: "trashed", label: "Trash", count: counts.trashed ?? 0 },
        ].map((tab, idx) => (
          <div key={tab.key} className="inline-flex items-center">
            {idx > 0 && <span className="mx-1.5 text-muted-foreground/40">|</span>}
            {statusFilter === tab.key ? (
              <span className="font-semibold text-foreground">
                {tab.label} <span className="text-muted-foreground font-normal">({tab.count})</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onStatusChange(tab.key)}
                className="hover:text-foreground transition-colors"
              >
                {tab.label} <span className="text-muted-foreground/80">({tab.count})</span>
              </button>
            )}
          </div>
        ))}
      </div>

      {/* §U2.2 Toolbar: Bulk actions + filters left, Search right */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/30 p-2.5 rounded-lg border border-border">
        {/* Left: Bulk actions + Categories filter */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={bulkAction}
            onChange={(e) => setBulkAction(e.target.value as "" | BulkCommand)}
            disabled={selectedIds.size === 0}
            className="h-8 rounded border border-border bg-background px-2 text-xs font-medium text-foreground disabled:opacity-50"
          >
            <option value="">Bulk actions</option>
            {!isTrashView ? (
              <>
                {canEdit && <option value="draft">Revert to Draft</option>}
                {canPublish && <option value="publish">Publish</option>}
                {canDelete && <option value="move_to_trash">Move to Trash</option>}
              </>
            ) : (
              <>
                {canEdit && <option value="restore">Restore</option>}
                {canDelete && <option value="delete_permanently">Delete Permanently</option>}
              </>
            )}
          </select>
          <button
            type="button"
            onClick={handleApplyBulk}
            disabled={!bulkAction || selectedIds.size === 0 || bulkMutation.isPending}
            className="h-8 rounded border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"
          >
            {bulkMutation.isPending ? "Applying…" : "Apply"}
          </button>

          {/* All Categories Filter Dropdown */}
          <select
            value={localCat}
            onChange={(e) => setLocalCat(e.target.value)}
            className="h-8 rounded border border-border bg-background px-2 text-xs text-foreground"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onCategoryChange(localCat)}
            className="h-8 rounded border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-muted"
          >
            Filter
          </button>
        </div>

        {/* Right: Search */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onSearchChange(localSearch)}
              placeholder="Search posts…"
              className="h-8 w-44 md:w-56 rounded border border-border bg-background pl-8 pr-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          </div>
          <button
            type="button"
            onClick={() => onSearchChange(localSearch)}
            className="h-8 rounded border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-muted"
          >
            Search
          </button>
        </div>
      </div>

      {/* §U2.3 Table */}
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-left text-xs text-foreground">
          <thead className="border-b border-border bg-muted/40 font-semibold uppercase tracking-wider text-muted-foreground">
            <tr>
              <th scope="col" className="w-10 px-3 py-3 text-center">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleSelectAll}
                  aria-label="Select all posts"
                  className="rounded border-border text-primary focus:ring-primary"
                />
              </th>
              <th
                scope="col"
                className="px-3 py-3"
                aria-sort={sortField === "title" ? (sortAsc ? "ascending" : "descending") : "none"}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (sortField === "title") setSortAsc(!sortAsc);
                    else {
                      setSortField("title");
                      setSortAsc(true);
                    }
                  }}
                  className="inline-flex items-center gap-1 hover:text-foreground font-semibold"
                >
                  Title
                  {sortField === "title" &&
                    (sortAsc ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    ))}
                </button>
              </th>
              <th scope="col" className="px-3 py-3">
                Author
              </th>
              <th scope="col" className="px-3 py-3">
                Categories
              </th>
              <th scope="col" className="px-3 py-3">
                Tags
              </th>
              <th scope="col" className="px-3 py-3 text-center">
                <span title="Comments">💬</span>
              </th>
              <th
                scope="col"
                className="px-3 py-3"
                aria-sort={sortField === "date" ? (sortAsc ? "ascending" : "descending") : "none"}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (sortField === "date") setSortAsc(!sortAsc);
                    else {
                      setSortField("date");
                      setSortAsc(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 hover:text-foreground font-semibold"
                >
                  Date
                  {sortField === "date" &&
                    (sortAsc ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    ))}
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                  Loading posts…
                </td>
              </tr>
            ) : sortedPosts.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                  No posts found.{" "}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={onCreateNew}
                      className="ml-2 font-medium text-primary hover:underline"
                    >
                      Create your first post
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              sortedPosts.map((post) => {
                const isChecked = selectedIds.has(post.id);
                const isQuickEditing = quickEditId === post.id;

                if (isQuickEditing) {
                  return (
                    <tr key={post.id} className="bg-muted/40">
                      <td colSpan={7} className="p-4">
                        <div className="space-y-3 rounded border border-primary/30 bg-background p-4 shadow-sm">
                          <div className="font-semibold text-sm text-foreground">
                            Quick Edit — <span className="font-mono text-xs">{post.title}</span>
                          </div>
                          {quickEditErr && (
                            <div className="rounded bg-destructive/10 p-2 text-xs text-destructive">
                              {quickEditErr}
                            </div>
                          )}
                          <div className="grid gap-3 md:grid-cols-2">
                            <div>
                              <label className="block text-xs font-medium text-muted-foreground mb-1">
                                Title
                              </label>
                              <input
                                type="text"
                                value={quickEditTitle}
                                onChange={(e) => setQuickEditTitle(e.target.value)}
                                className="w-full rounded border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:ring-1 focus:ring-primary"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-muted-foreground mb-1">
                                Slug
                              </label>
                              <input
                                type="text"
                                value={quickEditSlug}
                                onChange={(e) => setQuickEditSlug(e.target.value)}
                                className="w-full rounded border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:ring-1 focus:ring-primary"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-muted-foreground mb-1">
                                Status
                              </label>
                              <select
                                value={quickEditStatus}
                                onChange={(e) => setQuickEditStatus(e.target.value as PostStatus)}
                                className="w-full rounded border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:ring-1 focus:ring-primary"
                              >
                                <option value="draft">Draft</option>
                                <option value="in_review">Pending Review</option>
                                {canPublish && <option value="published">Published</option>}
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-muted-foreground mb-1">
                                Categories
                              </label>
                              <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto border border-border rounded p-2 bg-muted/20">
                                {categories.map((cat) => {
                                  const checked = quickEditCatIds.includes(cat.id);
                                  return (
                                    <label
                                      key={cat.id}
                                      className="inline-flex items-center gap-1.5 text-xs cursor-pointer"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => {
                                          if (checked) {
                                            setQuickEditCatIds(
                                              quickEditCatIds.filter((id) => id !== cat.id),
                                            );
                                          } else {
                                            setQuickEditCatIds([...quickEditCatIds, cat.id]);
                                          }
                                        }}
                                        className="rounded border-border text-primary focus:ring-primary"
                                      />
                                      <span>{cat.name}</span>
                                    </label>
                                  );
                                })}
                                {categories.length === 0 && (
                                  <span className="text-muted-foreground text-xs">
                                    No categories exist yet.
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex justify-end gap-2 pt-2 border-t border-border">
                            <button
                              type="button"
                              onClick={() => setQuickEditId(null)}
                              className="rounded border border-border px-3 py-1 text-xs font-medium text-muted-foreground hover:bg-muted"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => quickEditMutation.mutate()}
                              disabled={quickEditMutation.isPending}
                              className="rounded bg-primary px-3 py-1 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
                            >
                              {quickEditMutation.isPending ? "Saving…" : "Save Changes"}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr
                    key={post.id}
                    className={`group transition-colors hover:bg-muted/30 ${isChecked ? "bg-primary/5" : ""}`}
                  >
                    <td className="w-10 px-3 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSelect(post.id)}
                        aria-label={`Select ${post.title}`}
                        className="rounded border-border text-primary focus:ring-primary"
                      />
                    </td>
                    <td className="px-3 py-3 max-w-sm">
                      <div className="flex items-baseline gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpen(post.id)}
                          className="font-bold text-foreground hover:text-primary transition-colors text-left"
                        >
                          {post.title}
                        </button>
                        {post.status !== "published" && (
                          <span className="text-muted-foreground text-xs">
                            —{" "}
                            {post.status === "draft"
                              ? "Draft"
                              : post.status === "in_review"
                                ? "In Review"
                                : post.status === "scheduled"
                                  ? "Scheduled"
                                  : "Trash"}
                          </span>
                        )}
                      </div>

                      {/* §U2.5 Inline hover row actions under the bold title */}
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] opacity-0 group-hover:opacity-100 transition-opacity">
                        {!isTrashView ? (
                          <>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => onOpen(post.id)}
                                className="text-primary hover:underline"
                              >
                                Edit
                              </button>
                            )}
                            {canEdit && (
                              <>
                                <span className="text-muted-foreground/40">|</span>
                                <button
                                  type="button"
                                  onClick={() => startQuickEdit(post)}
                                  className="text-primary hover:underline"
                                >
                                  Quick Edit
                                </button>
                              </>
                            )}
                            {canDelete && (
                              <>
                                <span className="text-muted-foreground/40">|</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedIds(new Set([post.id]));
                                    bulkMutation.mutate("move_to_trash");
                                  }}
                                  className="text-destructive hover:underline"
                                >
                                  Trash
                                </button>
                              </>
                            )}
                            {post.status === "published" && companySlug && (
                              <>
                                <span className="text-muted-foreground/40">|</span>
                                <a
                                  href={`/u/${companySlug}/posts/${post.slug}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-muted-foreground hover:text-foreground hover:underline"
                                >
                                  View
                                </a>
                              </>
                            )}
                          </>
                        ) : (
                          <>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedIds(new Set([post.id]));
                                  bulkMutation.mutate("restore");
                                }}
                                className="text-primary hover:underline"
                              >
                                Restore
                              </button>
                            )}
                            {canDelete && (
                              <>
                                <span className="text-muted-foreground/40">|</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedIds(new Set([post.id]));
                                    bulkMutation.mutate("delete_permanently");
                                  }}
                                  className="text-destructive hover:underline"
                                >
                                  Delete Permanently
                                </button>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">{post.authorName || "You"}</td>
                    <td className="px-3 py-3">
                      {post.categories && post.categories.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {post.categories.map((c) => (
                            <span
                              key={c.id}
                              className="inline-block rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                            >
                              {c.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground/50">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      {post.tags && post.tags.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {post.tags.map((t) => (
                            <span
                              key={t.id}
                              className="inline-block rounded bg-muted/60 px-1.5 py-0.5 text-[10px] text-muted-foreground"
                            >
                              #{t.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground/50">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span className="inline-flex items-center gap-1 rounded-full bg-muted/40 px-2 py-0.5 text-[11px] text-muted-foreground">
                        <MessageSquareQuote className="h-3 w-3" />
                        {post.commentCount ?? 0}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="text-foreground font-medium">{post.relativeDate || "—"}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {post.status === "published" ? "Published" : "Last Modified"}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* §U2.6 Repeated bulk bar + item count under table */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2">
          <select
            value={bulkAction}
            onChange={(e) => setBulkAction(e.target.value as "" | BulkCommand)}
            disabled={selectedIds.size === 0}
            className="h-8 rounded border border-border bg-background px-2 text-xs font-medium text-foreground disabled:opacity-50"
          >
            <option value="">Bulk actions</option>
            {!isTrashView ? (
              <>
                {canEdit && <option value="draft">Revert to Draft</option>}
                {canPublish && <option value="publish">Publish</option>}
                {canDelete && <option value="move_to_trash">Move to Trash</option>}
              </>
            ) : (
              <>
                {canEdit && <option value="restore">Restore</option>}
                {canDelete && <option value="delete_permanently">Delete Permanently</option>}
              </>
            )}
          </select>
          <button
            type="button"
            onClick={handleApplyBulk}
            disabled={!bulkAction || selectedIds.size === 0 || bulkMutation.isPending}
            className="h-8 rounded border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"
          >
            {bulkMutation.isPending ? "Applying…" : "Apply"}
          </button>
        </div>

        <div className="text-xs text-muted-foreground">
          {sortedPosts.length} item{sortedPosts.length === 1 ? "" : "s"}
        </div>
      </div>
    </div>
  );
}
