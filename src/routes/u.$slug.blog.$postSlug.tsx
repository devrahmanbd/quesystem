import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import {
  getPublicTenantBlogPost,
  type PublicTenantBlogPostDetail,
} from "@/lib/posts.public.functions";
import { sanitizePastedHtml } from "@/lib/editor/paste-sanitizer";
import {
  ArrowLeft,
  Calendar,
  Clock,
  User,
  Check,
  BookOpen,
} from "@/components/icons";
import { Share2, Tag as TagIcon } from "@/components/editor/editor-glyphs";
import { useState } from "react";

export const Route = createFileRoute("/u/$slug/blog/$postSlug")({
  loader: async ({ params, context }) => {
    const fetchBlogPost = getPublicTenantBlogPost;
    const data = await fetchBlogPost({
      data: {
        companySlug: params.slug,
        postSlug: params.postSlug,
      },
    });

    if (data.redirect) {
      throw redirect({
        to: data.redirect.destination as any,
        statusCode: data.redirect.statusCode || 301,
      });
    }

    if (!data.post) {
      throw notFound();
    }

    context.queryClient.setQueryData(
      ["tenant-blog-post", params.slug, params.postSlug],
      data,
    );
    return data;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData || !loaderData.post) return { meta: [{ title: "Article Not Found" }] };
    const { company, post } = loaderData;
    const seo = (post.seo as Record<string, unknown>) ?? {};

    const title = (seo.title as string) || `${post.title} — ${company.name}`;
    const description =
      (seo.description as string) ||
      post.excerpt ||
      `Read ${post.title} on the ${company.name} blog.`;
    const canonicalUrl = `/u/${params.slug}/blog/${post.slug}`;
    const ogImage = (seo.ogImage as string) || post.featuredImageUrl;

    // SSR-only JSON-LD Schema (Lesson #2 Guard)
    const jsonLd =
      typeof window !== "undefined"
        ? []
        : [
            {
              type: "application/ld+json",
              children: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "BlogPosting",
                headline: post.title,
                description: post.excerpt || description,
                image: ogImage ? [ogImage] : undefined,
                datePublished: post.publishedAt,
                dateModified: post.publishedAt,
                author: [
                  {
                    "@type": "Person",
                    name: post.authorName,
                  },
                ],
                publisher: {
                  "@type": "Organization",
                  name: company.name,
                  logo: company.logoUrl ? { "@type": "ImageObject", url: company.logoUrl } : undefined,
                },
                mainEntityOfPage: {
                  "@type": "WebPage",
                  "@id": canonicalUrl,
                },
              }),
            },
          ];

    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: (seo.ogTitle as string) || title },
        { property: "og:description", content: (seo.ogDescription as string) || description },
        { property: "og:type", content: "article" },
        { property: "og:url", content: canonicalUrl },
        ...(ogImage ? [{ property: "og:image" as const, content: ogImage }] : []),
        { property: "article:published_time", content: post.publishedAt },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      links: [
        { rel: "canonical", href: canonicalUrl },
      ],
      scripts: jsonLd,
    };
  },
  component: TenantBlogPostDetailPage,
});

