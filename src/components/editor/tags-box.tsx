import { useState, useRef, useEffect, useMemo } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { X, Plus } from "@/components/icons";
import { Tag as TagIcon } from "./editor-glyphs";
import { createPostTag } from "@/lib/posts.functions";

export interface TagItem {
  id: string;
  name: string;
  slug: string;
}

export interface TagsBoxProps {
  companyId: string;
  allTags: TagItem[];
  selectedTagIds: string[];
  onChange: (ids: string[]) => void;
  canEdit?: boolean;
}

export function TagsBox({
  companyId,
  allTags,
  selectedTagIds,
  onChange,
  canEdit = true,
}: TagsBoxProps) {
  const createTagFn = useServerFn(createPostTag);

  const [inputVal, setInputVal] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [localAllTags, setLocalAllTags] = useState<TagItem[]>(allTags);

  useMemo(() => {
    setLocalAllTags(allTags);
  }, [allTags]);

  const inputRef = useRef<HTMLInputElement>(null);

  // Filter existing tags not yet selected matching search query
  const matchingSuggestions = useMemo(() => {
    const query = inputVal.trim().toLowerCase();
    if (!query) return [];
    return localAllTags.filter(
      (t) => !selectedTagIds.includes(t.id) && t.name.toLowerCase().includes(query),
    );
  }, [inputVal, localAllTags, selectedTagIds]);

  // Selected tags objects
  const selectedTags = useMemo(() => {
    return selectedTagIds
      .map((id) => localAllTags.find((t) => t.id === id))
      .filter((t): t is TagItem => Boolean(t));
  }, [selectedTagIds, localAllTags]);

  // Popular unselected tags (up to 5 most common)
  const popularUnselected = useMemo(() => {
    return localAllTags.filter((t) => !selectedTagIds.includes(t.id)).slice(0, 5);
  }, [localAllTags, selectedTagIds]);

  const addTagById = (id: string) => {
    if (!selectedTagIds.includes(id)) {
      onChange([...selectedTagIds, id]);
    }
    setInputVal("");
    setHighlightIndex(0);
    inputRef.current?.focus();
  };

  const removeTagById = (id: string) => {
    onChange(selectedTagIds.filter((tid) => tid !== id));
  };

  const handleCreateOrSelect = async () => {
    const name = inputVal.trim();
    if (!name) return;

    // If there's a selected suggestion in dropdown
    if (matchingSuggestions.length > 0 && matchingSuggestions[highlightIndex]) {
      addTagById(matchingSuggestions[highlightIndex].id);
      return;
    }

    // Check if tag already exists by case-insensitive name
    const existing = localAllTags.find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      addTagById(existing.id);
      return;
    }

    if (!canEdit) {
      toast.error("You do not have permission to create new tags.");
      return;
    }

    // Create new tag
    try {
      const tag = await createTagFn({
        data: { companyId, name },
      });
      setLocalAllTags((prev) => (prev.some((t) => t.id === tag.id) ? prev : [...prev, tag]));
      onChange([...selectedTagIds, tag.id]);
      setInputVal("");
      setHighlightIndex(0);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message || "Failed to create tag" : "Failed to create tag",
      );
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void handleCreateOrSelect();
    } else if (e.key === "Backspace" && !inputVal && selectedTagIds.length > 0) {
      // Remove last tag when hitting backspace on empty input
      e.preventDefault();
      removeTagById(selectedTagIds[selectedTagIds.length - 1]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (matchingSuggestions.length > 0) {
        setHighlightIndex((prev) => (prev + 1) % matchingSuggestions.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (matchingSuggestions.length > 0) {
        setHighlightIndex(
          (prev) => (prev - 1 + matchingSuggestions.length) % matchingSuggestions.length,
        );
      }
    } else if (e.key === "Escape") {
      setIsFocused(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <TagIcon className="h-3.5 w-3.5 text-primary" />
          <h3 className="font-display font-bold uppercase tracking-wider text-[11px] text-muted-foreground">
            Tags
          </h3>
        </div>
        <span className="text-[10px] text-muted-foreground">{selectedTagIds.length} tags</span>
      </div>

      {/* Selected Tags Chips */}
      <div className="flex flex-wrap gap-1.5 min-h-[32px] p-2 rounded-lg border border-border bg-background">
        {selectedTags.map((tag) => (
          <span
            key={tag.id}
            className="inline-flex items-center gap-1 rounded-full bg-primary/10 border border-primary/20 px-2 py-0.5 text-xs text-primary font-medium"
          >
            #{tag.name}
            {canEdit && (
              <button
                type="button"
                onClick={() => removeTagById(tag.id)}
                className="hover:text-foreground text-primary/80 transition-colors"
                title={`Remove ${tag.name}`}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </span>
        ))}

        {/* Input box */}
        {canEdit && (
          <div className="relative flex-1 min-w-[100px]">
            <input
              ref={inputRef}
              type="text"
              value={inputVal}
              onChange={(e) => {
                setInputVal(e.target.value);
                setHighlightIndex(0);
              }}
              onFocus={() => setIsFocused(true)}
              onBlur={() => {
                // Short delay to allow clicking suggestions
                setTimeout(() => setIsFocused(false), 200);
              }}
              onKeyDown={handleKeyDown}
              placeholder={selectedTagIds.length === 0 ? "Add tags (press Enter)…" : "Add tag…"}
              className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none py-0.5"
            />

            {/* Typeahead Autocomplete Popover */}
            {isFocused && matchingSuggestions.length > 0 && (
              <div className="absolute left-0 top-7 z-50 w-52 rounded-lg border border-border bg-card p-1 shadow-xl max-h-40 overflow-y-auto">
                {matchingSuggestions.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onMouseDown={() => addTagById(s.id)}
                    className={`flex w-full items-center justify-between rounded px-2 py-1 text-xs text-left transition-colors ${
                      idx === highlightIndex
                        ? "bg-primary text-primary-foreground font-medium"
                        : "text-foreground hover:bg-muted"
                    }`}
                  >
                    <span>#{s.name}</span>
                    <span className="text-[10px] opacity-70 font-mono">{s.slug}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Popular tag suggestions */}
      {popularUnselected.length > 0 && (
        <div className="space-y-1 pt-1">
          <span className="text-[10px] text-muted-foreground">Most used tags:</span>
          <div className="flex flex-wrap gap-1">
            {popularUnselected.map((tag) => (
              <button
                key={tag.id}
                type="button"
                onClick={() => addTagById(tag.id)}
                className="rounded border border-dashed border-border px-1.5 py-0.5 text-[10px] text-muted-foreground hover:border-primary hover:text-primary transition-colors"
              >
                + {tag.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
