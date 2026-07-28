import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { getDocsSearchIndex } from "@/lib/content.public.functions";
import { extractHeadings } from "@/lib/markdown";

type IndexRow = { slug: string; title: string; excerpt: string | null; body_md: string };

type Entry =
  | { kind: "page"; slug: string; title: string; subtitle: string }
  | {
      kind: "heading";
      slug: string;
      title: string;
      headingId: string;
      headingText: string;
      depth: number;
    }
  | { kind: "endpoint"; slug: string; title: string; method: string; path: string };

function buildEntries(rows: IndexRow[]): Entry[] {
  const out: Entry[] = [];
  const endpointRe = /\b(GET|POST|PUT|PATCH|DELETE)\s+(\/[A-Za-z0-9._\-/${}:]+)/g;
  const seenEndpoint = new Set<string>();
  for (const row of rows) {
    out.push({
      kind: "page",
      slug: row.slug,
      title: row.title,
      subtitle: row.excerpt ?? "",
    });
    for (const h of extractHeadings(row.body_md ?? "")) {
      if (h.depth < 2 || h.depth > 4) continue;
      out.push({
        kind: "heading",
        slug: row.slug,
        title: row.title,
        headingId: h.id,
        headingText: h.text,
        depth: h.depth,
      });
    }
    const body = row.body_md ?? "";
    let m: RegExpExecArray | null;
    while ((m = endpointRe.exec(body))) {
      const key = `${m[1]} ${m[2]}|${row.slug}`;
      if (seenEndpoint.has(key)) continue;
      seenEndpoint.add(key);
      out.push({
        kind: "endpoint",
        slug: row.slug,
        title: row.title,
        method: m[1],
        path: m[2],
      });
    }
  }
  return out;
}

function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const parts: Array<{ t: string; hit: boolean }> = [];
  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  let i = 0;
  while (i < text.length) {
    const idx = lower.indexOf(needle, i);
    if (idx === -1) {
      parts.push({ t: text.slice(i), hit: false });
      break;
    }
    if (idx > i) parts.push({ t: text.slice(i, idx), hit: false });
    parts.push({ t: text.slice(idx, idx + needle.length), hit: true });
    i = idx + needle.length;
  }
  return (
    <>
      {parts.map((p, k) =>
        p.hit ? (
          <mark
            key={k}
            className="rounded bg-yellow-200/70 px-0.5 text-foreground dark:bg-yellow-400/30"
          >
            {p.t}
          </mark>
        ) : (
          <span key={k}>{p.t}</span>
        ),
      )}
    </>
  );
}

export function DocsCommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  const { data: rows = [] } = useQuery({
    queryKey: ["docs-search-index"],
    queryFn: () => getDocsSearchIndex(),
    staleTime: 5 * 60_000,
  });

  const entries = useMemo(() => buildEntries(rows as IndexRow[]), [rows]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "/" && !isTyping) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (slug: string, hash?: string) => {
    setOpen(false);
    setQuery("");
    navigate({
      to: "/docs/$slug",
      params: { slug },
      hash: hash ?? undefined,
    });
  };

  const q = query.trim().toLowerCase();
  const match = (s: string) => !q || s.toLowerCase().includes(q);

  const pages = entries.filter(
    (e) => e.kind === "page" && (match(e.title) || match(e.subtitle ?? "") || match(e.slug)),
  );
  const headings = entries.filter(
    (e) => e.kind === "heading" && (match(e.headingText) || match(e.title)),
  );
  const endpoints = entries.filter(
    (e) => e.kind === "endpoint" && (match(e.method) || match(e.path) || match(e.title)),
  );

  const counts = `${pages.length + headings.length + endpoints.length} result${
    pages.length + headings.length + endpoints.length === 1 ? "" : "s"
  }`;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search docs (press Cmd or Ctrl + K)"
        className="mt-3 flex w-full items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2 text-left text-sm text-muted-foreground transition hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span>Search docs…</span>
        <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">
          ⌘K
        </kbd>
      </button>

      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput
          placeholder="Search pages, sections, endpoints…"
          value={query}
          onValueChange={setQuery}
        />
        <div className="flex items-center justify-between border-b border-border px-3 py-1.5 text-[10px] uppercase tracking-widest text-muted-foreground">
          <span>{counts}</span>
          <span className="flex items-center gap-1">
            <kbd className="rounded border border-border bg-muted px-1 py-0.5">↑↓</kbd>
            <span>navigate</span>
            <kbd className="ml-1 rounded border border-border bg-muted px-1 py-0.5">↵</kbd>
            <span>open</span>
            <kbd className="ml-1 rounded border border-border bg-muted px-1 py-0.5">esc</kbd>
          </span>
        </div>
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>

          {pages.length > 0 && (
            <CommandGroup heading={`Pages · ${pages.length}`}>
              {pages.map((e) => {
                if (e.kind !== "page") return null;
                return (
                  <CommandItem
                    key={`p-${e.slug}`}
                    value={`page ${e.title} ${e.subtitle} ${e.slug}`}
                    onSelect={() => go(e.slug)}
                  >
                    <div className="flex w-full flex-col">
                      <span className="font-medium">
                        <Highlight text={e.title} query={query} />
                      </span>
                      {e.subtitle && (
                        <span className="text-xs text-muted-foreground line-clamp-1">
                          <Highlight text={e.subtitle} query={query} />
                        </span>
                      )}
                    </div>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          )}

          {headings.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading={`Sections · ${headings.length}`}>
                {headings.map((e) => {
                  if (e.kind !== "heading") return null;
                  return (
                    <CommandItem
                      key={`h-${e.slug}-${e.headingId}`}
                      value={`section ${e.headingText} ${e.title}`}
                      onSelect={() => go(e.slug, e.headingId)}
                    >
                      <span
                        aria-hidden
                        className="mr-2 inline-block w-6 rounded border border-border bg-muted px-1 py-0.5 text-center font-mono text-[10px] text-muted-foreground"
                      >
                        H{e.depth}
                      </span>
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">
                          <Highlight text={e.headingText} query={query} />
                        </span>
                        <span className="truncate text-xs text-muted-foreground">in {e.title}</span>
                      </div>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </>
          )}

          {endpoints.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading={`API endpoints · ${endpoints.length}`}>
                {endpoints.map((e, i) => {
                  if (e.kind !== "endpoint") return null;
                  const methodColor =
                    e.method === "GET"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                      : e.method === "POST"
                        ? "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30"
                        : e.method === "DELETE"
                          ? "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
                  return (
                    <CommandItem
                      key={`e-${i}-${e.slug}`}
                      value={`endpoint ${e.method} ${e.path} ${e.title}`}
                      onSelect={() => go(e.slug)}
                    >
                      <span
                        className={`mr-2 inline-block rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${methodColor}`}
                      >
                        {e.method}
                      </span>
                      <span className="truncate font-mono text-xs">
                        <Highlight text={e.path} query={query} />
                      </span>
                      <span className="ml-auto truncate pl-3 text-xs text-muted-foreground">
                        {e.title}
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </>
          )}
        </CommandList>
      </CommandDialog>
    </>
  );
}
