import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { getCmsPost, listCmsPosts } from "@/lib/content.public.functions";
import { renderMarkdown, extractHeadings } from "@/lib/markdown";

export const Route = createFileRoute("/docs/$slug")({
  loader: async ({ params }) => {
    const [post, all] = await Promise.all([
      getCmsPost({ data: { kind: "doc", slug: params.slug } }),
      listCmsPosts({ data: { kind: "doc" } }),
    ]);
    if (!post) throw notFound();
    return { post, all };
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Not found" }] };
    const { post } = loaderData;
    const title = post.seo_title ?? `${post.title} — QUE Docs`;
    const description =
      post.seo_description ?? post.excerpt ?? "QUE documentation.";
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
      <p className="mt-2 text-sm text-muted-foreground">
        We couldn't find that page.
      </p>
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

function DocPage() {
  const { post, all } = Route.useLoaderData();
  const html = useMemo(() => renderMarkdown(post.body_md), [post.body_md]);
  const headings = useMemo(
    () => extractHeadings(post.body_md).filter((h) => h.depth >= 2 && h.depth <= 3),
    [post.body_md],
  );
  const idx = all.findIndex((d: { slug: string }) => d.slug === post.slug);
  const prev = idx > 0 ? all[idx - 1] : null;
  const next = idx >= 0 && idx < all.length - 1 ? all[idx + 1] : null;

  const articleRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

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

  const readingTime = Math.max(1, Math.round(post.body_md.split(/\s+/).length / 220));

  return (
    <div className="grid grid-cols-1 gap-10 xl:grid-cols-[1fr_220px]">
      <article className="min-w-0">
        <nav className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">
          <Link to="/docs" className="hover:text-foreground">Docs</Link>
          <span>/</span>
          <span className="text-foreground">{post.title}</span>
        </nav>
        <h1 className="font-display mt-4 text-4xl tracking-tight lg:text-5xl">
          {post.title}
        </h1>
        {post.excerpt && (
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            {post.excerpt}
          </p>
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

        <div
          ref={articleRef}
          className="doc-prose mt-10"
          dangerouslySetInnerHTML={{ __html: html }}
        />

        <div className="mt-16 grid grid-cols-1 gap-4 border-t border-border pt-8 sm:grid-cols-2">
          {prev ? (
            <Link
              to="/docs/$slug"
              params={{ slug: prev.slug }}
              className="group rounded-lg border border-border p-4 transition hover:border-foreground/40 hover:bg-muted/40"
            >
              <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                ← Previous
              </div>
              <div className="mt-1 font-medium text-foreground">{prev.title}</div>
            </Link>
          ) : <div />}
          {next ? (
            <Link
              to="/docs/$slug"
              params={{ slug: next.slug }}
              className="group rounded-lg border border-border p-4 text-right transition hover:border-foreground/40 hover:bg-muted/40"
            >
              <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                Next →
              </div>
              <div className="mt-1 font-medium text-foreground">{next.title}</div>
            </Link>
          ) : <div />}
        </div>

        <div className="mt-8 text-xs text-muted-foreground">
          Something missing or unclear?{" "}
          <a
            href={`mailto:docs@que.example?subject=${encodeURIComponent(`Docs feedback: ${post.title}`)}`}
            className="underline underline-offset-4 hover:text-foreground"
          >
            Email the docs team
          </a>
          .
        </div>
      </article>

      {headings.length > 0 && (
        <aside className="hidden xl:block">
          <div className="sticky top-24">
            <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
              On this page
            </div>
            <ul className="mt-4 space-y-2 border-l border-border">
              {headings.map((h) => (
                <li key={h.id}>
                  <a
                    href={`#${h.id}`}
                    className={`block border-l-2 -ml-px py-1 text-sm transition ${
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
          </div>
        </aside>
      )}
    </div>
  );
}
