/**
 * Media Folders Bar & Organization Strip (TODO.md step 167).
 *
 * Implements:
 * - Folder-scoped browsing tabs (All media, Unorganized, + tenant folders with item counts)
 * - Create new folder dialog
 * - Rename and delete folder actions
 * - Move selected items to folder action
 */

import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  createMediaFolder,
  renameMediaFolder,
  deleteMediaFolder,
  moveMediaToFolder,
} from "@/lib/media.functions";

export interface MediaFolderItem {
  id: string;
  name: string;
  parent_id?: string | null;
  itemCount: number;
}

export interface MediaFoldersBarProps {
  companyId: string;
  folders: MediaFolderItem[];
  selectedFolderId: string | null | "all";
  onSelectFolder: (folderId: string | null | "all") => void;
  unorganizedCount: number;
  totalCount: number;
  selectedAssetIds?: string[];
  onMoved?: () => void;
}

export function MediaFoldersBar({
  companyId,
  folders,
  selectedFolderId,
  onSelectFolder,
  unorganizedCount,
  totalCount,
  selectedAssetIds = [],
  onMoved,
}: MediaFoldersBarProps) {
  const qc = useQueryClient();

  const createFolderFn = useServerFn(createMediaFolder);
  const renameFolderFn = useServerFn(renameMediaFolder);
  const deleteFolderFn = useServerFn(deleteMediaFolder);
  const moveMediaFn = useServerFn(moveMediaToFolder);

  const [isCreating, setIsCreating] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [editingFolder, setEditingFolder] = useState<MediaFolderItem | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    try {
      await createFolderFn({
        data: {
          companyId,
          name: newFolderName.trim(),
        },
      });
      toast.success(`Folder "${newFolderName.trim()}" created.`);
      setNewFolderName("");
      setIsCreating(false);
      qc.invalidateQueries({ queryKey: ["media-folders", companyId] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create folder.");
    }
  };

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFolder || !renameValue.trim()) return;
    try {
      await renameFolderFn({
        data: {
          companyId,
          folderId: editingFolder.id,
          name: renameValue.trim(),
        },
      });
      toast.success("Folder renamed.");
      setEditingFolder(null);
      qc.invalidateQueries({ queryKey: ["media-folders", companyId] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to rename folder.");
    }
  };

  const handleDelete = async (folder: MediaFolderItem) => {
    if (
      !confirm(
        `Delete folder "${folder.name}"? Contained media files will be moved to Unorganized.`,
      )
    ) {
      return;
    }
    try {
      await deleteFolderFn({
        data: {
          companyId,
          folderId: folder.id,
        },
      });
      toast.success(`Folder "${folder.name}" deleted.`);
      if (selectedFolderId === folder.id) onSelectFolder("all");
      qc.invalidateQueries({ queryKey: ["media-folders", companyId] });
      qc.invalidateQueries({ queryKey: ["media-assets", companyId] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete folder.");
    }
  };

  const handleMoveSelected = async (targetFolderId: string | null) => {
    if (selectedAssetIds.length === 0) return;
    try {
      await moveMediaFn({
        data: {
          companyId,
          assetIds: selectedAssetIds,
          folderId: targetFolderId,
        },
      });
      toast.success(`Moved ${selectedAssetIds.length} item(s).`);
      qc.invalidateQueries({ queryKey: ["media-folders", companyId] });
      qc.invalidateQueries({ queryKey: ["media-assets", companyId] });
      onMoved?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to move media.");
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border bg-card/60 p-2 text-xs">
      {/* Folder Category Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onSelectFolder("all")}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-all ${
            selectedFolderId === "all"
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <span>All Media</span>
          <span className="font-mono text-[10px] opacity-80">({totalCount})</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectFolder(null)}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-all ${
            selectedFolderId === null
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <span>Unorganized</span>
          <span className="font-mono text-[10px] opacity-80">({unorganizedCount})</span>
        </button>

        {folders.map((f) => {
          const isSelected = selectedFolderId === f.id;
          return (
            <div key={f.id} className="group relative flex items-center">
              <button
                type="button"
                onClick={() => onSelectFolder(f.id)}
                className={`flex items-center gap-1.5 rounded-lg pl-3 pr-2 py-1.5 font-medium transition-all ${
                  isSelected
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <span>📁 {f.name}</span>
                <span className="font-mono text-[10px] opacity-80">({f.itemCount})</span>
              </button>

              {/* Folder quick actions dropdown / button */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditingFolder(f);
                  setRenameValue(f.name);
                }}
                title="Rename folder"
                className={`p-1 opacity-0 group-hover:opacity-100 hover:text-primary transition-opacity ${
                  isSelected ? "text-primary-foreground" : "text-muted-foreground"
                }`}
              >
                ✎
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleDelete(f);
                }}
                title="Delete folder"
                className={`p-1 opacity-0 group-hover:opacity-100 hover:text-destructive transition-opacity ${
                  isSelected ? "text-primary-foreground" : "text-muted-foreground"
                }`}
              >
                ✕
              </button>
            </div>
          );
        })}

        {/* Add Folder Button */}
        <button
          type="button"
          onClick={() => setIsCreating(true)}
          className="flex items-center gap-1 rounded-lg border border-dashed border-border px-2.5 py-1.5 text-muted-foreground hover:border-primary hover:text-primary transition-colors"
        >
          <span>+ New Folder</span>
        </button>
      </div>

      {/* Move Selected Items Dropdown */}
      {selectedAssetIds.length > 0 && (
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground">
            Move {selectedAssetIds.length} to:
          </span>
          <select
            onChange={(e) => {
              const val = e.target.value;
              void handleMoveSelected(val === "unorganized" ? null : val);
              e.target.value = "";
            }}
            defaultValue=""
            className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="" disabled>
              Select destination…
            </option>
            <option value="unorganized">📁 Unorganized</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                📁 {f.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Create Folder Modal */}
      {isCreating && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleCreate}
            className="flex w-full max-w-sm flex-col rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4 text-foreground"
          >
            <h3 className="font-display text-sm font-bold">Create Media Folder</h3>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Folder Name</label>
              <input
                type="text"
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="e.g. Blog Graphics, Provider Portraits…"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs focus:border-primary focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow hover:opacity-90"
              >
                Create Folder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Folder Modal */}
      {editingFolder && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleRename}
            className="flex w-full max-w-sm flex-col rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4 text-foreground"
          >
            <h3 className="font-display text-sm font-bold">Rename Folder</h3>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Folder Name</label>
              <input
                type="text"
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs focus:border-primary focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingFolder(null)}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow hover:opacity-90"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
