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
  | { kind: "heading"; slug: string; title: string; headingId: string; headingText: string; depth: number }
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

export function DocsCommandPalette() {
  const [open, setOpen] = useState(false);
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
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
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
    navigate({
      to: "/docs/$slug",
      params: { slug },
      hash: hash ?? undefined,
    });
  };

  const pages = entries.filter((e) => e.kind === "page");
  const headings = entries.filter((e) => e.kind === "heading");
  const endpoints = entries.filter((e) => e.kind === "endpoint");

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

      <CommandDialog open={open} onOpenChange={setOpen} title="Search docs" description="Find pages, sections, and API endpoints.">
        <CommandInput placeholder="Search pages, sections, endpoints…" />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>

          {pages.length > 0 && (
            <CommandGroup heading="Pages">
              {pages.map((e) => {
                if (e.kind !== "page") return null;
                return (
                  <CommandItem
                    key={`p-${e.slug}`}
                    value={`page ${e.title} ${e.subtitle} ${e.slug}`}
                    onSelect={() => go(e.slug)}
                  >
                    <div className="flex flex-col">
                      <span className="font-medium">{e.title}</span>
                      {e.subtitle && (
                        <span className="text-xs text-muted-foreground line-clamp-1">{e.subtitle}</span>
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
              <CommandGroup heading="Sections">
                {headings.map((e) => {
                  if (e.kind !== "heading") return null;
                  return (
                    <CommandItem
                      key={`h-${e.slug}-${e.headingId}`}
                      value={`section ${e.headingText} ${e.title}`}
                      onSelect={() => go(e.slug, e.headingId)}
                    >
                      <div className="flex flex-col">
                        <span className="font-medium">{e.headingText}</span>
                        <span className="text-xs text-muted-foreground">{e.title}</span>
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
              <CommandGroup heading="API endpoints">
                {endpoints.map((e, i) => {
                  if (e.kind !== "endpoint") return null;
                  return (
                    <CommandItem
                      key={`e-${i}-${e.slug}`}
                      value={`endpoint ${e.method} ${e.path} ${e.title}`}
                      onSelect={() => go(e.slug)}
                    >
                      <span className="mr-2 inline-block rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] uppercase text-foreground">
                        {e.method}
                      </span>
                      <span className="font-mono text-xs">{e.path}</span>
                      <span className="ml-auto text-xs text-muted-foreground">{e.title}</span>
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
