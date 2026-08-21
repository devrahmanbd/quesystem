import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { listCmsPosts } from "@/lib/content.public.functions";
import {
  editorialArticles,
  editorialPillars,
  meaningfulEditorialWordCount,
  type EditorialArticle,
} from "@/lib/phase-9-editorial";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";

/* ------------------------------------------------------------------ */
/* QUE JOURNAL — editorial archive data (presentation layer only).   */
/* The underlying articles, authors, dates and URLs are untouched.    */
/* ------------------------------------------------------------------ */

type ArticleVisual = {
  src: string;
  alt: string;
};

type JournalArticle = Pick<
  EditorialArticle,
  | "slug"
  | "title"
  | "excerpt"
  | "pillar"
  | "label"
  | "author"
  | "publishedAt"
  | "updatedAt"
  | "readingMinutes"
> & {
  /** editorial deck: which hierarchy the piece belongs to */
  deck: "featured" | "latest" | "deep-read" | "practical";
  type: "idea" | "practical";
  visual: ArticleVisual;
};

const VISUALS: Record<string, ArticleVisual> = {
  "appointment-management-productivity": {
    src: "/marketing/que-journal-featured.png",
    alt: "A week running as a four-part machine: enquiries answered, appointments confirmed, days delivered, evidence written.",
  },
  "manual-scheduling-productivity-cost": {
    src: "/marketing/que-journal-context.png",
    alt: "A tangle of interrupted signals narrowing through a calm rail into one kept promise.",
  },
  "appointment-management-salons-studios": {
    src: "/marketing/que-journal-featured.png",
    alt: "A lattice of chairs, rooms and practitioners resolving into honest bookable slots.",
  },
  "appointment-management-clinics-medspas": {
    src: "/marketing/que-journal-trust.png",
    alt: "Consultation states flowing into treatment eligibility, with the booking record as evidence.",
  },
  "multi-location-appointment-control": {
    src: "/marketing/que-journal-deepread.png",
    alt: "Several site fronts resolving into one central computed model with a shared read.",
  },
  "ten-minute-weekly-review": {
    src: "/marketing/que-journal-context.png",
    alt: "A narrow weekly rhythm: five reads of the record ending in one written change.",
  },
};

function toJournal(article: EditorialArticle): JournalArticle {
  const minutes = article.readingMinutes;
  const deck: JournalArticle["deck"] = article.featured
    ? "deep-read"
    : minutes >= 15
      ? "latest"
      : "practical";
  return {
    slug: article.slug,
    title: article.title,
    excerpt: article.excerpt,
    pillar: article.pillar,
    label: article.label,
    author: article.author,
    publishedAt: article.publishedAt,
    updatedAt: article.updatedAt,
    readingMinutes: article.readingMinutes,
    deck,
    type: deck === "practical" ? "practical" : "idea",
    visual: VISUALS[article.slug] ?? { src: "/marketing/que-brand-flow.png", alt: article.title },
  };
}

/* Point of view: real statements drawn from the journal's own writing. */
const POINT_OF_VIEW = [
  {
    statement: "Appointment management decides productivity quietly.",
    note: "It decides what the team's hours are spent on — answer policy in the policy, work in the people.",
    slug: "appointment-management-productivity",
  },
  {
    statement: "Availability is a policy, not a grid.",
    note: "Honest slots are slots the system refused the impossible versions of.",
    slug: "appointment-management-productivity",
  },
  {
    statement: "The record before the ritual, the policy before the record.",
    note: "The ten-minute review only compounds when the evidence underneath it is trustworthy.",
    slug: "ten-minute-weekly-review",
  },
  {
    statement: "Confirmation is a workflow, not a phone call.",
    note: "Deposits and reminders only work when they are the same workflow answering one question.",
    slug: "appointment-management-salons-studios",
  },
  {
    statement: "Control you can read is worth more than control you compile.",
    note: "The operator's job is reading the picture, not rebuilding it every Friday.",
    slug: "multi-location-appointment-control",
  },
];

