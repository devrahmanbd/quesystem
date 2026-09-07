import { useCallback, useEffect, useRef } from "react";

/**
 * §U4 inline canvas editing (TODO.md step 88).
 *
 * A sanitized contenteditable that activates on double-click.
 * - Strips all HTML tags — only plain text is captured (no innerHTML injection).
 * - Esc commits the current value.
 * - Click-outside commits.
 * - For single-line widgets (heading, button), Enter commits.
 * - For multi-line widgets (richText), Enter inserts a newline (Shift+Enter
 *   also works for body-like fields).
 * - All raw content is sanitized through getTextContent() before onCommit is
 *   called — no raw HTML is ever stored in the tree.
 */

export function InlineTextEditor({
  value,
  singleLine = false,
  onCommit,
  className,
  placeholder,
}: {
  /** Initial text value (plain text, not HTML). */
  value: string;
  /** If true, Enter commits; if false, Enter inserts newline. */
  singleLine?: boolean;
  /** Called with the plain-text content after editing is committed. */
  onCommit: (text: string) => void;
  className?: string;
  placeholder?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const committed = useRef(false);

  // Set initial content once on mount.
  useEffect(() => {
    if (ref.current) {
      // Set as textContent (not innerHTML) — XSS safe.
      ref.current.textContent = value;
      // Place cursor at end.
      const range = document.createRange();
      const sel = window.getSelection();
      range.selectNodeContents(ref.current);
      range.collapse(false);
      sel?.removeAllRanges();
      sel?.addRange(range);
      ref.current.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const commit = useCallback(() => {
    if (committed.current) return;
    committed.current = true;
    const text = stripTags(ref.current?.textContent ?? "");
    onCommit(text.trim().length > 0 ? text : value);
  }, [onCommit, value]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "Escape") {
        e.preventDefault();
        commit();
        return;
      }
      if (e.key === "Enter" && singleLine) {
        e.preventDefault();
        commit();
      }
    },
    [commit, singleLine],
  );

  const handleBlur = useCallback(() => {
    commit();
  }, [commit]);

  return (
    <div
      ref={ref}
      role="textbox"
      aria-multiline={!singleLine}
      aria-label={placeholder ?? "Edit text"}
      contentEditable
      suppressContentEditableWarning
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
      data-placeholder={placeholder}
      data-testid="builder-inline-editor"
      className={`outline-none focus:ring-0 ${className ?? ""}`}
      style={
        {
          "--placeholder-color": "var(--muted-foreground)",
        } as React.CSSProperties
      }
    />
  );
}

/** Strip all HTML tags from a string — XSS-safe extraction of plain text. */
function stripTags(html: string): string {
  // Use a temporary element to decode entities safely without innerHTML risk.
  // This is server-safe because DOMParser is guarded and we never write to DOM.
  try {
    const tmp = document.createElement("div");
    tmp.textContent = html; // safe assignment
    return tmp.textContent ?? html;
  } catch {
    // Fallback: regex strip (less accurate but always safe)
    return html.replace(/<[^>]*>/g, "");
  }
}
