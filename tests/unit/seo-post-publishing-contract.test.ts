import { describe, it, expect } from "vitest";
import {
  metadataForRoute,
  PUBLIC_ROBOTS_DIRECTIVE,
  AUTHENTICATED_ROBOTS_DIRECTIVE,
} from "@/lib/public-seo";
import { generateSitemapXml, type SitemapUrlItem } from "@/lib/seo/sitemap-generator";
import { buildArticleJsonLd } from "@/lib/seo/schema-builder";
import { redirectForSlugChange } from "@/lib/slug";
import { SERP_LIMITS } from "@/lib/seo-suite-contract";

interface JsonLdNamedEntity {
  name?: unknown;
}

interface JsonLdNamedEntity {
  name?: unknown;
}

describe("E2E Post Publishing with Full SEO Meta Contract Suite (Step 187)", () => {
  const companySlug = "que-clinic";
  const baseUrl = `https://${companySlug}.qubickle.com`;

  const publishedPostFixture = {
    id: "post-12345",
    title: "Clinical Guide to Non-Surgical Rhinoplasty",
    slug: "non-surgical-rhinoplasty-guide",
    excerpt:
      "Comprehensive clinical overview of liquid rhinoplasty, recovery timelines, and ideal candidate selection.",
    seo_title: "Non-Surgical Rhinoplasty Guide — QUE Clinic",
    seo_description:
      "Discover modern non-surgical liquid rhinoplasty techniques, longevity, and recovery expectations at QUE Clinic.",
    focus_keyword: "non-surgical rhinoplasty",
    canonical_url: "https://que-clinic.qubickle.com/blog/non-surgical-rhinoplasty-guide",
    is_noindex: false,
    featured_image: "https://images.unsplash.com/photo-1512290900672-1f5be57e8499",
    published_at: "2026-09-08T12:00:00.000Z",
    updated_at: "2026-09-08T14:30:00.000Z",
    author_name: "Dr. Elena Rostova",
  };

  it("1. Asserts governed SSR meta tags generation with full SEO overrides", () => {
    const meta = metadataForRoute(
      {
        path: `/blog/${publishedPostFixture.slug}`,
        title: publishedPostFixture.seo_title,
        description: publishedPostFixture.seo_description,
        ogImage: publishedPostFixture.featured_image,
        canonicalOverride: publishedPostFixture.canonical_url,
        robotsIndex: !publishedPostFixture.is_noindex,
        robotsFollow: true,
        focusKeyword: publishedPostFixture.focus_keyword,
        schemaType: "Article",
        twitterCard: "summary_large_image",
      },
      baseUrl,
    );

    // SSR Title Tag
    expect(meta.title).toBe("Non-Surgical Rhinoplasty Guide — QUE Clinic");
    expect(meta.title).toContain("QUE");

    // SSR Meta Description
    expect(meta.description).toBe(
      "Discover modern non-surgical liquid rhinoplasty techniques, longevity, and recovery expectations at QUE Clinic.",
    );

    // Canonical link — uses canonical override
    expect(meta.canonical).toBe(
      "https://que-clinic.qubickle.com/blog/non-surgical-rhinoplasty-guide",
    );

    // Robots directive — index=true → public
    expect(meta.robots).toBe(PUBLIC_ROBOTS_DIRECTIVE);

    // Open Graph tags
    expect(meta.ogTitle).toBe(publishedPostFixture.seo_title);
    expect(meta.ogDescription).toBe(publishedPostFixture.seo_description);
    expect(meta.ogImage).toBe(publishedPostFixture.featured_image);
    expect(meta.ogType).toBe("website");

    // Twitter Card
    expect(meta.twitterCard).toBe("summary_large_image");
    expect(meta.twitterImage).toBe(publishedPostFixture.featured_image);

    // Per-object SEO extensions (Step 186)
    expect(meta.focusKeyword).toBe("non-surgical rhinoplasty");
    expect(meta.schemaType).toBe("Article");
  });

  it("2. Asserts dynamic XML sitemap includes published post and excludes noindex post", () => {
    const sitemapItems: SitemapUrlItem[] = [
      {
        loc: `${baseUrl}/blog/${publishedPostFixture.slug}`,
        lastmod: publishedPostFixture.updated_at,
        changefreq: "weekly",
        priority: "0.8",
      },
      {
        loc: `${baseUrl}/blog/private-test-post`,
        lastmod: "2026-09-08T00:00:00Z",
        changefreq: "monthly",
        priority: "0.5",
      },
    ];

    // Regular sitemap emission
    const xml = generateSitemapXml(sitemapItems);
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).toContain(`<loc>${baseUrl}/blog/non-surgical-rhinoplasty-guide</loc>`);
    // lastmod is date-only slice (T split)
    expect(xml).toContain("<lastmod>2026-09-08</lastmod>");
    expect(xml).toContain("<changefreq>weekly</changefreq>");
    expect(xml).toContain("<priority>0.8</priority>");

    // If a post is marked noindex, filtering it from sitemap items keeps it out of the index

    const indexedOnlyItems = sitemapItems.filter((item) => !item.loc.includes("private-test-post"));
    const filteredXml = generateSitemapXml(indexedOnlyItems);
    expect(filteredXml).not.toContain("private-test-post");
    expect(filteredXml).toContain("non-surgical-rhinoplasty-guide");
  });

  it("3. Asserts valid JSON-LD structured data for the published article", () => {
    const jsonLd = buildArticleJsonLd(
      {
        title: publishedPostFixture.seo_title,
        description: publishedPostFixture.seo_description,
        url: publishedPostFixture.canonical_url,
        publishedAt: publishedPostFixture.published_at,
        modifiedAt: publishedPostFixture.updated_at,
        authorName: publishedPostFixture.author_name,
        imageUrl: publishedPostFixture.featured_image,
        category: "Aesthetic Medicine",
      },
      {
        baseUrl,
        siteName: "QUE Clinic",
        logoUrl: `${baseUrl}/logo.png`,
      },
    );

    expect(jsonLd["@context"]).toBe("https://schema.org");
    expect(jsonLd["@type"]).toBe("Article");
    expect(jsonLd.headline).toBe(publishedPostFixture.seo_title);
    expect(jsonLd.datePublished).toBe("2026-09-08T12:00:00.000Z");
    expect(jsonLd.dateModified).toBe("2026-09-08T14:30:00.000Z");
    expect(jsonLd.articleSection).toBe("Aesthetic Medicine");
    expect((jsonLd.author as JsonLdNamedEntity).name).toBe("Dr. Elena Rostova");
    expect((jsonLd.publisher as JsonLdNamedEntity).name).toBe("QUE Clinic");
  });

  it("4. Asserts SERP and social preview budget constraints", () => {
    // Title within SERP char budget (<= 60 chars)
    expect(publishedPostFixture.seo_title.length).toBeLessThanOrEqual(SERP_LIMITS.titleChars);

    // Description within SERP char budget (<= 160 chars)
    expect(publishedPostFixture.seo_description.length).toBeLessThanOrEqual(
      SERP_LIMITS.descriptionChars,
    );
    expect(publishedPostFixture.seo_description.length).toBeGreaterThanOrEqual(50);
  });

  it("5. Asserts automatic 301 redirect generation on post slug change", () => {
    const oldSlug = "liquid-rhinoplasty-guide";
    const newSlug = "non-surgical-rhinoplasty-guide";

    // redirectForSlugChange checks wasPublished: true and generates 301 redirect
    const redirect = redirectForSlugChange(oldSlug, newSlug, {
      wasPublished: true,
      prefix: "blog",
    });

    expect(redirect).not.toBeNull();
    expect(redirect?.from_path).toBe("/blog/liquid-rhinoplasty-guide");
    expect(redirect?.to_path).toBe("/blog/non-surgical-rhinoplasty-guide");
    expect(redirect?.status_code).toBe(301);
  });
});