const PRACTICAL_TOPICS = [
  "appointment management",
  "productivity",
  "scheduling",
  "booking",
  "studios & salons",
  "clinics & med spas",
  "multi-location",
];

type FilterState = { topic: string; type: string; q: string };

function readFilterFromUrl(): FilterState {
  if (typeof window === "undefined") return { topic: "all", type: "all", q: "" };
  const params = new URLSearchParams(window.location.search);
  return {
    topic: params.get("topic") ?? "all",
    type: params.get("type") ?? "all",
    q: params.get("q") ?? "",
  };
}

function writeFilterToUrl(next: FilterState) {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams();
  if (next.topic !== "all") params.set("topic", next.topic);
  if (next.type !== "all") params.set("type", next.type);
  if (next.q.trim()) params.set("q", next.q.trim());
  const search = params.toString();
  const url = search ? `/blog?${search}` : "/blog";
  window.history.replaceState(null, "", url);
}

/* ------------------------------------------------------------------ */
/* Route                                                              */
/* ------------------------------------------------------------------ */

type CmsPost = {
  slug: string;
  title: string;
  excerpt: string | null;
  published_at: string | null;
  cover_url?: string | null;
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
  head: () => {
    const itemSchema = editorialArticles.map((article, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: {
        "@type": "Article",
        headline: article.title,
        description: article.excerpt,
        datePublished: article.publishedAt,
        dateModified: article.updatedAt,
        keywords: article.keywords.join(", "),
        author: { "@type": "Organization", name: article.author },
        publisher: { "@type": "Organization", name: "QUBICKLE", url: "https://que.qubickle.com/" },
        url: `https://que.qubickle.com/blog/${article.slug}`,
        mainEntityOfPage: `https://que.qubickle.com/blog/${article.slug}`,
      },
    }));
    return {
      meta: publicMetaFor("/blog", {
        keywords: keywordsFor("/blog"),
        title: "QUE Journal — Productivity & Appointments — QUE",
        description:
          "QUE Journal, from QUE — a product of QUBICKLE: how appointment management decides productivity, with playbooks for salons, clinics and multi-location teams.",
      }),
      links: [{ rel: "alternate", type: "application/rss+xml", href: "/rss.xml" }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: "QUE Journal",
            url: "https://que.qubickle.com/blog",
            description:
              "How appointment management decides productivity — productivity systems and playbooks for studios & salons, clinics & med spas, and multi-location teams. From QUE, a product of QUBICKLE.",
            publisher: { "@type": "Organization", name: "QUBICKLE", url: "https://que.qubickle.com/" },
          }),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "Latest from QUE Journal",
            itemListElement: itemSchema,
          }),
        },
      ],
    };
  },
  component: BlogIndex,
});

