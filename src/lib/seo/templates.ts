/**
 * §U6 SEO Variable Substitution & Template Engine (TODO.md step 172).
 *
 * Supported Variables:
 * - `%site_title%` - The global website or company brand name
 * - `%page_title%` / `%post_title%` / `%title%` - The title of the current page or post
 * - `%excerpt%` / `%description%` - The short excerpt or meta description
 * - `%focus_keyword%` - The primary focus keyword configured for this object
 * - `%category%` - The primary category name or taxonomy
 * - `%author%` - The author's full name
 * - `%current_year%` / `%year%` - Current 4-digit year (e.g., 2026)
 * - `%current_date%` / `%date%` - Current formatted date
 * - `%sep%` - Standard separator character (e.g. `—`, `|`, `·`)
 */

export interface SeoTemplateContext {
  siteTitle?: string | null;
  pageTitle?: string | null;
  excerpt?: string | null;
  focusKeyword?: string | null;
  category?: string | null;
  author?: string | null;
  currentDate?: Date;
  separator?: string;
}

export const DEFAULT_SEO_TEMPLATES = {
  post: {
    title: "%post_title% %sep% %site_title%",
    description: "%excerpt%",
  },
  page: {
    title: "%page_title% %sep% %site_title%",
    description: "%excerpt%",
  },
  service: {
    title: "%page_title% Services %sep% %site_title%",
    description: "Book %page_title% online with %site_title%. Simple and secure scheduling.",
  },
  blog: {
    title: "Blog %sep% %site_title%",
    description: "Latest insights, news, and guides from %site_title%.",
  },
} as const;

/**
 * Interpolates dynamic %variables% within a title or description template.
 */
export function interpolateSeoTemplate(
  template: string | null | undefined,
  context: SeoTemplateContext,
): string {
  if (!template || !template.trim()) {
    // Sane fallback when no template provided
    const fallbackTitle = context.pageTitle || "Untitled";
    const sep = context.separator || "—";
    const brand = context.siteTitle || "QUE";
    return `${fallbackTitle} ${sep} ${brand}`;
  }

  const date = context.currentDate || new Date();
  const sep = context.separator || "—";
  const siteTitle = context.siteTitle || "QUE";
  const pageTitle = context.pageTitle || "";
  const excerpt = context.excerpt || "";
  const keyword = context.focusKeyword || "";
  const category = context.category || "";
  const author = context.author || "";

  const year = date.getFullYear().toString();
  const formattedDate = date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return (
    template
      .replace(/%site_title%/gi, siteTitle)
      .replace(/%page_title%/gi, pageTitle)
      .replace(/%post_title%/gi, pageTitle)
      .replace(/%title%/gi, pageTitle)
      .replace(/%excerpt%/gi, excerpt)
      .replace(/%description%/gi, excerpt)
      .replace(/%focus_keyword%/gi, keyword)
      .replace(/%category%/gi, category)
      .replace(/%author%/gi, author)
      .replace(/%current_year%/gi, year)
      .replace(/%year%/gi, year)
      .replace(/%current_date%/gi, formattedDate)
      .replace(/%date%/gi, formattedDate)
      .replace(/%sep%/gi, sep)
      // Clean up duplicate spaces or orphan separators
      .replace(/\s{2,}/g, " ")
      .trim()
  );
}

/**
 * Validates whether a template contains valid variable tokens.
 */
export function extractTemplateVariables(template: string): string[] {
  const matches = template.match(/%[a-z_]+%/gi);
  return matches ? Array.from(new Set(matches.map((m) => m.toLowerCase()))) : [];
}
