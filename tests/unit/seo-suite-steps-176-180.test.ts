import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import {
  buildArticleJsonLd,
  buildServiceJsonLd,
  buildLocalBusinessJsonLd,
  buildFaqPageJsonLd,
  buildHowToJsonLd,
  buildBreadcrumbListJsonLd,
} from "@/lib/seo/schema-builder";
import { generateSitemapXml, generateSitemapIndexXml } from "@/lib/seo/sitemap-generator";
import { SEO_SCHEMA_TYPES, SEO_REDIRECT_STATUS_CODES } from "@/lib/seo-suite-contract";

describe("Phase J: SEO Suite Steps 176-180 Unit & Contract Tests", () => {
  const baseCtx = {
    baseUrl: "https://aura.que.qubickle.com",
    siteName: "Aura MedSpa",
    logoUrl: "https://aura.que.qubickle.com/logo.png",
  };

  describe("Step 176: Schema Builder (Article, Service, LocalBusiness, FAQ, HowTo, Breadcrumbs)", () => {
    it("generates valid schema.org Article JSON-LD", () => {
      const article = buildArticleJsonLd(
        {
          title: "Ultimate Skincare Guide 2026",
          description: "Evidence-based facial treatments and aesthetic guidance.",
          url: "https://aura.que.qubickle.com/blog/skincare-guide",
          publishedAt: "2026-03-01T10:00:00Z",
          authorName: "Dr. Elena Vance",
          imageUrl: "https://aura.que.qubickle.com/blog-hero.webp",
          category: "Skincare",
        },
        baseCtx,
      );

      expect(article["@context"]).toBe("https://schema.org");
      expect(article["@type"]).toBe("Article");
      expect(article.headline).toBe("Ultimate Skincare Guide 2026");
      expect((article.publisher as Record<string, unknown>).name).toBe("Aura MedSpa");
      expect((article.author as Record<string, unknown>).name).toBe("Dr. Elena Vance");
    });

    it("generates valid schema.org Service JSON-LD with offer pricing", () => {
      const service = buildServiceJsonLd(
        {
          name: "Deep Cleansing Hydrafacial",
          description: "Multi-step treatment that cleanses, exfoliates, and hydrates.",
          url: "https://aura.que.qubickle.com/services/hydrafacial",
          providerName: "Aura MedSpa Downtown",
          price: 185,
          priceCurrency: "USD",
        },
        baseCtx,
      );

      expect(service["@type"]).toBe("Service");
      expect(service.name).toBe("Deep Cleansing Hydrafacial");
      expect((service.offers as Record<string, unknown>).price).toBe("185");
      expect((service.offers as Record<string, unknown>).priceCurrency).toBe("USD");
    });

    it("generates valid schema.org LocalBusiness with address & geo coordinates", () => {
      const business = buildLocalBusinessJsonLd(
        {
          name: "Aura MedSpa Clinic",
          url: "https://aura.que.qubickle.com",
          streetAddress: "123 Aesthetic Blvd",
          city: "New York",
          region: "NY",
          postalCode: "10001",
          country: "US",
          telephone: "+1-212-555-0199",
          priceRange: "$$$",
          latitude: 40.7128,
          longitude: -74.006,
        },
        baseCtx,
      );

      expect(business["@type"]).toBe("LocalBusiness");
      expect((business.address as Record<string, unknown>).addressLocality).toBe("New York");
      expect((business.geo as Record<string, unknown>).latitude).toBe(40.7128);
    });

    it("generates valid schema.org FAQPage with question/answer pairs", () => {
      const faqs = [
        { question: "How long does the facial take?", answer: "Approximately 45 to 60 minutes." },
        {
          question: "Is there any recovery downtime?",
          answer: "No downtime; you can resume normal routines immediately.",
        },
      ];
      const faqSchema = buildFaqPageJsonLd(faqs);

      expect(faqSchema["@type"]).toBe("FAQPage");
      expect((faqSchema.mainEntity as Array<Record<string, unknown>>).length).toBe(2);
      expect((faqSchema.mainEntity as Array<Record<string, unknown>>)[0].name).toBe(
        "How long does the facial take?",
      );
    });

    it("generates valid schema.org HowTo with sequential steps", () => {
      const howTo = buildHowToJsonLd({
        name: "How to Prepare for Laser Treatment",
        description: "Simple pre-treatment steps to maximize comfort and results.",
        totalTime: "PT15M",
        steps: [
          { name: "Cleanse skin", text: "Wash face thoroughly with a gentle cleanser." },
          {
            name: "Avoid sun exposure",
            text: "Do not sunbathe or use tanning beds for 48 hours prior.",
          },
        ],
      });

      expect(howTo["@type"]).toBe("HowTo");
      expect((howTo.step as Array<Record<string, unknown>>).length).toBe(2);
      expect((howTo.step as Array<Record<string, unknown>>)[0].position).toBe(1);
    });

    it("generates valid schema.org BreadcrumbList with normalized URLs", () => {
      const breadcrumbs = [
        { name: "Home", pathOrUrl: "/" },
        { name: "Treatments", pathOrUrl: "/treatments" },
        { name: "Hydrafacial", pathOrUrl: "/treatments/hydrafacial" },
      ];
      const list = buildBreadcrumbListJsonLd(breadcrumbs, baseCtx);

      expect(list["@type"]).toBe("BreadcrumbList");
      const items = list.itemListElement as Array<Record<string, unknown>>;
      expect(items.length).toBe(3);
      expect(items[0].item).toBe("https://aura.que.qubickle.com/");
      expect(items[2].item).toBe("https://aura.que.qubickle.com/treatments/hydrafacial");
    });
  });

  describe("Step 177: Sitemap Generation & Exclusion Directives", () => {
    it("generates standard XML sitemap output with properly formatted lastmod dates", () => {
      const items = [
        {
          loc: "https://aura.que.qubickle.com/",
          lastmod: "2026-03-01T12:00:00Z",
          changefreq: "weekly" as const,
        },
        {
          loc: "https://aura.que.qubickle.com/services",
          lastmod: "2026-02-28T09:30:00Z",
          changefreq: "weekly" as const,
        },
      ];

      const xml = generateSitemapXml(items);
      expect(xml).toContain(`<?xml version="1.0" encoding="UTF-8"?>`);
      expect(xml).toContain(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`);
      expect(xml).toContain(`<loc>https://aura.que.qubickle.com/</loc>`);
      expect(xml).toContain(`<lastmod>2026-03-01</lastmod>`);
      expect(xml).toContain(`<changefreq>weekly</changefreq>`);
    });

    it("generates sitemap index XML when multiple sub-sitemaps exist", () => {
      const sitemaps = [
        { loc: "https://aura.que.qubickle.com/sitemap-pages.xml", lastmod: "2026-03-01" },
        { loc: "https://aura.que.qubickle.com/sitemap-posts.xml", lastmod: "2026-03-01" },
      ];
      const indexXml = generateSitemapIndexXml(sitemaps);

      expect(indexXml).toContain(
        `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
      );
      expect(indexXml).toContain(`<loc>https://aura.que.qubickle.com/sitemap-pages.xml</loc>`);
    });
  });

  describe("Step 178: Per-Tenant robots.txt Safety & AI Crawlers", () => {
    it("verifies robots endpoint structure contains safe disallow defaults", () => {
      const robotsRoutePath = join(
        import.meta.dirname,
        "../../src/routes/api/public/tenant-robots.$slug[.]txt.ts",
      );
      expect(existsSync(robotsRoutePath)).toBe(true);
      const content = readFileSync(robotsRoutePath, "utf-8");

      expect(content).toContain('"/auth"');
      expect(content).toContain('"/dashboard"');
      expect(content).toContain('"/admin"');
      expect(content).toContain('"/api/"');
      expect(content).toContain("Sitemap:");
      expect(content).toContain("allow_ai_bots");
    });
  });

  describe("Step 179: Redirect Semantics & Status Codes", () => {
    it("matches approved SEO redirect status codes (301, 302, 410)", () => {
      expect([...SEO_REDIRECT_STATUS_CODES]).toEqual([301, 302, 410]);
    });
  });

  describe("Step 180: Canonical Enforcement & Lesson #3 Regression Guard", () => {
    it("strictly guards that __root.tsx layout does not emit a bare root canonical", () => {
      const rootPath = join(import.meta.dirname, "../../src/routes/__root.tsx");
      const rootContent = readFileSync(rootPath, "utf-8");

      // AGENTS lesson #3: Root canonical must NOT override route canonicals
      expect(rootContent).not.toMatch(/rel:\s*["']canonical["']/);
      expect(rootContent).toContain("Site-wide canonicals are intentionally NOT emitted here");
    });

    it("verifies per-route canonical links are emitted on published tenant routes", () => {
      const blogDetail = readFileSync(
        join(import.meta.dirname, "../../src/routes/u.$slug.blog.$postSlug.tsx"),
        "utf-8",
      );
      const blogIndex = readFileSync(
        join(import.meta.dirname, "../../src/routes/u.$slug.blog.index.tsx"),
        "utf-8",
      );

      expect(blogDetail).toContain('rel: "canonical"');
      expect(blogIndex).toContain('rel: "canonical"');
    });
  });
});
