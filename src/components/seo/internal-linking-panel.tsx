import React, { useState, useEffect, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  getInternalLinkSuggestions,
  type InternalLinkSuggestion,
} from "@/lib/seo/internal-linking.functions";
import { QueIcon } from "@/components/icon";
import { toast } from "sonner";

export interface InternalLinkingPanelProps {
  companyId: string;
  currentId?: string;
  title: string;
  content: string;
  focusKeyword?: string;
  onInsertLink: (text: string, url: string) => void;
}

/**
 * §U6 Internal-Linking Suggestions Panel (TODO.md step 181).
 *
 * Scans related published posts and pages by keyword overlap and provides
 * one-click link insertion into the active editor.
 */
export function InternalLinkingPanel({
  companyId,
  currentId,
  title,
  content,
  focusKeyword,
  onInsertLink,
}: InternalLinkingPanelProps) {
  const fetchSuggestions = useServerFn(getInternalLinkSuggestions);
  const [suggestions, setSuggestions] = useState<InternalLinkSuggestion[]>([]);
  const [loading, setLoading] = useState(false);

  const loadSuggestions = async () => {
    if (!title && !content && !focusKeyword) return;
    setLoading(true);
    try {
      const items = await fetchSuggestions({
        data: {
          companyId,
          currentId,
          title,
          content,
          focusKeyword,
        },
      });
      setSuggestions(items || []);
    } catch {
      // Non-blocking background feature
    } finally {
      setLoading(false);
    }
  };

  // The debounced effect keeps its input deps; the loader is read
  // through a ref so its per-render identity can't reset the timer.
  const loadSuggestionsRef = useRef(loadSuggestions);
  loadSuggestionsRef.current = loadSuggestions;

  useEffect(() => {
    const timer = setTimeout(() => {
      loadSuggestionsRef.current();
    }, 800); // debounce input changes
    return () => clearTimeout(timer);
  }, [title, content, focusKeyword, companyId]);

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4 text-left shadow-sm">
      <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
        <div className="flex items-center gap-1.5">
          <QueIcon name="link" size={14} className="text-primary" />
          <h4 className="font-display text-xs font-bold uppercase tracking-wider text-foreground">
            Internal Linking Suggestions
          </h4>
        </div>
        <button
          type="button"
          onClick={loadSuggestions}
          disabled={loading}
          className="text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-50"
          title="Refresh suggestions"
        >
          {loading ? "Scanning…" : "Refresh"}
        </button>
      </div>

      {loading ? (
        <div className="py-4 text-center text-xs text-muted-foreground">
          Scanning relevant pages and posts…
        </div>
      ) : suggestions.length === 0 ? (
        <p className="py-2 text-xs text-muted-foreground">
          No related content matches yet. Write more content or set a focus keyword to discover
          internal linking opportunities.
        </p>
      ) : (
        <ul className="space-y-2 text-xs">
          {suggestions.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/20 p-2.5 transition-colors hover:bg-muted/40"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded px-1.5 py-0.2 text-[9px] font-semibold uppercase ${
                      item.type === "post"
                        ? "bg-primary/10 text-primary"
                        : "bg-purple-500/10 text-purple-600"
                    }`}
                  >
                    {item.type}
                  </span>
                  <span className="truncate font-medium text-foreground">{item.title}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap gap-1 text-[10px] text-muted-foreground">
                  <span>Matches:</span>
                  {item.matchingKeywords.map((kw) => (
                    <span key={kw} className="font-mono text-foreground/80">
                      #{kw}
                    </span>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onInsertLink(item.title, item.url);
                  toast.success(`Inserted link to "${item.title}"`);
                }}
                className="shrink-0 inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/20"
                title="Insert link into editor"
              >
                <QueIcon name="plus" size={11} />
                Insert
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
