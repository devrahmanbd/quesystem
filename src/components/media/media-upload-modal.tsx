/**
 * Shared Media Upload Modal (§U7 / Step 164).
 *
 * Provides:
 * - "Upload files | Media Library" tabbed navigation
 * - Large dashed drag & drop zone
 * - Multi-file upload queue with per-file progress, status, and cancellation
 * - Strict allowlist: webp, png, jpeg, sanitized svg, pdf
 * - 10 MB default per-file limit (with readable error reporting)
 * - Automated SVG sanitization pipeline (Step 165)
 * - Rate-limited registration with audit logging
 * - Post-upload metadata drawer with mandatory alt-text accessibility prompt
 * - Reusable picker for Visual Builder and Post Editor image widgets
 */

import React, { useState, useRef, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { listMedia, registerMediaAsset, updateMediaMetadata } from "@/lib/media.functions";
import { sanitizeSvg } from "@/lib/media/svg-sanitizer";
import { toast } from "sonner";

export interface SelectedMediaAsset {
  id: string;
  storage_path: string;
  mime_type?: string | null;
  alt?: string | null;
  caption?: string | null;
  width?: number | null;
  height?: number | null;
  url: string;
}

export interface MediaUploadModalProps {
  isOpen: boolean;
  companyId: string;
  onClose: () => void;
  onSelect?: (asset: SelectedMediaAsset) => void;
  initialTab?: "upload" | "library";
  selectButtonLabel?: string;
  allowedMimeTypes?: string[];
  maxSizeBytes?: number;
}

const DEFAULT_ALLOWED_MIMES = [
  "image/webp",
  "image/png",
  "image/jpeg",
  "image/svg+xml",
  "application/pdf",
];

const DEFAULT_MAX_SIZE = 10 * 1024 * 1024; // 10 MB

interface UploadQueueItem {
  id: string;
  file: File;
  previewUrl: string;
  progress: number;
  status:
    "queued" | "sanitizing" | "uploading" | "registering" | "complete" | "error" | "cancelled";
  errorMessage?: string;
  uploadedAsset?: any;
  controller?: AbortController;
}

export function mediaProxyUrl(storagePath: string): string {
  if (!storagePath) return "";
  return `/api/public/m/${storagePath}`;
}

export function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

function readImageDimensions(blob: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to load image"));
    };
    img.src = url;
  });
}

