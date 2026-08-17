import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { listCmsPosts } from "@/lib/content.public.functions";
import {
  editorialArticles,
  editorialPillars,
  type EditorialArticle,
} from "@/lib/phase-9-editorial";
import { publicMetaFor } from "@/lib/public-meta";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";

type CmsPost = {
  slug: string;
  title: string;
  excerpt: string | null;
  published_at: string | null;
  cover_url?: string | null;
};

type BlogCard = Pick<
  EditorialArticle,
  | "slug"
  | "title"
  | "excerpt"
  | "label"
  | "publishedAt"
  | "updatedAt"
  | "readingMinutes"
  | "featured"
> & {
  source: "editorial" | "cms";
};

export const Route = createFileRoute("/blog")({
  loader: async (): Promise<{ cmsPosts: CmsPost[] }> => {
    let cmsPosts: CmsPost[] = [];
    try {
      cmsPosts = (await listCmsPosts({ data: { kind: "blog" } })) as CmsPost[];
    } catch (error) {
      console.warn("[blog] CMS list unavailable; serving governed editorial catalog", {
        message: error instanceof Error ? error.message : "unknown error",
      });
    }
    return { cmsPosts };
  },
  head: () => ({
    meta: publicMetaFor("/blog", {
      title: "Blog — QUE",
      description:
        "Practical editorial thinking about booking operations, availability, self-hosting, tenant isolation, and calm operational software.",
    }),
    links: [{ rel: "alternate", type: "application/rss+xml", href: "/rss.xml" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Blog",
          name: "QUE Blog",
          url: "/blog",
          description: "A publication for the work that happens in time.",
          publisher: { "@type": "Organization", name: "QUE", url: "/" },
        }),
      },
    ],
  }),
  component: BlogIndex,
});

