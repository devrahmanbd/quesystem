import { useMemo } from "react";
import { FileText } from "@/components/icons";
import { calculateEditorStats } from "@/lib/editor/editor-stats";

export interface ExcerptPanelProps {
  excerpt: string;
  onChange: (excerpt: string) => void;
  canEdit?: boolean;
}

export function ExcerptPanel({ excerpt, onChange, canEdit = true }: ExcerptPanelProps) {
  const charCount = excerpt.length;
  const isNearLimit = charCount >= 450;
  const stats = useMemo(() => calculateEditorStats(excerpt), [excerpt]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <FileText className="h-3.5 w-3.5 text-primary" />
          <h3 className="font-display font-bold uppercase tracking-wider text-[11px] text-muted-foreground">
            Excerpt (§U3)
          </h3>
        </div>
        <span
          className={`text-[10px] font-mono ${
            isNearLimit ? "text-amber-400 font-bold" : "text-muted-foreground"
          }`}
        >
          {charCount} / 500
        </span>
      </div>

      <textarea
        value={excerpt}
        onChange={(e) => onChange(e.target.value)}
        disabled={!canEdit}
        rows={3}
        maxLength={500}
        placeholder="Write a custom excerpt for search engine snippets and social sharing previews…"
        className="w-full rounded-lg border border-border bg-background p-2.5 text-xs text-foreground placeholder:text-muted-foreground/60 focus:border-primary focus:ring-1 focus:ring-primary leading-relaxed resize-none disabled:opacity-60"
      />

      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
        <span>Optional summary for RSS feeds and search results.</span>
        {charCount > 0 && (
          <span className="font-mono">
            {stats.words} {stats.words === 1 ? "word" : "words"}
          </span>
        )}
      </div>
    </div>
  );
}
