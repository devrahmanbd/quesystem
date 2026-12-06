import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listMedia } from "@/lib/media.functions";
import { isSafeUrl } from "@/lib/editor/paste-sanitizer";

export interface ImageInsertData {
  src: string;
  alt: string;
  caption?: string;
  alignment: "left" | "center" | "right" | "full";
  size: "thumbnail" | "medium" | "large" | "full";
}

/**
 * Item the dialog reads from the media list. listMedia returns snake_case
 * rows (no publicUrl/storagePath) — the camelCase fields are legacy reads
 * kept verbatim; they are always undefined today.
 */
type ImageDialogMediaItem = {
  id: string;
  alt?: string | null;
  caption?: string | null;
  publicUrl?: string;
  storagePath?: string;
};

export interface ImageDialogProps {
  isOpen: boolean;
  companyId: string;
  onInsert: (data: ImageInsertData) => void;
  onClose: () => void;
}

export function ImageDialog({ isOpen, companyId, onInsert, onClose }: ImageDialogProps) {
  const [activeTab, setActiveTab] = useState<"library" | "url">("library");
  const [src, setSrc] = useState("");
  const [alt, setAlt] = useState("");
  const [caption, setCaption] = useState("");
  const [alignment, setAlignment] = useState<ImageInsertData["alignment"]>("center");
  const [size, setSize] = useState<ImageInsertData["size"]>("large");
  const [error, setError] = useState<string | null>(null);

  const listMediaFn = useServerFn(listMedia);
  const { data: mediaData, isLoading } = useQuery({
    queryKey: ["media-assets", companyId],
    queryFn: () => listMediaFn({ data: { companyId } }),
    enabled: isOpen && activeTab === "library",
  });

  if (!isOpen) return null;

  const handleSelectMedia = (asset: ImageDialogMediaItem) => {
    // Legacy camelCase fields are always undefined today (listMedia returns
    // snake_case rows); the cast keeps this call verbatim — src is set to
    // undefined exactly as the old `any` code did.
    setSrc((asset.publicUrl || asset.storagePath) as string);
    if (!alt && asset.alt) setAlt(asset.alt);
    if (!caption && asset.caption) setCaption(asset.caption);
    setError(null);
  };

  const handleInsert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!src.trim()) {
      setError("Please select or enter an image URL.");
      return;
    }
    if (!alt.trim()) {
      setError("Alt text is required for accessibility and SEO.");
      return;
    }

    if (!isSafeUrl(src) && !src.startsWith("data:image/")) {
      setError("Invalid or unsafe image source.");
      return;
    }

    onInsert({
      src: src.trim(),
      alt: alt.trim(),
      caption: caption.trim() || undefined,
      alignment,
      size,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-xl border border-border bg-card p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h2 className="font-display text-base font-bold text-foreground">Insert Image</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            ✕
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex gap-2 border-b border-border">
          <button
            type="button"
            onClick={() => setActiveTab("library")}
            className={`px-3 py-1.5 text-xs font-medium border-b-2 transition-colors ${
              activeTab === "library"
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Media Library
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("url")}
            className={`px-3 py-1.5 text-xs font-medium border-b-2 transition-colors ${
              activeTab === "url"
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Web URL
          </button>
        </div>

        {error && (
          <div className="rounded bg-destructive/10 p-2 text-xs text-destructive">{error}</div>
        )}

        <form onSubmit={handleInsert} className="space-y-4">
          {activeTab === "library" ? (
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                Choose from workspace media
              </label>
              <div className="grid grid-cols-4 gap-2 max-h-48 overflow-y-auto rounded border border-border bg-muted/20 p-2">
                {isLoading ? (
                  <div className="col-span-4 py-8 text-center text-xs text-muted-foreground">
                    Loading media assets…
                  </div>
                ) : (mediaData?.items ?? []).length === 0 ? (
                  <div className="col-span-4 py-8 text-center text-xs text-muted-foreground">
                    No images found in workspace media.
                  </div>
                ) : (
                  (mediaData?.items ?? []).map((item: ImageDialogMediaItem) => {
                    const isChosen = src === (item.publicUrl || item.storagePath);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectMedia(item)}
                        className={`group relative aspect-square rounded overflow-hidden border transition-all ${
                          isChosen
                            ? "border-primary ring-2 ring-primary/40"
                            : "border-border hover:border-foreground/40"
                        }`}
                      >
                        <img
                          src={item.publicUrl || item.storagePath}
                          alt={item.alt || ""}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Image Source URL
              </label>
              <input
                type="text"
                value={src}
                onChange={(e) => {
                  setSrc(e.target.value);
                  setError(null);
                }}
                placeholder="https://images.example.com/photo.webp"
                className="w-full rounded border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:ring-1 focus:ring-primary"
              />
            </div>
          )}

          {/* Selected Preview if any */}
          {src && (
            <div className="flex items-center gap-3 rounded border border-border bg-muted/30 p-2">
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded border border-border bg-background">
                <img src={src} alt="Preview" className="h-full w-full object-cover" />
              </div>
              <div className="truncate text-xs text-muted-foreground font-mono">{src}</div>
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Alt Text <span className="text-destructive">*</span>
              </label>
              <input
                type="text"
                value={alt}
                onChange={(e) => {
                  setAlt(e.target.value);
                  setError(null);
                }}
                placeholder="Describe this image for screen readers"
                className="w-full rounded border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:ring-1 focus:ring-primary"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Caption (optional)
              </label>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Photo taken at clinic opening"
                className="w-full rounded border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:ring-1 focus:ring-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Alignment
              </label>
              <select
                value={alignment}
                onChange={(e) => setAlignment(e.target.value as ImageInsertData["alignment"])}
                className="w-full rounded border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:ring-1 focus:ring-primary"
              >
                <option value="left">Left Align</option>
                <option value="center">Center</option>
                <option value="right">Right Align</option>
                <option value="full">Full Width</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Size Preset
              </label>
              <select
                value={size}
                onChange={(e) => setSize(e.target.value as ImageInsertData["size"])}
                className="w-full rounded border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:ring-1 focus:ring-primary"
              >
                <option value="thumbnail">Thumbnail (150px)</option>
                <option value="medium">Medium (300px)</option>
                <option value="large">Large (600px)</option>
                <option value="full">Full Size (100%)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!src}
              className="rounded bg-primary px-4 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              Insert Image
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
