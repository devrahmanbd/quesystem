import { ASSET_POLICY_VERSION } from "@/lib/asset-policy";

/**
 * Step 136: Site identity defaults per ASSET_POLICY_VERSION 2.3.0.
 *
 * Provides:
 * - Favicon chain definitions (SVG dark-mode aware, 32px light/dark, 180px apple touch icon).
 * - Social share default OG image fallback.
 * - HTML link/meta tags generator for public tenant SSR and head().
 */

export interface SiteIdentityConfig {
  companyName: string;
  customLogoUrl?: string | null;
  customFaviconUrl?: string | null;
  customOgImageUrl?: string | null;
}

export interface FaviconLinkTag {
  rel: string;
  href: string;
  type?: string;
  sizes?: string;
  media?: string;
}

export function buildFaviconChain(customFaviconUrl?: string | null): FaviconLinkTag[] {
  if (customFaviconUrl && customFaviconUrl.trim().length > 0) {
    return [
      { rel: "icon", href: customFaviconUrl },
      { rel: "apple-touch-icon", href: customFaviconUrl, sizes: "180x180" },
    ];
  }

  // Canonical ASSET_POLICY_VERSION 2.3.0 favicon chain with dark-mode parity
  return [
    {
      rel: "icon",
      href: "/favicon.svg",
      type: "image/svg+xml",
    },
    {
      rel: "icon",
      href: "/favicon-32.png",
      sizes: "32x32",
      type: "image/png",
      media: "(prefers-color-scheme: light)",
    },
    {
      rel: "icon",
      href: "/favicon-32-dark.png",
      sizes: "32x32",
      type: "image/png",
      media: "(prefers-color-scheme: dark)",
    },
    {
      rel: "apple-touch-icon",
      href: "/apple-touch-icon.png",
      sizes: "180x180",
    },
  ];
}

export function resolveSocialShareImage(
  customOgImage?: string | null,
  heroImageUrl?: string | null,
  origin = "",
): string {
  const selected = customOgImage?.trim() || heroImageUrl?.trim() || "/og-que.png";
  if (/^https?:\/\//i.test(selected) || !origin) {
    return selected;
  }
  return `${origin.replace(/\/$/, "")}/${selected.replace(/^\//, "")}`;
}
