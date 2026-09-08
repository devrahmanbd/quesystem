/**
 * Slug service (TODO.md step 41, 2026-09-04).
 *
 * Pure, deterministic, DB-free: normalization + transliteration, collision
 * suffixing against an existing-slug set, the reserved-slug closed list, and
 * the slug-change → redirect rule. Repository/server functions supply the
 * existing slugs; this module never queries.
 *
 * Rules:
 * - lowercase; ASCII transliteration of common Latin diacritics; strips
 *   everything that is not a-z0-9; collapses dashes; trims edge dashes.
 * - reserved slugs protect tenant-public routes (/u/<slug>/book, /login, …)
 *   and are rejected, never suffixed.
 * - collisions suffix -2, -3, … (WordPress grammar).
 * - a slug CHANGE of a published object synthesizes a 301 redirect record
 *   (the repository writes it to seo_redirects).
 */

const TRANSLITERATE: Record<string, string> = {
  à: "a",
  á: "a",
  â: "a",
  ä: "a",
  ã: "a",
  å: "a",
  è: "e",
  é: "e",
  ê: "e",
  ë: "e",
  ì: "i",
  í: "i",
  î: "i",
  ï: "i",
  ò: "o",
  ó: "o",
  ô: "o",
  ö: "o",
  õ: "o",
  ù: "u",
  ú: "u",
  û: "u",
  ü: "u",
  ñ: "n",
  ç: "c",
  ß: "ss",
  æ: "ae",
  œ: "oe",
};

/** Tenant-public and workspace routes a page/post slug must never shadow. */
export const RESERVED_SLUGS = [
  "book",
  "login",
  "account",
  "booking",
  "blog",
  "api",
  "admin",
  "dashboard",
  "u",
  "auth",
  "assets",
  "media",
  "help",
  "status",
  "privacy",
  "terms",
  "refund-policy",
] as const;

export class ReservedSlugError extends Error {
  constructor(readonly slug: string) {
    super(`"${slug}" is reserved and cannot be used as a slug`);
    this.name = "ReservedSlugError";
  }
}

export function slugify(input: string): string {
  const lowered = input.toLowerCase().trim();
  let out = "";
  for (const ch of lowered) {
    if (TRANSLITERATE[ch]) {
      out += TRANSLITERATE[ch];
    } else if (/[a-z0-9]/.test(ch)) {
      out += ch;
    } else if (/[\s_\-]+/.test(ch)) {
      out += "-";
    }
    // everything else (punctuation, emoji, unmatched scripts) is dropped
  }
  return out.replace(/-+/g, "-").replace(/^-|-$/g, "");
}

/** Suffixes `-2`, `-3`, … until the slug is free. Deterministic order. */
export function resolveCollision(base: string, existingSlugs: ReadonlySet<string>): string {
  if (!existingSlugs.has(base)) return base;
  let n = 2;
  while (existingSlugs.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

/**
 * Full pipeline: normalize → reject reserved → resolve collisions.
 * `existingSlugs` MUST come from the caller's company scope.
 */
export function suggestSlug(input: string, existingSlugs: ReadonlySet<string> = new Set()): string {
  const base = slugify(input);
  if (!base) throw new Error("Slug input normalized to empty");
  if ((RESERVED_SLUGS as readonly string[]).includes(base)) {
    throw new ReservedSlugError(base);
  }
  return resolveCollision(base, existingSlugs);
}

/**
 * Slug-change rule: when a published object changes its slug, the old path
 * must 301 to the new one. Returns the redirect row to write (repository
 * persists into seo_redirects), or null when no redirect is warranted.
 */
export function redirectForSlugChange(
  oldSlug: string,
  newSlug: string,
  opts: { wasPublished: boolean; prefix?: string },
): { from_path: string; to_path: string; status_code: 301 } | null {
  if (oldSlug === newSlug) return null;
  if (!opts.wasPublished) return null; // drafts never earned inbound links
  const prefix = opts.prefix ? `/${opts.prefix.replace(/^\/|\/$/g, "")}` : "";
  return {
    from_path: `${prefix}/${oldSlug}`,
    to_path: `${prefix}/${newSlug}`,
    status_code: 301,
  };
}
