import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { getCmsPost, listCmsPosts } from "@/lib/content.public.functions";
import { renderMarkdown, extractHeadings, linkifyDocs } from "@/lib/markdown";

export const Route = createFileRoute("/docs/$slug")({
  loader: async ({ params }) => {
    let post: Awaited<ReturnType<typeof getCmsPost>> = null;
    let all: Array<{ slug: string; title: string }> = [];
    let cmsUnavailable = false;
    try {
      [post, all] = await Promise.all([
        getCmsPost({ data: { kind: "doc", slug: params.slug } }),
        listCmsPosts({ data: { kind: "doc" } }),
      ]);
    } catch (error) {
      cmsUnavailable = true;
      console.warn("[docs/$slug] CMS unavailable", {
        message: error instanceof Error ? error.message : "unknown error",
      });
    }
    if (!post && !cmsUnavailable) throw notFound();
    return { post, all, cmsUnavailable };
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Not found" }] };
    const { post } = loaderData;
    if (!post) return { meta: [{ title: "Documentation — QUE" }] };
    const title = post.seo_title ?? `${post.title} — QUE Docs`;
    const description = post.seo_description ?? post.excerpt ?? "QUE documentation.";
    const url = `/docs/${params.slug}`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { property: "og:url", content: url },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  notFoundComponent: () => (
    <div className="py-12 text-center">
      <h1 className="font-display text-3xl">Doc not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">We couldn't find that page.</p>
      <Link to="/docs" className="mt-6 inline-block text-sm underline">
        ← Back to docs
      </Link>
    </div>
  ),
  errorComponent: ({ error }) => (
    <div className="py-12 text-center text-destructive">{error.message}</div>
  ),
  component: DocPage,
});

type Related = { slug: string; title: string };

function findRelated(
  current: { slug: string; title: string; body_md: string },
  all: Array<{ slug: string; title: string }>,
): Related[] {
  const body = (current.body_md ?? "").toLowerCase();
  const scored: Array<{ slug: string; title: string; score: number }> = [];
  for (const other of all) {
    if (other.slug === current.slug) continue;
    const titleLc = other.title.toLowerCase();
    // word-level keyword score
    const keywords = titleLc
      .split(/[\s—\-:,/]+/)
      .filter((w) => w.length > 3 && !["with", "from", "your", "docs", "the", "and"].includes(w));
    let score = 0;
    for (const kw of keywords) {
      if (body.includes(kw)) score += 1;
    }
    // explicit slug or title mention
    if (body.includes(other.slug.toLowerCase())) score += 3;
    if (body.includes(titleLc)) score += 5;
    if (score > 0) scored.push({ ...other, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 4);
}

function DocPage() {
  const { post, all, cmsUnavailable } = Route.useLoaderData();

  if (!post) {
    return (
      <div className="py-12">
        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Documentation</p>
        <h1 className="font-display mt-3 text-3xl tracking-tight">Doc content unavailable</h1>
        <p className="mt-4 max-w-2xl text-muted-foreground">
          The content store could not be reached while rendering this page. The task-oriented{" "}
          <Link to="/documentation" className="underline hover:text-foreground">
            Documentation guide
          </Link>{" "}
          carries the same material in another format. If this persists, report it on{" "}
          <Link to="/contact" className="underline hover:text-foreground">
            the contact page
          </Link>
          .
        </p>
        <Link to="/docs" className="mt-8 inline-block text-sm underline">
          ← Back to docs
        </Link>
      </div>
    );
  }
  const html = useMemo(
    () => linkifyDocs(renderMarkdown(post.body_md), all, post.slug),
    [post.body_md, post.slug, all],
  );
  const headings = useMemo(
    () => extractHeadings(post.body_md).filter((h) => h.depth >= 2 && h.depth <= 3),
    [post.body_md],
  );
  const related = useMemo(() => findRelated(post, all), [post, all]);
  const idx = all.findIndex((d: { slug: string }) => d.slug === post.slug);
  const prev = idx > 0 ? all[idx - 1] : null;
  const next = idx >= 0 && idx < all.length - 1 ? all[idx + 1] : null;

  const articleRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [tocOpen, setTocOpen] = useState(false);

  // Copy buttons on code blocks
  useEffect(() => {
    const root = articleRef.current;
    if (!root) return;
    const onClick = (e: MouseEvent) => {
      const t = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-copy]");
      if (!t) return;
      const pre = t.closest(".code-block")?.querySelector("pre");
      const text = pre?.textContent ?? "";
      navigator.clipboard.writeText(text).then(() => {
        t.dataset.copied = "true";
        const orig = t.textContent;
        t.textContent = "Copied";
        setTimeout(() => {
          t.textContent = orig;
          delete t.dataset.copied;
        }, 1500);
      });
    };
    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, [html]);

  // Make headings keyboard-focusable (for skip-to-section behavior)
  useEffect(() => {
    const root = articleRef.current;
    if (!root) return;
    root.querySelectorAll<HTMLElement>("h2[id], h3[id], h4[id]").forEach((h) => {
      if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
    });
  }, [html]);

  // Scrollspy
  useEffect(() => {
    if (headings.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveId(visible[0].target.id);
      },
      { rootMargin: "-80px 0px -70% 0px", threshold: 0 },
    );
    headings.forEach((h) => {
      const el = document.getElementById(h.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [headings]);

  // On mount / hash change, smooth-scroll & focus the target heading
  useEffect(() => {
    const scrollToHash = () => {
      const id = window.location.hash.slice(1);
      if (!id) return;
      // wait a frame for the article HTML to be in the DOM
      requestAnimationFrame(() => {
        const el = document.getElementById(decodeURIComponent(id));
        if (!el) return;
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        (el as HTMLElement).focus({ preventScroll: true });
      });
    };
    scrollToHash();
    window.addEventListener("hashchange", scrollToHash);
    return () => window.removeEventListener("hashchange", scrollToHash);
  }, [html]);

  const onTocClick = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    history.replaceState(null, "", `#${id}`);
    (el as HTMLElement).focus({ preventScroll: true });
    setTocOpen(false);
  };

  const readingTime = Math.max(1, Math.round(post.body_md.split(/\s+/).length / 220));

  const tocList = (
    <ul className="mt-4 space-y-2 border-l border-border" role="list">
      {headings.map((h) => (
        <li key={h.id}>
          <a
            href={`#${h.id}`}
            onClick={(e) => onTocClick(e, h.id)}
            aria-current={activeId === h.id ? "location" : undefined}
            className={`block border-l-2 -ml-px py-1 text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-r ${
              activeId === h.id
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            } ${h.depth === 3 ? "pl-6" : "pl-3"}`}
          >
            {h.text}
          </a>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="grid grid-cols-1 gap-10 xl:grid-cols-[minmax(0,1fr)_220px]">
      <article className="min-w-0">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted-foreground"
        >
          <Link
            to="/docs"
            className="hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
          >
            Docs
          </Link>
          <span aria-hidden>/</span>
          <span className="text-foreground" aria-current="page">
            {post.title}
          </span>
        </nav>
        <h1 className="font-display mt-4 text-4xl tracking-tight lg:text-5xl">{post.title}</h1>
        {post.excerpt && (
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{post.excerpt}</p>
        )}
        <div className="mt-5 flex items-center gap-4 text-xs text-muted-foreground">
          <span>{readingTime} min read</span>
          {post.published_at && (
            <>
              <span aria-hidden>·</span>
              <span>Updated {new Date(post.published_at).toLocaleDateString()}</span>
            </>
          )}
        </div>

        {/* Mobile TOC */}
        {headings.length > 0 && (
          <details
            className="mt-6 rounded-lg border border-border bg-card p-3 xl:hidden"
            open={tocOpen}
            onToggle={(e) => setTocOpen((e.currentTarget as HTMLDetailsElement).open)}
          >
            <summary className="cursor-pointer list-none text-sm font-medium text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded">
              <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                On this page
              </span>
            </summary>
            <div className="mt-2 max-h-72 overflow-auto pr-2">{tocList}</div>
          </details>
        )}

        <div
          ref={articleRef}
          className="doc-prose mt-10"
          dangerouslySetInnerHTML={{ __html: html }}
        />

        {related.length > 0 && (
          <section
            aria-labelledby="related-heading"
            className="mt-16 rounded-xl border border-border bg-muted/30 p-6"
          >
            <h2 id="related-heading" className="font-display text-lg tracking-tight">
              Related documentation
            </h2>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {related.map((r) => (
                <li key={r.slug}>
                  <Link
                    to="/docs/$slug"
                    params={{ slug: r.slug }}
                    className="block rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground transition hover:border-foreground/40 hover:bg-muted/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    → {r.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <nav
          aria-label="Pagination"
          className="mt-12 grid grid-cols-1 gap-4 border-t border-border pt-8 sm:grid-cols-2"
        >
          {prev ? (
            <Link
              to="/docs/$slug"
              params={{ slug: prev.slug }}
              aria-label={`Previous: ${prev.title}`}
              rel="prev"
              className="group rounded-lg border border-border p-4 transition hover:border-foreground/40 hover:bg-muted/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                ← Previous
              </div>
              <div className="mt-1 font-medium text-foreground">{prev.title}</div>
            </Link>
          ) : (
            <div aria-hidden />
          )}
          {next ? (
            <Link
              to="/docs/$slug"
              params={{ slug: next.slug }}
              aria-label={`Next: ${next.title}`}
              rel="next"
              className="group rounded-lg border border-border p-4 text-right transition hover:border-foreground/40 hover:bg-muted/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Next →</div>
              <div className="mt-1 font-medium text-foreground">{next.title}</div>
            </Link>
          ) : (
            <div aria-hidden />
          )}
        </nav>

        <div className="mt-8 text-xs text-muted-foreground">
          Something missing or unclear?{" "}
          <a
            href={`mailto:docs@que.example?subject=${encodeURIComponent(`Docs feedback: ${post.title}`)}`}
            className="underline underline-offset-4 hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
          >
            Email the docs team
          </a>
          .
        </div>
      </article>

      {headings.length > 0 && (
        <aside className="hidden xl:block" aria-label="Table of contents">
          <div className="sticky top-24">
            <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
              On this page
            </div>
            {tocList}
          </div>
        </aside>
      )}

      {/* Sticky mobile prev/next navigator */}
      {(prev || next) && (
        <nav
          aria-label="Page navigation"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-3 py-2 shadow-[0_-2px_8px_rgba(0,0,0,0.06)] backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:hidden"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.5rem)" }}
        >
          <div className="flex items-center gap-2">
            {prev ? (
              <Link
                to="/docs/$slug"
                params={{ slug: prev.slug }}
                aria-label={`Previous: ${prev.title}`}
                rel="prev"
                className="flex min-h-11 flex-1 flex-col justify-center rounded-md border border-border px-3 py-2 text-left text-xs hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
                  ← Prev
                </span>
                <span className="truncate font-medium text-foreground">{prev.title}</span>
              </Link>
            ) : (
              <div className="flex-1" aria-hidden />
            )}
            {next ? (
              <Link
                to="/docs/$slug"
                params={{ slug: next.slug }}
                aria-label={`Next: ${next.title}`}
                rel="next"
                className="flex min-h-11 flex-1 flex-col justify-center rounded-md border border-border bg-foreground px-3 py-2 text-right text-xs text-background hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="text-[10px] uppercase tracking-widest opacity-80">Next →</span>
                <span className="truncate font-medium">{next.title}</span>
              </Link>
            ) : (
              <div className="flex-1" aria-hidden />
            )}
          </div>
        </nav>
      )}
    </div>
  );
}
