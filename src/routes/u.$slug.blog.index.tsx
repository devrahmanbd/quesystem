import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  getPublicTenantBlogIndex,
  type PublicTenantBlogIndexData,
} from "@/lib/posts.public.functions";
import { getPublicTenantNav, type PublicNavItem } from "@/lib/public-tenant.server";
import {
  resolveSocialImage,
  resolveTwitterCard,
  buildRobotsDirective,
} from "@/lib/public-rendering";
import {
  Search,
  Calendar,
  Clock,
  User,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  BookOpen,
} from "@/components/icons";
import { Pin, Tag as TagIcon } from "@/components/editor/editor-glyphs";
import { TenantPublicShell, type ShellSeoSettings } from "@/components/public/tenant-public-shell";

interface BlogSearchParams {
  page?: number;
  category?: string;
  tag?: string;
  search?: string;
}

export const Route = createFileRoute("/u/$slug/blog/")({
  validateSearch: (search: Record<string, unknown>): BlogSearchParams => ({
    page: Number(search.page) > 0 ? Number(search.page) : 1,
    category: typeof search.category === "string" ? search.category : undefined,
    tag: typeof search.tag === "string" ? search.tag : undefined,
    search: typeof search.search === "string" ? search.search : undefined,
  }),
  loaderDeps: ({ search }) => ({
    page: search.page,
    category: search.category,
    tag: search.tag,
    search: search.search,
  }),
  loader: async ({ params, deps, context }) => {
    const fetchBlogIndex = getPublicTenantBlogIndex;
    const [data, navItems] = await Promise.all([
      fetchBlogIndex({
        data: {
          companySlug: params.slug,
          page: deps.page ?? 1,
          categorySlug: deps.category,
          tagSlug: deps.tag,
          search: deps.search,
        },
      }),
      getPublicTenantNav({ data: { companySlug: params.slug } }).catch(() => [] as PublicNavItem[]),
    ]);
    if (!data) throw notFound();
    const result = { ...data, navItems: navItems ?? [] };
    context.queryClient.setQueryData(
      ["tenant-blog-index", params.slug, deps.page, deps.category, deps.tag, deps.search],
      result,
    );
    return result;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Blog" }] };
    const { company, currentCategory, currentTag } = loaderData;
    let title = `${company.name} Blog`;
    if (currentCategory) title = `${currentCategory.name} — ${company.name} Blog`;
    if (currentTag) title = `#${currentTag.name} — ${company.name} Blog`;

    const description = company.tagline || `Read news, articles, and updates from ${company.name}.`;
    // §193 — Social image: priority chain
    const ogImage = resolveSocialImage({
      defaultOgImage: (
        loaderData as PublicTenantBlogIndexData & {
          seoSettings?: { default_og_image?: string | null };
        }
      ).seoSettings?.default_og_image,
      heroImage: (company as typeof company & { hero_image_url?: string | null }).hero_image_url,
      companySlug: params.slug,
    });
    // §194 — Robots: no per-post overrides at index level
    const robots = buildRobotsDirective({});
    const twitterCard = resolveTwitterCard(null, Boolean(ogImage));
    const canonicalUrl = `/u/${params.slug}/blog`;

    return {
      meta: [
        { title },
        { name: "description", content: description },
        { name: "robots", content: robots },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        ...(ogImage ? [{ property: "og:image" as const, content: ogImage }] : []),
        ...[{ name: "twitter:card" as const, content: twitterCard }],
      ],
      links: [
        { rel: "canonical", href: canonicalUrl },
        {
          rel: "alternate",
          type: "application/rss+xml",
          title: `${company.name} Blog RSS Feed`,
          href: `/u/${params.slug}/blog/rss.xml`,
        },
      ],
    };
  },
  component: TenantBlogIndexPage,
});

