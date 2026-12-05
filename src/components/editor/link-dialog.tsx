import { useState, useEffect } from "react";
import { isSafeUrl } from "@/lib/editor/paste-sanitizer";
import { Search, ExternalLink, Link2 } from "@/components/icons";

export interface LinkDialogProps {
  isOpen: boolean;
  initialUrl?: string;
  initialText?: string;
  initialOpenInNewTab?: boolean;
  initialNofollow?: boolean;
  internalItems?: Array<{ title: string; url: string; type: "page" | "post" }>;
  onSave: (link: { url: string; text?: string; openInNewTab: boolean; nofollow: boolean }) => void;
  onUnlink?: () => void;
  onClose: () => void;
}

export function LinkDialog({
  isOpen,
  initialUrl = "",
  initialText = "",
  initialOpenInNewTab = false,
  initialNofollow = false,
  internalItems = [],
  onSave,
  onUnlink,
  onClose,
}: LinkDialogProps) {
  const [url, setUrl] = useState(initialUrl);
  const [text, setText] = useState(initialText);
  const [openInNewTab, setOpenInNewTab] = useState(initialOpenInNewTab);
  const [nofollow, setNofollow] = useState(initialNofollow);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setUrl(initialUrl);
    setText(initialText);
    setOpenInNewTab(initialOpenInNewTab);
    setNofollow(initialNofollow);
    setSearchQuery("");
    setError(null);
  }, [isOpen, initialUrl, initialText, initialOpenInNewTab, initialNofollow]);

  if (!isOpen) return null;

  const filteredInternal = internalItems.filter(
    (item) =>
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.url.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let finalUrl = url.trim();

    if (!finalUrl) {
      setError("Please enter a destination URL.");
      return;
    }

    // Reject dangerous protocols
    if (/^\s*(?:javascript|data|vbscript):/i.test(finalUrl)) {
      setError("JavaScript and data URLs are not permitted for security.");
      return;
    }

    // Auto-prefix https:// for domain-like inputs without protocol
    if (
      !/^[a-zA-Z0-9+.-]+:/.test(finalUrl) &&
      !finalUrl.startsWith("/") &&
      !finalUrl.startsWith("#")
    ) {
      finalUrl = `https://${finalUrl}`;
    }

    if (!isSafeUrl(finalUrl)) {
      setError("Invalid or unsupported URL format.");
      return;
    }

    onSave({
      url: finalUrl,
      text: text.trim() || undefined,
      openInNewTab,
      nofollow,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-primary" />
            <h2 className="font-display text-base font-bold text-foreground">Insert / Edit Link</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="rounded bg-destructive/10 p-2 text-xs text-destructive">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              URL or Web Address
            </label>
            <input
              type="text"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setError(null);
              }}
              placeholder="https://example.com or /services"
              className="w-full rounded border border-border bg-background px-3 py-2 text-xs text-foreground focus:ring-1 focus:ring-primary"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Link Text (optional)
            </label>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Click here"
              className="w-full rounded border border-border bg-background px-3 py-2 text-xs text-foreground focus:ring-1 focus:ring-primary"
            />
          </div>

          {/* Internal page / post search autocomplete */}
          {internalItems.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Link to existing content
              </label>
              <div className="relative mb-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search pages and posts…"
                  className="w-full rounded border border-border bg-background pl-8 pr-3 py-1.5 text-xs text-foreground focus:ring-1 focus:ring-primary"
                />
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              </div>

              {searchQuery && (
                <div className="max-h-32 overflow-y-auto rounded border border-border bg-background/50 divide-y divide-border">
                  {filteredInternal.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setUrl(item.url);
                        if (!text) setText(item.title);
                        setSearchQuery("");
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs hover:bg-muted/40 flex items-center justify-between"
                    >
                      <span className="font-medium text-foreground">{item.title}</span>
                      <span className="text-[10px] text-muted-foreground uppercase">
                        {item.type}
                      </span>
                    </button>
                  ))}
                  {filteredInternal.length === 0 && (
                    <div className="p-2 text-center text-xs text-muted-foreground">
                      No matching pages or posts.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Target & rel options */}
          <div className="space-y-2 pt-1 border-t border-border">
            <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={openInNewTab}
                onChange={(e) => setOpenInNewTab(e.target.checked)}
                className="rounded border-border text-primary focus:ring-primary"
              />
              <span>
                Open link in a new tab (<code>target="_blank"</code>)
              </span>
            </label>

            <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={nofollow}
                onChange={(e) => setNofollow(e.target.checked)}
                className="rounded border-border text-primary focus:ring-primary"
              />
              <span>
                Add <code>rel="nofollow"</code> (search engine hint)
              </span>
            </label>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-border">
            {initialUrl && onUnlink ? (
              <button
                type="button"
                onClick={() => {
                  onUnlink();
                  onClose();
                }}
                className="text-xs text-destructive hover:underline"
              >
                Remove link
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded bg-primary px-4 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90"
              >
                Apply Link
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
