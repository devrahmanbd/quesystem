import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import marketingCss from "../styles/marketing-v3.css?url";
import { getCmsPost } from "@/lib/content.public.functions";
import { renderMarkdown } from "@/lib/markdown";
import {
  editorialArticles,
  meaningfulEditorialWordCount,
  type EditorialArticle,
} from "@/lib/phase-9-editorial";
import { fitMetaTitle } from "@/lib/public-seo";
import { publicMetaFor, canonicalLink, siteStructuredDataScripts } from "@/lib/public-meta";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";

type CmsArticle = {
  slug: string;
  title: string;
  excerpt: string | null;
  body_md: string;
  cover_url: string | null;
  seo_title: string | null;
  seo_description: string | null;
  published_at: string | null;
};

type ArticleRecord = {
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  seoTitle: string;
  seoDescription: string;
  publishedAt: string;
  updatedAt: string;
  coverUrl?: string | null;
  author: string;
  reviewer: string;
  readingMinutes: number;
  relatedSlugs: string[];
  keywords: string[];
  source: "editorial" | "cms";
};

export const Route = createFileRoute("/blog/$slug")({
  loader: async ({ params }) => {
    const editorial = editorialArticles.find((article) => article.slug === params.slug);
    if (editorial) return toArticleRecord(editorial);
    try {
      const post = (await getCmsPost({
        data: { kind: "blog", slug: params.slug },
      })) as CmsArticle | null;
      if (post) return toCmsRecord(post);
    } catch (error) {
      console.warn("[blog] CMS article unavailable", {
        slug: params.slug,
        message: error instanceof Error ? error.message : "unknown error",
      });
    }
    throw notFound();
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Article not found — QUE" }] };
    const title = loaderData.seoTitle;
    const description = loaderData.seoDescription;
    const url = `/blog/${params.slug}`;
    const fullUrl = `https://que.qubickle.com${url}`;
    return {
      meta: [
        ...publicMetaFor(url, { title, description, ogImage: `/marketing/og-${params.slug}.png` }),
        { property: "og:type", content: "article" },
        { property: "article:published_time", content: loaderData.publishedAt },
        { property: "article:modified_time", content: loaderData.updatedAt },
        ...(loaderData.coverUrl
          ? [{ property: "og:image" as const, content: loaderData.coverUrl }]
          : []),
        ...(loaderData.keywords.length
          ? [{ name: "keywords", content: loaderData.keywords.join(", ") }]
          : []),
      ],
      links: [canonicalLink(url), { rel: "stylesheet", href: marketingCss }],
      scripts:
        typeof window !== "undefined"
          ? []
          : [
              ...siteStructuredDataScripts(),
              {
                type: "application/ld+json",
                children: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "Article",
                  headline: loaderData.title,
                  description,
                  datePublished: loaderData.publishedAt,
                  dateModified: loaderData.updatedAt,
                  image: loaderData.coverUrl ?? undefined,
                  keywords: loaderData.keywords.length ? loaderData.keywords.join(", ") : undefined,
                  wordCount: meaningfulEditorialWordCount(loaderData.body),
                  mainEntityOfPage: { "@type": "WebPage", "@id": fullUrl },
                  author: { "@type": "Organization", name: "QUE — a product of QUBICKLE" },
                  reviewer: { "@type": "Organization", name: loaderData.reviewer },
                  publisher: {
                    "@type": "Organization",
                    name: "QUBICKLE",
                    url: "https://que.qubickle.com/",
                    logo: { "@type": "ImageObject", url: "/que-logo.svg" },
                  },
                }),
              },
              {
                type: "application/ld+json",
                children: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "BreadcrumbList",
                  itemListElement: [
                    {
                      "@type": "ListItem",
                      position: 1,
                      name: "Blog",
                      item: "https://que.qubickle.com/blog",
                    },
                    {
                      "@type": "ListItem",
                      position: 2,
                      name: loaderData.title,
                      item: fullUrl,
                    },
                  ],
                }),
              },
            ],
    };
  },
  notFoundComponent: () => (
    <main className="phase-9-article-not-found">
      <h1>That article is not available.</h1>
      <p>The editorial catalog may have changed, or the requested piece may not be published.</p>
      <Link to="/blog">Return to the Blog</Link>
    </main>
  ),
  errorComponent: ({ error }) => (
    <main className="phase-9-article-not-found">
      <h1>We could not load this article.</h1>
      <p>{error.message}</p>
      <Link to="/blog">Return to the Blog</Link>
    </main>
  ),
  component: BlogPost,
});

