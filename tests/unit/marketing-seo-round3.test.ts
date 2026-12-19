import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BRAND_DESCRIPTION,
  DEFAULT_PUBLIC_META,
  SITEMAP_EXCLUDED_ROUTES,
  STATIC_PUBLIC_ROUTES,
  absoluteImageUrl,
  buildAboutPageJsonLd,
  buildFaqJsonLd,
  buildOrganizationJsonLd,
  buildSoftwareApplicationJsonLd,
  buildWebSiteJsonLd,
  metadataForRoute,
  validateSitemap,
} from "../../src/lib/public-seo";
import { PAGE_KEYWORDS } from "../../src/lib/seo-keywords";
import { breadcrumbScripts, siteStructuredDataScripts } from "../../src/lib/public-meta";

const ROOT = join(__dirname, "..", "..");
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

describe("marketing SEO round 3 — truthful machine-readable layer", () => {
  it("default meta and brand description carry no unavailable-feature claims", () => {
    for (const text of [DEFAULT_PUBLIC_META.description, BRAND_DESCRIPTION]) {
      expect(text).not.toMatch(/stripe|deposit|zero no-show|whatsapp|sms/i);
    }
    expect(BRAND_DESCRIPTION).toContain("Qubickle");
    expect(BRAND_DESCRIPTION).toContain("beta");
  });

  it("keyword map carries no unavailable-feature claims", () => {
    const all = Object.values(PAGE_KEYWORDS).flat().join(" ").toLowerCase();
    expect(all).not.toMatch(/self-hosted|no show protection|intake waiver|headless/);
    expect(all).not.toContain("with deposit");
  });

  it("OG image URLs are absolute and canonicals use the production origin", () => {
    expect(absoluteImageUrl("https://que.qubickle.com", "/og-preview.jpg")).toBe(
      "https://que.qubickle.com/og-preview.jpg",
    );
    const meta = metadataForRoute({ path: "/features" }, "https://que.qubickle.com");
    expect(meta.canonical).toBe("https://que.qubickle.com/features");
    expect(meta.ogImage).toBe("https://que.qubickle.com/og-preview.jpg");
    expect(meta.twitterImage).toBe("https://que.qubickle.com/og-preview.jpg");
  });

  it("structured data builders emit truthful, parseable entities", () => {
    const ctx = { baseUrl: "https://que.qubickle.com", tagline: BRAND_DESCRIPTION };
    const org = buildOrganizationJsonLd(ctx);
    expect(org["@type"]).toBe("Organization");
    expect((org.parentOrganization as { name: string }).name).toBe("Qubickle");

    const site = buildWebSiteJsonLd(ctx);
    expect(site["@type"]).toBe("WebSite");
    expect(site).not.toHaveProperty("potentialAction");

    const app = buildSoftwareApplicationJsonLd(ctx);
    expect(app["@type"]).toBe("SoftwareApplication");
    expect(app.applicationCategory).toBe("BusinessApplication");
    expect(app.operatingSystem).toBe("Web");
    // No stale price list and no invented rating in schema.
    expect(app).not.toHaveProperty("offers");
    expect(app).not.toHaveProperty("aggregateRating");

    const about = buildAboutPageJsonLd(ctx, "https://que.qubickle.com/about");
    expect(about["@type"]).toBe("AboutPage");

    const faq = buildFaqJsonLd([{ question: "Q?", answer: "A." }]);
    expect(faq["@type"]).toBe("FAQPage");
    for (const block of [org, site, app, about, faq]) {
      expect(() => JSON.parse(JSON.stringify(block))).not.toThrow();
    }
  });

  it("sitemap registry covers indexable routes and excludes aliases/feeds", () => {
    for (const route of ["/about", "/compare", "/developers", "/help", "/support", "/status"]) {
      expect(STATIC_PUBLIC_ROUTES).toContain(route);
    }
    expect(SITEMAP_EXCLUDED_ROUTES).toContain("/documentation");
    const entries = STATIC_PUBLIC_ROUTES.filter((p) => !SITEMAP_EXCLUDED_ROUTES.includes(p)).map(
      (path) => ({ path }),
    );
    expect(validateSitemap(entries, "https://que.qubickle.com").ok).toBe(true);
    const sitemapRoute = read("src/routes/sitemap[.]xml.ts");
    expect(sitemapRoute).not.toContain('path: "/documentation"');
    expect(sitemapRoute).not.toContain('path: "/sitemap.xml"');
    expect(sitemapRoute).not.toContain('path: "/landing"');
  });

  it("robots.txt points at the absolute sitemap and gates private paths", () => {
    const robots = read("public/robots.txt");
    expect(robots).toContain("Sitemap: https://que.qubickle.com/sitemap.xml");
    for (const gated of ["/auth", "/dashboard", "/api/", "/waitlist/"]) {
      expect(robots).toContain(`Disallow: ${gated}`);
    }
  });

  it("llms.txt is truthful about beta limits and entity separation", () => {
    const llms = read("public/llms.txt");
    expect(llms).toContain("currently in beta");
    expect(llms).toContain("Online payments and deposits are not available");
    expect(llms).toContain("SMS and WhatsApp messages are not part of the current release");
    expect(llms).toContain("QBX");
    expect(llms).not.toMatch(/self-hosted|card holds|eliminates no-shows|14-day trial/i);
  });

  it("canonical is a real link element, not a meta entry", () => {
    const meta = read("src/lib/public-meta.ts");
    expect(meta).toContain("export function canonicalLink");
    // rel/href inside the meta array renders <meta rel="canonical">,
    // which search engines ignore.
    expect(meta).not.toContain('{ rel: "canonical", href: meta.canonical }');
    for (const route of ["index", "features", "pricing", "about", "contact"]) {
      expect(read(`src/routes/${route}.tsx`)).toContain("canonicalLink(");
    }
  });

  it("homepage FAQ schema source matches the visible FAQ list", () => {
    const index = read("src/routes/index.tsx");
    expect(index).toContain("export const HOME_FAQS");
    expect(index).toContain("buildFaqJsonLd(HOME_FAQS.map");
    expect(index).toContain("{HOME_FAQS.map((faq)");
    const pricing = read("src/routes/pricing.tsx");
    expect(pricing).toContain("export const PRICING_FAQS");
    expect(pricing).toContain("buildFaqJsonLd(PRICING_FAQS.map");
  });
  it("site schema rides with child head scripts (TanStack replaces root scripts)", () => {
    const types = (scripts: Array<{ children: string }>) =>
      scripts.map((x) => JSON.parse(x.children)["@type"]);
    expect(types(siteStructuredDataScripts())).toEqual(["Organization", "SoftwareApplication"]);
    expect(
      types(
        breadcrumbScripts([
          ["Home", "/"],
          ["Pricing", "/pricing"],
        ]),
      ),
    ).toEqual(["Organization", "SoftwareApplication", "BreadcrumbList"]);
    const home = read("src/routes/index.tsx");
    expect(home).toContain("buildOrganizationJsonLd");
    expect(home).toContain("buildSoftwareApplicationJsonLd");
  });
});
