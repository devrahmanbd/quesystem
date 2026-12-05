/**
 * Media Details Modal (TODO.md step 168).
 *
 * Implements:
 * - High-resolution asset preview
 * - Interactive point-and-click Focal Point target picker (normalized [0,1] for builder backgrounds)
 * - Alt-text editing with live accessibility quality validation
 * - Caption editing
 * - Copy public proxy URL to clipboard
 * - "Replace File" pipeline (replaces storage bytes while preserving asset ID & relations)
 * - Delete with in-use reference scanning across posts and builder pages
 * - Folder assignment
 */

import React, { useState, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  updateMediaMetadata,
  updateMediaFocalPoint,
  updateMediaFileAttributes,
  moveMediaToFolder,
  checkMediaReferences,
  bulkDeleteMediaAssets,
} from "@/lib/media.functions";
import { validateAltText, determineAspectRatio } from "@/lib/media/image-processor";
import { formatBytes, mediaProxyUrl } from "./media-utils";

export interface MediaDetailsModalProps {
  isOpen: boolean;
  asset: {
    id: string;
    storage_path: string;
    mime_type?: string | null;
    size_bytes?: number | null;
    width?: number | null;
    height?: number | null;
    alt?: string | null;
    caption?: string | null;
    folder_id?: string | null;
    focal_point?: { x: number; y: number } | null;
    created_at?: string | null;
    author_name?: string | null;
    attached_to?: { type: "post" | "page"; id: string; title: string; slug: string } | null;
  } | null;
  companyId: string;
  folders?: Array<{ id: string; name: string }>;
  onClose: () => void;
  onDeleted?: () => void;
}

export function MediaDetailsModal({
  isOpen,
  asset,
  companyId,
  folders = [],
  onClose,
  onDeleted,
}: MediaDetailsModalProps) {
  // Hooks must run unconditionally: the inner component mounts only when the
  // modal is open with an asset, so its hook state resets on each open
  // exactly as the previous early return did.
  if (!isOpen || !asset) return null;
  return (
    <MediaDetailsModalInner
      asset={asset}
      companyId={companyId}
      folders={folders}
      onClose={onClose}
      onDeleted={onDeleted}
    />
  );
}

