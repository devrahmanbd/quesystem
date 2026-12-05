/**
 * QUE — Docs application shared helpers.
 *
 * Pure helpers shared by the /docs governed documentation product:
 * theme persistence, page lookup, neighbor navigation, and a
 * token-scoring search index built directly from the governed content
 * model (src/lib/que-docs-content.ts).
 */
import { DOC_GROUPS, DOC_PAGES, DocGroup, DocPage } from "@/lib/que-docs-content";

export const THEME_KEY = "que-docs-theme";

export function loadTheme(): "dark" | "light" {
  if (typeof window === "undefined") return "light";
  const stored = window.localStorage.getItem(THEME_KEY);
  return stored === "light" || stored === "dark" ? stored : "light";
}

export function findPage(slug: string | undefined): DocPage | undefined {
  if (!slug) return undefined;
  return DOC_PAGES.find((p) => p.slug === slug);
}

export function firstPageOf(group: DocGroup): DocPage | undefined {
  return DOC_PAGES.find((p) => p.group === group.id);
}

export function neighbor(page: DocPage, direction: "prev" | "next"): DocPage | undefined {
  const idx = DOC_PAGES.findIndex((p) => p.slug === page.slug);
  if (idx < 0) return undefined;
  return DOC_PAGES[idx + (direction === "next" ? 1 : -1)];
}

export function groupOf(page: DocPage): DocGroup | undefined {
  return DOC_GROUPS.find((g) => g.id === page.group);
}

/* -------------------------------------------------------------- search index */

interface SearchEntry {
  pageSlug: string;
  pageTitle: string;
  group: string;
  heading?: string;
  text: string;
  relevance: number;
}

function buildSearchIndex(): SearchEntry[] {
  const entries: SearchEntry[] = [];
  for (const page of DOC_PAGES) {
    entries.push({
      pageSlug: page.slug,
      pageTitle: page.title,
      group: groupOf(page)?.label ?? "",
      text: page.lede,
      relevance: 3,
    });
    for (const block of page.blocks) {
      if (block.kind === "h3") {
        entries.push({
          pageSlug: page.slug,
          pageTitle: page.title,
          group: groupOf(page)?.label ?? "",
          heading: block.text,
          text: "",
          relevance: 1,
        });
      } else if (block.kind === "p" || block.kind === "callout") {
        entries.push({
          pageSlug: page.slug,
          pageTitle: page.title,
          group: groupOf(page)?.label ?? "",
          heading: block.kind === "callout" ? block.title : undefined,
          text: block.text,
          relevance: 2,
        });
      } else if (block.kind === "code" && block.title) {
        entries.push({
          pageSlug: page.slug,
          pageTitle: page.title,
          group: groupOf(page)?.label ?? "",
          heading: block.title,
          text: block.code.slice(0, 120),
          relevance: 1,
        });
      } else if (block.kind === "table") {
        const text = [block.head.join(" "), ...block.rows.map((r) => r.join(" "))].join(" ");
        entries.push({
          pageSlug: page.slug,
          pageTitle: page.title,
          group: groupOf(page)?.label ?? "",
          text,
          relevance: 1,
        });
      }
    }
  }
  return entries;
}

function tokenize(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[\s,;:.]+/)
    .filter((t) => t.length > 1);
}

function score(entry: SearchEntry, tokens: string[]): number {
  const text = (
    entry.heading ?? entry.pageTitle + " " + entry.group + " " + entry.text
  ).toLowerCase();
  let score = 0;
  for (const token of tokens) {
    if (entry.pageTitle.toLowerCase().includes(token)) score += 8;
    if ((entry.heading ?? "").toLowerCase().includes(token)) score += 5;
    if (entry.text.toLowerCase().includes(token)) score += 1;
  }
  return tokens.every((t) => text.includes(t)) ? score + entry.relevance : 0;
}

export function searchDocs(query: string, limit = 8): { entry: SearchEntry; score: number }[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];
  const seen = new Set<string>();
  const top: { entry: SearchEntry; score: number }[] = [];
  for (const entry of INDEX) {
    const s = score(entry, tokens);
    if (s === 0) continue;
    if (seen.has(entry.pageSlug)) continue;
    seen.add(entry.pageSlug);
    top.push({ entry, score: s });
  }
  top.sort((a, b) => b.score - a.score);
  return top.slice(0, limit);
}

const INDEX: SearchEntry[] = buildSearchIndex();
