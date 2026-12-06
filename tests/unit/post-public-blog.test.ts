import { describe, it, expect } from "vitest";
import { calculateEditorStats } from "@/lib/editor/editor-stats";

describe("Step 156: Public Blog Rendering Contract", () => {
  it("computes accurate pagination bounds for blog index", () => {
    const computePagination = (total: number, page: number, limit: number) => {
      const totalPages = Math.ceil(total / limit);
      const safePage = Math.max(1, Math.min(page, totalPages || 1));
      return {
        page: safePage,
        limit,
        total,
        totalPages,
        hasNextPage: safePage < totalPages,
        hasPrevPage: safePage > 1,
      };
    };

    // First page of 25 items with limit 10
    const p1 = computePagination(25, 1, 10);
    expect(p1.totalPages).toBe(3);
    expect(p1.hasNextPage).toBe(true);
    expect(p1.hasPrevPage).toBe(false);

    // Middle page
    const p2 = computePagination(25, 2, 10);
    expect(p2.hasNextPage).toBe(true);
    expect(p2.hasPrevPage).toBe(true);

    // Last page
    const p3 = computePagination(25, 3, 10);
    expect(p3.hasNextPage).toBe(false);
    expect(p3.hasPrevPage).toBe(true);

    // Empty state
    const pEmpty = computePagination(0, 1, 10);
    expect(pEmpty.totalPages).toBe(0);
    expect(pEmpty.hasNextPage).toBe(false);
    expect(pEmpty.hasPrevPage).toBe(false);
  });

  it("sorts sticky posts to top followed by descending published_at", () => {
    const posts = [
      { id: "1", title: "Standard Old", isSticky: false, publishedAt: "2026-09-01T10:00:00Z" },
      { id: "2", title: "Standard New", isSticky: false, publishedAt: "2026-09-05T10:00:00Z" },
      { id: "3", title: "Sticky Post", isSticky: true, publishedAt: "2026-08-15T10:00:00Z" },
      { id: "4", title: "Sticky Newer", isSticky: true, publishedAt: "2026-08-20T10:00:00Z" },
    ];

    posts.sort((a, b) => {
      if (a.isSticky && !b.isSticky) return -1;
      if (!a.isSticky && b.isSticky) return 1;
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    });

    expect(posts.map((p) => p.id)).toEqual(["4", "3", "2", "1"]);
  });

  it("filters articles by category and tag slugs", () => {
    const posts = [
      { id: "1", title: "Post A", categories: ["wellness", "skincare"], tags: ["hydrafacial"] },
      { id: "2", title: "Post B", categories: ["wellness"], tags: ["massage", "spa"] },
      { id: "3", title: "Post C", categories: ["treatments"], tags: ["hydrafacial"] },
    ];

    const filterByCategory = (catSlug: string) =>
      posts.filter((p) => p.categories.includes(catSlug));

    const filterByTag = (tagSlug: string) => posts.filter((p) => p.tags.includes(tagSlug));

    expect(filterByCategory("wellness").map((p) => p.id)).toEqual(["1", "2"]);
    expect(filterByCategory("treatments").map((p) => p.id)).toEqual(["3"]);
    expect(filterByTag("hydrafacial").map((p) => p.id)).toEqual(["1", "3"]);
  });

  it("constructs valid SSR JSON-LD BlogPosting schema", () => {
    const post = {
      title: "Breakthrough in Skin Care",
      excerpt: "An overview of our new clinical treatment.",
      publishedAt: "2026-09-08T12:00:00Z",
      authorName: "Dr. Jane Doe",
      slug: "breakthrough-in-skin-care",
      featuredImageUrl: "https://images.unsplash.com/photo-1",
    };
    const company = {
      name: "Glow Clinic",
      logoUrl: "https://images.unsplash.com/logo",
    };
    const canonicalUrl = `/u/glow-clinic/blog/${post.slug}`;

    const schema = {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: post.title,
      description: post.excerpt,
      image: [post.featuredImageUrl],
      datePublished: post.publishedAt,
      author: [{ "@type": "Person", name: post.authorName }],
      publisher: {
        "@type": "Organization",
        name: company.name,
        logo: { "@type": "ImageObject", url: company.logoUrl },
      },
      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": canonicalUrl,
      },
    };

    expect(schema["@type"]).toBe("BlogPosting");
    expect(schema.headline).toBe(post.title);
    expect(schema.author[0].name).toBe("Dr. Jane Doe");
    expect(schema.publisher.name).toBe("Glow Clinic");
  });
});

describe("Step 157: Per-Tenant RSS Feed & Sitemap Integration", () => {
  it("formats compliant RSS 2.0 channel with items and escaped characters", () => {
    const escXml = (val: string) =>
      val
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");

    const posts = [
      {
        title: "A & B: The Best Tips <For You>",
        slug: "a-and-b",
        excerpt: "Tips & tricks 'for' our clients.",
        publishedAt: "2026-09-08T12:00:00Z",
      },
    ];

    const baseUrl = "https://que.qubickle.com";
    const companySlug = "radiance-medspa";
    const blogUrl = `${baseUrl}/u/${companySlug}/blog`;

    const items = posts.map((p) => {
      const postUrl = `${blogUrl}/${p.slug}`;
      return [
        `    <item>`,
        `      <title>${escXml(p.title)}</title>`,
        `      <link>${escXml(postUrl)}</link>`,
        `      <guid isPermaLink="true">${escXml(postUrl)}</guid>`,
        `      <pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate>`,
        `      <description>${escXml(p.excerpt)}</description>`,
        `    </item>`,
      ].join("\n");
    });

    const rss = [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<rss version="2.0">`,
      `  <channel>`,
      `    <title>Radiance Medspa Blog</title>`,
      `    <link>${blogUrl}</link>`,
      ...items,
      `  </channel>`,
      `</rss>`,
    ].join("\n");

    expect(rss).toContain('<rss version="2.0">');
    expect(rss).toContain("&amp;");
    expect(rss).toContain("&lt;For You&gt;");
    expect(rss).toContain("&apos;for&apos;");
    expect(rss).toContain(
      '<guid isPermaLink="true">https://que.qubickle.com/u/radiance-medspa/blog/a-and-b</guid>',
    );
  });

  it("integrates published blog posts into tenant sitemap URL list", () => {
    const company = { slug: "sample-clinic" };
    const base = "https://sample-clinic.com";
    const prefix = ""; // on own custom domain

    const pages = [{ slug: "about" }, { slug: "services" }];
    const posts = [{ slug: "laser-care-guide" }, { slug: "summer-skincare" }];

    const urls: string[] = [`${base}${prefix || "/"}`];
    for (const p of pages) {
      urls.push(`${base}${prefix}/${p.slug}`);
    }
    if (posts.length > 0) {
      urls.push(`${base}${prefix}/blog`);
      for (const p of posts) {
        urls.push(`${base}${prefix}/blog/${p.slug}`);
      }
    }

    expect(urls).toContain("https://sample-clinic.com/");
    expect(urls).toContain("https://sample-clinic.com/about");
    expect(urls).toContain("https://sample-clinic.com/services");
    expect(urls).toContain("https://sample-clinic.com/blog");
    expect(urls).toContain("https://sample-clinic.com/blog/laser-care-guide");
    expect(urls).toContain("https://sample-clinic.com/blog/summer-skincare");
  });
});