function MediaDetailsModalInner({
  asset,
  companyId,
  folders = [],
  onClose,
  onDeleted,
}: {
  asset: NonNullable<MediaDetailsModalProps["asset"]>;
  companyId: string;
  folders?: Array<{ id: string; name: string }>;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Server functions
  const updateMetaFn = useServerFn(updateMediaMetadata);
  const updateFocalPointFn = useServerFn(updateMediaFocalPoint);
  const updateFileAttrsFn = useServerFn(updateMediaFileAttributes);
  const moveFolderFn = useServerFn(moveMediaToFolder);
  const checkReferencesFn = useServerFn(checkMediaReferences);
  const deleteFn = useServerFn(bulkDeleteMediaAssets);

  // Local state
  const [alt, setAlt] = useState(asset.alt || "");
  const [caption, setCaption] = useState(asset.caption || "");
  const [focalPoint, setFocalPoint] = useState<{ x: number; y: number } | null>(
    asset.focal_point || { x: 0.5, y: 0.5 },
  );
  const [selectedFolderId, setSelectedFolderId] = useState<string>(asset.folder_id || "none");
  const [isSaving, setIsSaving] = useState(false);
  const [isReplacing, setIsReplacing] = useState(false);

  // Delete reference warning modal state
  const [warningData, setWarningData] = useState<{
    inUse: Array<{ title: string; storagePath: string }>;
  } | null>(null);
  const [armedConfirmDelete, setArmedConfirmDelete] = useState(false);

  const isImage =
    asset.mime_type?.startsWith("image/") ||
    asset.storage_path.match(/\.(png|jpe?g|webp|svg|gif)$/i);
  const isPdf = asset.mime_type === "application/pdf" || asset.storage_path.endsWith(".pdf");

  const altCheck = validateAltText(alt);
  const aspectInfo =
    asset.width && asset.height ? determineAspectRatio(asset.width, asset.height) : null;

  // Handle Focal Point click
  const handleImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const normX = Math.max(0, Math.min(1, Math.round((clickX / rect.width) * 100) / 100));
    const normY = Math.max(0, Math.min(1, Math.round((clickY / rect.height) * 100) / 100));

    setFocalPoint({ x: normX, y: normY });
  };

  // Save changes
  const handleSave = async () => {
    setIsSaving(true);
    try {
      await updateMetaFn({
        data: {
          companyId,
          assetId: asset.id,
          alt,
          caption,
        },
      });

      if (isImage && focalPoint) {
        await updateFocalPointFn({
          data: {
            companyId,
            assetId: asset.id,
            focalPoint,
          },
        });
      }

      if (selectedFolderId !== (asset.folder_id || "none")) {
        await moveFolderFn({
          data: {
            companyId,
            assetIds: [asset.id],
            folderId: selectedFolderId === "none" ? null : selectedFolderId,
          },
        });
      }

      qc.invalidateQueries({ queryKey: ["media-assets", companyId] });
      qc.invalidateQueries({ queryKey: ["media-folders", companyId] });
      toast.success("Media details updated successfully.");
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save details.");
    } finally {
      setIsSaving(false);
    }
  };

  // Replace file action (preserves asset ID & relations)
  const handleReplaceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsReplacing(true);
    try {
      // 1. Upload to existing storage_path with upsert = true
      const { error: uploadError } = await supabase.storage
        .from("media")
        .upload(asset.storage_path, file, {
          upsert: true,
          contentType: file.type || undefined,
        });
      if (uploadError) throw uploadError;

      // 2. Measure dimensions if image
      let width: number | undefined;
      let height: number | undefined;
      if (file.type.startsWith("image/")) {
        const url = URL.createObjectURL(file);
        const img = new Image();
        await new Promise((resolve) => {
          img.onload = () => {
            URL.revokeObjectURL(url);
            width = img.naturalWidth;
            height = img.naturalHeight;
            resolve(null);
          };
          img.onerror = () => resolve(null);
          img.src = url;
        });
      }

      // 3. Update DB attributes
      await updateFileAttrsFn({
        data: {
          companyId,
          assetId: asset.id,
          sizeBytes: file.size,
          mimeType: file.type || undefined,
          width,
          height,
        },
      });

      qc.invalidateQueries({ queryKey: ["media-assets", companyId] });
      toast.success(
        "File replaced successfully. Existing links and post references are preserved.",
      );
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to replace file.");
    } finally {
      setIsReplacing(false);
    }
  };

  // Check references and trigger delete
  const handleDeleteCheck = async () => {
    try {
      const res = await checkReferencesFn({
        data: {
          companyId,
          assetIds: [asset.id],
        },
      });

      if (res.inUse && res.inUse.length > 0) {
        setWarningData({ inUse: res.inUse });
        setArmedConfirmDelete(false);
      } else {
        if (confirm("Permanently delete this media file? This action cannot be undone.")) {
          await executeDelete();
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reference verification failed.");
    }
  };

  const executeDelete = async () => {
    try {
      await deleteFn({
        data: {
          companyId,
          assetIds: [asset.id],
        },
      });
      toast.success("Media file deleted permanently.");
      setWarningData(null);
      qc.invalidateQueries({ queryKey: ["media-assets", companyId] });
      qc.invalidateQueries({ queryKey: ["media-folders", companyId] });
      onDeleted?.();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Deletion failed.");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-details-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="flex h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden text-foreground">
        {/* Header */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-6">
          <div className="flex items-center gap-2">
            <h2 id="media-details-title" className="font-display text-base font-bold">
              Media File Details
            </h2>
            <span className="rounded bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
              {asset.mime_type || "file"}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Content Body (2 Columns) */}
        <div className="flex flex-1 flex-col md:flex-row overflow-hidden">
          {/* Left Column: Media Preview & Focal Point Reticle */}
          <div className="flex flex-1 flex-col p-6 overflow-y-auto space-y-4 border-b md:border-b-0 md:border-r border-border bg-muted/10">
            {/* Image / Preview Container */}
            <div className="relative flex aspect-video w-full items-center justify-center rounded-xl border border-border bg-black/50 overflow-hidden select-none">
              {isPdf ? (
                <div className="flex flex-col items-center justify-center p-6 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary font-mono text-xl font-bold">
                    PDF
                  </div>
                  <p className="mt-3 text-xs font-semibold text-foreground truncate max-w-xs">
                    {asset.storage_path.split("/").pop()}
                  </p>
                  <p className="text-[10px] text-muted-foreground font-mono mt-1">
                    {formatBytes(asset.size_bytes)}
                  </p>
                </div>
              ) : (
                <div className="relative h-full w-full flex items-center justify-center">
                  <img
                    src={mediaProxyUrl(asset.storage_path)}
                    alt={asset.alt || ""}
                    onClick={handleImageClick}
                    className="h-full w-full object-contain cursor-crosshair"
                    title="Click anywhere to adjust background focal point"
                  />

                  {/* Focal point reticle */}
                  {focalPoint && (
                    <div
                      style={{
                        left: `${focalPoint.x * 100}%`,
                        top: `${focalPoint.y * 100}%`,
                      }}
                      className="pointer-events-none absolute -ml-3.5 -mt-3.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-primary bg-primary/20 text-primary shadow-lg backdrop-blur-xs transition-all duration-150"
                    >
                      <div className="h-1.5 w-1.5 rounded-full bg-primary animate-ping" />
                      <div className="absolute h-1.5 w-1.5 rounded-full bg-primary" />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Focal Point Guidance & Controls */}
            {isImage && (
              <div className="flex items-center justify-between rounded-lg border border-border bg-card p-2.5 text-xs">
                <div className="space-y-0.5">
                  <p className="font-semibold text-foreground text-[11px]">
                    Background Focal Point:{" "}
                    <span className="font-mono text-primary">
                      {focalPoint
                        ? `X: ${Math.round(focalPoint.x * 100)}%, Y: ${Math.round(focalPoint.y * 100)}%`
                        : "Center"}
                    </span>
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    Click image above to set crop anchor for visual builder backgrounds.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setFocalPoint({ x: 0.5, y: 0.5 })}
                  className="rounded bg-muted px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted/80 shrink-0 ml-2"
                >
                  Reset Center
                </button>
              </div>
            )}

            {/* File Info Meta */}
            <div className="rounded-xl border border-border bg-card p-3.5 text-xs space-y-1.5 font-mono text-muted-foreground">
              <div className="flex justify-between">
                <span>Filename:</span>
                <span className="text-foreground font-medium truncate max-w-[200px]">
                  {asset.storage_path.split("/").pop()}
                </span>
              </div>
              {asset.width && asset.height && (
                <div className="flex justify-between">
                  <span>Dimensions:</span>
                  <span className="text-foreground">
                    {asset.width} × {asset.height} px {aspectInfo && `(${aspectInfo.label})`}
                  </span>
                </div>
              )}
              {asset.size_bytes && (
                <div className="flex justify-between">
                  <span>File Size:</span>
                  <span className="text-foreground">{formatBytes(asset.size_bytes)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Uploaded By:</span>
                <span className="text-foreground">{asset.author_name || "Admin"}</span>
              </div>
              {asset.attached_to && (
                <div className="flex justify-between">
                  <span>Attached To:</span>
                  <span className="text-primary hover:underline cursor-pointer truncate max-w-[200px]">
                    {asset.attached_to.title}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Metadata Form & Actions */}
          <div className="w-full md:w-96 flex flex-col p-6 overflow-y-auto space-y-4">
            {/* Alt Text with Quality Badge */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">
                  Alternative Text (Alt)
                </label>
                <span
                  className={`rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                    altCheck.score === "good"
                      ? "bg-emerald-500/10 text-emerald-400"
                      : altCheck.score === "poor"
                        ? "bg-amber-500/10 text-amber-400"
                        : "bg-rose-500/10 text-rose-400"
                  }`}
                >
                  {altCheck.score}
                </span>
              </div>
              <input
                type="text"
                value={alt}
                onChange={(e) => setAlt(e.target.value)}
                placeholder="Describe image purpose for screen readers…"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              />
              <p className="text-[10px] text-muted-foreground leading-tight">{altCheck.message}</p>
            </div>

            {/* Caption */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Caption</label>
              <textarea
                rows={2}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Visible caption underneath image…"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none resize-none"
              />
            </div>

            {/* Folder Assignment */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Folder / Collection</label>
              <select
                value={selectedFolderId}
                onChange={(e) => setSelectedFolderId(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="none">No folder (Unorganized)</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    📁 {f.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Quick Action Buttons */}
            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="w-full rounded-lg bg-primary py-2 text-xs font-semibold text-primary-foreground shadow hover:opacity-90 disabled:opacity-50 transition-all"
              >
                {isSaving ? "Saving…" : "Save Details"}
              </button>

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(
                    `${window.location.origin}${mediaProxyUrl(asset.storage_path)}`,
                  );
                  toast.success("Public CDN proxy URL copied to clipboard.");
                }}
                className="w-full rounded-lg border border-border bg-muted/40 py-2 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
              >
                Copy Public URL
              </button>

              {/* Replace File Button */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isReplacing}
                className="w-full rounded-lg border border-border bg-muted/20 py-2 text-xs font-semibold text-foreground hover:bg-muted transition-colors disabled:opacity-50"
              >
                {isReplacing ? "Replacing file…" : "Replace File (Keep ID & URLs)"}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={handleReplaceFile}
              />

              <button
                type="button"
                onClick={handleDeleteCheck}
                className="w-full rounded-lg border border-destructive/30 py-2 text-xs font-semibold text-destructive hover:bg-destructive/10 transition-colors"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bulk Delete Reference Warning Modal */}
      {warningData && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div className="flex w-full max-w-md flex-col rounded-2xl border border-destructive/30 bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-destructive">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-destructive/10 font-bold">
                ⚠️
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-foreground">
                  Active Reference Warning
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  This file is actively used on your website or published blog posts.
                </p>
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-xs">
              <p className="font-semibold text-destructive">Used in:</p>
              <ul className="list-disc pl-5 space-y-1 text-foreground text-[11px]">
                {warningData.inUse.map((item, idx) => (
                  <li key={idx}>{item.title}</li>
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
                I understand deleting this file will cause broken images on published surfaces.
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setWarningData(null)}
                className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!armedConfirmDelete}
                onClick={executeDelete}
                className="rounded-lg bg-destructive px-4 py-2 text-xs font-semibold text-destructive-foreground shadow hover:opacity-90 disabled:opacity-40"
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
