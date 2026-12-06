import { describe, it, expect, vi } from "vitest";
import {
  getRouteClassCacheHeaders,
  CACHE_POLICY_BY_ROUTE_CLASS,
  purgePublicTenantCache,
} from "@/lib/public-tenant.server";
import {
  parseCustomDomainPath,
  DOMAIN_LIFECYCLE_GATE,
  resolveCustomDomainRouteConfig,
} from "@/lib/domain.functions";

describe("Step 191: Caching Policies & Micro-Cache Purge Hooks", () => {
  it("defines strict cache policies across all four route classes", () => {
    expect(CACHE_POLICY_BY_ROUTE_CLASS.content.sMaxAge).toBe(60);
    expect(CACHE_POLICY_BY_ROUTE_CLASS.content.swr).toBe(600);
    expect(CACHE_POLICY_BY_ROUTE_CLASS.feed.sMaxAge).toBe(300);
    expect(CACHE_POLICY_BY_ROUTE_CLASS.feed.swr).toBe(1800);
    expect(CACHE_POLICY_BY_ROUTE_CLASS.robots.sMaxAge).toBe(86400);
    expect(CACHE_POLICY_BY_ROUTE_CLASS.private.sMaxAge).toBe(0);
  });

  it("generates correct public content cache headers with vary", () => {
    const headers = getRouteClassCacheHeaders("content");
    expect(headers["cache-control"]).toBe("public, s-maxage=60, stale-while-revalidate=600");
    expect(headers.vary).toContain("Accept-Encoding");
    expect(headers.vary).toContain("x-preview-token");
    expect(headers.vary).toContain("Host");
  });

  it("attaches x-cache-version to public headers when version timestamp provided", () => {
    const version = "2026-09-08T20:00:00.000Z";
    const headers = getRouteClassCacheHeaders("content", version);
    expect(headers["x-cache-version"]).toBe(version);
  });

  it("generates feed cache headers with 300s edge max-age and 1800s SWR", () => {
    const headers = getRouteClassCacheHeaders("feed");
    expect(headers["cache-control"]).toBe("public, s-maxage=300, stale-while-revalidate=1800");
    expect(headers.vary).toContain("Host");
  });

  it("generates robots cache headers with 86400s edge max-age", () => {
    const headers = getRouteClassCacheHeaders("robots");
    expect(headers["cache-control"]).toBe("public, s-maxage=86400");
  });

  it("generates private no-store headers with pragma no-cache and never attaches x-cache-version", () => {
    const headers = getRouteClassCacheHeaders("private", "2026-09-08T20:00:00.000Z");
    expect(headers["cache-control"]).toBe("private, no-store, no-cache, must-revalidate");
    expect(headers["pragma"]).toBe("no-cache");
    expect(headers["x-cache-version"]).toBeUndefined();
  });

  it("purges public tenant cache by updating companies.cache_version in DB", async () => {
    const mockUpdate = vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: null }),
    });
    const mockSupabase = {
      from: vi.fn().mockReturnValue({
        update: mockUpdate,
      }),
    };

    const res = await purgePublicTenantCache(mockSupabase, "comp-uuid-123");
    expect(res.success).toBe(true);
    expect(typeof res.cacheVersion).toBe("string");
    expect(mockSupabase.from).toHaveBeenCalledWith("companies");
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ cache_version: expect.any(String) }),
    );
  });

  it("handles DB schema missing column (42703) gracefully during cache purge", async () => {
    const mockSupabase = {
      from: vi.fn().mockReturnValue({
        update: vi.fn().mockReturnValue({
          eq: vi
            .fn()
            .mockResolvedValue({ error: { code: "42703", message: "column does not exist" } }),
        }),
      }),
    };

    const res = await purgePublicTenantCache(mockSupabase, "comp-uuid-123");
    expect(res.success).toBe(true);
    expect(res.cacheVersion).toBeDefined();
  });
});

describe("Step 192: Custom Domain Preparation & Route Parity", () => {
  it("enforces DOMAIN_LIFECYCLE_GATE is frozen at C2", () => {
    expect(DOMAIN_LIFECYCLE_GATE).toBe("C2");
  });

  it("parses root domain path as targetType home", () => {
    expect(parseCustomDomainPath("")).toEqual({ targetType: "home" });
    expect(parseCustomDomainPath("/")).toEqual({ targetType: "home" });
    expect(parseCustomDomainPath("///")).toEqual({ targetType: "home" });
  });

  it("parses booking path as targetType book", () => {
    expect(parseCustomDomainPath("/book")).toEqual({ targetType: "book" });
    expect(parseCustomDomainPath("book/")).toEqual({ targetType: "book" });
  });

  it("parses blog index and single post paths accurately", () => {
    expect(parseCustomDomainPath("/blog")).toEqual({ targetType: "blog_index" });
    expect(parseCustomDomainPath("/posts")).toEqual({ targetType: "blog_index" });
    expect(parseCustomDomainPath("/blog/autumn-skincare-guide")).toEqual({
      targetType: "blog_post",
      postSlug: "autumn-skincare-guide",
    });
  });

  it("parses nested page permalinks into targetType page with full slug path", () => {
    expect(parseCustomDomainPath("/about")).toEqual({ targetType: "page", pageSlug: "about" });
    expect(parseCustomDomainPath("/services/massages/swedish")).toEqual({
      targetType: "page",
      pageSlug: "services/massages/swedish",
    });
  });

  it("returns null when host is missing in resolveCustomDomainRouteConfig", async () => {
    const res = await resolveCustomDomainRouteConfig(null, "/about");
    expect(res).toBeNull();
  });
});
