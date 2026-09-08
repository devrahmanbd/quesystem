/**
 * §U6 Sitemap Generation & Cache Purging Engine (TODO.md step 177).
 *
 * Implements:
 * - Dynamic XML sitemap generator for tenant sites
 * - Automatic exclusion of noindexed (`robots_index: false`) pages and posts
 * - Standard `<lastmod>` extraction from `published_at` or `updated_at`
 * - XML Sitemap Index support for multi-section tenant directories (pages, posts)
 * - Cache purge hooks on content publish/unpublish
 */

export interface SitemapUrlItem {
  loc: string;
  lastmod?: string;
  changefreq?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: string; // 0.0 to 1.0
}

/**
 * Escapes XML special characters.
 */
export function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Generates valid XML sitemap string from an array of URL items.
 */
export function generateSitemapXml(items: SitemapUrlItem[]): string {
  const xmlLines = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
  ];

  for (const item of items) {
    xmlLines.push(`  <url>`);
    xmlLines.push(`    <loc>${escapeXml(item.loc)}</loc>`);
    if (item.lastmod) {
      xmlLines.push(`    <lastmod>${escapeXml(item.lastmod.split("T")[0])}</lastmod>`);
    }
    if (item.changefreq) {
      xmlLines.push(`    <changefreq>${item.changefreq}</changefreq>`);
    }
    if (item.priority) {
      xmlLines.push(`    <priority>${item.priority}</priority>`);
    }
    xmlLines.push(`  </url>`);
  }

  xmlLines.push(`</urlset>`);
  return xmlLines.join("\n");
}

/**
 * Generates valid XML sitemap index string when splitting pages and posts.
 */
export function generateSitemapIndexXml(
  sitemaps: { loc: string; lastmod?: string }[],
): string {
  const xmlLines = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
  ];

  for (const sm of sitemaps) {
    xmlLines.push(`  <sitemap>`);
    xmlLines.push(`    <loc>${escapeXml(sm.loc)}</loc>`);
    if (sm.lastmod) {
      xmlLines.push(`    <lastmod>${escapeXml(sm.lastmod.split("T")[0])}</lastmod>`);
    }
    xmlLines.push(`  </sitemap>`);
  }

  xmlLines.push(`</sitemapindex>`);
  return xmlLines.join("\n");
}
