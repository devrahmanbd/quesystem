/**
 * Media Library View (§U7 / Step 163).
 *
 * Implements WordPress `upload.php` anatomy:
 * - Header "Media Library + Add Media File"
 * - List/Grid view toggle beside filters (type ▾ · date ▾ · Filter) with search right
 * - Grid: thumbnail cards with checkbox multi-select
 * - List: File (thumbnail + name) · Author · Uploaded to (parent link or "(Unattached)" + Attach action) · Date (relative)
 * - Bulk delete with live reference warnings across published posts & pages
 */

import React, { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  listMedia,
  bulkDeleteMediaAssets,
  checkMediaReferences,
  attachMediaAsset,
  detachMediaAsset,
  listAttachablePosts,
  updateMediaMetadata,
} from "@/lib/media.functions";
import {
  MediaUploadModal,
  mediaProxyUrl,
  formatBytes,
} from "./media-upload-modal";

export interface MediaLibraryViewProps {
  companyId: string;
}

function formatRelativeDate(isoString?: string | null): string {
  if (!isoString) return "—";
  const date = new Date(isoString);
  const now = new Date();
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 172800) return "Yesterday";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function MediaLibraryView({ companyId }: MediaLibraryViewProps) {
  const qc = useQueryClient();

  // Server functions
  const listMediaFn = useServerFn(listMedia);
  const bulkDeleteFn = useServerFn(bulkDeleteMediaAssets);
  const checkReferencesFn = useServerFn(checkMediaReferences);
  const attachFn = useServerFn(attachMediaAsset);
  const detachFn = useServerFn(detachMediaAsset);
  const listPostsFn = useServerFn(listAttachablePosts);
  const updateMetaFn = useServerFn(updateMediaMetadata);

  // View state: grid vs list (default grid)
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  // Selection state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "images" | "svgs" | "pdfs">("all");
  const [dateFilter, setDateFilter] = useState<string>("all");

  // Modals
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [attachingAsset, setAttachingAsset] = useState<any | null>(null);
  const [referenceWarningData, setReferenceWarningData] = useState<{
    inUse: Array<{ assetId: string; storagePath: string; title: string }>;
    pendingDeleteIds: string[];
  } | null>(null);
  const [armedConfirmDelete, setArmedConfirmDelete] = useState(false);

  // Detail drawer for single asset
  const [inspectingAsset, setInspectingAsset] = useState<any | null>(null);

  // Load media items
  const { data: mediaItems = [], isLoading } = useQuery({
    queryKey: ["media-assets", companyId],
    queryFn: () => listMediaFn({ data: { companyId } }),
  });

  // Load posts for attach dialog
  const { data: attachablePosts = [] } = useQuery({
    queryKey: ["attachable-posts", companyId],
    queryFn: () => listPostsFn({ data: { companyId } }),
    enabled: Boolean(attachingAsset),
  });

  // Extract unique month buckets for date filter dropdown
  const monthBuckets = useMemo(() => {
    const buckets = new Set<string>();
    for (const item of mediaItems as any[]) {
      if (item.created_at) {
        const d = new Date(item.created_at);
        const label = d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
        buckets.add(label);
      }
    }
    return Array.from(buckets);
  }, [mediaItems]);

  // Filtered media items
  const filteredItems = useMemo(() => {
    return (mediaItems as any[]).filter((item) => {
      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const path = (item.storage_path || "").toLowerCase();
        const alt = (item.alt || "").toLowerCase();
        const caption = (item.caption || "").toLowerCase();
        const author = (item.author_name || "").toLowerCase();
        if (!path.includes(q) && !alt.includes(q) && !caption.includes(q) && !author.includes(q)) {
          return false;
        }
      }

      // Type filter
      if (typeFilter === "images") {
        if (!item.mime_type?.startsWith("image/") || item.mime_type === "image/svg+xml") return false;
      } else if (typeFilter === "svgs") {
        if (item.mime_type !== "image/svg+xml" && !item.storage_path?.endsWith(".svg")) return false;
      } else if (typeFilter === "pdfs") {
        if (item.mime_type !== "application/pdf" && !item.storage_path?.endsWith(".pdf")) return false;
      }

      // Date filter
      if (dateFilter !== "all" && item.created_at) {
        const itemMonth = new Date(item.created_at).toLocaleDateString(undefined, {
          month: "long",
          year: "numeric",
        });
        if (itemMonth !== dateFilter) return false;
      }

      return true;
    });
  }, [mediaItems, searchQuery, typeFilter, dateFilter]);

  // Toggle single item selection
  const toggleSelect = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  // Toggle select all
  const toggleSelectAll = () => {
    if (selectedIds.length === filteredItems.length && filteredItems.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredItems.map((item: any) => item.id));
    }
  };

  // Bulk action handler
  const [bulkAction, setBulkAction] = useState<"none" | "delete">("none");

  const handleApplyBulkAction = async () => {
    if (bulkAction !== "delete" || selectedIds.length === 0) return;

    try {
      // Check references across posts & builder pages
      const res = await checkReferencesFn({
        data: {
          companyId,
          assetIds: selectedIds,
        },
      });

      if (res.inUse && res.inUse.length > 0) {
        setReferenceWarningData({
          inUse: res.inUse,
          pendingDeleteIds: selectedIds,
        });
        setArmedConfirmDelete(false);
      } else {
        if (
          confirm(
            `Permanently delete ${selectedIds.length} media file(s)? This action cannot be undone.`,
          )
        ) {
          await executeBulkDelete(selectedIds);
        }
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to verify media references.");
    }
  };

  // Execute deletion
  const executeBulkDelete = async (idsToDelete: string[]) => {
    try {
      const res = await bulkDeleteFn({
        data: {
          companyId,
          assetIds: idsToDelete,
        },
      });
      toast.success(`Deleted ${res.deletedCount} media file(s).`);
      setSelectedIds([]);
      setReferenceWarningData(null);
      setInspectingAsset(null);
      qc.invalidateQueries({ queryKey: ["media-assets", companyId] });
    } catch (err: any) {
      toast.error(err?.message || "Deletion failed.");
    }
  };

  // Attach asset to post
  const handleAttach = async (targetPostId: string) => {
    if (!attachingAsset) return;
    try {
      await attachFn({
        data: {
          companyId,
          assetId: attachingAsset.id,
          targetType: "post",
          targetId: targetPostId,
        },
      });
      toast.success("Media attached to post.");
      setAttachingAsset(null);
      qc.invalidateQueries({ queryKey: ["media-assets", companyId] });
    } catch (err: any) {
      toast.error(err?.message || "Failed to attach media.");
    }
  };

  // Detach asset
  const handleDetach = async (asset: any) => {
    if (!asset.attached_to) return;
    try {
      await detachFn({
        data: {
          companyId,
          assetId: asset.id,
          targetType: "post",
          targetId: asset.attached_to.id,
        },
      });
      toast.success("Media unattached.");
      qc.invalidateQueries({ queryKey: ["media-assets", companyId] });
    } catch (err: any) {
      toast.error(err?.message || "Failed to detach media.");
    }
  };

  return (
    <div className="space-y-6">
      {/* ========================================================================= */}
      {/* 1. Header: "Media Library + Add Media File"                               */}
      {/* ========================================================================= */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Media Library
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Manage files, SVGs, documents, and attachments across your workspace.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsUploadModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow hover:opacity-90 transition-all"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          Add Media File
        </button>
      </div>

      {/* ========================================================================= */}
      {/* 2. Controls & Filters: List/Grid toggle · Bulk · Type · Date · Search     */}
      {/* ========================================================================= */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 text-xs">
        {/* Left Controls Group */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* List/Grid View Toggle */}
          <div className="flex items-center rounded-lg border border-border bg-background p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              title="Grid View"
              aria-label="Grid view"
              className={`rounded p-1.5 transition-colors ${
                viewMode === "grid"
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              >
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="14" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              title="List View"
              aria-label="List view"
              className={`rounded p-1.5 transition-colors ${
                viewMode === "list"
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              >
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
                <line x1="3" y1="6" x2="3.01" y2="6" strokeWidth={3} />
                <line x1="3" y1="12" x2="3.01" y2="12" strokeWidth={3} />
                <line x1="3" y1="18" x2="3.01" y2="18" strokeWidth={3} />
              </svg>
            </button>
          </div>

          <div className="h-4 w-px bg-border" />

          {/* Bulk Actions */}
          <div className="flex items-center gap-1.5">
            <select
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value as any)}
              className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
            >
              <option value="none">Bulk actions</option>
              <option value="delete">Delete permanently</option>
            </select>
            <button
              type="button"
              onClick={handleApplyBulkAction}
              disabled={bulkAction === "none" || selectedIds.length === 0}
              className="rounded-lg border border-border bg-muted/60 px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-40 transition-colors"
            >
              Apply
            </button>
          </div>

          <div className="h-4 w-px bg-border" />

          {/* Type Filter */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as any)}
            className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">All media items</option>
            <option value="images">Images</option>
            <option value="svgs">SVGs</option>
            <option value="pdfs">Documents (PDF)</option>
          </select>

          {/* Date Filter */}
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">All dates</option>
            {monthBuckets.map((month) => (
              <option key={month} value={month}>
                {month}
              </option>
            ))}
          </select>
        </div>

        {/* Right Search Input */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-60">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search media files…"
              className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
            />
          </div>
          <span className="font-mono text-[11px] text-muted-foreground shrink-0">
            {filteredItems.length} {filteredItems.length === 1 ? "item" : "items"}
          </span>
        </div>
      </div>

      {/* Selected Items Indicator Banner */}
      {selectedIds.length > 0 && (
        <div className="flex items-center justify-between rounded-xl bg-primary/10 border border-primary/20 px-4 py-2.5 text-xs text-primary">
          <span className="font-medium">
            {selectedIds.length} of {filteredItems.length} items selected
          </span>
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="text-[11px] hover:underline"
          >
            Clear selection
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. Media Presentation: Grid View vs List View                             */}
      {/* ========================================================================= */}
      {isLoading ? (
        <div className="flex items-center justify-center py-24 text-muted-foreground">
          <div className="flex flex-col items-center gap-3">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="text-xs font-mono">Loading media assets…</p>
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-16 text-center text-muted-foreground space-y-3">
          <h3 className="font-display text-base font-semibold text-foreground">
            No media files found
          </h3>
          <p className="text-xs max-w-sm mx-auto">
            {searchQuery || typeFilter !== "all" || dateFilter !== "all"
              ? "No files match your current search and filter criteria."
              : "Your media library is empty. Upload images, SVGs, or PDF documents to get started."}
          </p>
          <button
            type="button"
            onClick={() => setIsUploadModalOpen(true)}
            className="mt-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
          >
            Upload your first file
          </button>
        </div>
      ) : viewMode === "grid" ? (
        /* ======================================================================= */
        /* GRID VIEW: Thumbnail Cards with Multi-Select Checkboxes                 */
        /* ======================================================================= */
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {filteredItems.map((item: any) => {
            const isSelected = selectedIds.includes(item.id);
            const isPdf =
              item.mime_type === "application/pdf" || item.storage_path?.endsWith(".pdf");

            return (
              <div
                key={item.id}
                onClick={() => setInspectingAsset(item)}
                className={`group relative aspect-square rounded-xl border bg-card overflow-hidden cursor-pointer transition-all ${
                  isSelected
                    ? "border-primary ring-2 ring-primary/40"
                    : "border-border hover:border-foreground/30 hover:shadow-md"
                }`}
              >
                {/* Multi-select checkbox (Top-Left) */}
                <div
                  className="absolute top-2 left-2 z-10"
                  onClick={(e) => toggleSelect(item.id, e)}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => {}}
                    className="h-4 w-4 rounded border-border text-primary focus:ring-0 cursor-pointer"
                  />
                </div>

                {/* Media Preview */}
                {isPdf ? (
                  <div className="flex h-full w-full flex-col items-center justify-center p-3 text-center bg-muted/30">
                    <span className="font-mono text-xs font-bold text-primary">PDF</span>
                    <span className="mt-1 text-[10px] text-muted-foreground truncate max-w-full font-mono">
                      {item.storage_path.split("/").pop()}
                    </span>
                  </div>
                ) : (
                  <img
                    src={mediaProxyUrl(item.storage_path)}
                    alt={item.alt || ""}
                    loading="lazy"
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                )}

                {/* Attachment badge */}
                {item.attached_to && (
                  <div className="absolute top-2 right-2 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-medium text-white backdrop-blur-sm">
                    Attached
                  </div>
                )}

                {/* Bottom Overlay Label */}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-2 text-[10px] text-white opacity-0 group-hover:opacity-100 transition-opacity">
                  <p className="truncate font-medium">
                    {item.alt || item.storage_path.split("/").pop()}
                  </p>
                  <p className="text-[9px] text-zinc-300 font-mono">
                    {formatBytes(item.size_bytes)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ======================================================================= */
        /* LIST VIEW: File · Author · Uploaded to · Date (§U7 Anatomy)             */
        /* ======================================================================= */
        <div className="rounded-xl border border-border bg-card overflow-hidden shadow-sm">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={
                      selectedIds.length === filteredItems.length && filteredItems.length > 0
                    }
                    onChange={toggleSelectAll}
                    className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-0 cursor-pointer"
                  />
                </th>
                <th className="px-4 py-3">File</th>
                <th className="px-4 py-3">Author</th>
                <th className="px-4 py-3">Uploaded to</th>
                <th className="px-4 py-3 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-foreground">
              {filteredItems.map((item: any) => {
                const isSelected = selectedIds.includes(item.id);
                const isPdf =
                  item.mime_type === "application/pdf" || item.storage_path?.endsWith(".pdf");
                const fileName = item.storage_path.split("/").pop() || "media";

                return (
                  <tr
                    key={item.id}
                    className={`hover:bg-muted/30 transition-colors ${
                      isSelected ? "bg-primary/5" : ""
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => toggleSelect(item.id, e as any)}
                        className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-0 cursor-pointer"
                      />
                    </td>

                    {/* File (Thumbnail + Name + Quick Actions) */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div
                          onClick={() => setInspectingAsset(item)}
                          className="h-12 w-12 shrink-0 rounded-lg border border-border bg-muted/30 overflow-hidden flex items-center justify-center cursor-pointer"
                        >
                          {isPdf ? (
                            <span className="font-mono text-[10px] font-bold text-primary">
                              PDF
                            </span>
                          ) : (
                            <img
                              src={mediaProxyUrl(item.storage_path)}
                              alt={item.alt || fileName}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>

                        <div className="space-y-0.5">
                          <button
                            type="button"
                            onClick={() => setInspectingAsset(item)}
                            className="font-semibold text-foreground hover:text-primary transition-colors text-left"
                          >
                            {fileName}
                          </button>
                          <div className="flex items-center gap-2 text-[11px] text-muted-foreground font-mono">
                            <span>{item.mime_type || "file"}</span>
                            {item.size_bytes && <span>· {formatBytes(item.size_bytes)}</span>}
                            {item.width && item.height && (
                              <span>
                                · {item.width}×{item.height}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Author */}
                    <td className="px-4 py-3 text-muted-foreground font-medium">
                      {item.author_name || "Admin"}
                    </td>

                    {/* Uploaded to (Parent Link or "(Unattached)" + Attach action) */}
                    <td className="px-4 py-3">
                      {item.attached_to ? (
                        <div className="space-y-1">
                          <span className="font-medium text-foreground hover:underline cursor-pointer">
                            {item.attached_to.title}
                          </span>
                          <div className="flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => handleDetach(item)}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              Detach
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="text-muted-foreground italic">(Unattached)</span>
                          <button
                            type="button"
                            onClick={() => setAttachingAsset(item)}
                            className="rounded bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/20 transition-colors"
                          >
                            Attach
                          </button>
                        </div>
                      )}
                    </td>

                    {/* Date */}
                    <td className="px-4 py-3 text-right text-muted-foreground font-mono">
                      {formatRelativeDate(item.created_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. Shared Upload Modal (§U7 / Step 164)                                   */}
      {/* ========================================================================= */}
      <MediaUploadModal
        isOpen={isUploadModalOpen}
        companyId={companyId}
        onClose={() => setIsUploadModalOpen(false)}
      />

      {/* ========================================================================= */}
      {/* 5. "Attach to Existing Post" Dialog                                       */}
      {/* ========================================================================= */}
      {attachingAsset && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-display text-sm font-bold text-foreground">
                Attach Media to Existing Post
              </h3>
              <button
                type="button"
                onClick={() => setAttachingAsset(null)}
                className="text-muted-foreground hover:text-foreground"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-muted-foreground">
              Select a post in your workspace to attach{" "}
              <strong className="text-foreground">
                {attachingAsset.storage_path.split("/").pop()}
              </strong>{" "}
              as its featured image.
            </p>

            <div className="max-h-60 overflow-y-auto divide-y divide-border rounded-xl border border-border bg-background">
              {attachablePosts.length === 0 ? (
                <div className="p-4 text-center text-xs text-muted-foreground">
                  No published or draft posts found.
                </div>
              ) : (
                attachablePosts.map((post: any) => (
                  <div
                    key={post.id}
                    onClick={() => handleAttach(post.id)}
                    className="flex items-center justify-between p-3 text-xs hover:bg-muted/40 cursor-pointer transition-colors"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        {post.title || "Untitled Post"}
                      </p>
                      <p className="font-mono text-[10px] text-muted-foreground">/{post.slug}</p>
                    </div>
                    <span className="rounded bg-muted px-2 py-0.5 text-[10px] text-muted-foreground uppercase">
                      {post.status}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAttachingAsset(null)}
                className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. Bulk Delete Reference Warning Modal                                   */}
      {/* ========================================================================= */}
      {referenceWarningData && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div className="flex w-full max-w-md flex-col rounded-2xl border border-destructive/30 bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-destructive">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-destructive/10">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                    clipRule="evenodd"
                  />
                </svg>
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-foreground">
                  Reference Warning: Files In Active Use
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Deleting these files will result in broken images on live public pages.
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-xs">
              <p className="font-semibold text-destructive">
                {referenceWarningData.inUse.length} of the selected file(s) are actively used in:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-foreground text-[11px]">
                {referenceWarningData.inUse.map((item, idx) => (
                  <li key={idx}>
                    <strong>{item.title}</strong> ({item.storagePath.split("/").pop()})
                  </li>
                ))}
              </ul>
            </div>

            <label className="flex items-start gap-2 text-xs text-foreground cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={armedConfirmDelete}
                onChange={(e) => setArmedConfirmDelete(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border text-destructive focus:ring-0"
              />
              <span>
                I understand this will cause broken media on published surfaces and wish to
                permanently delete anyway.
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReferenceWarningData(null)}
                className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!armedConfirmDelete}
                onClick={() => executeBulkDelete(referenceWarningData.pendingDeleteIds)}
                className="rounded-lg bg-destructive px-4 py-2 text-xs font-semibold text-destructive-foreground shadow hover:opacity-90 disabled:opacity-40 transition-all"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. Single Asset Detail Drawer                                             */}
      {/* ========================================================================= */}
      {inspectingAsset && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-end bg-black/60 p-4 backdrop-blur-sm"
        >
          <div className="flex h-full w-full max-w-md flex-col rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-display text-sm font-bold text-foreground">Media Details</h3>
              <button
                type="button"
                onClick={() => setInspectingAsset(null)}
                className="text-muted-foreground hover:text-foreground"
              >
                ✕
              </button>
            </div>

            <div className="relative aspect-video w-full rounded-xl border border-border bg-black/40 overflow-hidden flex items-center justify-center">
              <img
                src={mediaProxyUrl(inspectingAsset.storage_path)}
                alt={inspectingAsset.alt || ""}
                className="h-full w-full object-contain"
              />
            </div>

            <div className="text-xs space-y-1 font-mono text-muted-foreground">
              <p className="text-foreground font-semibold truncate">
                {inspectingAsset.storage_path.split("/").pop()}
              </p>
              <p>Type: {inspectingAsset.mime_type || "file"}</p>
              {inspectingAsset.width && inspectingAsset.height && (
                <p>
                  Dimensions: {inspectingAsset.width} × {inspectingAsset.height} px
                </p>
              )}
              {inspectingAsset.size_bytes && <p>Size: {formatBytes(inspectingAsset.size_bytes)}</p>}
              <p>Uploaded: {formatRelativeDate(inspectingAsset.created_at)}</p>
              <p>Author: {inspectingAsset.author_name || "Admin"}</p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-foreground">Alt Text</label>
              <input
                type="text"
                value={inspectingAsset.alt || ""}
                onChange={(e) =>
                  setInspectingAsset({ ...inspectingAsset, alt: e.target.value })
                }
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-foreground">Caption</label>
              <textarea
                rows={2}
                value={inspectingAsset.caption || ""}
                onChange={(e) =>
                  setInspectingAsset({ ...inspectingAsset, caption: e.target.value })
                }
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs focus:border-primary focus:outline-none resize-none"
              />
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await updateMetaFn({
                      data: {
                        companyId,
                        assetId: inspectingAsset.id,
                        alt: inspectingAsset.alt,
                        caption: inspectingAsset.caption,
                      },
                    });
                    toast.success("Updated media details.");
                    qc.invalidateQueries({ queryKey: ["media-assets", companyId] });
                  } catch (err: any) {
                    toast.error(err?.message || "Failed to update details.");
                  }
                }}
                className="w-full rounded-lg bg-primary py-2 text-xs font-semibold text-primary-foreground shadow hover:opacity-90"
              >
                Save Details
              </button>

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(
                    `${window.location.origin}${mediaProxyUrl(inspectingAsset.storage_path)}`,
                  );
                  toast.success("Media proxy URL copied to clipboard.");
                }}
                className="w-full rounded-lg border border-border bg-muted/40 py-2 text-xs font-semibold text-foreground hover:bg-muted"
              >
                Copy URL to Clipboard
              </button>

              <button
                type="button"
                onClick={() => {
                  if (confirm("Permanently delete this file?")) {
                    void executeBulkDelete([inspectingAsset.id]);
                  }
                }}
                className="w-full rounded-lg border border-destructive/30 py-2 text-xs font-semibold text-destructive hover:bg-destructive/10"
              >
                Delete File
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
