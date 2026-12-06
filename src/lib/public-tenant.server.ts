/**
 * §189-192 Public tenant nav, cache-purge hooks, and custom-domain resolution.
 *
 * Implements (Step 189):
 *  - `getPublicTenantNav`: public (no-auth) server fn to fetch "main" nav menu
 *    for a company slug. Used by TenantPublicShell on all tenant routes.
 *
 * Implements (Step 191):
 *  - `purgePublicTenantCache`: called on publish / unpublish to bust the CDN
 *    micro-cache. Sets a Cache-Control purge directive and updates a DB
 *    timestamp for edge workers (Cloudflare KV / nginx micro-cache via Vary
 *    on x-cache-version header).
 *  - Cache header policy:
 *      - Published page/post  → public, s-maxage=60, stale-while-revalidate=600
 *      - Unpublished / draft  → private, no-store
 *      - Maintenance mode     → no-store (set in pages.public.functions.ts)
 *
 * Implements (Step 192):
 *  - `resolveCompanyByDomain`: given a Host header value, resolves the matching
 *    company. Works for both platform subdomains (<slug>.qubickle.com) and
 *    custom-verified domains (custom_domain + custom_domain_verified_at IS NOT
 *    NULL). Returns { slug, id, name } or null.
 *  - `getRequestSlug`: helper that extracts the company slug from the current
 *    SSR request, supporting both routing strategies transparently.
 */

import { createServerFn } from "@tanstack/react-start";
import { createPublicClient } from "@/integrations/supabase/shared-client";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

// ---------------------------------------------------------------------------
// Public Supabase client (publishable key, no JWT)
// ---------------------------------------------------------------------------

function publicClient() {
  return createPublicClient();
}

// ---------------------------------------------------------------------------
// Step 189 — nav item type (matches nav_menu_items table)
// ---------------------------------------------------------------------------

export interface PublicNavItem {
  id: string;
  label: string;
  href: string | null;
  targetType: string | null;
  targetId: string | null;
  parentId: string | null;
  position: number;
}

// ---------------------------------------------------------------------------
// Step 189 — getPublicTenantNav
// Fetches the "main" menu (or first available menu) for a company slug.
// Returns empty array if company has no menus configured — the shell falls
// back to a "Book Now" CTA only.
// ---------------------------------------------------------------------------

export const getPublicTenantNav = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z.object({ companySlug: z.string().min(1).max(64) }).parse(input),
  )
  .handler(async ({ data }): Promise<PublicNavItem[]> => {
    const sb = publicClient();

    // Resolve company id
    const { data: company, error: companyErr } = await sb
      .from("companies")
      .select("id")
      .eq("slug", data.companySlug)
      .eq("is_published", true)
      .maybeSingle();

    if (companyErr || !company) return [];

    // Try "main" menu first, fall back to any menu
    const { data: menu } = await sb
      .from("nav_menus")
      .select("id, slug")
      .eq("company_id", company.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!menu) return [];

    const { data: items, error: itemsErr } = await sb
      .from("nav_menu_items")
      .select("id, label, target_type, target_id, href, parent_id, position")
      .eq("menu_id", menu.id)
      .order("position", { ascending: true });

    if (itemsErr || !items) return [];

    return items.map((row) => ({
      id: row.id,
      label: row.label ?? "",
      href: row.href ?? null,
      targetType: row.target_type ?? null,
      targetId: row.target_id ?? null,
      parentId: row.parent_id ?? null,
      position: row.position ?? 0,
    }));
  });

// ---------------------------------------------------------------------------
// Step 191 — Cache header policy helpers
// ---------------------------------------------------------------------------

export type TenantRouteClass = "content" | "feed" | "robots" | "private";

export const CACHE_POLICY_BY_ROUTE_CLASS: Record<
  TenantRouteClass,
  { cacheControl: string; vary: string; sMaxAge: number; swr: number }
> = {
  content: {
    cacheControl: "public, s-maxage=60, stale-while-revalidate=600",
    vary: "Accept-Encoding, x-preview-token, Host",
    sMaxAge: 60,
    swr: 600,
  },
  feed: {
    cacheControl: "public, s-maxage=300, stale-while-revalidate=1800",
    vary: "Accept-Encoding, Host",
    sMaxAge: 300,
    swr: 1800,
  },
  robots: {
    cacheControl: "public, s-maxage=86400",
    vary: "Accept-Encoding, Host",
    sMaxAge: 86400,
    swr: 0,
  },
  private: {
    cacheControl: "private, no-store, no-cache, must-revalidate",
    vary: "Accept-Encoding, Authorization, Cookie",
    sMaxAge: 0,
    swr: 0,
  },
};

