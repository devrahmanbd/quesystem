import { Marked, type Tokens } from "marked";
import { markedHighlight } from "marked-highlight";
import hljs from "highlight.js/lib/common";
import DOMPurify from "isomorphic-dompurify";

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
        const parser = (this as unknown as { parser: { parseInline: (t: unknown[]) => string } }).parser;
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
        const parser = (this as unknown as { parser: { parseInline: (t: unknown[]) => string } }).parser;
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

const SANITIZE_OPTS = {
  USE_PROFILES: { html: true },
  FORBID_TAGS: ["style", "iframe", "object", "embed", "form"],
  FORBID_ATTR: ["style", "onerror", "onload", "onclick"],
  ADD_ATTR: ["data-copy", "data-lang"],
};

export function renderMarkdown(md: string): string {
  const marked = buildMarked();
  const raw = marked.parse(md ?? "", { async: false }) as string;
  return DOMPurify.sanitize(raw, SANITIZE_OPTS);
}

export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html ?? "", SANITIZE_OPTS);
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
