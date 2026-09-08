import { describe, it, expect } from "vitest";
import {
  resolveSocialImage,
  resolveTwitterCard,
  buildRobotsDirective,
  consistencyCheckSitemap,
  checkCanonicalHost,
} from "@/lib/public-rendering";
import fs from "node:fs";
import path from "node:path";

describe("Step 193: Social Image Defaults Fallback Chain & ADR", () => {
  it("prioritizes Tier 1 (explicit per-object SEO meta override)", () => {
    const img = resolveSocialImage({
      seoMetaOgImage: "https://cdn.example.com/custom-og.png",
      contentImage: "https://cdn.example.com/featured.jpg",
      defaultOgImage: "https://cdn.example.com/site-default.png",
      heroImage: "https://cdn.example.com/hero.jpg",
      companySlug: "luxe-spa",
    });
    expect(img).toBe("https://cdn.example.com/custom-og.png");
  });

  it("prioritizes Tier 2 (post featured / content image) when Tier 1 absent", () => {
    const img = resolveSocialImage({
      contentImage: "https://cdn.example.com/featured.jpg",
      defaultOgImage: "https://cdn.example.com/site-default.png",
      heroImage: "https://cdn.example.com/hero.jpg",
      companySlug: "luxe-spa",
    });
    expect(img).toBe("https://cdn.example.com/featured.jpg");
  });

  it("prioritizes Tier 3 (tenant-wide default OG image) when Tiers 1-2 absent", () => {
    const img = resolveSocialImage({
      defaultOgImage: "https://cdn.example.com/site-default.png",
      heroImage: "https://cdn.example.com/hero.jpg",
      companySlug: "luxe-spa",
    });
    expect(img).toBe("https://cdn.example.com/site-default.png");
  });

  it("prioritizes Tier 4 (company hero image) when Tiers 1-3 absent", () => {
    const img = resolveSocialImage({
      heroImage: "https://cdn.example.com/hero.jpg",
      companySlug: "luxe-spa",
    });
    expect(img).toBe("https://cdn.example.com/hero.jpg");
  });

  it("falls back to Tier 5 (deterministic platform SVG generator) when all images absent", () => {
    const img = resolveSocialImage({
      companySlug: "luxe-spa",
      origin: "https://luxe-spa.qubickle.com",
    });
    expect(img).toBe("https://luxe-spa.qubickle.com/api/public/og/luxe-spa.svg");
  });

  it("converts relative image paths to absolute URLs using origin", () => {
    const img = resolveSocialImage({
      contentImage: "/media/blog/featured.webp",
      companySlug: "luxe-spa",
      origin: "https://luxe-spa.com",
    });
    expect(img).toBe("https://luxe-spa.com/media/blog/featured.webp");
  });

  it("resolves Twitter card type: summary_large_image when image exists, summary otherwise", () => {
    expect(resolveTwitterCard(null, true)).toBe("summary_large_image");
    expect(resolveTwitterCard(null, false)).toBe("summary");
    // Explicit override respected
    expect(resolveTwitterCard("summary", true)).toBe("summary");
    expect(resolveTwitterCard("summary_large_image", false)).toBe("summary_large_image");
  });

  it("confirms ADR 2026-09-08 exists and documents dynamic OG image deferral", () => {
    const adrPath = path.resolve(
      process.cwd(),
      "docs/adr/2026-09-08-defer-dynamic-og-image-generation.md",
    );
    expect(fs.existsSync(adrPath)).toBe(true);
    const content = fs.readFileSync(adrPath, "utf-8");
    expect(content).toContain("ADR 2026-09-08");
    expect(content).toContain("Defer Dynamic OG Image Generation");
    expect(content).toContain("The 5-Tier Fallback Hierarchy");
  });
});

describe("Step 194: Index Hygiene (Robots Directives, Canonical Host, Sitemap Consistency)", () => {
  it("enforces noindex,nofollow for preview routes unconditionally", () => {
    const robots = buildRobotsDirective({ isPreviewRoute: true, contentStatus: "published" });
    expect(robots).toContain("noindex");
    expect(robots).toContain("nofollow");
  });

  it("enforces noindex,nofollow for private/auth routes unconditionally", () => {
    const robots = buildRobotsDirective({ isPrivateRoute: true, contentStatus: "published" });
    expect(robots).toContain("noindex");
    expect(robots).toContain("nofollow");
  });

  it("enforces noindex,nofollow in maintenance mode", () => {
    const robots = buildRobotsDirective({ isMaintenanceMode: true, contentStatus: "published" });
    expect(robots).toBe("noindex,nofollow");
  });

  it("enforces noindex,follow for unpublished, draft, review, and scheduled content", () => {
    expect(buildRobotsDirective({ contentStatus: "draft" })).toBe("noindex,follow");
    expect(buildRobotsDirective({ contentStatus: "review" })).toBe("noindex,follow");
    expect(buildRobotsDirective({ contentStatus: "scheduled" })).toBe("noindex,follow");
    expect(buildRobotsDirective({ contentStatus: "trashed" })).toBe("noindex,follow");
  });

  it("honors per-object robotsIndex: false override on published content", () => {
    const robots = buildRobotsDirective({ contentStatus: "published", robotsIndex: false });
    expect(robots).toBe("noindex,follow");
  });

  it("emits default index,follow for normal published content", () => {
    const robots = buildRobotsDirective({ contentStatus: "published" });
    expect(robots).toContain("index");
    expect(robots).toContain("follow");
  });

  it("detects sitemap consistency issues (trashed, unpublished, noindexed in sitemap)", () => {
    const sitemapUrls = [
      "https://example.com/page-1",
      "https://example.com/page-2",
      "https://example.com/page-3",
      "https://example.com/page-4",
    ];
    const pages = [
      { url: "https://example.com/page-1", status: "published", robotsIndex: true },
      { url: "https://example.com/page-2", status: "trashed", robotsIndex: true },
      { url: "https://example.com/page-3", status: "draft", robotsIndex: true },
      { url: "https://example.com/page-4", status: "published", robotsIndex: false },
    ];

    const issues = consistencyCheckSitemap(sitemapUrls, pages);
    expect(issues).toHaveLength(3);
    expect(issues.find((i) => i.url.includes("page-2"))?.issue).toBe("trashed_in_sitemap");
    expect(issues.find((i) => i.url.includes("page-3"))?.issue).toBe("unpublished_in_sitemap");
    expect(issues.find((i) => i.url.includes("page-4"))?.issue).toBe("noindex_in_sitemap");
  });

  it("identifies canonical host redirect requirements for www and apex", () => {
    // Matching host -> no issue
    expect(checkCanonicalHost("example.com", "example.com")).toBeNull();
    expect(checkCanonicalHost("example.com:443", "example.com")).toBeNull();

    // www visited when apex expected
    const wwwIssue = checkCanonicalHost("www.example.com", "example.com");
    expect(wwwIssue?.type).toBe("www_without_redirect");
    expect(wwwIssue?.expectedHost).toBe("example.com");

    // apex visited when www expected
    const apexIssue = checkCanonicalHost("example.com", "www.example.com");
    expect(apexIssue?.type).toBe("apex_without_redirect");
    expect(apexIssue?.expectedHost).toBe("www.example.com");
  });
});