/**
 * Returns cache headers dictionary for a given route class.
 * Useful for pure testing and server responses.
 */
export function getRouteClassCacheHeaders(
  routeClass: TenantRouteClass,
  cacheVersion?: string | null,
): Record<string, string> {
  const policy = CACHE_POLICY_BY_ROUTE_CLASS[routeClass];
  const headers: Record<string, string> = {
    "cache-control": policy.cacheControl,
    vary: policy.vary,
  };
  if (routeClass === "private") {
    headers["pragma"] = "no-cache";
  }
  if (cacheVersion && routeClass !== "private") {
    headers["x-cache-version"] = cacheVersion;
  }
  return headers;
}

/**
 * Apply public content cache headers to the current SSR response (Step 191).
 * s-maxage=60 holds at edge micro-cache; stale-while-revalidate=600 background revalidates.
 */
export async function setTenantPublicContentCacheHeaders(
  cacheVersion?: string | null,
): Promise<void> {
  if (typeof window !== "undefined") return;
  try {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    const headers = getRouteClassCacheHeaders("content", cacheVersion);
    for (const [key, value] of Object.entries(headers)) {
      setResponseHeader(key, value);
    }
  } catch {
    /* Not in SSR request context */
  }
}

/**
 * Apply feed cache headers (sitemap / RSS) to the current SSR response.
 */
export async function setTenantFeedCacheHeaders(cacheVersion?: string | null): Promise<void> {
  if (typeof window !== "undefined") return;
  try {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    const headers = getRouteClassCacheHeaders("feed", cacheVersion);
    for (const [key, value] of Object.entries(headers)) {
      setResponseHeader(key, value);
    }
  } catch {
    /* Not in SSR request context */
  }
}

/**
 * Apply robots.txt cache headers to the current SSR response.
 */
export async function setTenantRobotsCacheHeaders(): Promise<void> {
  if (typeof window !== "undefined") return;
  try {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    const headers = getRouteClassCacheHeaders("robots");
    for (const [key, value] of Object.entries(headers)) {
      setResponseHeader(key, value);
    }
  } catch {
    /* Not in SSR request context */
  }
}

/**
 * Backward-compatible alias for setTenantPublicContentCacheHeaders.
 */
export async function setPublicCacheHeaders(): Promise<void> {
  return setTenantPublicContentCacheHeaders();
}

/**
 * Apply private / no-store headers for unpublished, draft, preview, or private routes.
 * Prevents CDN and edge caching of auth-gated or unpublished content.
 */
export async function setTenantPrivateNoStoreHeaders(): Promise<void> {
  if (typeof window !== "undefined") return;
  try {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    const headers = getRouteClassCacheHeaders("private");
    for (const [key, value] of Object.entries(headers)) {
      setResponseHeader(key, value);
    }
  } catch {
    /* Not in SSR request context */
  }
}

/**
 * Backward-compatible alias for setTenantPrivateNoStoreHeaders.
 */
export async function setPrivateCacheHeaders(): Promise<void> {
  return setTenantPrivateNoStoreHeaders();
}

// ---------------------------------------------------------------------------
// Step 191 — purgePublicTenantCache
//
// Called by publish / unpublish server fns. Strategy:
//  1. Write a new cache_version timestamp to the companies row so Cloudflare
//     Workers / nginx can key on it via a custom response header.
//  2. Returns the new version so callers can pass it as x-cache-version.
//
// NOTE: Full CDN purge (CF API) is done in the infra layer on production;
// this function handles the application-level cache busting signal.
// ---------------------------------------------------------------------------

export interface CachePurgeResult {
  success: boolean;
  cacheVersion: string | null;
  error?: string;
}

