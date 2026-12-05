import { describe, it, expect } from "vitest";
import {
  buildArticleJsonLd,
  buildServiceJsonLd,
  buildLocalBusinessJsonLd,
  buildFaqPageJsonLd,
  buildHowToJsonLd,
  buildBreadcrumbListJsonLd,
  generateObjectSchema,
} from "@/lib/seo/schema-builder";
import {
  evaluateCrawlAudit,
  extractInternalLinks,
  type ScannableContentItem,
  type NavItemLink,
} from "@/lib/seo/crawl-audit";
import type { SeoSchemaType } from "@/lib/seo-suite-contract";

interface FaqEntity {
  "@type"?: unknown;
  name?: unknown;
  acceptedAnswer: Record<string, unknown>;
}

describe("SEO Structured Data & Rich Results Validation Suite (Step 184)", () => {
  const baseCtx = {
    baseUrl: "https://demo.qubickle.com",
    siteName: "QUE MedSpa & Clinic",
    logoUrl: "https://demo.qubickle.com/logo.png",
  };

  describe("Article / BlogPosting Schema Generator", () => {
    it("generates a compliant Article JSON-LD with author and publisher", () => {
      const result = buildArticleJsonLd(
        {
          title: "Ultimate Guide to Medical Facial Rejuvenation",
          description: "Discover the latest clinical approaches to facial revitalization.",
          url: "https://demo.qubickle.com/blog/facial-rejuvenation",
          publishedAt: "2026-09-08T10:00:00Z",
          modifiedAt: "2026-09-08T12:00:00Z",
          authorName: "Dr. Sarah Jenkins",
          authorUrl: "https://demo.qubickle.com/team/dr-jenkins",
          imageUrl: "https://demo.qubickle.com/images/facial.jpg",
          category: "Skincare",
        },
        baseCtx,
      );

      expect(result["@context"]).toBe("https://schema.org");
      expect(result["@type"]).toBe("Article");
      expect(result.headline).toBe("Ultimate Guide to Medical Facial Rejuvenation");
      expect(result.description).toBe(
        "Discover the latest clinical approaches to facial revitalization.",
      );
      expect(result.datePublished).toBe("2026-09-08T10:00:00Z");
      expect(result.dateModified).toBe("2026-09-08T12:00:00Z");
      expect(result.image).toEqual(["https://demo.qubickle.com/images/facial.jpg"]);
      expect(result.articleSection).toBe("Skincare");

      // Verify Author entity
      const author = result.author as Record<string, unknown>;
      expect(author["@type"]).toBe("Person");
      expect(author.name).toBe("Dr. Sarah Jenkins");
      expect(author.url).toBe("https://demo.qubickle.com/team/dr-jenkins");

      // Verify Publisher entity
      const publisher = result.publisher as Record<string, unknown>;
      expect(publisher["@type"]).toBe("Organization");
      expect(publisher.name).toBe("QUE MedSpa & Clinic");
      expect(publisher.logo).toEqual({
        "@type": "ImageObject",
        url: "https://demo.qubickle.com/logo.png",
      });
    });

    it("rejects invalid or missing article URL", () => {
      expect(() =>
        buildArticleJsonLd(
          {
            title: "Test",
            description: "Test description",
            url: "not-a-valid-url",
          },
          baseCtx,
        ),
      ).toThrow();
    });
  });

  describe("Service Schema Generator", () => {
    it("generates a valid Service JSON-LD with offer and provider", () => {
      const result = buildServiceJsonLd(
        {
          name: "HydraFacial Deluxe",
          description: "Deep cleansing and hydration infusion.",
          url: "https://demo.qubickle.com/services/hydrafacial",
          providerName: "QUE Aesthetics",
          serviceType: "Facial Treatment",
          areaServed: "Greater Metropolitan Area",
          price: 199,
          priceCurrency: "USD",
        },
        baseCtx,
      );

      expect(result["@context"]).toBe("https://schema.org");
      expect(result["@type"]).toBe("Service");
      expect(result.name).toBe("HydraFacial Deluxe");
      expect(result.serviceType).toBe("Facial Treatment");

      const provider = result.provider as Record<string, unknown>;
      expect(provider["@type"]).toBe("LocalBusiness");
      expect(provider.name).toBe("QUE Aesthetics");

      const offers = result.offers as Record<string, unknown>;
      expect(offers["@type"]).toBe("Offer");
      expect(offers.price).toBe("199");
      expect(offers.priceCurrency).toBe("USD");
      expect(offers.availability).toBe("https://schema.org/InStock");
    });
  });

  describe("LocalBusiness Schema Generator", () => {
    it("generates structured LocalBusiness schema with postal address and geo", () => {
      const result = buildLocalBusinessJsonLd(
        {
          name: "QUE MedSpa Downtown",
          description: "Premier aesthetic medicine clinic.",
          url: "https://demo.qubickle.com",
          telephone: "+1-555-0199",
          email: "concierge@quemedspa.com",
          streetAddress: "100 Medical Plaza Ste 400",
          city: "San Francisco",
          region: "CA",
          postalCode: "94103",
          country: "US",
          priceRange: "$$$",
          latitude: 37.7749,
          longitude: -122.4194,
          openingHours: ["Monday 09:00 18:00", "Tuesday 09:00 18:00"],
        },
        baseCtx,
      );

      expect(result["@context"]).toBe("https://schema.org");
      expect(result["@type"]).toBe("LocalBusiness");
      expect(result.name).toBe("QUE MedSpa Downtown");
      expect(result.telephone).toBe("+1-555-0199");
      expect(result.priceRange).toBe("$$$");

      const addr = result.address as Record<string, unknown>;
      expect(addr["@type"]).toBe("PostalAddress");
      expect(addr.streetAddress).toBe("100 Medical Plaza Ste 400");
      expect(addr.addressLocality).toBe("San Francisco");
      expect(addr.addressRegion).toBe("CA");
      expect(addr.postalCode).toBe("94103");

      const geo = result.geo as Record<string, unknown>;
      expect(geo["@type"]).toBe("GeoCoordinates");
      expect(geo.latitude).toBe(37.7749);
      expect(geo.longitude).toBe(-122.4194);

      const hours = result.openingHoursSpecification as Array<Record<string, unknown>>;
      expect(hours).toHaveLength(2);
      expect(hours[0].dayOfWeek).toBe("Monday");
      expect(hours[0].opens).toBe("09:00");
      expect(hours[0].closes).toBe("18:00");
    });
  });

  describe("FAQPage Schema Generator", () => {
    it("generates FAQPage schema with Question and Answer entities", () => {
      const faqs = [
        {
          question: "How long does a consultation take?",
          answer: "A comprehensive initial consultation takes 45 to 60 minutes.",
        },
        {
          question: "Is there any downtime after the procedure?",
          answer:
            "Most patients experience minimal to zero downtime and return to work immediately.",
        },
      ];

      const result = buildFaqPageJsonLd(faqs);
      expect(result["@context"]).toBe("https://schema.org");
      expect(result["@type"]).toBe("FAQPage");

      const entities = result.mainEntity as FaqEntity[];
      expect(entities).toHaveLength(2);
      expect(entities[0]["@type"]).toBe("Question");
      expect(entities[0].name).toBe("How long does a consultation take?");
      expect(entities[0].acceptedAnswer["@type"]).toBe("Answer");
      expect(entities[0].acceptedAnswer.text).toContain("45 to 60 minutes");
    });

    it("rejects empty FAQ items", () => {
      expect(() => buildFaqPageJsonLd([])).toThrow();
    });
  });

  describe("HowTo Schema Generator", () => {
    it("generates compliant HowTo schema with 1-indexed steps", () => {
      const result = buildHowToJsonLd({
        name: "How to Prepare for Your Laser Treatment",
        description: "Essential pre-care instructions to ensure optimal outcomes.",
        totalTime: "PT15M",
        steps: [
          {
            name: "Avoid Sun Exposure",
            text: "Avoid direct sunlight and tanning beds for at least 14 days prior.",
          },
          {
            name: "Discontinue Retinoids",
            text: "Pause all topical retinol or AHA products 5 days before treatment.",
          },
        ],
      });

      expect(result["@context"]).toBe("https://schema.org");
      expect(result["@type"]).toBe("HowTo");
      expect(result.name).toBe("How to Prepare for Your Laser Treatment");
      expect(result.totalTime).toBe("PT15M");

      const steps = result.step as Array<Record<string, unknown>>;
      expect(steps).toHaveLength(2);
      expect(steps[0].position).toBe(1);
      expect(steps[0].name).toBe("Avoid Sun Exposure");
      expect(steps[1].position).toBe(2);
      expect(steps[1].name).toBe("Discontinue Retinoids");
    });
  });

  describe("BreadcrumbList Schema Generator", () => {
    it("generates 1-indexed ListItem sequence with absolute URLs", () => {
      const items = [
        { name: "Home", pathOrUrl: "/" },
        { name: "Blog", pathOrUrl: "/blog" },
        { name: "Skincare Guide", pathOrUrl: "/blog/skincare-guide" },
      ];

      const result = buildBreadcrumbListJsonLd(items, baseCtx);
      expect(result["@context"]).toBe("https://schema.org");
      expect(result["@type"]).toBe("BreadcrumbList");

      const list = result.itemListElement as Array<Record<string, unknown>>;
      expect(list).toHaveLength(3);
      expect(list[0]).toEqual({
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://demo.qubickle.com/",
      });
      expect(list[1]).toEqual({
        "@type": "ListItem",
        position: 2,
        name: "Blog",
        item: "https://demo.qubickle.com/blog",
      });
      expect(list[2]).toEqual({
        "@type": "ListItem",
        position: 3,
        name: "Skincare Guide",
        item: "https://demo.qubickle.com/blog/skincare-guide",
      });
    });
  });

  describe("Universal Schema Dispatcher (generateObjectSchema)", () => {
    it("dispatches known schema types and rejects unknown types gracefully", () => {
      const article = generateObjectSchema(
        "Article",
        {
          title: "Test Title",
          description: "Test Desc",
          url: "https://demo.qubickle.com/article",
        },
        baseCtx,
      );
      expect(article?.["@type"]).toBe("Article");

      const unknown = generateObjectSchema("NonExistent" as unknown as SeoSchemaType, {}, baseCtx);
      expect(unknown).toBeNull();
    });
  });
});

