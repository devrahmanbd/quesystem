import { Marked, type Tokens } from "marked";
import { markedHighlight } from "marked-highlight";
import hljs from "highlight.js/lib/common";
import sanitizeHtmlLib from "sanitize-html";

function slugify(text: string): string {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/<[^>]+>/g, "")
    .replace(/[^\p{Letter}\p{Number}\s-]+/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function buildMarked(): Marked {
  const m = new Marked(
    markedHighlight({
      langPrefix: "hljs language-",
      highlight(code, lang) {
        const language = lang && hljs.getLanguage(lang) ? lang : "plaintext";
        try {
          return hljs.highlight(code, { language, ignoreIllegals: true }).value;
        } catch {
          return code;
        }
      },
    }),
  );
  m.setOptions({ gfm: true, breaks: false });

  const used = new Set<string>();
  m.use({
    renderer: {
      heading(token: Tokens.Heading) {
        const parser = (this as unknown as { parser: { parseInline: (t: unknown[]) => string } })
          .parser;
        const text = parser.parseInline(token.tokens);
        let id = slugify(token.text);
        if (!id) id = `section-${used.size}`;
        let unique = id;
        let i = 2;
        while (used.has(unique)) unique = `${id}-${i++}`;
        used.add(unique);
        const lvl = token.depth;
        return `<h${lvl} id="${unique}" class="group scroll-mt-24"><a href="#${unique}" class="heading-anchor" aria-label="Link to section">#</a>${text}</h${lvl}>\n`;
      },

      code(token: Tokens.Code) {
        const lang = (token.lang || "").trim().split(/\s+/)[0] || "text";
        const language = hljs.getLanguage(lang) ? lang : "plaintext";
        let highlighted: string;
        try {
          highlighted = hljs.highlight(token.text, { language, ignoreIllegals: true }).value;
        } catch {
          highlighted = token.text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
        }
        const label = language === "plaintext" ? "text" : language;
        return `<div class="code-block" data-lang="${label}"><div class="code-block__head"><span class="code-block__lang">${label}</span><button type="button" class="code-block__copy" data-copy aria-label="Copy code">Copy</button></div><pre class="hljs"><code class="hljs language-${language}">${highlighted}</code></pre></div>\n`;
      },
      table(token: Tokens.Table) {
        const parser = (this as unknown as { parser: { parseInline: (t: unknown[]) => string } })
          .parser;
        const header = token.header
          .map((cell: Tokens.TableCell) => `<th>${parser.parseInline(cell.tokens)}</th>`)
          .join("");
        const body = token.rows
          .map(
            (row: Tokens.TableCell[]) =>
              `<tr>${row
                .map((cell) => `<td>${parser.parseInline(cell.tokens)}</td>`)
                .join("")}</tr>`,
          )
          .join("");
        return `<div class="md-table-wrap"><table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></div>\n`;
      },
    },
  });

  return m;
}

const SANITIZE_OPTS: sanitizeHtmlLib.IOptions = {
  allowedTags: sanitizeHtmlLib.defaults.allowedTags.filter(
    (tag) => !["style", "iframe", "object", "embed", "form", "svg", "math"].includes(tag),
  ),
  allowedAttributes: {
    ...sanitizeHtmlLib.defaults.allowedAttributes,
    "*": [
      "class",
      "id",
      "title",
      "aria-label",
      "aria-hidden",
      "role",
      "data-copy",
      "data-lang",
      "data-doc-xref",
    ],
    a: ["href", "name", "target", "rel"],
    code: ["class", "data-lang"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: { a: ["http", "https", "mailto"], img: ["http", "https"] },
  allowProtocolRelative: false,
  disallowedTagsMode: "discard",
};

export function renderMarkdown(md: string): string {
  const marked = buildMarked();
  const raw = marked.parse(md ?? "", { async: false }) as string;
  return sanitizeHtmlLib(raw, SANITIZE_OPTS);
}

export function sanitizeHtml(html: string): string {
  return sanitizeHtmlLib(html ?? "", SANITIZE_OPTS);
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Auto-link mentions of other doc titles inside body HTML.
 * Skips text inside <a>, <code>, <pre>, and headings.
 */
export function linkifyDocs(
  html: string,
  docs: Array<{ slug: string; title: string }>,
  currentSlug?: string,
): string {
  if (!html || docs.length === 0) return html;
  const targets = docs
    .filter((d) => d.slug !== currentSlug && d.title.length >= 4)
    .sort((a, b) => b.title.length - a.title.length);
  if (targets.length === 0) return html;

  // Split into segments to skip; replace only in plain text nodes.
  const skipRe = /<(a|code|pre|h[1-6])\b[^>]*>[\s\S]*?<\/\1>/gi;
  const parts: Array<{ text: string; skip: boolean }> = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = skipRe.exec(html))) {
    if (m.index > last) parts.push({ text: html.slice(last, m.index), skip: false });
    parts.push({ text: m[0], skip: true });
    last = m.index + m[0].length;
  }
  if (last < html.length) parts.push({ text: html.slice(last), skip: false });

  return parts
    .map((p) => {
      if (p.skip) return p.text;
      let s = p.text;
      for (const t of targets) {
        const re = new RegExp(`(?<![\\w/-])(${escapeRe(t.title)})(?![\\w/-])`, "g");
        let used = false;
        s = s.replace(re, (match, _g, offset: number) => {
          if (used) return match;
          // Avoid replacing inside an HTML tag
          const before = s.slice(0, offset);
          const lastOpen = before.lastIndexOf("<");
          const lastClose = before.lastIndexOf(">");
          if (lastOpen > lastClose) return match;
          used = true;
          return `<a href="/docs/${t.slug}" class="doc-xref" data-doc-xref="${t.slug}">${match}</a>`;
        });
      }
      return s;
    })
    .join("");
}

export type DocHeading = { id: string; text: string; depth: number };

export function extractHeadings(md: string): DocHeading[] {
  const lines = (md ?? "").split("\n");
  const out: DocHeading[] = [];
  const used = new Set<string>();
  let inFence = false;
  for (const line of lines) {
    if (/^```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = /^(#{1,4})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!m) continue;
    const depth = m[1].length;
    const text = m[2].trim();
    let id = slugify(text);
    if (!id) id = `section-${out.length}`;
    let unique = id;
    let i = 2;
    while (used.has(unique)) unique = `${id}-${i++}`;
    used.add(unique);
    out.push({ id: unique, text, depth });
  }
  return out;
}