function TenantBlogIndexPage() {
  const { slug } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const fetchBlogFn = useServerFn(getPublicTenantBlogIndex);

  const [searchInput, setSearchInput] = useState(search.search || "");

  const { data } = useQuery<PublicTenantBlogIndexData & { navItems?: PublicNavItem[] }>({
    queryKey: [
      "tenant-blog-index",
      slug,
      search.page ?? 1,
      search.category,
      search.tag,
      search.search,
    ],
    queryFn: () =>
      fetchBlogFn({
        data: {
          companySlug: slug,
          page: search.page ?? 1,
          categorySlug: search.category,
          tagSlug: search.tag,
          search: search.search,
        },
      }),
  });

  if (!data) return null;

  const { company, posts, categories, currentCategory, currentTag, pagination } = data;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void navigate({
      search: (prev) => ({
        ...prev,
        page: 1,
        search: searchInput.trim() ? searchInput.trim() : undefined,
      }),
    });
  };

  const handleClearFilters = () => {
    setSearchInput("");
    void navigate({
      search: () => ({ page: 1 }),
    });
  };

  return (
    <TenantPublicShell
      company={{
        id: company.id ?? "",
        slug: company.slug,
        name: company.name,
        logo_url: company.logoUrl ?? null,
        accent_color: (company as typeof company & { accent_color?: string | null }).accent_color,
      }}
      navItems={data.navItems ?? []}
      seoSettings={
        (data as PublicTenantBlogIndexData & { seoSettings?: ShellSeoSettings | null }).seoSettings
      }
    >
      <div className="bg-background text-foreground">
        {/* Hero / Header Section */}
        <section className="border-b border-border/60 bg-muted/20 py-12 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                <BookOpen className="h-3 w-3" />
                <span>Articles & Updates</span>
              </div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                {currentCategory
                  ? `Category: ${currentCategory.name}`
                  : currentTag
                    ? `Tagged: #${currentTag.name}`
                    : `${company.name} Blog`}
              </h1>
              <p className="text-sm text-muted-foreground sm:text-base">
                {company.tagline || "Insights, announcements, and guides from our team."}
              </p>
            </div>

            {/* Search & Category Filter Bar */}
            <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              {/* Category tabs */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    void navigate({
                      search: (prev) => ({
                        ...prev,
                        page: 1,
                        category: undefined,
                      }),
                    })
                  }
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    !search.category
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  All
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() =>
                      void navigate({
                        search: (prev) => ({
                          ...prev,
                          page: 1,
                          category: cat.slug,
                        }),
                      })
                    }
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      search.category === cat.slug
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              {/* Search form */}
              <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search articles…"
                  className="w-full rounded-lg border border-border bg-background py-1.5 pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </form>
            </div>
          </div>
        </section>

        {/* Main Content: Post Grid */}
        <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          {posts.length === 0 ? (
            <div className="my-16 rounded-2xl border border-dashed border-border p-12 text-center">
              <BookOpen className="mx-auto h-8 w-8 text-muted-foreground/60" />
              <h3 className="mt-3 font-display text-base font-semibold text-foreground">
                No articles found
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {search.category || search.tag || search.search
                  ? "No published articles match the selected filters or search query."
                  : "No articles have been published yet. Check back soon!"}
              </p>
              {(search.category || search.tag || search.search) && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-border px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
                >
                  Clear all filters
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {posts.map((post) => (
                <article
                  key={post.id}
                  className={`group flex flex-col overflow-hidden rounded-2xl border bg-card transition-all hover:border-primary/50 hover:shadow-md ${
                    post.isSticky ? "border-primary/30 ring-1 ring-primary/20" : "border-border"
                  }`}
                >
                  {/* Thumbnail */}
                  <Link
                    to="/u/$slug/blog/$postSlug"
                    params={{ slug: company.slug, postSlug: post.slug }}
                    className="relative aspect-video w-full overflow-hidden bg-muted"
                  >
                    {post.featuredImageUrl ? (
                      <img
                        src={post.featuredImageUrl}
                        alt={post.featuredImageAlt || post.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-muted/60 text-muted-foreground/40">
                        <BookOpen className="h-10 w-10 stroke-[1.2]" />
                      </div>
                    )}

                    {post.isSticky && (
                      <div className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground shadow-sm">
                        <Pin className="h-2.5 w-2.5" />
                        <span>Featured</span>
                      </div>
                    )}
                  </Link>

                  {/* Body */}
                  <div className="flex flex-1 flex-col p-5">
                    {/* Category Pills */}
                    {post.categories.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {post.categories.map((c) => (
                          <span
                            key={c.id}
                            className="rounded bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary"
                          >
                            {c.name}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Title */}
                    <h2 className="font-display text-lg font-bold leading-snug text-foreground transition-colors group-hover:text-primary">
                      <Link
                        to="/u/$slug/blog/$postSlug"
                        params={{ slug: company.slug, postSlug: post.slug }}
                      >
                        {post.title}
                      </Link>
                    </h2>

                    {/* Excerpt */}
                    {post.excerpt && (
                      <p className="mt-2 line-clamp-3 text-xs text-muted-foreground">
                        {post.excerpt}
                      </p>
                    )}

                    {/* Footer metadata */}
                    <div className="mt-auto pt-4">
                      <div className="flex items-center justify-between border-t border-border/50 pt-3 text-[11px] text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                          <User className="h-3 w-3" />
                          <span className="font-medium text-foreground/80">{post.authorName}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          <span>{post.readingTimeMinutes} min read</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Pagination Bar */}
          {pagination.totalPages > 1 && (
            <div className="mt-12 flex items-center justify-center gap-2 border-t border-border pt-6">
              <button
                type="button"
                disabled={!pagination.hasPrevPage}
                onClick={() =>
                  void navigate({
                    search: (prev) => ({
                      ...prev,
                      page: (pagination.page || 1) - 1,
                    }),
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>

              <span className="px-3 text-xs font-medium text-muted-foreground">
                Page {pagination.page} of {pagination.totalPages}
              </span>

              <button
                type="button"
                disabled={!pagination.hasNextPage}
                onClick={() =>
                  void navigate({
                    search: (prev) => ({
                      ...prev,
                      page: (pagination.page || 1) + 1,
                    }),
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </main>
      </div>
    </TenantPublicShell>
  );
}
