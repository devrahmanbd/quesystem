import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import {
  getPublicTenantBlogPost,
  type PublicTenantBlogPostDetail,
} from "@/lib/posts.public.functions";
import { sanitizePastedHtml } from "@/lib/editor/paste-sanitizer";
import { ArrowLeft, Calendar, Clock, User, Check, BookOpen } from "@/components/icons";
import { Share2, Tag as TagIcon } from "@/components/editor/editor-glyphs";
import { BreadcrumbNav } from "@/components/seo/breadcrumb-nav";
import {
  resolveSocialImage,
  resolveTwitterCard,
  buildRobotsDirective,
} from "@/lib/public-rendering";
import { TenantPublicShell, type ShellSeoSettings } from "@/components/public/tenant-public-shell";
import { getPublicTenantNav, type PublicNavItem } from "@/lib/public-tenant.server";
import { useState } from "react";

export const Route = createFileRoute("/u/$slug/blog/$postSlug")({
  loader: async ({ params, context }) => {
    const fetchBlogPost = getPublicTenantBlogPost;
    const [data, navItems] = await Promise.all([
      fetchBlogPost({
        data: {
          companySlug: params.slug,
          postSlug: params.postSlug,
        },
      }),
      getPublicTenantNav({ data: { companySlug: params.slug } }).catch(() => [] as PublicNavItem[]),
    ]);

    if (data.redirect) {
      throw redirect({
        to: data.redirect.destination,
        statusCode: data.redirect.statusCode || 301,
      });
    }

    if (!data.post) {
      throw notFound();
    }

    const result = { ...data, navItems: navItems ?? [] };
    context.queryClient.setQueryData(["tenant-blog-post", params.slug, params.postSlug], result);
    return result;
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
    // §193 — Social image: seo override → post featured image → company default OG → platform SVG
    const ogImage = resolveSocialImage({
      seoMetaOgImage: (seo.ogImage as string) || null,
      contentImage: post.featuredImageUrl || null,
      defaultOgImage:
        (
          loaderData as PublicTenantBlogPostDetail & {
            seoSettings?: { default_og_image?: string | null };
          }
        ).seoSettings?.default_og_image || null,
      heroImage: (company as typeof company & { heroImage?: string | null }).heroImage || null,
      companySlug: params.slug,
    });
    // §194 — Robots: only published posts are indexable
    const robots = buildRobotsDirective({
      contentStatus:
        (
          post as typeof post & {
            status?: "published" | "draft" | "review" | "trashed" | "scheduled" | null;
          }
        ).status ?? "published",
      robotsIndex: (seo.robotsIndex as boolean | undefined) ?? null,
      robotsFollow: (seo.robotsFollow as boolean | undefined) ?? null,
    });
    const twitterCard = resolveTwitterCard(null, Boolean(ogImage));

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
                  logo: company.logoUrl
                    ? { "@type": "ImageObject", url: company.logoUrl }
                    : undefined,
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
        { name: "robots", content: robots },
        { property: "og:title", content: (seo.ogTitle as string) || title },
        { property: "og:description", content: (seo.ogDescription as string) || description },
        { property: "og:type", content: "article" },
        { property: "og:url", content: canonicalUrl },
        ...(ogImage ? [{ property: "og:image" as const, content: ogImage }] : []),
        { property: "article:published_time", content: post.publishedAt },
        ...[{ name: "twitter:card" as const, content: twitterCard }],
        ...(ogImage ? [{ name: "twitter:image" as const, content: ogImage }] : []),
      ],
      links: [{ rel: "canonical", href: canonicalUrl }],
      scripts: jsonLd,
    };
  },
  component: TenantBlogPostDetailPage,
});

function TenantBlogPostDetailPage() {
  const { slug, postSlug } = Route.useParams();
  const fetchBlogPostFn = useServerFn(getPublicTenantBlogPost);
  const [copied, setCopied] = useState(false);

  const { data } = useQuery<PublicTenantBlogPostDetail & { navItems?: PublicNavItem[] }>({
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
  // primaryCategory is never returned by getPublicTenantBlogPost; the
  // breadcrumb category crumb below is therefore absent at runtime today.
  const postWithCategory = post as typeof post & {
    primaryCategory?: { name: string; slug: string } | null;
  };

  const formattedDate = new Date(post.publishedAt).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  // Securely sanitize rich text HTML content
  const sanitizedContent = post.contentText ? sanitizePastedHtml(post.contentText) : "";

  const handleShareClick = () => {
    if (typeof window !== "undefined") {
      void navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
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
        (data as PublicTenantBlogPostDetail & { seoSettings?: ShellSeoSettings | null }).seoSettings
      }
    >
      <div className="bg-background text-foreground">
        {/* Main Post Container */}
        <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
          {/* Back Link & Visible Breadcrumbs */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/u/$slug/blog"
              params={{ slug: company.slug }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to all articles</span>
            </Link>

            <BreadcrumbNav
              items={[
                { label: "Home", href: `/u/${company.slug}` },
                { label: "Blog", href: `/u/${company.slug}/blog` },
                ...(postWithCategory.primaryCategory
                  ? [
                      {
                        label: postWithCategory.primaryCategory.name,
                        href: `/u/${company.slug}/blog?category=${postWithCategory.primaryCategory.slug}`,
                      },
                    ]
                  : []),
                { label: post.title },
              ]}
            />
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
              Experience our personalized services. Check live availability and confirm your booking
              in under two minutes.
            </p>
            <div className="pt-2">
              <Link
                to="/u/$slug/book"
                params={{ slug: company.slug }}
                search={{ embed: undefined, publication: undefined }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground shadow-sm transition-all hover:opacity-90"
              >
                Book an Appointment
              </Link>
            </div>
          </div>
        </main>
      </div>
    </TenantPublicShell>
  );
}