describe("SEO Crawl Audit Runbook Engine (Step 185)", () => {
  it("extracts internal relative URLs from HTML and Markdown content", () => {
    const html = `
      <p>Check out our <a href="/services/laser">Laser treatments</a> or <a href="/about">About Us</a>.</p>
      <a href="https://external.com/partner">External</a>
      <a href="/contact">Book</a>
    `;
    const links = extractInternalLinks(html);
    expect(links).toContain("/services/laser");
    expect(links).toContain("/about");
    expect(links).toContain("/contact");
    expect(links).not.toContain("https://external.com/partner");

    const markdown = "Visit our [Pricing](/pricing) or read the [FAQ](/help/faq).";
    const mdLinks = extractInternalLinks(markdown);
    expect(mdLinks).toContain("/pricing");
    expect(mdLinks).toContain("/help/faq");
  });

  it("detects missing titles, duplicate titles, broken links, and orphan pages", () => {
    const items: ScannableContentItem[] = [
      {
        id: "p1",
        type: "page",
        slug: "home",
        title: "Home Page",
        url: "/u/acme",
        metaTitle: "Premier MedSpa Clinical Care",
        metaDescription:
          "Providing top-tier aesthetic and medical spa treatments in San Francisco.",
        contentHtmlOrText: '<a href="/services">Services</a> <a href="/broken-page">Old Link</a>',
      },
      {
        id: "p2",
        type: "page",
        slug: "services",
        title: "Services",
        url: "/u/acme/services",
        metaTitle: "Duplicate Title For Both Pages",
        metaDescription: "Comprehensive medical spa service offerings.",
        contentHtmlOrText: '<a href="/contact">Contact</a>',
      },
      {
        id: "p3",
        type: "page",
        slug: "orphan-landing",
        title: "Orphan Landing",
        url: "/u/acme/orphan-landing",
        metaTitle: "Duplicate Title For Both Pages", // duplicate
        metaDescription: "", // missing description
        contentHtmlOrText: "<p>No incoming links anywhere</p>",
      },
      {
        id: "post1",
        type: "post",
        slug: "quick-tip",
        title: "Tip",
        url: "/u/acme/blog/quick-tip",
        metaTitle: "Tip", // too short (<20)
        metaDescription: "Short", // too short (<50)
      },
    ];

    const navLinks: NavItemLink[] = [
      { label: "Home", url: "/" },
      { label: "Services", url: "/services" },
    ];

    const audit = evaluateCrawlAudit(items, navLinks, "acme");

    expect(audit.scannedCount).toBe(4);
    expect(audit.summary.criticalErrors).toBeGreaterThan(0);
    expect(audit.summary.brokenLinks).toBe(1);
    expect(audit.brokenLinkItems[0].brokenTarget).toBe("/broken-page");

    // Duplicate titles
    expect(audit.summary.duplicateTitles).toBe(2);
    expect(audit.duplicateTitleGroups["duplicate title for both pages"]).toHaveLength(2);

    // Orphan page detection
    expect(audit.orphanedSlugs).toContain("orphan-landing");

    // Missing description
    expect(audit.summary.missingDescriptions).toBeGreaterThanOrEqual(1);

    // Health score must reflect errors and be between 0 and 100
    expect(audit.healthScore).toBeLessThan(100);
    expect(audit.healthScore).toBeGreaterThan(0);
  });
});