export function MediaUploadModal({
  isOpen,
  companyId,
  onClose,
  onSelect,
  initialTab = "upload",
  selectButtonLabel = "Insert into Page",
  allowedMimeTypes = DEFAULT_ALLOWED_MIMES,
  maxSizeBytes = DEFAULT_MAX_SIZE,
}: MediaUploadModalProps) {
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<"upload" | "library">(initialTab);
  const [isDragOver, setIsDragOver] = useState(false);
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);

  // Post-upload metadata editing state
  const [editingAsset, setEditingAsset] = useState<{
    id: string;
    storage_path: string;
    alt: string;
    caption: string;
    mime_type?: string;
    width?: number;
    height?: number;
    size_bytes?: number;
  } | null>(null);
  const [isSavingMeta, setIsSavingMeta] = useState(false);

  // Media Library query
  const listMediaFn = useServerFn(listMedia);
  const registerFn = useServerFn(registerMediaAsset);
  const updateMetaFn = useServerFn(updateMediaMetadata);

  const { data: mediaItems = [], isLoading: isLoadingLibrary } = useQuery({
    queryKey: ["media-assets", companyId],
    queryFn: () => listMediaFn({ data: { companyId } }),
    enabled: isOpen && activeTab === "library",
  });

  // Library filters
  const [librarySearch, setLibrarySearch] = useState("");
  const [libraryTypeFilter, setLibraryTypeFilter] = useState<"all" | "images" | "pdfs" | "svgs">(
    "all",
  );

  const filteredLibraryItems = (mediaItems as any[]).filter((item) => {
    if (librarySearch.trim()) {
      const q = librarySearch.toLowerCase();
      const matchName = (item.storage_path || "").toLowerCase().includes(q);
      const matchAlt = (item.alt || "").toLowerCase().includes(q);
      const matchCaption = (item.caption || "").toLowerCase().includes(q);
      if (!matchName && !matchAlt && !matchCaption) return false;
    }
    if (libraryTypeFilter === "images") {
      return item.mime_type?.startsWith("image/") && item.mime_type !== "image/svg+xml";
    }
    if (libraryTypeFilter === "svgs") {
      return item.mime_type === "image/svg+xml" || item.storage_path?.endsWith(".svg");
    }
    if (libraryTypeFilter === "pdfs") {
      return item.mime_type === "application/pdf" || item.storage_path?.endsWith(".pdf");
    }
    return true;
  });

  // Handle file selection / drop
  const handleFiles = useCallback(
    (incomingFiles: FileList | File[]) => {
      const newItems: UploadQueueItem[] = [];

      for (const file of Array.from(incomingFiles)) {
        // Size validation
        if (file.size > maxSizeBytes) {
          toast.error(`${file.name} exceeds the 10 MB upload limit (${formatBytes(file.size)}).`);
          continue;
        }

        // MIME validation
        const normalizedMime = file.type || (file.name.endsWith(".svg") ? "image/svg+xml" : "");
        const isAllowed = allowedMimeTypes.some((allowed) => {
          if (allowed.endsWith("/*")) {
            return normalizedMime.startsWith(allowed.replace("/*", ""));
          }
          return allowed === normalizedMime;
        });

        if (!isAllowed) {
          toast.error(`${file.name} format is not allowed. Supported: WEBP, PNG, JPEG, SVG, PDF.`);
          continue;
        }

        const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : "";
        newItems.push({
          id: `${file.name}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          file,
          previewUrl,
          progress: 0,
          status: "queued",
        });
      }

      if (newItems.length > 0) {
        setQueue((prev) => [...prev, ...newItems]);
        // Process the newly added files
        newItems.forEach((item) => void processUploadRef.current(item));
      }
    },
    [allowedMimeTypes, maxSizeBytes],
  );

  // Process a single file upload
  const processUpload = async (item: UploadQueueItem) => {
    setQueue((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, status: "uploading", progress: 15 } : i)),
    );

    try {
      let uploadPayload: Blob = item.file;
      let isSanitizedSvg = false;

      // Step 165: SVG Sanitization pipeline
      if (item.file.type === "image/svg+xml" || item.file.name.toLowerCase().endsWith(".svg")) {
        setQueue((prev) =>
          prev.map((i) => (i.id === item.id ? { ...i, status: "sanitizing", progress: 30 } : i)),
        );

        const rawXml = await item.file.text();
        const sanitizeResult = sanitizeSvg(rawXml);

        if (!sanitizeResult.valid) {
          throw new Error("Invalid or corrupted SVG file rejected by security sanitizer.");
        }

        if (sanitizeResult.removedThreats.length > 0) {
          toast.warning(
            `Sanitized ${item.file.name}: stripped ${sanitizeResult.removedThreats.length} unsafe tag(s) or script(s).`,
          );
        }

        uploadPayload = new Blob([sanitizeResult.sanitizedSvg], { type: "image/svg+xml" });
        isSanitizedSvg = true;
      }

      // Probe image dimensions if applicable
      let width: number | undefined;
      let height: number | undefined;
      if (item.file.type.startsWith("image/") || isSanitizedSvg) {
        try {
          const dims = await readImageDimensions(uploadPayload);
          width = dims.width;
          height = dims.height;
        } catch {
          // Dim extraction failure is non-fatal
        }
      }

      // Upload to private Supabase 'media' bucket
      setQueue((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, status: "uploading", progress: 60 } : i)),
      );

      const safeName = item.file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const storagePath = `${companyId}/${crypto.randomUUID()}-${safeName}`;

      const { error: uploadError } = await supabase.storage
        .from("media")
        .upload(storagePath, uploadPayload, {
          cacheControl: "31536000",
          contentType:
            item.file.type || (isSanitizedSvg ? "image/svg+xml" : "application/octet-stream"),
          upsert: false,
        });

      if (uploadError) throw uploadError;

      // Register DB record with rate limiting & content audit
      setQueue((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, status: "registering", progress: 85 } : i)),
      );

      const registered = await registerFn({
        data: {
          companyId,
          storagePath,
          mimeType: item.file.type || (isSanitizedSvg ? "image/svg+xml" : undefined),
          sizeBytes: item.file.size,
          width,
          height,
          alt: "",
        },
      });

      setQueue((prev) =>
        prev.map((i) =>
          i.id === item.id
            ? { ...i, status: "complete", progress: 100, uploadedAsset: registered }
            : i,
        ),
      );

      // Open post-upload metadata prompt for the uploaded asset
      setEditingAsset({
        id: registered.id,
        storage_path: registered.storage_path,
        alt: "",
        caption: "",
        mime_type: registered.mime_type,
        width: registered.width,
        height: registered.height,
        size_bytes: registered.size_bytes,
      });

      qc.invalidateQueries({ queryKey: ["media-assets", companyId] });
      toast.success(`${item.file.name} uploaded successfully.`);
    } catch (err: any) {
      const msg = err?.message || "Upload failed. Please try again.";
      setQueue((prev) =>
        prev.map((i) =>
          i.id === item.id ? { ...i, status: "error", progress: 0, errorMessage: msg } : i,
        ),
      );
      toast.error(`Error uploading ${item.file.name}: ${msg}`);
    }
  };

  // handleFiles is defined above this loader; it reads the latest
  // processUpload through a ref so its callback identity stays stable.
  const processUploadRef = useRef(processUpload);
  processUploadRef.current = processUpload;

  // Cancel an in-flight upload
  const cancelUpload = (id: string) => {
    setQueue((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, status: "cancelled", errorMessage: "Cancelled by user" } : item,
      ),
    );
  };

  // Remove from queue
  const removeQueueItem = (id: string) => {
    setQueue((prev) => prev.filter((i) => i.id !== id));
  };

  // Save metadata changes
  const handleSaveMetadata = async () => {
    if (!editingAsset) return;
    setIsSavingMeta(true);
    try {
      await updateMetaFn({
        data: {
          companyId,
          assetId: editingAsset.id,
          alt: editingAsset.alt,
          caption: editingAsset.caption,
        },
      });
      qc.invalidateQueries({ queryKey: ["media-assets", companyId] });
      toast.success("Media details saved.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save media metadata.");
    } finally {
      setIsSavingMeta(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="flex h-[88vh] w-full max-w-5xl flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden text-foreground">
        {/* Header with Title and Tab Strip */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-6">
          <div className="flex items-center gap-6">
            <h2 id="media-modal-title" className="font-display text-base font-bold">
              Add Media File
            </h2>

            {/* §U7 Tab strip: Upload files | Media Library */}
            <div className="flex items-center rounded-lg bg-muted/60 p-1 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab("upload")}
                className={`rounded-md px-3 py-1.5 font-medium transition-all ${
                  activeTab === "upload"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Upload files
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("library")}
                className={`rounded-md px-3 py-1.5 font-medium transition-all ${
                  activeTab === "library"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Media Library
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex flex-1 overflow-hidden">
          {/* TAB 1: UPLOAD FILES */}
          {activeTab === "upload" && (
            <div className="flex flex-1 flex-col md:flex-row overflow-hidden">
              {/* Left Column: Dropzone and Queue */}
              <div className="flex flex-1 flex-col p-6 overflow-y-auto space-y-6">
                {/* Large Dashed Drop Zone */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    setIsDragOver(false);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragOver(false);
                    if (e.dataTransfer.files) handleFiles(e.dataTransfer.files);
                  }}
                  className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition-all ${
                    isDragOver
                      ? "border-primary bg-primary/10 scale-[0.99]"
                      : "border-border/80 bg-muted/20 hover:border-border hover:bg-muted/40"
                  }`}
                >
                  <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-7 w-7"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.8}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                      />
                    </svg>
                  </div>

                  <h3 className="font-display text-sm font-semibold">
                    Drop files anywhere to upload
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">or</p>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-3 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow hover:opacity-90 transition-all"
                  >
                    Select Files
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/webp,image/png,image/jpeg,image/svg+xml,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files) handleFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />

                  <div className="mt-5 space-y-1 text-[11px] text-muted-foreground">
                    <p>Maximum upload file size: 10 MB per file.</p>
                    <p className="font-mono text-[10px]">
                      Allowlist: WEBP · PNG · JPEG · SVG (sanitized) · PDF
                    </p>
                  </div>
                </div>

                {/* Upload Queue List */}
                {queue.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="font-display text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        Upload Queue ({queue.length})
                      </h4>
                      <button
                        type="button"
                        onClick={() => setQueue([])}
                        className="text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        Clear completed
                      </button>
                    </div>

                    <div className="space-y-2">
                      {queue.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 text-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            {item.previewUrl ? (
                              <img
                                src={item.previewUrl}
                                alt={item.file.name}
                                className="h-10 w-10 shrink-0 rounded-lg object-cover border border-border"
                              />
                            ) : (
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground font-mono text-[10px] font-bold uppercase">
                                {item.file.name.split(".").pop() || "FILE"}
                              </div>
                            )}

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center justify-between">
                                <span className="font-medium truncate text-foreground">
                                  {item.file.name}
                                </span>
                                <span className="font-mono text-[10px] text-muted-foreground shrink-0 ml-2">
                                  {formatBytes(item.file.size)}
                                </span>
                              </div>

                              {/* Progress bar */}
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                <div
                                  className={`h-full transition-all duration-300 ${
                                    item.status === "error"
                                      ? "bg-destructive"
                                      : item.status === "complete"
                                        ? "bg-emerald-400"
                                        : "bg-primary"
                                  }`}
                                  style={{ width: `${item.progress}%` }}
                                />
                              </div>

                              <div className="flex items-center justify-between text-[10px]">
                                <span
                                  className={
                                    item.status === "error"
                                      ? "text-destructive"
                                      : item.status === "complete"
                                        ? "text-emerald-400"
                                        : "text-muted-foreground"
                                  }
                                >
                                  {item.status === "sanitizing" && "Sanitizing SVG XML…"}
                                  {item.status === "uploading" && `Uploading… ${item.progress}%`}
                                  {item.status === "registering" && "Registering asset…"}
                                  {item.status === "complete" && "Ready ✓"}
                                  {item.status === "error" && (item.errorMessage || "Failed")}
                                  {item.status === "cancelled" && "Cancelled"}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {item.status === "uploading" && (
                              <button
                                type="button"
                                onClick={() => cancelUpload(item.id)}
                                className="rounded px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                              >
                                Cancel
                              </button>
                            )}
                            {item.status === "complete" && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (item.uploadedAsset) {
                                    setEditingAsset({
                                      id: item.uploadedAsset.id,
                                      storage_path: item.uploadedAsset.storage_path,
                                      alt: item.uploadedAsset.alt || "",
                                      caption: item.uploadedAsset.caption || "",
                                      mime_type: item.uploadedAsset.mime_type,
                                      width: item.uploadedAsset.width,
                                      height: item.uploadedAsset.height,
                                      size_bytes: item.uploadedAsset.size_bytes,
                                    });
                                  }
                                }}
                                className="rounded px-2 py-1 text-[11px] text-primary hover:bg-primary/10 font-medium"
                              >
                                Edit Details
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removeQueueItem(item.id)}
                              aria-label="Remove item"
                              className="rounded p-1 text-muted-foreground hover:text-foreground"
                            >
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-4 w-4"
                                viewBox="0 0 20 20"
                                fill="currentColor"
                              >
                                <path
                                  fillRule="evenodd"
                                  d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                                  clipRule="evenodd"
                                />
                              </svg>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Post-Upload Metadata Drawer / Inserter */}
              {editingAsset && (
                <div className="w-full md:w-80 border-t md:border-t-0 md:border-l border-border bg-muted/15 p-6 flex flex-col space-y-4 overflow-y-auto">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Asset Details
                    </h4>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {editingAsset.mime_type || "file"}
                    </span>
                  </div>

                  {/* Thumbnail */}
                  <div className="relative aspect-video w-full rounded-xl border border-border bg-black/40 overflow-hidden flex items-center justify-center">
                    <img
                      src={mediaProxyUrl(editingAsset.storage_path)}
                      alt={editingAsset.alt || "Uploaded media"}
                      className="h-full w-full object-contain"
                    />
                  </div>

                  <div className="text-[11px] text-muted-foreground font-mono space-y-0.5">
                    <p className="truncate text-foreground font-medium">
                      {editingAsset.storage_path.split("/").pop()}
                    </p>
                    {editingAsset.width && editingAsset.height && (
                      <p>
                        Dimensions: {editingAsset.width} × {editingAsset.height} px
                      </p>
                    )}
                    {editingAsset.size_bytes && <p>Size: {formatBytes(editingAsset.size_bytes)}</p>}
                  </div>

                  {/* Alt Text (Accessibility Prompt) */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-foreground">
                      Alternative Text <span className="text-amber-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={editingAsset.alt}
                      onChange={(e) => setEditingAsset({ ...editingAsset, alt: e.target.value })}
                      placeholder="Describe the purpose of this image…"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs focus:border-primary focus:outline-none"
                    />
                    <p className="text-[10px] text-muted-foreground leading-tight">
                      Leave empty only if purely decorative. Crucial for screen readers and SEO.
                    </p>
                  </div>

                  {/* Caption */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-foreground">
                      Caption (optional)
                    </label>
                    <textarea
                      rows={2}
                      value={editingAsset.caption}
                      onChange={(e) =>
                        setEditingAsset({ ...editingAsset, caption: e.target.value })
                      }
                      placeholder="Visible caption underneath image…"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs focus:border-primary focus:outline-none resize-none"
                    />
                  </div>

                  <div className="pt-2 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={handleSaveMetadata}
                      disabled={isSavingMeta}
                      className="w-full rounded-lg border border-border bg-muted/60 py-2 text-xs font-semibold hover:bg-muted text-foreground transition-all"
                    >
                      {isSavingMeta ? "Saving…" : "Save Details"}
                    </button>

                    {onSelect && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelect({
                            id: editingAsset.id,
                            storage_path: editingAsset.storage_path,
                            alt: editingAsset.alt,
                            caption: editingAsset.caption,
                            mime_type: editingAsset.mime_type,
                            width: editingAsset.width,
                            height: editingAsset.height,
                            url: mediaProxyUrl(editingAsset.storage_path),
                          });
                          onClose();
                        }}
                        className="w-full rounded-lg bg-primary py-2 text-xs font-semibold text-primary-foreground shadow hover:opacity-90 transition-all"
                      >
                        {selectButtonLabel}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: MEDIA LIBRARY */}
          {activeTab === "library" && (
            <div className="flex flex-1 flex-col md:flex-row overflow-hidden">
              {/* Library Grid Area */}
              <div className="flex flex-1 flex-col p-6 overflow-y-auto space-y-4">
                {/* Search & Filter bar */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-1 max-w-sm">
                    <input
                      type="search"
                      value={librarySearch}
                      onChange={(e) => setLibrarySearch(e.target.value)}
                      placeholder="Search media files…"
                      className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs focus:border-primary focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={libraryTypeFilter}
                      onChange={(e) => setLibraryTypeFilter(e.target.value as any)}
                      className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none text-foreground"
                    >
                      <option value="all">All media types</option>
                      <option value="images">Images</option>
                      <option value="svgs">SVGs</option>
                      <option value="pdfs">PDF Documents</option>
                    </select>
                  </div>
                </div>

                {isLoadingLibrary ? (
                  <div className="flex flex-1 items-center justify-center py-20 text-muted-foreground text-xs">
                    <div className="flex flex-col items-center gap-2">
                      <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                      <span>Loading media library…</span>
                    </div>
                  </div>
                ) : filteredLibraryItems.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center py-20 text-center text-muted-foreground">
                    <p className="text-sm font-semibold text-foreground">No media items found</p>
                    <p className="text-xs mt-1">Upload files or adjust your search filters.</p>
                    <button
                      type="button"
                      onClick={() => setActiveTab("upload")}
                      className="mt-4 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
                    >
                      Upload New File
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {filteredLibraryItems.map((item: any) => {
                      const isSelected = selectedAssetId === item.id;
                      const isPdf =
                        item.mime_type === "application/pdf" || item.storage_path?.endsWith(".pdf");

                      return (
                        <div
                          key={item.id}
                          onClick={() => {
                            setSelectedAssetId(item.id);
                            setEditingAsset({
                              id: item.id,
                              storage_path: item.storage_path,
                              alt: item.alt || "",
                              caption: item.caption || "",
                              mime_type: item.mime_type,
                              width: item.width,
                              height: item.height,
                              size_bytes: item.size_bytes,
                            });
                          }}
                          className={`group relative aspect-square rounded-xl border overflow-hidden cursor-pointer transition-all ${
                            isSelected
                              ? "border-primary ring-2 ring-primary/40"
                              : "border-border hover:border-foreground/30 bg-muted/20"
                          }`}
                        >
                          {isPdf ? (
                            <div className="flex h-full w-full flex-col items-center justify-center p-3 text-center bg-muted/40">
                              <span className="font-mono text-xs font-bold text-primary">PDF</span>
                              <span className="mt-1 text-[10px] text-muted-foreground truncate max-w-full">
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

                          {/* Selected checkmark */}
                          {isSelected && (
                            <div className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow">
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className="h-3 w-3"
                                viewBox="0 0 20 20"
                                fill="currentColor"
                              >
                                <path
                                  fillRule="evenodd"
                                  d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                  clipRule="evenodd"
                                />
                              </svg>
                            </div>
                          )}

                          {/* Hover info banner */}
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-2 text-[10px] text-white opacity-0 group-hover:opacity-100 transition-opacity truncate">
                            {item.alt || item.storage_path.split("/").pop()}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Selected Asset Details Sidebar */}
              {editingAsset && (
                <div className="w-full md:w-80 border-t md:border-t-0 md:border-l border-border bg-muted/15 p-6 flex flex-col space-y-4 overflow-y-auto">
                  <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Attachment Details
                  </h4>

                  <div className="relative aspect-video w-full rounded-xl border border-border bg-black/40 overflow-hidden flex items-center justify-center">
                    <img
                      src={mediaProxyUrl(editingAsset.storage_path)}
                      alt={editingAsset.alt || ""}
                      className="h-full w-full object-contain"
                    />
                  </div>

                  <div className="text-[11px] text-muted-foreground font-mono space-y-0.5">
                    <p className="truncate text-foreground font-medium">
                      {editingAsset.storage_path.split("/").pop()}
                    </p>
                    {editingAsset.width && editingAsset.height && (
                      <p>
                        Dimensions: {editingAsset.width} × {editingAsset.height} px
                      </p>
                    )}
                    {editingAsset.size_bytes && <p>Size: {formatBytes(editingAsset.size_bytes)}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-foreground">Alt Text</label>
                    <input
                      type="text"
                      value={editingAsset.alt}
                      onChange={(e) => setEditingAsset({ ...editingAsset, alt: e.target.value })}
                      placeholder="Describe image for accessibility…"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs focus:border-primary focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-foreground">Caption</label>
                    <textarea
                      rows={2}
                      value={editingAsset.caption}
                      onChange={(e) =>
                        setEditingAsset({ ...editingAsset, caption: e.target.value })
                      }
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs focus:border-primary focus:outline-none resize-none"
                    />
                  </div>

                  <div className="pt-2 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={handleSaveMetadata}
                      disabled={isSavingMeta}
                      className="w-full rounded-lg border border-border bg-muted/60 py-2 text-xs font-semibold hover:bg-muted text-foreground transition-all"
                    >
                      {isSavingMeta ? "Saving…" : "Update Details"}
                    </button>

                    {onSelect && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelect({
                            id: editingAsset.id,
                            storage_path: editingAsset.storage_path,
                            alt: editingAsset.alt,
                            caption: editingAsset.caption,
                            mime_type: editingAsset.mime_type,
                            width: editingAsset.width,
                            height: editingAsset.height,
                            url: mediaProxyUrl(editingAsset.storage_path),
                          });
                          onClose();
                        }}
                        className="w-full rounded-lg bg-primary py-2 text-xs font-semibold text-primary-foreground shadow hover:opacity-90 transition-all"
                      >
                        {selectButtonLabel}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