function BlogIndex() {
  const { cmsPosts } = Route.useLoaderData();
  const location = useLocation();

  // On nested article matches, stay silent and render only the article.
  if (location.pathname !== "/blog") return <Outlet />;

  const initial = readFilterFromUrl();
  const [topic, setTopic] = useState(initial.topic);
  const [type, setType] = useState(initial.type);
  const [query, setQuery] = useState(initial.q);
  const [visibleCount, setVisibleCount] = useState(6);

  useEffect(() => {
    writeFilterToUrl({ topic, type, q: query });
  }, [topic, type, query]);

  const articles = useMemo<JournalArticle[]>(() => {
    const fromEditorial = editorialArticles.map(toJournal);
    const editorialSlugs = new Set(fromEditorial.map((a) => a.slug));
    const fromCms: JournalArticle[] = (cmsPosts as CmsPost[])
      .filter((post) => !editorialSlugs.has(post.slug))
      .map((post) => ({
        slug: post.slug,
        title: post.title,
        excerpt: post.excerpt ?? "Published QUE editorial content.",
        pillar: "productivity-systems" as const,
        label: "QUE editorial",
        author: "QUE editorial",
        publishedAt: post.published_at ?? "",
        updatedAt: post.published_at ?? "",
        readingMinutes: 8,
        deck: "latest" as const,
        type: "idea" as const,
        visual: post.cover_url
          ? { src: post.cover_url, alt: post.title }
          : { src: "/marketing/que-brand-flow.png", alt: post.title },
      }));
    return [...fromEditorial, ...fromCms];
  }, [cmsPosts]);

  const featured = useMemo(
    () => articles.find((a) => a.slug === "appointment-management-productivity") ?? articles[0],
    [articles],
  );
  const deepRead = useMemo(
    () =>
      [...articles]
        .filter((a) => a.deck === "deep-read")
        .sort((a, b) => b.readingMinutes - a.readingMinutes)[0],
    [articles],
  );
  const latestPool = useMemo(
    () =>
      articles.filter(
        (a) => a.slug !== featured.slug && (!deepRead || a.slug !== deepRead.slug),
      ),
    [articles, featured, deepRead],
  );

  const normalize = (value: string) => value.trim().toLowerCase();
  const matchesQuery = useCallback(
    (card: JournalArticle, normalized: string) =>
      !normalized ||
      `${card.title} ${card.excerpt} ${card.label} ${card.pillar} ${card.author}`
        .toLowerCase()
        .includes(normalized),
    [],
  );
  const matchesTopic = useCallback((card: JournalArticle, topicValue: string) => {
    if (topicValue === "all") return true;
    return card.pillar === topicValue;
  }, []);
  const matchesType = useCallback((card: JournalArticle, typeValue: string) => {
    if (typeValue === "all") return true;
    return card.type === typeValue;
  }, []);

  const normalizedQuery = normalize(query);
  const filtered = articles.filter(
    (card) => matchesQuery(card, normalizedQuery) && matchesTopic(card, topic) && matchesType(card, type),
  );

  const visibleList = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;
  const latestVisible = visibleList.filter(
    (a) => a.slug !== featured.slug && a.slug !== deepRead.slug,
  );

  const activeSearch = normalizedQuery.length > 0 || topic !== "all" || type !== "all";

  const resetFilters = () => {
    setTopic("all");
    setType("all");
    setQuery("");
    setVisibleCount(6);
  };

  return (
    <main id="que-main-content" tabIndex={-1} className="que-journal que-site-palette" aria-labelledby="journal-title">
      <PublicSiteNav />

      {/* ————— HERO ————— */}
      <section className="que-journal__hero" aria-labelledby="journal-title">
        <div className="que-journal__hero-inner">
          <div className="que-journal__hero-copy">
            <p className="que-journal__eyebrow">
              <span className="que-journal__eyebrow-mark" aria-hidden="true" />
              QUE JOURNAL
            </p>
            <h1 id="journal-title">Ideas for building a better-running business.</h1>
            <p className="que-journal__lede">
              The QUE Journal — from QUE, a product of QUBICKLE — studies how time-based
              teams spend their hours and how appointment management quietly decides
              productivity. Playbooks for studios and salons, clinics and med spas, and
              multi-location teams. Read by the question you are carrying, not by the date
              something was published.
            </p>
            <div className="que-journal__hero-actions">
              <a href="#journal-latest" className="que-journal__cta que-journal__cta--solid">
                What we're thinking now
              </a>
              <a href="#journal-topics" className="que-journal__cta que-journal__cta--ghost">
                Browse by topic
              </a>
            </div>
          </div>
          <figure className="que-journal__hero-figure">
            <img
              src="/marketing/que-journal-hero.png"
              alt="An operational landscape: streams of requests converging through a decision node into orderly bookings, schedules, customers and resources."
              loading="eager"
            />
            <figcaption>
              Signal → context → action. The flow this journal studies.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ————— S1 FEATURED STORY ————— */}
      <section className="que-journal__featured" aria-labelledby="featured-title">
        <div className="que-journal__section-head">
          <p className="que-journal__eyebrow">
            <span className="que-journal__eyebrow-mark" aria-hidden="true" />
            THE STORY WE'D START WITH
          </p>
          <h2 id="featured-title">Featured story</h2>
        </div>
        <ArticleFeature article={featured} />
      </section>

      {/* ————— S2 TOPIC NAVIGATION ————— */}
      <nav id="journal-topics" className="que-journal__topics" aria-label="Topics">
        <div className="que-journal__section-head">
          <p className="que-journal__eyebrow">
            <span className="que-journal__eyebrow-mark" aria-hidden="true" />
            TOPIC WORLDS
          </p>
          <h2>Explore what matters to you.</h2>
          <p>
            Four working topics, each anchored by real writing. Only topics with published
            articles appear below.
          </p>
        </div>
        <div className="que-journal__topic-row" role="tablist" aria-label="Journal topics">
          {editorialPillars.map((option) => {
            const active = topic === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={active}
                className={`que-journal__topic${active ? " is-active" : ""}`}
                onClick={() => {
                  setTopic(active ? "all" : option.value);
                  setVisibleCount(6);
                }}
              >
                <span className="que-journal__topic-label">{option.label}</span>
                <span className="que-journal__topic-count">
                  {option.value === "all"
                    ? articles.length
                    : articles.filter((a) => a.pillar === option.value).length}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* ————— S3 LATEST THINKING ————— */}
      <section id="journal-latest" className="que-journal__latest" aria-labelledby="latest-title">
        <div className="que-journal__section-head">
          <p className="que-journal__eyebrow">
            <span className="que-journal__eyebrow-mark" aria-hidden="true" />
            WHAT WE'RE THINKING ABOUT NOW
          </p>
          <h2 id="latest-title">Latest thinking</h2>
        </div>

        <JournalSearch value={query} onChange={setQuery} />

        <div className="que-journal__controls">
          <span className="que-journal__filter-label">Filter</span>
          <div className="que-journal__filter-group" role="group" aria-label="Content type">
            {[
              { value: "all", label: "Everything" },
              { value: "idea", label: "Ideas" },
              { value: "practical", label: "Practical" },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                className={`que-journal__type-chip${type === option.value ? " is-active" : ""}`}
                aria-pressed={type === option.value}
                onClick={() => {
                  setType(option.value);
                  setVisibleCount(6);
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {activeSearch && (
          <div className="que-journal__active-filters">
            <span>
              Refining by{" "}
              {[topic !== "all" && editorialPillars.find((p) => p.value === topic)?.label, type !== "all" && (type === "idea" ? "ideas" : "practical"), query.trim() && `"${query.trim()}"`]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <button type="button" onClick={resetFilters}>
              Clear filters
            </button>
          </div>
        )}

        {visibleList.length === 0 ? (
          <JournalEmpty query={query} onReset={resetFilters} featured={featured} articles={articles} />
        ) : (
          <>
            <div className="que-journal__grid">
              {latestVisible.map((article, index) => (
                <ArticleEntry key={article.slug} article={article} rank={index} wide={index === 2} />
              ))}
            </div>
            {hasMore && (
              <div className="que-journal__load-more">
                <button
                  type="button"
                  className="que-journal__cta que-journal__cta--ghost"
                  onClick={() => setVisibleCount((count) => count + 6)}
                >
                  Show more articles
                  <span aria-hidden="true">↓</span>
                </button>
                <p className="que-journal__result-note">
                  {visibleList.length} of {filtered.length} article{filtered.length === 1 ? "" : "s"} shown
                </p>
              </div>
            )}
          </>
        )}
      </section>

      {/* ————— S4 DEEP READ ————— */}
      {deepRead && (
        <section className="que-journal__deepread" aria-labelledby="deepread-title">
          <div className="que-journal__section-head que-journal__section-head--on-dark">
            <p className="que-journal__eyebrow">
              <span className="que-journal__eyebrow-mark" aria-hidden="true" />
              LONG FORM
            </p>
            <h2 id="deepread-title" className="que-journal__on-dark">Worth the extra ten minutes.</h2>
            <p className="que-journal__on-dark">
              Long-form pieces that change how you evaluate an operating system.
            </p>
          </div>
          <ArticleFeature article={deepRead} orientation="visual-first" />
        </section>
      )}

      {/* ————— S5 PRACTICAL ————— */}
      <section className="que-journal__practical" aria-labelledby="practical-title">
        <div className="que-journal__section-head">
          <p className="que-journal__eyebrow">
            <span className="que-journal__eyebrow-mark" aria-hidden="true" />
            ACTIONABLE
          </p>
          <h2 id="practical-title">Useful tomorrow morning.</h2>
          <p>
            Writing about scheduling, booking operations, customer communication, team
            coordination, implementation and workflows — ordered to be applied, not admired.
          </p>
        </div>
        <div className="que-journal__practical-grid">
          {articles
            .filter((a) => a.type === "practical")
            .map((article) => (
              <PracticalEntry key={article.slug} article={article} />
            ))}
        </div>
        <p className="que-journal__practical-note">
          Topics covered: {PRACTICAL_TOPICS.map((t) => t).join(" · ")}.
        </p>
      </section>

      {/* ————— S6 POINT OF VIEW ————— */}
      <section className="que-journal__pov" aria-labelledby="pov-title">
        <div className="que-journal__section-head">
          <p className="que-journal__eyebrow">
            <span className="que-journal__eyebrow-mark" aria-hidden="true" />
            WHAT WE BELIEVE ABOUT WORK
          </p>
          <h2 id="pov-title">The QUE point of view.</h2>
        </div>
        <ul className="que-journal__pov-list">
          {POINT_OF_VIEW.map((item, index) => (
            <li key={index} className="que-journal__pov-item">
              <Link to="/blog/$slug" params={{ slug: item.slug }}>
                <span className="que-journal__pov-number">{String(index + 1).padStart(2, "0")}</span>
                <span className="que-journal__pov-statement">{item.statement}</span>
                <span className="que-journal__pov-note">{item.note}</span>
                <span className="que-journal__pov-arrow" aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ————— S7 IDEA → PRODUCT ————— */}
      <section className="que-journal__bridge-product" aria-labelledby="bridge-product-title">
        <div className="que-journal__section-head">
          <p className="que-journal__eyebrow">
            <span className="que-journal__eyebrow-mark" aria-hidden="true" />
            FROM PAPER TO PRODUCT
          </p>
          <h2 id="bridge-product-title">When an idea becomes a product.</h2>
        </div>
        <div className="que-journal__bridge-flow">
          <div className="que-journal__bridge-step">
            <span className="que-journal__bridge-tag">The operational problem</span>
            <p>Context switching, opaque availability, shared-tenant risk, rented control.</p>
          </div>
          <span className="que-journal__bridge-arrow" aria-hidden="true">→</span>
          <div className="que-journal__bridge-step">
            <span className="que-journal__bridge-tag">What QUE learned</span>
            <p>
              Write it down first. The journal's essays are the working notes behind what the
              product does.
            </p>
          </div>
          <span className="que-journal__bridge-arrow" aria-hidden="true">→</span>
          <div className="que-journal__bridge-step">
            <span className="que-journal__bridge-tag">How the product addresses it</span>
            <Link to="/features">See the features built from these ideas ↗</Link>
          </div>
        </div>
      </section>

      {/* ————— S8 AUTHOR / EDITORIAL TRUST ————— */}
      <section className="que-journal__authors" aria-labelledby="authors-title">
        <div className="que-journal__section-head">
          <p className="que-journal__eyebrow">
            <span className="que-journal__eyebrow-mark" aria-hidden="true" />
            WHO WRITES THIS
          </p>
          <h2 id="authors-title">Editorial practice, not an anonymous feed.</h2>
        </div>
        <div className="que-journal__author-card">
          <div className="que-journal__author-identity">
            <div className="que-journal__author-mark" aria-hidden="true">Q</div>
            <div>
              <p className="que-journal__author-name">QUE Product Editorial</p>
              <p className="que-journal__author-role">
                Written by QUE Product Editorial and reviewed by QUE Product, Engineering and
                Security — every piece names its author and its reviewer.
              </p>
            </div>
          </div>
          <dl className="que-journal__author-facts">
            <div>
              <dt>{editorialArticles.length}</dt>
              <dd>long-form pieces published</dd>
            </div>
            <div>
              <dt>
                {Math.round(
                  editorialArticles.reduce(
                    (sum, article) => sum + meaningfulEditorialWordCount(article.markdown),
                    0,
                  ) / editorialArticles.length,
                )}
              </dt>
              <dd>average words per piece</dd>
            </div>
            <div>
              <dt>{new Date().toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" })}</dt>
              <dd>journal last updated</dd>
            </div>
          </dl>
        </div>
        <p className="que-journal__author-note">
          Every article links its sources inside the product documentation, and every claim
          distinguishes scenario from evidence. Nothing here is padded.
        </p>
      </section>

      {/* ————— S10 RESOURCE BRIDGE ————— */}
      <section className="que-journal__bridge-resource" aria-labelledby="bridge-resource-title">
        <div className="que-journal__bridge-resource-inner">
          <div>
            <p className="que-journal__eyebrow">
              <span className="que-journal__eyebrow-mark" aria-hidden="true" />
              IDEAS → ARTIFACTS
            </p>
            <h2 id="bridge-resource-title">Looking for something practical?</h2>
            <p>
              This journal publishes ideas, perspective and opinion. Resources publishes the
              playbooks, guides and templates that put them to work.
            </p>
          </div>
          <Link to="/resources" className="que-journal__cta que-journal__cta--solid">
            Explore Resources <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>

      {/* ————— S11 PRODUCT BRIDGE / FINAL CTA ————— */}
      <section className="que-journal__final" aria-labelledby="final-title">
        <div className="que-journal__final-inner">
          <h2 id="final-title">Turn the ideas into something real.</h2>
          <p>
            See how QUE turns operational thinking into a real product — then decide whether
            the way it works matches the way your business runs.
          </p>
          <nav className="que-journal__final-links" aria-label="Continue to product">
            <Link to="/features">Features</Link>
            <Link to="/why-que">Why QUE</Link>
            <Link to="/platform/$slug" params={{ slug: "booking-engine" }}>Booking Engine</Link>
            <Link to="/solutions">Solutions</Link>
            <Link to="/pricing">Pricing</Link>
          </nav>
          <Link to="/features" className="que-journal__cta que-journal__cta--solid que-journal__cta--large">
            Start with QUE <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>

      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* Search                                                             */
/* ------------------------------------------------------------------ */

function JournalSearch({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  return (
    <div className="que-journal__search">
      <label htmlFor="que-journal-search" className="que-journal__sr-only">
        Search articles
      </label>
      <span className="que-journal__search-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="10.5" cy="10.5" r="6" />
          <path d="m15.5 15.5 5 5" />
        </svg>
      </span>
      <input
        id="que-journal-search"
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search articles..."
        aria-label="Search articles"
      />
      <span className="que-journal__search-hint">
        Understands title, topic, author and excerpt
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Article components                                                 */
/* ------------------------------------------------------------------ */

function ArticleFeature({
  article,
  orientation = "text-first",
}: {
  article: JournalArticle;
  orientation?: "text-first" | "visual-first";
}) {
  const reverse = orientation === "visual-first";
  return (
    <article
      className={`que-journal__feature${reverse ? " que-journal__feature--visual-first" : ""}`}
    >
      <Link to="/blog/$slug" params={{ slug: article.slug }} className="que-journal__feature-media">
        <img src={article.visual.src} alt={article.visual.alt} loading="lazy" />
      </Link>
      <div className="que-journal__feature-body">
        <p className="que-journal__kicker">{article.label}</p>
        <h3>
          <Link to="/blog/$slug" params={{ slug: article.slug }}>{article.title}</Link>
        </h3>
        <p className="que-journal__feature-excerpt">{article.excerpt}</p>
        <dl className="que-journal__meta">
          <div>
            <dt>Author</dt>
            <dd>{article.author}</dd>
          </div>
          <div>
            <dt>Published</dt>
            <dd>
              <time dateTime={article.publishedAt}>{formatDate(article.publishedAt)}</time>
            </dd>
          </div>
          <div>
            <dt>Read</dt>
            <dd>{article.readingMinutes} min</dd>
          </div>
        </dl>
        <Link to="/blog/$slug" params={{ slug: article.slug }} className="que-journal__read-more">
          Read the story <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}

function ArticleEntry({
  article,
  rank,
  wide = false,
}: {
  article: JournalArticle;
  rank: number;
  wide?: boolean;
}) {
  return (
    <article className={`que-journal__entry${wide ? " que-journal__entry--wide" : ""}`}>
      <Link to="/blog/$slug" params={{ slug: article.slug }} className="que-journal__entry-media">
        <img src={article.visual.src} alt={article.visual.alt} loading="lazy" />
      </Link>
      <div className="que-journal__entry-body">
        <p className="que-journal__entry-top">
          <span className="que-journal__kicker">{article.label}</span>
          <span className="que-journal__entry-rank">{String(rank + 1).padStart(2, "0")}</span>
        </p>
        <h3>
          <Link to="/blog/$slug" params={{ slug: article.slug }}>{article.title}</Link>
        </h3>
        <p>{article.excerpt}</p>
        <footer className="que-journal__entry-footer">
          <span>
            <time dateTime={article.publishedAt}>{formatDate(article.publishedAt)}</time>
            <span aria-hidden="true"> · </span>
            {article.readingMinutes} min
          </span>
          <Link to="/blog/$slug" params={{ slug: article.slug }}>
            Read <span aria-hidden="true">↗</span>
          </Link>
        </footer>
      </div>
    </article>
  );
}

function PracticalEntry({ article }: { article: JournalArticle }) {
  return (
    <article className="que-journal__practical-card">
      <span className="que-journal__practical-mark" aria-hidden="true" />
      <p className="que-journal__kicker">{article.label}</p>
      <h3>
        <Link to="/blog/$slug" params={{ slug: article.slug }}>{article.title}</Link>
      </h3>
      <p>{article.excerpt}</p>
      <footer className="que-journal__entry-footer">
        <span>{article.readingMinutes} min read</span>
        <Link to="/blog/$slug" params={{ slug: article.slug }}>
          Apply it <span aria-hidden="true">→</span>
        </Link>
      </footer>
    </article>
  );
}

function JournalEmpty({
  query,
  onReset,
  featured,
  articles,
}: {
  query: string;
  onReset: () => void;
  featured: JournalArticle;
  articles: JournalArticle[];
}) {
  const suggestions = articles.filter((a) => a.slug !== featured.slug).slice(0, 3);
  return (
    <div className="que-journal__empty">
      <p className="que-journal__empty-mark" aria-hidden="true">∅</p>
      <h3>Nothing here yet.</h3>
      <p>
        {query.trim()
          ? "No article matches that phrase right now. The journal is growing — try one of these instead."
          : "No articles match those filters right now. The journal is growing — try a different combination."}
      </p>
      <div className="que-journal__empty-actions">
        <button type="button" onClick={onReset}>
          Show everything
        </button>
        <Link to="/blog/$slug" params={{ slug: featured.slug }}>
          Read the featured story
        </Link>
      </div>
      {suggestions.length > 0 && (
        <ul className="que-journal__empty-suggestions" aria-label="Suggested articles">
          {suggestions.map((article) => (
            <li key={article.slug}>
              <Link to="/blog/$slug" params={{ slug: article.slug }}>
                {article.title}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

function formatDate(value: string) {
  if (!value) return "Editorial catalog";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(
    new Date(value),
  );
}
