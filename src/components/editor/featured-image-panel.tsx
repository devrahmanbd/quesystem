import { Trash2, RefreshCw } from "@/components/icons";
import { Image as ImageIcon } from "./editor-glyphs";

export interface FeaturedMediaItem {
  id: string;
  storage_path: string;
  alt: string | null;
  caption: string | null;
}

export interface FeaturedImagePanelProps {
  featuredMedia: FeaturedMediaItem | null;
  onOpenPicker: () => void;
  onRemove: () => void;
  canEdit?: boolean;
}

export function FeaturedImagePanel({
  featuredMedia,
  onOpenPicker,
  onRemove,
  canEdit = true,
}: FeaturedImagePanelProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <ImageIcon className="h-3.5 w-3.5 text-primary" />
          <h3 className="font-display font-bold uppercase tracking-wider text-[11px] text-muted-foreground">
            Featured Image (§U3)
          </h3>
        </div>
      </div>

      {featuredMedia ? (
        <div className="space-y-2 rounded-xl border border-border bg-card p-2.5 shadow-sm">
          <div className="relative group overflow-hidden rounded-lg bg-muted aspect-video border border-border">
            <img
              src={featuredMedia.storage_path}
              alt={featuredMedia.alt || "Featured image"}
              className="w-full h-full object-cover"
            />
            {canEdit && (
              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onOpenPicker}
                  className="rounded-md bg-white/90 text-black px-2.5 py-1 text-xs font-semibold hover:bg-white flex items-center gap-1 shadow"
                >
                  <RefreshCw className="h-3 w-3" />
                  Replace
                </button>
                <button
                  type="button"
                  onClick={onRemove}
                  className="rounded-md bg-destructive text-destructive-foreground px-2.5 py-1 text-xs font-semibold hover:opacity-90 flex items-center gap-1 shadow"
                >
                  <Trash2 className="h-3 w-3" />
                  Remove
                </button>
              </div>
            )}
          </div>

          <div className="space-y-1 text-[11px] text-muted-foreground px-1">
            {featuredMedia.alt && (
              <p className="truncate">
                Alt: <span className="text-foreground">{featuredMedia.alt}</span>
              </p>
            )}
            {featuredMedia.caption && (
              <p className="truncate italic">"{featuredMedia.caption}"</p>
            )}
          </div>
        </div>
      ) : (
        canEdit && (
          <button
            type="button"
            onClick={onOpenPicker}
            className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border/80 bg-muted/20 py-6 text-center text-xs text-muted-foreground hover:border-primary hover:text-primary hover:bg-primary/5 transition-all group"
          >
            <ImageIcon className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
            <span className="font-semibold">+ Set Featured Image</span>
            <span className="text-[10px] opacity-70">PNG, JPG, WebP up to 10MB</span>
          </button>
        )
      )}
    </div>
  );
}
