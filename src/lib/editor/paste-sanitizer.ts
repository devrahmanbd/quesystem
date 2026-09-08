/**
 * Step 145: Paste sanitization for the classic editor.
 *
 * Rules:
 * 1. Schema-driven tag allowlist: only structural and formatting tags allowed.
 * 2. Strip all scripts, iframes, styles, forms, embeds, and meta tags.
 * 3. Strip all event handler attributes (`on*`) and inline `style` attributes.
 * 4. URL validation: strictly reject `javascript:`, `data:`, `vbscript:` hrefs.
 * 5. Supports "Paste as plain text" mode.
 */

export interface PasteSanitizerOptions {
  pasteAsPlainText?: boolean;
}

const ALLOWED_TAGS = new Set([
  "p",
  "h2",
  "h3",
  "h4",
  "strong",
  "b",
  "em",
  "i",
  "s",
  "strike",
  "del",
  "u",
  "ul",
  "ol",
  "li",
  "blockquote",
  "hr",
  "a",
  "br",
  "img",
  "code",
  "pre",
]);

const DISALLOWED_TAGS = new Set([
  "script",
  "iframe",
  "style",
  "object",
  "embed",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "meta",
  "link",
  "svg",
  "base",
  "applet",
]);

const DANGEROUS_PROTOCOLS = /^\s*(?:javascript|data|vbscript):/i;

export function isSafeUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (DANGEROUS_PROTOCOLS.test(trimmed)) {
    return false;
  }
  // Allow safe web protocols and relative URLs
  return /^(?:https?:|mailto:|tel:|\/|#)/i.test(trimmed);
}

/**
 * Strips all HTML tags and returns formatted plain text paragraphs.
 */
export function htmlToPlainText(html: string): string {
  // Convert break tags and block elements to newlines
  const withNewlines = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h[1-6]|li|blockquote|div)>/gi, "\n\n")
    .replace(/<[^>]+>/g, "");

  // Decode common HTML entities
  const decoded = withNewlines
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  return decoded
    .split("\n\n")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/**
 * Sanitizes pasted HTML through a strict allowlist and security parser.
 */
export function sanitizePastedHtml(html: string, options: PasteSanitizerOptions = {}): string {
  if (!html || typeof html !== "string") return "";

  if (options.pasteAsPlainText) {
    return htmlToPlainText(html);
  }

  // 1. Remove comments
  let clean = html.replace(/<!--[\s\S]*?-->/g, "");

  // 2. Remove entire banned elements and their contents
  for (const tag of DISALLOWED_TAGS) {
    const reg = new RegExp(`<${tag}[^>]*>[\\s\\S]*?<\\/${tag}>`, "gi");
    clean = clean.replace(reg, "");
    // Also self-closing variants
    const selfClosing = new RegExp(`<${tag}[^>]*\\/?>`, "gi");
    clean = clean.replace(selfClosing, "");
  }

  // 3. Remove inline event handlers (`onclick=...`, `onerror=...`)
  clean = clean.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  // 4. Remove all style attributes (prevent CSS exfiltration and layout hijacking)
  clean = clean.replace(/\s+style\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  // 5. Parse and filter tags and attributes
  clean = clean.replace(/<\/?([a-zA-Z0-9_-]+)((?:\s+[^>]+)?)>/g, (match, tagName, rawAttrs) => {
    const tag = tagName.toLowerCase();

    if (!ALLOWED_TAGS.has(tag)) {
      // Disallowed tag: strip the tag itself
      return "";
    }

    const isClosing = match.startsWith("</");
    if (isClosing) {
      return `</${tag}>`;
    }

    // Process attributes for allowed tags
    const cleanAttrs: string[] = [];

    if (tag === "a") {
      const hrefMatch = rawAttrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const href = hrefMatch ? hrefMatch[1] || hrefMatch[2] || hrefMatch[3] : "";
      if (isSafeUrl(href)) {
        cleanAttrs.push(`href="${href.replace(/"/g, "&quot;")}"`);
      }

      const targetMatch = rawAttrs.match(/\btarget\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const target = targetMatch ? targetMatch[1] || targetMatch[2] || targetMatch[3] : "";
      if (target === "_blank") {
        cleanAttrs.push('target="_blank"');
        cleanAttrs.push('rel="noopener noreferrer"');
      }

      const relMatch = rawAttrs.match(/\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rel = relMatch ? relMatch[1] || relMatch[2] || relMatch[3] : "";
      if (rel && rel.includes("nofollow") && !cleanAttrs.some((a) => a.includes("rel="))) {
        cleanAttrs.push('rel="nofollow"');
      }
    } else if (tag === "img") {
      const srcMatch = rawAttrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const src = srcMatch ? srcMatch[1] || srcMatch[2] || srcMatch[3] : "";
      if (isSafeUrl(src) || src.startsWith("data:image/")) {
        cleanAttrs.push(`src="${src.replace(/"/g, "&quot;")}"`);
      }

      const altMatch = rawAttrs.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const alt = altMatch ? altMatch[1] || altMatch[2] || altMatch[3] : "";
      cleanAttrs.push(`alt="${alt.replace(/"/g, "&quot;")}"`);
    }

    const attrStr = cleanAttrs.length > 0 ? " " + cleanAttrs.join(" ") : "";
    return `<${tag}${attrStr}>`;
  });

  return clean.trim();
}
