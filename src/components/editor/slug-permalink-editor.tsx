import { useState } from "react";
import { toast } from "sonner";
import { Link2, Check, X, ExternalLink } from "@/components/icons";
import { slugify, RESERVED_SLUGS } from "@/lib/slug";

export interface SlugPermalinkEditorProps {
  slug: string;
  title: string;
  companySlug: string;
  onSaveSlug: (newSlug: string) => void;
  canEdit?: boolean;
}

export function SlugPermalinkEditor({
  slug,
  title,
  companySlug,
  onSaveSlug,
  canEdit = true,
}: SlugPermalinkEditorProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftSlug, setDraftSlug] = useState(slug);
  const [error, setError] = useState<string | null>(null);

  const fullUrl = `/u/${companySlug}/blog/${slug}`;

  const handleStartEdit = () => {
    setDraftSlug(slug || slugify(title) || "post");
    setError(null);
    setIsEditing(true);
  };

  const handleCancel = () => {
    setIsEditing(false);
    setError(null);
  };

  const handleSave = () => {
    const normalized = slugify(draftSlug);
    if (!normalized) {
      setError("Slug cannot be empty.");
      return;
    }

    if ((RESERVED_SLUGS as readonly string[]).includes(normalized)) {
      setError(`"${normalized}" is a reserved system slug. Please choose another.`);
      return;
    }

    onSaveSlug(normalized);
    setIsEditing(false);
    setError(null);
  };

  return (
    <div className="space-y-1.5 pt-1">
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <span className="font-semibold text-foreground/80">Permalink:</span>

        {!isEditing ? (
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[11px] rounded bg-muted/60 px-1.5 py-0.5 text-primary border border-border/50">
              /u/{companySlug}/blog/<strong className="font-bold text-foreground">{slug}</strong>
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={handleStartEdit}
                className="text-[11px] font-medium text-primary hover:underline"
              >
                Edit
              </button>
            )}
            <a
              href={fullUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground hover:text-foreground"
              title="Open public preview"
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5 w-full">
            <span className="font-mono text-[11px] text-muted-foreground">
              /u/{companySlug}/blog/
            </span>
            <input
              type="text"
              value={draftSlug}
              onChange={(e) => {
                setDraftSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
                setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSave();
                } else if (e.key === "Escape") {
                  handleCancel();
                }
              }}
              className="rounded border border-primary/50 bg-background px-2 py-0.5 text-xs font-mono text-foreground focus:ring-1 focus:ring-primary w-44"
              autoFocus
            />
            <button
              type="button"
              onClick={handleSave}
              className="rounded bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
            >
              OK
            </button>
            <button
              type="button"
              onClick={handleCancel}
              className="rounded border border-border px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {error && (
        <p className="text-[11px] text-destructive font-medium pl-1">{error}</p>
      )}
    </div>
  );
}