function TenantBlogPostDetailPage() {
  const { slug, postSlug } = Route.useParams();
  const fetchBlogPostFn = useServerFn(getPublicTenantBlogPost);
  const [copied, setCopied] = useState(false);

  const { data } = useQuery<PublicTenantBlogPostDetail>({
    queryKey: ["tenant-blog-post", slug, postSlug],
    queryFn: () =>
      fetchBlogPostFn({
        data: {
          companySlug: slug,
          postSlug,
        },
      }),
  });

  if (!data || !data.post) return null;

  const { company, post } = data;

  const formattedDate = new Date(post.publishedAt).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  // Securely sanitize rich text HTML content
  const sanitizedContent = post.contentText
    ? sanitizePastedHtml(post.contentText)
    : "";

  const handleShareClick = () => {
    if (typeof window !== "undefined") {
      void navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Tenant Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <Link
            to="/u/$slug"
            params={{ slug: company.slug }}
            className="flex items-center gap-2.5 font-display text-base font-bold text-foreground transition-opacity hover:opacity-85"
          >
            {company.logoUrl ? (
              <img
                src={company.logoUrl}
                alt={company.name}
                className="h-7 w-7 rounded-md object-contain"
              />
            ) : (
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary font-mono text-xs font-semibold text-primary-foreground">
                {company.name.charAt(0).toUpperCase()}
              </div>
            )}
            <span>{company.name}</span>
          </Link>

          <nav className="flex items-center gap-3">
            <Link
              to="/u/$slug/blog"
              params={{ slug: company.slug }}
              className="text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              All Articles
            </Link>
            <Link
              to="/u/$slug/book"
              params={{ slug: company.slug }}
              className="rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground transition-all hover:opacity-90"
            >
              Book Now
            </Link>
          </nav>
        </div>
      </header>

      {/* Main Post Container */}
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        {/* Back Link */}
        <div className="mb-6">
          <Link
            to="/u/$slug/blog"
            params={{ slug: company.slug }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to all articles</span>
          </Link>
        </div>

        {/* Post Meta Header */}
        <header className="space-y-4">
          {post.categories.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {post.categories.map((c) => (
                <Link
                  key={c.id}
                  to="/u/$slug/blog"
                  params={{ slug: company.slug }}
                  search={{ category: c.slug }}
                  className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
                >
                  {c.name}
                </Link>
              ))}
            </div>
          )}

          <h1 className="font-display text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
            {post.title}
          </h1>

          {post.excerpt && (
            <p className="text-base text-muted-foreground sm:text-lg leading-relaxed">
              {post.excerpt}
            </p>
          )}

          {/* Author & Date Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-y border-border/60 py-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 font-bold text-primary">
                {post.authorName.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="font-semibold text-foreground">{post.authorName}</p>
                <div className="flex items-center gap-2 text-[11px]">
                  <span>{formattedDate}</span>
                  <span>•</span>
                  <span>{post.readingTimeMinutes} min read</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleShareClick}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
              title="Copy link to clipboard"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  <span className="text-emerald-500">Copied!</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Share</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Featured Image */}
        {post.featuredImageUrl && (
          <div className="my-8 overflow-hidden rounded-2xl border border-border shadow-sm">
            <img
              src={post.featuredImageUrl}
              alt={post.featuredImageAlt || post.title}
              className="aspect-video w-full object-cover"
            />
          </div>
        )}

        {/* Post Body (Typography / Prose) */}
        <article className="prose prose-neutral dark:prose-invert mt-8 max-w-none prose-headings:font-display prose-headings:font-bold prose-a:text-primary prose-a:underline hover:prose-a:opacity-80 prose-img:rounded-xl">
          {sanitizedContent ? (
            <div dangerouslySetInnerHTML={{ __html: sanitizedContent }} />
          ) : (
            <p className="italic text-muted-foreground">This article has no content yet.</p>
          )}
        </article>

        {/* Tags Cloud */}
        {post.tags.length > 0 && (
          <div className="mt-12 border-t border-border pt-6">
            <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Related Topics
            </h4>
            <div className="flex flex-wrap gap-2">
              {post.tags.map((t) => (
                <Link
                  key={t.id}
                  to="/u/$slug/blog"
                  params={{ slug: company.slug }}
                  search={{ tag: t.slug }}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground/80 transition-colors hover:border-primary/40 hover:text-foreground"
                >
                  <TagIcon className="h-3 w-3 text-muted-foreground" />
                  <span>#{t.name}</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Bottom Call to Action Card */}
        <div className="mt-14 rounded-2xl border border-border bg-muted/30 p-8 text-center space-y-3">
          <h3 className="font-display text-lg font-bold text-foreground">
            Schedule an appointment with {company.name}
          </h3>
          <p className="mx-auto max-w-md text-xs text-muted-foreground">
            Experience our personalized services. Check live availability and confirm your booking in under two minutes.
          </p>
          <div className="pt-2">
            <Link
              to="/u/$slug/book"
              params={{ slug: company.slug }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground shadow-sm transition-all hover:opacity-90"
            >
              Book an Appointment
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