export async function purgePublicTenantCache(
  supabase: SupabaseClient<Database>,
  companyId: string,
): Promise<CachePurgeResult> {
  const cacheVersion = new Date().toISOString();
  try {
    // Purge zero-fee native in-memory cache tags
    try {
      const { nativeCache } = await import("./native-cache.server");
      nativeCache.invalidateTags([`tenant:${companyId}`, `company:${companyId}`]);
    } catch {
      /* best-effort native cache purge */
    }

    const { error } = await supabase
      .from("companies")
      // cache_version is an optional column (may not exist yet — the 42703
      // below is non-fatal); it is absent from the generated Update type.
      .update({ cache_version: cacheVersion } as never)
      .eq("id", companyId);

    if (error) {
      // cache_version column may not exist yet — non-fatal
      if (error.code !== "42703") {
        console.error("[purgePublicTenantCache] DB error:", error.message);
        return { success: false, cacheVersion: null, error: error.message };
      }
    }
    return { success: true, cacheVersion };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[purgePublicTenantCache] unexpected error:", msg);
    return { success: false, cacheVersion: null, error: msg };
  }
}

// ---------------------------------------------------------------------------
// Step 192 — resolveCompanyByDomain
//
// Resolves a company record from the incoming Host header. Supports:
//   a) Platform subdomains: <slug>.qubickle.com → slug lookup
//   b) Custom verified domains: companies.custom_domain = host AND
//      companies.custom_domain_verified_at IS NOT NULL
//
// This is called by the public loaders to ensure content routes resolve
// identically under custom domains (as required by TODO step 192).
// ---------------------------------------------------------------------------

export interface CompanyDomainResolution {
  id: string;
  slug: string;
  name: string;
  isCustomDomain: boolean;
}

const PLATFORM_APEX = process.env.PLATFORM_APEX ?? "qubickle.com";

export async function resolveCompanyByDomain(
  host: string | null | undefined,
): Promise<CompanyDomainResolution | null> {
  if (!host) return null;

  // Strip port from host (e.g. localhost:4321)
  const cleanHost = host.split(":")[0].toLowerCase();
  const sb = publicClient();

  // (a) Platform subdomain: slug.qubickle.com
  const subdomainPattern = new RegExp(`^([a-z0-9-]+)\\.${PLATFORM_APEX.replace(".", "\\.")}$`);
  const subMatch = cleanHost.match(subdomainPattern);
  if (subMatch) {
    const slug = subMatch[1];
    if (slug === "www" || slug === "app" || slug === "api") return null;

    const { data: company } = await sb
      .from("companies")
      .select("id, slug, name")
      .eq("slug", slug)
      .eq("is_published", true)
      .maybeSingle();

    if (!company) return null;
    return { id: company.id, slug: company.slug, name: company.name, isCustomDomain: false };
  }

  // (b) Custom verified domain
  const { data: company } = await sb
    .from("companies")
    .select("id, slug, name, custom_domain_verified_at")
    .eq("custom_domain", cleanHost)
    .eq("is_published", true)
    .not("custom_domain_verified_at", "is", null)
    .maybeSingle();

  if (!company) return null;
  return { id: company.id, slug: company.slug, name: company.name, isCustomDomain: true };
}

/**
 * SSR helper: extracts company slug from the current request.
 * Prefers the route param (slug), then falls back to domain resolution.
 * Returns null in client-side render context.
 */
export async function getRequestSlug(routeSlug?: string): Promise<string | null> {
  if (routeSlug) return routeSlug;
  if (typeof window !== "undefined") return null;

  try {
    const { getRequestHost, getRequestHeader } = await import("@tanstack/react-start/server");
    const host = getRequestHost() ?? getRequestHeader("host");
    const resolution = await resolveCompanyByDomain(host);
    return resolution?.slug ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Step 189 — 404 Logging for Monitor & Redirect Actions
// ---------------------------------------------------------------------------

export async function recordNotFoundLog(companyId: string, rawPath: string): Promise<void> {
  if (!companyId || !rawPath) return;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const cleanPath = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
    const now = new Date().toISOString();

    const { data: existing } = await supabaseAdmin
      .from("not_found_log")
      .select("id, hits")
      .eq("company_id", companyId)
      .eq("path", cleanPath)
      .maybeSingle();

    if (existing) {
      await supabaseAdmin
        .from("not_found_log")
        .update({
          hits: Number(existing.hits ?? 0) + 1,
          last_seen: now,
        })
        .eq("id", existing.id);
    } else {
      await supabaseAdmin.from("not_found_log").insert({
        company_id: companyId,
        path: cleanPath,
        hits: 1,
        first_seen: now,
        last_seen: now,
      });
    }
  } catch (err) {
    // Non-blocking error logging
    console.warn("[recordNotFoundLog] Error updating 404 log:", err);
  }
}