function BlogIndex() {
  const { cmsPosts } = Route.useLoaderData();
  const [query, setQuery] = useState("");
  const [pillar, setPillar] = useState<(typeof editorialPillars)[number]["value"]>("all");
  const cards = useMemo<BlogCard[]>(() => {
    const staticCards: BlogCard[] = editorialArticles.map((article) => ({
      slug: article.slug,
      title: article.title,
      excerpt: article.excerpt,
      label: article.label,
      publishedAt: article.publishedAt,
      updatedAt: article.updatedAt,
      readingMinutes: article.readingMinutes,
      featured: article.featured,
      source: "editorial",
    }));
    const staticSlugs = new Set(staticCards.map((card) => card.slug));
    const cmsCards: BlogCard[] = (cmsPosts as CmsPost[])
      .filter((post) => !staticSlugs.has(post.slug))
      .map((post) => ({
        slug: post.slug,
        title: post.title,
        excerpt: post.excerpt ?? "Published QUE editorial content.",
        label: "QUE editorial",
        publishedAt: post.published_at ?? "",
        updatedAt: post.published_at ?? "",
        readingMinutes: 8,
        source: "cms",
      }));
    return [...staticCards, ...cmsCards];
  }, [cmsPosts]);

  const filteredCards = useMemo(() => {
    void cards;
    const normalized = query.trim().toLowerCase();
    return cards.filter((card) => {
      const matchesQuery =
        !normalized ||
        `${card.title} ${card.excerpt} ${card.label}`.toLowerCase().includes(normalized);
      const matchesPillar =
        pillar === "all" || card.label.toLowerCase().includes(pillar.split("-")[0]);
      return matchesQuery && matchesPillar;
    });
  }, [cards, pillar, query]);
  const featured = cards.filter((card) => card.featured).slice(0, 2);
  // /blog/$slug is nested under this route's tree but renders its own
  // full article layout. On nested matches the index component must
  // stay silent (rendering only the nested <Outlet />), otherwise the
  // parent <main> swallows the streamed article markup and the server
  // never emits the article body.
  const location = useLocation();
  if (location.pathname !== "/blog") return <Outlet />;

  return (
    <main className="phase-9-blog" aria-labelledby="blog-title">
      <PublicSiteNav />
      <section className="phase-9-blog__hero">
        <div className="phase-9-blog__hero-grid">
          <div>
            <p className="phase-9-blog__eyebrow">
              QUE Blog · A publication for the work that happens in time
            </p>
            <h1 id="blog-title">Ideas for building a better-running business.</h1>
            <p className="phase-9-blog__lede">
              The QUE Blog studies the work that sits around a booking: availability, customer
              movement, staff responsibility, follow-up, exceptions, deployment, and the evidence
              required to trust an operational system. Ideas to actually run your business better.
            </p>
            <div className="phase-9-blog__hero-actions">
              <a href="#reading-paths" className="phase-9-blog__primary">
                Choose a reading path <span aria-hidden="true">↓</span>
              </a>
              <Link to="/documentation" className="phase-9-blog__secondary">
                Open Documentation
              </Link>
            </div>
          </div>
          <aside className="phase-9-blog__manifesto" aria-label="Editorial promise">
            <span>Editorial promise</span>
            <p>
              Useful context over generic growth advice. Explicit evidence boundaries over polished
              implication. A clear next question over an oversized promise.
            </p>
            <dl>
              <div>
                <dt>4</dt>
                <dd>initial pillar pieces</dd>
              </div>
              <div>
                <dt>6</dt>
                <dd>durable editorial themes</dd>
              </div>
              <div>
                <dt>0</dt>
                <dd>fabricated customer stories</dd>
              </div>
            </dl>
          </aside>
        </div>
        <figure className="phase-9-blog__hero-visual">
          <img
            src="/marketing/que-brand-flow.png"
            alt="Illustrative signal-flow diagram representing how decisions move from signal to action."
            loading="lazy"
          />
          <figcaption>
            <span aria-hidden="true" />
            ILLUSTRATIVE — the signal-to-decision flow this publication studies
          </figcaption>
        </figure>
      </section>

      <section
        id="reading-paths"
        className="phase-9-blog__featured"
        aria-labelledby="featured-title"
      >
        <div className="phase-9-blog__section-heading">
          <p className="phase-9-blog__eyebrow">Start with the decision</p>
          <h2 id="featured-title">Featured reading paths</h2>
          <p>
            Begin with the question closest to the work in front of you. Each piece links back to
            product, documentation, resources, and contact routes without turning editorial context
            into a sales claim.
          </p>
        </div>
        <div className="phase-9-blog__featured-grid">
          {featured.map((card, index) => (
            <ArticleCard key={card.slug} card={card} index={index} featured />
          ))}
        </div>
      </section>

      <section className="phase-9-blog__library" aria-labelledby="library-title">
        <div className="phase-9-blog__section-heading">
          <p className="phase-9-blog__eyebrow">The library</p>
          <h2 id="library-title">Read by operating question.</h2>
          <p>
            Search by the question you are carrying. Filter by the pillar that best matches the
            responsibility you need to make visible.
          </p>
        </div>
        <div className="phase-9-blog__controls">
          <label htmlFor="blog-search">Search the library</label>
          <input
            id="blog-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Try “availability”, “tenant”, or “recovery”"
          />
          <div
            className="phase-9-blog__filters"
            role="group"
            aria-label="Filter by editorial pillar"
          >
            {editorialPillars.map((option) => (
              <button
                key={option.value}
                type="button"
                className={pillar === option.value ? "is-active" : ""}
                aria-pressed={pillar === option.value}
                onClick={() => setPillar(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <p className="phase-9-blog__result-count" role="status">
          {filteredCards.length} {filteredCards.length === 1 ? "piece" : "pieces"} in view
        </p>
        {filteredCards.length === 0 ? (
          <div className="phase-9-blog__empty">
            <h3>No article matches that question.</h3>
            <p>
              Try a broader phrase or reset the pillar filter. If the question is specific to your
              operation, use the monitored contact path.
            </p>
            <Link to="/contact">Ask QUE a question</Link>
          </div>
        ) : (
          <div className="phase-9-blog__library-grid">
            {filteredCards.map((card, index) => (
              <ArticleCard key={card.slug} card={card} index={index} />
            ))}
          </div>
        )}
      </section>

      <section className="phase-9-blog__footer-band" aria-labelledby="blog-next-title">
        <div>
          <p className="phase-9-blog__eyebrow">Continue with context</p>
          <h2 id="blog-next-title">The best article makes the next decision easier to inspect.</h2>
          <p>
            Use `/features` for capability surfaces, `/docs` for supported tasks, `/resources` for
            implementation artifacts, `/security` for technical boundaries, `/pricing` for
            commercial scope, and `/contact` when uncertainty needs a monitored response.
          </p>
        </div>
        <div className="phase-9-blog__footer-actions">
          <Link to="/resources">Open Resources</Link>
          <Link to="/contact">Talk through your workflow</Link>
        </div>
      </section>
      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </main>
  );
}

function ArticleCard({
  card,
  index,
  featured = false,
}: {
  card: BlogCard;
  index: number;
  featured?: boolean;
}) {
  return (
    <article
      className={
        featured ? "phase-9-blog__card phase-9-blog__card--featured" : "phase-9-blog__card"
      }
    >
      <div className="phase-9-blog__card-top">
        <span>{String(index + 1).padStart(2, "0")}</span>
        <span>{card.label}</span>
      </div>
      <h3>
        <Link to="/blog/$slug" params={{ slug: card.slug }}>
          {card.title}
        </Link>
      </h3>
      <p>{card.excerpt}</p>
      <footer>
        <span>{card.readingMinutes} min read</span>
        <time dateTime={card.updatedAt}>{formatDate(card.updatedAt)}</time>
        <Link to="/blog/$slug" params={{ slug: card.slug }}>
          Read article <span aria-hidden="true">↗</span>
        </Link>
      </footer>
    </article>
  );
}

function formatDate(value: string) {
  if (!value) return "Editorial catalog";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(
    new Date(value),
  );
}