function BlogPost() {
  const article = Route.useLoaderData() as ArticleRecord;
  const headings = extractHeadings(article.body);
  const related = article.relatedSlugs
    .map((slug) => editorialArticles.find((item) => item.slug === slug))
    .filter((item): item is EditorialArticle => Boolean(item));
  return (
    <main className="phase-9-article" aria-labelledby="article-title">
      <PublicSiteNav />
      <header className="phase-9-article__hero">
        <div className="phase-9-article__hero-inner">
          <Link to="/blog" className="phase-9-article__back">
            ← Blog / Editorial library
          </Link>
          <p className="phase-9-blog__eyebrow">
            {article.source === "editorial" ? "Governed editorial" : "Published QUE editorial"}
          </p>
          <h1 id="article-title">{article.title}</h1>
          <p className="phase-9-article__dek">{article.excerpt}</p>
          <div className="phase-9-article__byline" aria-label="Article accountability">
            <span>By {article.author}</span>
            <span>Reviewed by {article.reviewer}</span>
            <time dateTime={article.updatedAt}>Updated {formatDate(article.updatedAt)}</time>
            <span>{article.readingMinutes} min read</span>
          </div>
        </div>
        {article.coverUrl ? (
          <img
            className="phase-9-article__cover"
            src={article.coverUrl}
            alt={article.title}
            loading="lazy"
          />
        ) : (
          <figure className="phase-9-article__cover phase-9-article__cover--fallback">
            <img
              src="/marketing/que-brand-flow.png"
              alt="Illustrative signal-flow diagram marking the editorial evidence boundary."
              loading="lazy"
            />
            <figcaption>
              <span aria-hidden="true" />
              ILLUSTRATIVE — editorial boundary visual for this piece
            </figcaption>
          </figure>
        )}
      </header>
      <div className="phase-9-article__layout">
        <aside className="phase-9-article__toc" aria-label="On this page">
          <p>On this page</p>
          <ol>
            {headings.slice(0, 12).map((heading) => (
              <li key={heading.id}>
                <a href={`#${heading.id}`}>{heading.label}</a>
              </li>
            ))}
          </ol>
          <div className="phase-9-article__evidence">
            <strong>Evidence boundary</strong>
            <p>
              Product statements are scoped to current evidence. Recommendations are
              recommendations. Scenarios are labeled. No customer outcome is implied without
              provenance.
            </p>
          </div>
        </aside>
        <article
          className="phase-9-article__body prose prose-neutral max-w-none dark:prose-invert"
          dangerouslySetInnerHTML={{ __html: renderMarkdown(article.body) }}
        />
      </div>
      <section className="phase-9-article__related" aria-labelledby="related-title">
        <div>
          <p className="phase-9-blog__eyebrow">Keep the question moving</p>
          <h2 id="related-title">Related reading</h2>
          <p>
            Continue into a neighboring operating question, then use the product and documentation
            routes when you need a current capability or implementation boundary.
          </p>
        </div>
        <div className="phase-9-article__related-grid">
          {related.map((item) => (
            <article key={item.slug}>
              <span>{item.label}</span>
              <h3>
                <Link to="/blog/$slug" params={{ slug: item.slug }}>
                  {item.title}
                </Link>
              </h3>
              <p>{item.excerpt}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="phase-9-article__cta">
        <div>
          <p className="phase-9-blog__eyebrow">A monitored next step</p>
          <h2>Have a question this article cannot responsibly answer?</h2>
          <p>
            Use the Documentation and Resources routes for supported detail. If the answer depends
            on your team, deployment, or operating context, send the question to QUE with enough
            detail for a useful response.
          </p>
        </div>
        <div className="phase-9-blog__footer-actions">
          <a href="/documentation">Read Documentation</a>
          <Link to="/contact">Talk to QUE</Link>
        </div>
      </section>
      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </main>
  );
}

function toArticleRecord(article: EditorialArticle): ArticleRecord {
  return {
    slug: article.slug,
    title: article.title,
    excerpt: article.excerpt,
    body: article.markdown,
    seoTitle: fitMetaTitle(`${article.title} — QUE Blog`),
    seoDescription: article.excerpt,
    publishedAt: article.publishedAt,
    updatedAt: article.updatedAt,
    author: article.author,
    reviewer: article.reviewer,
    readingMinutes: article.readingMinutes,
    relatedSlugs: article.relatedSlugs,
    keywords: article.keywords,
    source: "editorial",
  };
}

function toCmsRecord(post: CmsArticle): ArticleRecord {
  return {
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt ?? "Published QUE editorial content.",
    body: post.body_md,
    seoTitle: fitMetaTitle(post.seo_title ?? `${post.title} — QUE Blog`),
    seoDescription: post.seo_description ?? post.excerpt ?? "Published QUE editorial content.",
    publishedAt: post.published_at ?? new Date().toISOString(),
    updatedAt: post.published_at ?? new Date().toISOString(),
    coverUrl: post.cover_url,
    author: "QUE Editorial Team",
    reviewer: "QUE Editorial Team",
    readingMinutes: Math.max(5, Math.ceil(meaningfulEditorialWordCount(post.body_md) / 220)),
    relatedSlugs: [],
    keywords: [],
    source: "cms",
  };
}

function extractHeadings(markdown: string) {
  return markdown.split("\n").flatMap((line) => {
    const match = line.match(/^##\s+(.+)$/);
    if (!match) return [];
    const label = match[1].replace(/[*_`]/g, "").trim();
    return [{ label, id: slugify(label) }];
  });
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(
    new Date(value),
  );
}
